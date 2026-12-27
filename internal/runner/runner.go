package runner

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/creack/pty"
	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"yv/internal/homedir"
	"yv/internal/models"
)

// paneSize is about what the output pane shows at the default window. A PTY
// left at 0×0 has tools lay out to nothing.
var paneSize = pty.Winsize{Rows: 40, Cols: 100}

// ptmxBufPool reuses 32 KB read buffers across PTY sessions to reduce allocations.
var ptmxBufPool = sync.Pool{New: func() any { return make([]byte, 32*1024) }}

// RunSink receives one record per completed command run. Declared here rather
// than imported so the runner has no dependency on the metrics package; a nil
// sink disables recording entirely.
type RunSink interface {
	RecordRun(rec models.RunRecord)
}

type Runner struct {
	processes   map[string]*exec.Cmd
	processesMu sync.RWMutex
	ptmxWriters map[string]*os.File
	ptmxMu      sync.RWMutex
	cmdMeta     map[string]models.CmdMeta
	cmdMetaMu   sync.RWMutex
	runs        map[string]*run // Key → the command's latest run, until that ends
	runsMu      sync.Mutex
	grace       time.Duration // between SIGTERM and SIGKILL
	runSink     atomic.Pointer[RunSink]
	wg          sync.WaitGroup // tracks live ExecuteCommand goroutines for clean shutdown
}

func NewRunner() *Runner {
	return &Runner{
		processes:   make(map[string]*exec.Cmd),
		ptmxWriters: make(map[string]*os.File),
		cmdMeta:     make(map[string]models.CmdMeta),
		runs:        make(map[string]*run),
		grace:       stopGrace,
	}
}

// SetRunSink installs the sink that receives completed-run records. Called once
// at startup; passing nil disables recording.
func (r *Runner) SetRunSink(s RunSink) {
	if s == nil {
		r.runSink.Store(nil)
		return
	}
	r.runSink.Store(&s)
}

// GetProcessSnapshot returns a point-in-time copy of all non-post running processes
// with their attribution. Used by the monitor without holding runner's internal locks.
//
// It also prunes metadata for commands that have exited. Pruning happens here,
// rather than in the exit path, because metadata must outlive the process entry:
// if it were deleted on exit, a monitor tick could observe a live process whose
// metadata had already gone and attribute its sample to nothing. The map stays
// bounded by (live commands + those that died since the last 3-second tick).
func (r *Runner) GetProcessSnapshot() []models.ProcessEntry {
	r.processesMu.RLock()
	live := make(map[string]struct{}, len(r.processes))
	entries := make([]models.ProcessEntry, 0, len(r.processes))
	for id, cmd := range r.processes {
		live[id] = struct{}{}
		if strings.HasSuffix(id, ":post") {
			continue
		}
		if cmd.Process != nil {
			entries = append(entries, models.ProcessEntry{PID: cmd.Process.Pid, Key: id, CmdID: id, Label: id})
		}
	}
	r.processesMu.RUnlock()

	r.cmdMetaMu.Lock()
	for i := range entries {
		if m, ok := r.cmdMeta[entries[i].Key]; ok {
			// A command without a label goes by its id, not its key.
			if m.CmdID != "" {
				entries[i].CmdID, entries[i].Label = m.CmdID, m.CmdID
			}
			if m.Label != "" {
				entries[i].Label = m.Label
			}
			entries[i].ProjectID = m.ProjectID
			entries[i].Group = m.Group
		}
	}
	for id := range r.cmdMeta {
		if _, still := live[strings.TrimSuffix(id, ":post")]; !still {
			delete(r.cmdMeta, id)
		}
	}
	r.cmdMetaMu.Unlock()

	return entries
}

// GetRunningCommands returns the Key of every running command.
func (r *Runner) GetRunningCommands() []string {
	r.processesMu.RLock()
	defer r.processesMu.RUnlock()
	ids := make([]string, 0, len(r.processes))
	for id := range r.processes {
		if !strings.HasSuffix(id, ":post") {
			ids = append(ids, id)
		}
	}
	return ids
}

// SendInput writes text to the stdin of a running interactive command.
func (r *Runner) SendInput(key string, text string) string {
	r.ptmxMu.RLock()
	ptmx, ok := r.ptmxWriters[key]
	r.ptmxMu.RUnlock()
	if !ok {
		return "not running"
	}
	if _, err := ptmx.Write([]byte(text)); err != nil {
		return "error: " + err.Error()
	}
	return "ok"
}

// ExecuteCommand starts a command (after running any pre-hooks) and streams stdout+stderr as Wails events.
// runID scopes all events to this specific invocation so stale events from a prior run can never
// clear the Stop button while a new run is still active.
// envVars are the active environment's variables; they are layered on top of the
// process environment (and can override PATH) for this command and its hooks.
// Running a command that is already running stops that run first, and starts
// the new one once it has exited.
//
// Events emitted:
//
//	"output:<key>:<runID>"    string        — one line of output
//	"done:<key>:<runID>"      CommandResult — main process exit info
//	"post-done:<key>:<runID>" CommandResult — post-hooks exit info (only if PostCommands set)
//
// key is Key(projectID, cmd.ID), which also names the run to StopCommand and
// SendInput.
func (r *Runner) ExecuteCommand(ctx context.Context, cmd models.CommandConfig, workingDir string, runID string, envVars []models.EnvVar, projectID string) string {
	key := Key(projectID, cmd.ID)
	meta := models.CmdMeta{CmdID: cmd.ID, Label: cmd.Label, ProjectID: projectID, Group: cmd.Group}
	runCtx, current, replaced := r.startRun(key)

	workDir := cmd.WorkingDir
	if workDir == "" {
		workDir = workingDir
	}
	workDir = homedir.Expand(workDir)

	environ := buildEnv(envVars)

	outEvent := "output:" + key + ":" + runID
	doneEvent := "done:" + key + ":" + runID
	postDoneEvent := "post-done:" + key + ":" + runID

	emit := func(line string) {
		if ctx != nil {
			wailsRuntime.EventsEmit(ctx, outEvent, line)
		}
	}

	r.wg.Add(1)
	go func() {
		defer r.wg.Done()
		defer r.endRun(key, current)

		r.awaitReplaced(replaced)
		if runCtx.Err() != nil {
			// Stopped while it waited, so it never ran.
			if ctx != nil {
				result := models.CommandResult{ExitCode: -1}
				wailsRuntime.EventsEmit(ctx, doneEvent, result)
				if len(cmd.PostCommands) > 0 {
					wailsRuntime.EventsEmit(ctx, postDoneEvent, result)
				}
			}
			return
		}
		r.storeCmdMeta(key, meta)
		start := time.Now()

		if len(cmd.PostCommands) == 0 {
			// Pre-hooks + main command in one PTY session so that environment changes
			// in pre-hooks (eval, export, source, direnv) carry into the main command.
			var script strings.Builder
			script.WriteString("set -e\n")
			for i, preCmd := range cmd.PreCommands {
				escaped := strings.ReplaceAll(preCmd, "'", `'\''`)
				fmt.Fprintf(&script, "echo '[PRE] %d/%d: %s'\n", i+1, len(cmd.PreCommands), escaped)
				script.WriteString(preCmd + "\n")
				script.WriteString("wait\n")
			}
			script.WriteString(cmd.Command + "\n")

			exitCode, err := r.runShellCommand(runCtx, key, script.String(), workDir, environ, emit)
			result := models.CommandResult{}
			if err != nil {
				result.ExitCode = -1
				result.Error = err.Error()
			} else {
				result.ExitCode = exitCode
			}
			r.recordRun(meta, cmd.ID, runID, start, result, runCtx.Err() != nil)
			if ctx != nil {
				wailsRuntime.EventsEmit(ctx, doneEvent, result)
			}
			return
		}

		// Has post-hooks: pre-hooks run first (separately), then main starts non-blocking,
		// then post-hooks run concurrently with main (with per-hook timeout).

		// 1. Pre-hooks (if any) — separate PTY session
		if len(cmd.PreCommands) > 0 {
			var preScript strings.Builder
			preScript.WriteString("set -e\n")
			for i, preCmd := range cmd.PreCommands {
				escaped := strings.ReplaceAll(preCmd, "'", `'\''`)
				fmt.Fprintf(&preScript, "echo '[PRE] %d/%d: %s'\n", i+1, len(cmd.PreCommands), escaped)
				preScript.WriteString(preCmd + "\n")
				preScript.WriteString("wait\n")
			}
			exitCode, err := r.runShellCommand(runCtx, key, preScript.String(), workDir, environ, emit)
			if err != nil || exitCode != 0 {
				result := models.CommandResult{ExitCode: exitCode}
				if err != nil {
					result.ExitCode = -1
					result.Error = err.Error()
				}
				r.recordRun(meta, cmd.ID, runID, start, result, runCtx.Err() != nil)
				if ctx != nil {
					wailsRuntime.EventsEmit(ctx, doneEvent, result)
					wailsRuntime.EventsEmit(ctx, postDoneEvent, result)
				}
				return
			}
		}

		// The post-commands also end when the run is stopped.
		postCtx, cancelPost := context.WithCancel(runCtx)
		defer cancelPost()

		// 2. Start main command in a background goroutine (may run forever, e.g. emulator).
		mainDone := make(chan struct{})
		go func() {
			defer close(mainDone)
			// The main command begins after the pre-hooks, so it is timed
			// separately from the outer run.
			mainStart := time.Now()
			exitCode, err := r.runShellCommand(runCtx, key, cmd.Command, workDir, environ, emit)
			result := models.CommandResult{ExitCode: exitCode}
			if err != nil {
				result.ExitCode = -1
				result.Error = err.Error()
			}
			r.recordRun(meta, cmd.ID, runID, mainStart, result, runCtx.Err() != nil)
			if result.ExitCode != 0 {
				cancelPost()
			}
			if ctx != nil {
				wailsRuntime.EventsEmit(ctx, doneEvent, result)
			}
		}()

		// 3. Run post-hooks sequentially with timeout.
		const defaultTimeoutSec = 120
		postExitCode := 0
		postErrStr := ""

		for i, postCmd := range cmd.PostCommands {
			if postCtx.Err() != nil {
				postExitCode = -1
				postErrStr = "main command failed or stopped"
				break
			}

			timeoutSec := postCmd.Timeout
			if timeoutSec <= 0 {
				timeoutSec = defaultTimeoutSec
			}

			emit(fmt.Sprintf("[POST] %d/%d: %s", i+1, len(cmd.PostCommands), postCmd.Command))

			tCtx, cancel := context.WithTimeout(postCtx, time.Duration(timeoutSec)*time.Second)
			exitCode, err := r.runShellCommand(tCtx, key+":post", postCmd.Command, workDir, environ, emit)
			cancel()

			if postCtx.Err() != nil {
				postExitCode = -1
				postErrStr = "main command failed or stopped"
				break
			}
			if err != nil {
				postExitCode = -1
				postErrStr = err.Error()
				break
			}
			if exitCode != 0 {
				postExitCode = exitCode
				break
			}
		}

		if ctx != nil {
			result := models.CommandResult{ExitCode: postExitCode}
			if postErrStr != "" {
				result.Error = postErrStr
			}
			wailsRuntime.EventsEmit(ctx, postDoneEvent, result)
		}
		<-mainDone // the run lasts as long as its command
	}()

	return "started"
}

// checkFolder names a folder that cannot be run in: left to exec, it is reported
// as a failure to run the shell ("fork/exec /bin/zsh: no such file").
func checkFolder(dir string) error {
	if dir == "" {
		return nil // the app's own
	}
	info, err := os.Stat(dir)
	switch {
	case errors.Is(err, fs.ErrNotExist):
		return fmt.Errorf("folder %s does not exist", dir)
	case err != nil:
		return fmt.Errorf("cannot run in %s: %w", dir, err)
	case !info.IsDir():
		return fmt.Errorf("%s is not a folder", dir)
	}
	return nil
}

// runShellCommand runs one shell command synchronously, streaming output via emit.
// It uses a PTY so the child process sees a terminal and stays line-buffered.
// Cancelling ctx sends SIGTERM to its process group, and SIGKILL if that has not
// ended it within the grace period.
// environ is the fully-resolved "KEY=value" environment (see buildEnv); an empty
// slice falls back to buildEnv with no extra variables.
func (r *Runner) runShellCommand(ctx context.Context, key, shellCmd, workDir string, environ []string, emit func(string)) (exitCode int, err error) {
	if errors.Is(context.Cause(ctx), errStopped) {
		return -1, nil // stopped before it could start
	}
	if err := checkFolder(workDir); err != nil {
		return -1, err
	}
	shell := defaultShell()
	// Use a non-login shell so ~/.zprofile is never sourced during command
	// execution — that's what triggered the brew CWD warning in terminal output.
	c := exec.Command(shell, "-c", shellCmd)
	c.Dir = workDir
	if len(environ) == 0 {
		environ = buildEnv(nil)
	}
	c.Env = environ

	ptmx, startErr := pty.StartWithSize(c, &paneSize)
	if startErr != nil {
		return -1, fmt.Errorf("pty start: %w", startErr)
	}
	defer ptmx.Close()

	r.ptmxMu.Lock()
	r.ptmxWriters[key] = ptmx
	r.ptmxMu.Unlock()
	defer func() {
		r.ptmxMu.Lock()
		if r.ptmxWriters[key] == ptmx {
			delete(r.ptmxWriters, key)
		}
		r.ptmxMu.Unlock()
	}()

	r.processesMu.Lock()
	r.processes[key] = c
	r.processesMu.Unlock()
	defer func() {
		r.processesMu.Lock()
		if r.processes[key] == c {
			delete(r.processes, key)
		}
		r.processesMu.Unlock()
		// cmdMeta is deliberately NOT deleted here — it must outlive the process
		// entry so a concurrent monitor tick cannot see a live process with no
		// attribution. GetProcessSnapshot prunes it instead.
	}()

	// Stop the process group when ctx is cancelled (Stop, a new run, a timeout,
	// or the main command failing), killing it if SIGTERM is not enough. This
	// lasts until the process is waited for, so it covers one that has closed
	// the terminal but not exited.
	exited := make(chan struct{})
	defer close(exited)
	go func() {
		select {
		case <-exited:
			return
		case <-ctx.Done():
		}
		_ = terminateGroup(c.Process.Pid)
		select {
		case <-exited:
		case <-time.After(r.grace):
			_ = killGroup(c.Process.Pid)
		}
	}()

	// PTY merges stdout+stderr; read raw bytes rather than scanning for newlines,
	// so a prompt without one (e.g. "[y/N] ") still reaches the screen.
	buf := ptmxBufPool.Get().([]byte)
	defer ptmxBufPool.Put(buf)

	out := newLineWriter(emit)
	for {
		n, readErr := ptmx.Read(buf)
		if n > 0 {
			out.write(buf[:n])
		}
		if readErr != nil {
			break
		}
	}
	out.close()

	waitErr := c.Wait()
	// A stopped command reports how it exited; only a timeout or a failed main
	// command replaces that.
	if ctx.Err() != nil && !errors.Is(context.Cause(ctx), errStopped) {
		return -1, fmt.Errorf("timed out or cancelled")
	}
	if waitErr != nil {
		if exitErr, ok := waitErr.(*exec.ExitError); ok {
			return exitErr.ExitCode(), nil
		}
		return -1, waitErr
	}
	return 0, nil
}

func (r *Runner) storeCmdMeta(key string, meta models.CmdMeta) {
	r.cmdMetaMu.Lock()
	r.cmdMeta[key] = meta
	r.cmdMetaMu.Unlock()
}

// recordRun forwards one completed run to the sink, if any is installed.
// A stopped run is recorded as stopped rather than failed: a SIGTERMed dev
// server is not an error.
func (r *Runner) recordRun(meta models.CmdMeta, cmdID, runID string, start time.Time, res models.CommandResult, stopped bool) {
	sink := r.runSink.Load()
	if sink == nil || *sink == nil {
		return
	}
	(*sink).RecordRun(models.RunRecord{
		T:        start.Unix(),
		DurMS:    time.Since(start).Milliseconds(),
		CmdID:    cmdID,
		Label:    meta.Label,
		Project:  meta.ProjectID,
		Group:    meta.Group,
		RunID:    runID,
		ExitCode: res.ExitCode,
		OK:       res.ExitCode == 0 && res.Error == "",
		Stopped:  stopped,
		Err:      res.Error,
	})
}
