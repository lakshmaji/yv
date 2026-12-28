package runner

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// fakeShell writes a login shell for pathFromShell to ask: a script given the
// shell flags and then the command string as "$4".
func fakeShell(t *testing.T, script string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "shell")
	if err := os.WriteFile(path, []byte("#!/bin/sh\n"+script+"\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestPathFromShell(t *testing.T) {
	t.Setenv("PATH", "/usr/bin:/bin")
	tests := []struct {
		name   string
		script string
		want   string
	}{
		{name: "the plain case", script: `eval "$4"`, want: "/usr/bin:/bin"},
		{name: "startup files that print", script: `echo "Welcome back"; eval "$4"; echo "bye"`, want: "/usr/bin:/bin"},
		{
			// fish keeps PATH as a list, and expands $PATH space-separated.
			name:   "a shell whose $PATH is a list",
			script: `case "$4" in *'$PATH'*) echo "/usr/bin /bin" ;; *) eval "$4" ;; esac`,
			want:   "/usr/bin:/bin",
		},
		{name: "a startup file leaving a process behind", script: `sleep 30 & eval "$4"`, want: "/usr/bin:/bin"},
		{name: "a shell that never finishes", script: `exec sleep 30`, want: ""},
		{name: "a shell that fails", script: `exit 1`, want: ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			start := time.Now()
			got := pathFromShell(ctx, fakeShell(t, tc.script))
			if got != tc.want {
				t.Errorf("pathFromShell() = %q, want %q", got, tc.want)
			}
			if took := time.Since(start); took > 5*time.Second {
				t.Errorf("took %v: it must not wait on what the shell leaves running", took)
			}
		})
	}
}
