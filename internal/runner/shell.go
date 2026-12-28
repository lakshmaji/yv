package runner

import (
	"context"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	"yv/internal/env"
	"yv/internal/models"
)

// loginPath holds the user's full login-shell PATH, asked for once (see
// pathFromShell). It gives every tool the user has — Homebrew, Android SDK,
// rbenv, nvm, etc. — without hard-coding individual tool directories.
var (
	loginPathOnce  sync.Once
	loginPathValue string
)

// shellFallbacks are tried in order when $SHELL is unset, which happens for an
// app launched from a desktop entry rather than a terminal.
//
// zsh first preserves the macOS behaviour this was written for — it is the
// default shell there and the one whose login files hold the user's PATH. bash
// and sh follow for Linux, where zsh usually is not installed at all: without
// them, a GUI launch with no $SHELL would fail every single command with
// "executable file not found".
var shellFallbacks = []string{"zsh", "bash", "sh"}

// defaultShell resolves the shell to run commands with. $SHELL is honoured as-is
// when set — it is the user's own choice and may be a path we would not guess.
func defaultShell() string {
	if sh := os.Getenv("SHELL"); sh != "" {
		return sh
	}
	for _, name := range shellFallbacks {
		if path, err := exec.LookPath(name); err == nil {
			return path
		}
	}
	// Nothing found. /bin/sh is required by POSIX, so it is the least-worst
	// guess and gives a clearer failure than an empty string.
	return "/bin/sh"
}

func resolveLoginPath() string {
	loginPathOnce.Do(func() {
		ctx, cancel := context.WithTimeout(context.Background(), loginPathTimeout)
		defer cancel()
		loginPathValue = pathFromShell(ctx, defaultShell())
		if loginPathValue == "" {
			loginPathValue = os.Getenv("PATH")
		}
	})
	return loginPathValue
}

// loginPathTimeout bounds asking the shell: every command waits on the answer.
const loginPathTimeout = 10 * time.Second

// pathMarker separates the PATH from whatever the shell's startup files print.
const pathMarker = "__yv_path__"

// pathFromShell asks an interactive login shell for its PATH, or returns "" if
// it does not say. printenv gives the colon-separated form even where the shell
// keeps $PATH as a list, as fish does.
func pathFromShell(ctx context.Context, shell string) string {
	cmd := exec.CommandContext(ctx, shell, "-l", "-i", "-c", "echo "+pathMarker+"; printenv PATH")
	// Something a startup file leaves running holds stdout open; do not wait
	// for it once the shell has finished.
	cmd.WaitDelay = time.Second
	// stderr goes to /dev/null so the brew CWD warning is never visible.
	out, _ := cmd.Output()
	_, after, found := strings.Cut(string(out), pathMarker+"\n")
	if !found {
		return ""
	}
	path, _, _ := strings.Cut(after, "\n")
	return strings.TrimSpace(path)
}

// buildEnv layers the active environment's variables on top of the process
// environment, with PATH replaced by the full login-shell PATH first so every
// user tool (adb, emulator, gradlew, brew, rbenv, nvm…) stays reachable whether
// the app was launched from a terminal or a DMG. TERM and the pagers describe
// the output pane, which draws plain lines and cannot page: without them
// git log waits at less's "Press RETURN" for ever, and tput fails. Because the
// active environment is merged last, its variables win over all of these.
func buildEnv(vars []models.EnvVar) []string {
	base := env.Merge(os.Environ(), []models.EnvVar{
		{Key: "PATH", Value: resolveLoginPath()},
		{Key: "TERM", Value: "dumb"},
		{Key: "PAGER", Value: "cat"},
		{Key: "GIT_PAGER", Value: "cat"},
	})
	return env.Merge(base, vars)
}
