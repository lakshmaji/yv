package runner

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"yv/internal/models"
)

var testEnv = []models.EnvVar{{Key: "PATH", Value: "/usr/bin:/bin"}}

// The new run must not start while the old one is still shutting down, or it
// would find the old one's port still taken.
func TestRunningAgainWaitsForTheOldRunToExit(t *testing.T) {
	r, dir := newTestRunner(t)
	sink := &fakeSink{}
	r.SetRunSink(sink)

	// On SIGTERM the old command takes a moment to clean up.
	old := "trap 'sleep 0.3; touch gone; exit' TERM; touch up; sleep 30 & wait"
	r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: old}, dir, "run1", testEnv, "p")
	waitForFile(t, filepath.Join(dir, "up"))
	r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: "test -f gone"}, dir, "run2", testEnv, "p")
	waitForRuns(t, r)

	records := sink.all()
	if len(records) != 2 {
		t.Fatalf("got %d records, want 2: %+v", len(records), records)
	}
	if first := records[0]; first.RunID != "run1" || !first.Stopped {
		t.Errorf("first record = %s stopped=%v, want run1 stopped", first.RunID, first.Stopped)
	}
	if second := records[1]; second.RunID != "run2" || second.ExitCode != 0 || second.Stopped {
		t.Errorf("second record = %+v, want run2 to start after the old one had cleaned up", second)
	}
	if got := r.StopCommand(Key("p", "c")); got != "not running" {
		t.Errorf("StopCommand(c) after both ended = %q, want %q", got, "not running")
	}
}

func TestACommandThatIgnoresSIGTERMIsKilled(t *testing.T) {
	tests := []struct {
		name string
		stop func(r *Runner, dir string)
	}{
		{name: "by Stop", stop: func(r *Runner, _ string) { r.StopCommand(Key("p", "c")) }},
		{name: "by running it again", stop: func(r *Runner, dir string) {
			r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: "true"}, dir, "run2", testEnv, "p")
		}},
		{name: "by StopAll", stop: func(r *Runner, _ string) { r.StopAll() }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, dir := newTestRunner(t)
			sink := &fakeSink{}
			r.SetRunSink(sink)
			r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: "trap '' TERM; touch up; sleep 30"}, dir, "run1", testEnv, "p")
			waitForFile(t, filepath.Join(dir, "up"))

			tc.stop(r, dir)
			waitForRuns(t, r)

			records := sink.all()
			if len(records) == 0 || records[0].RunID != "run1" || !records[0].Stopped {
				t.Errorf("records = %+v, want run1 first, stopped", records)
			}
		})
	}
}

func TestStoppingARunThatIsWaitingNeverStartsIt(t *testing.T) {
	r, dir := newTestRunner(t)
	sink := &fakeSink{}
	r.SetRunSink(sink)
	r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: "trap '' TERM; touch up; sleep 30"}, dir, "run1", testEnv, "p")
	waitForFile(t, filepath.Join(dir, "up"))

	r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: "touch second"}, dir, "run2", testEnv, "p")
	if got := r.StopCommand(Key("p", "c")); got != "stopping" {
		t.Errorf("StopCommand(c) = %q, want %q", got, "stopping")
	}
	waitForRuns(t, r)

	if _, err := os.Stat(filepath.Join(dir, "second")); err == nil {
		t.Error("the stopped run still started")
	}
	if records := sink.all(); len(records) != 1 {
		t.Errorf("records = %+v, want only the run that started", records)
	}
}

// Two repos that both declare `up` are two commands: starting or stopping one
// used to stop the other.
func TestTheSameCommandIDInTwoProjectsIsTwoRuns(t *testing.T) {
	r, dir := newTestRunner(t)
	sink := &fakeSink{}
	r.SetRunSink(sink)
	for _, project := range []string{"shop", "docs"} {
		cmd := models.CommandConfig{ID: "up", Command: "touch " + project + "; sleep 30"}
		r.ExecuteCommand(noWails, cmd, dir, "run-"+project, testEnv, project)
		waitForFile(t, filepath.Join(dir, project))
	}

	running := r.GetRunningCommands()
	slices.Sort(running)
	if want := []string{"docs\x1fup", "shop\x1fup"}; !slices.Equal(running, want) {
		t.Fatalf("running = %q, want %q", running, want)
	}
	// Neither has a label, so each goes by its command id.
	for _, entry := range r.GetProcessSnapshot() {
		if entry.CmdID != "up" || entry.Label != "up" || entry.Key != entry.ProjectID+"\x1fup" {
			t.Errorf("entry = %+v, want command up keyed by its project", entry)
		}
	}
	if got := r.StopCommand("docs\x1fup"); got != "stopping" {
		t.Errorf("StopCommand(docs) = %q, want %q", got, "stopping")
	}
	waitUntil(t, func() bool { return len(sink.all()) == 1 })
	if first := sink.all()[0]; first.RunID != "run-docs" || first.CmdID != "up" {
		t.Errorf("first record = %+v, want the docs run, recorded as command up", first)
	}
	if got, want := r.GetRunningCommands(), []string{"shop\x1fup"}; !slices.Equal(got, want) {
		t.Errorf("running after stopping docs = %q, want %q", got, want)
	}
}

// A folder typed as ~/… is in the home folder, as a shell would read it.
func TestACommandRunsInAFolderTypedWithATilde(t *testing.T) {
	tests := []struct {
		name            string
		cmdDir, project string
	}{
		{name: "the command's own", cmdDir: "~/app", project: "/nowhere"},
		{name: "the project's", project: "~/app"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, home := newTestRunner(t)
			t.Setenv("HOME", home)
			if err := os.Mkdir(filepath.Join(home, "app"), 0o755); err != nil {
				t.Fatal(err)
			}
			cmd := models.CommandConfig{ID: "up", Command: "touch ran", WorkingDir: tc.cmdDir}
			r.ExecuteCommand(noWails, cmd, tc.project, "run", testEnv, "p")
			waitForRuns(t, r)
			if _, err := os.Stat(filepath.Join(home, "app", "ran")); err != nil {
				t.Error(err)
			}
		})
	}
}

// A pager would wait for a keypress nobody can give it.
func TestAPagingCommandFinishes(t *testing.T) {
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("no git")
	}
	t.Setenv("HOME", t.TempDir())
	t.Setenv("PAGER", "less")
	dir := t.TempDir()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	var out []string
	code, err := NewRunner().runShellCommand(ctx, "log",
		"git init -q && git -c user.name=t -c user.email=t@t commit -q --allow-empty -m first && git log",
		dir, buildEnv(nil), func(s string) { out = append(out, s) })
	if err != nil || code != 0 || !strings.Contains(strings.Join(out, "\n"), "first") {
		t.Errorf("git log = %d, %v, output %q", code, err, out)
	}
}

func TestAPostCommandPastItsTimeoutIsKilled(t *testing.T) {
	r, dir := newTestRunner(t)
	r.ExecuteCommand(noWails, models.CommandConfig{
		ID: "c", Command: "true",
		PostCommands: []models.PostCommand{{Command: "trap '' TERM; sleep 30", Timeout: 1}},
	}, dir, "run1", testEnv, "p")
	waitForRuns(t, r)
}

func TestStoppingACommandStopsItsPostCommands(t *testing.T) {
	tests := []struct {
		name string
		then func(t *testing.T, r *Runner, dir string)
	}{
		{name: "by Stop, after the command has exited", then: func(t *testing.T, r *Runner, _ string) {
			if got := r.StopCommand(Key("p", "c")); got != "stopping" {
				t.Errorf("StopCommand(c) = %q, want %q", got, "stopping")
			}
		}},
		{name: "by running it again", then: func(t *testing.T, r *Runner, dir string) {
			r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: "true"}, dir, "run2", testEnv, "p")
		}},
		{name: "by StopAll", then: func(_ *testing.T, r *Runner, _ string) { r.StopAll() }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, dir := newTestRunner(t)
			// The first post-command outlasts the command; the second must never start.
			r.ExecuteCommand(noWails, models.CommandConfig{
				ID: "c", Command: "true",
				PostCommands: []models.PostCommand{{Command: "touch posting; sleep 30"}, {Command: "touch ran"}},
			}, dir, "run1", testEnv, "p")
			waitForFile(t, filepath.Join(dir, "posting"))
			waitForRunning(t, r, nil) // the command itself has exited

			tc.then(t, r, dir)

			waitForRuns(t, r)
			if _, err := os.Stat(filepath.Join(dir, "ran")); err == nil {
				t.Error("the next post-command still ran")
			}
		})
	}
}

// A config names its commands as it likes, "new:post" included, and that must
// not be taken for a post-command.
func TestOnlyACommandsOwnProcessCountsAsRunning(t *testing.T) {
	tests := []struct {
		name    string
		cmd     models.CommandConfig
		running []string // GetRunningCommands
		sampled []string // the command ids in GetProcessSnapshot
	}{
		{
			name:    "a command whose id ends in :post",
			cmd:     models.CommandConfig{ID: "new:post", Command: "touch up; sleep 30"},
			running: []string{"p\x1fnew:post"},
			sampled: []string{"new:post"},
		},
		{
			name: "a post-command outlasting its command",
			cmd: models.CommandConfig{ID: "c", Command: "true",
				PostCommands: []models.PostCommand{{Command: "touch up; sleep 30"}}},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, dir := newTestRunner(t)
			r.ExecuteCommand(noWails, tc.cmd, dir, "run1", testEnv, "p")
			waitForFile(t, filepath.Join(dir, "up"))

			waitForRunning(t, r, tc.running)
			var sampled []string
			for _, entry := range r.GetProcessSnapshot() {
				sampled = append(sampled, entry.CmdID)
			}
			if !slices.Equal(sampled, tc.sampled) {
				t.Errorf("GetProcessSnapshot() sampled %q, want %q", sampled, tc.sampled)
			}
		})
	}
}

func TestInputReachesACommandNamedLikeAnothersPostCommand(t *testing.T) {
	r, dir := newTestRunner(t)
	r.ExecuteCommand(noWails, models.CommandConfig{ID: "c:post", Command: `touch up; read line; echo "$line" > got`}, dir, "run1", testEnv, "p")
	waitForFile(t, filepath.Join(dir, "up"))
	r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: "true",
		PostCommands: []models.PostCommand{{Command: "touch posting; sleep 30"}}}, dir, "run2", testEnv, "p")
	waitForFile(t, filepath.Join(dir, "posting"))

	if got := r.SendInput(Key("p", "c:post"), "hello\n"); got != "ok" {
		t.Fatalf("SendInput(c:post) = %q, want %q", got, "ok")
	}
	waitUntil(t, func() bool {
		data, err := os.ReadFile(filepath.Join(dir, "got"))
		return err == nil && string(data) == "hello\n"
	})
}

// waitForRunning fails unless GetRunningCommands comes to want.
func waitForRunning(t *testing.T, r *Runner, want []string) {
	t.Helper()
	var got []string
	for deadline := time.Now().Add(10 * time.Second); time.Now().Before(deadline); time.Sleep(10 * time.Millisecond) {
		if got = r.GetRunningCommands(); slices.Equal(got, want) {
			return
		}
	}
	t.Fatalf("GetRunningCommands() = %q, want %q", got, want)
}

// noWails is a nil context: the runner then emits no events.
var noWails context.Context

func waitUntil(t *testing.T, cond func() bool) {
	t.Helper()
	for deadline := time.Now().Add(10 * time.Second); time.Now().Before(deadline); time.Sleep(10 * time.Millisecond) {
		if cond() {
			return
		}
	}
	t.Fatal("condition never met")
}

// newTestRunner kills quickly, and stops whatever a failed test leaves running.
func newTestRunner(t *testing.T) (*Runner, string) {
	t.Helper()
	r := NewRunner()
	r.grace = 500 * time.Millisecond
	t.Cleanup(r.StopAll)
	return r, t.TempDir()
}

func waitForFile(t *testing.T, path string) {
	t.Helper()
	waitUntil(t, func() bool {
		_, err := os.Stat(path)
		return err == nil
	})
}

// waitForRuns fails unless every run ends within ten seconds.
func waitForRuns(t *testing.T, r *Runner) {
	t.Helper()
	ended := make(chan struct{})
	go func() {
		r.wg.Wait()
		close(ended)
	}()
	select {
	case <-ended:
	case <-time.After(10 * time.Second):
		t.Fatal("a run was still going")
	}
}

// Left to exec, a missing folder reads "fork/exec /bin/zsh: no such file".
func TestARunInAFolderThatCannotBeUsedSaysWhy(t *testing.T) {
	r, dir := newTestRunner(t)
	file := filepath.Join(dir, "notes.txt")
	if err := os.WriteFile(file, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	gone := filepath.Join(dir, "gone")
	tests := []struct {
		name, folder, want string
	}{
		{name: "missing", folder: gone, want: "folder " + gone + " does not exist"},
		{name: "a file", folder: file, want: file + " is not a folder"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := r.runShellCommand(context.Background(), "k", "true", tc.folder, buildEnv(testEnv), func(string) {})
			if err == nil || err.Error() != tc.want {
				t.Errorf("err = %v, want %q", err, tc.want)
			}
		})
	}
}

func TestPostCommandsSayWhyTheyStopped(t *testing.T) {
	tests := []struct {
		name  string
		posts []models.PostCommand
		code  int
		says  []string
	}{
		{
			name:  "a timeout is named",
			posts: []models.PostCommand{{Command: "sleep 30", Timeout: 1}, {Command: "echo never"}},
			code:  -1,
			says:  []string{"[POST] 1/2: sleep 30", "[POST] 1/2: timed out after 1s"},
		},
		{
			name:  "a failure stops the rest",
			posts: []models.PostCommand{{Command: "exit 3"}, {Command: "echo never"}},
			code:  3,
			says:  []string{"[POST] 1/2: exit 3"},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, dir := newTestRunner(t)
			var out []string
			got := r.runPostCommands(context.Background(), tc.posts, dir, buildEnv(testEnv), func(s string) { out = append(out, s) })
			if got.ExitCode != tc.code {
				t.Errorf("exit = %d, want %d", got.ExitCode, tc.code)
			}
			if !slices.Equal(out, tc.says) {
				t.Errorf("output = %q, want %q", out, tc.says)
			}
		})
	}
}
