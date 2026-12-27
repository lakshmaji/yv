package runner

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"yv/internal/models"
)

func TestShellScript(t *testing.T) {
	// What follows each pre-command: its status, its background jobs, then stop.
	then := func(step string) string {
		return "__yv=$?; wait; [ $__yv -eq 0 ] || { echo \"[PRE] " + step + ": failed (exit $__yv)\"; exit $__yv; }\n"
	}
	tests := []struct {
		name    string
		shell   string // "" is /bin/zsh
		pre     []string
		command string
		want    string
	}{
		{name: "a command alone", command: "make build", want: "set -e\nmake build\n"},
		{name: "fish takes no set -e", shell: "/opt/homebrew/bin/fish", command: "make build", want: "make build\n"},
		{
			name:  "fish with pre-commands",
			shell: "fish",
			pre:   []string{"up &"},
			want:  "printf '%s\\n' '[PRE] 1/1: up &'\nup &\nwait\n",
		},
		{
			name:    "pre-commands first, each announced and waited for",
			pre:     []string{"export A=1", "up &"},
			command: "serve",
			want: "set -e\n" +
				"printf '%s\\n' '[PRE] 1/2: export A=1'\nexport A=1\n" + then("1/2") +
				"printf '%s\\n' '[PRE] 2/2: up &'\nup &\n" + then("2/2") +
				"serve\n",
		},
		{
			name: "pre-commands on their own",
			pre:  []string{"echo 'hi'"},
			want: "set -e\nprintf '%s\\n' '[PRE] 1/1: echo '\\''hi'\\'''\necho 'hi'\n" + then("1/1"),
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			shell := tc.shell
			if shell == "" {
				shell = "/bin/zsh"
			}
			if got := shellScript(shell, tc.pre, tc.command); got != tc.want {
				t.Errorf("shellScript(%q, %q, %q) = %q, want %q", shell, tc.pre, tc.command, got, tc.want)
			}
		})
	}
}

// zsh's echo, and sh's, read \n and \c in what they are given: the line that
// announces a pre-command has to show it as it was typed.
func TestAPreCommandIsAnnouncedAsTyped(t *testing.T) {
	pre := []string{`: 'a\nb\c\\'`}
	for _, shell := range []string{"zsh", "bash", "sh"} {
		t.Run(shell, func(t *testing.T) {
			path, err := exec.LookPath(shell)
			if err != nil {
				t.Skip(shell + " is not installed")
			}
			out, err := exec.Command(path, "-c", shellScript(path, pre, "")).Output()
			if err != nil {
				t.Fatal(err)
			}
			if want := "[PRE] 1/1: : 'a\\nb\\c\\\\'\n"; string(out) != want {
				t.Errorf("announced as %q, want %q", out, want)
			}
		})
	}
}

func TestAFailedLineEndsTheRun(t *testing.T) {
	posts := []models.PostCommand{{Command: "true"}}
	tests := []struct {
		name     string
		pre      []string
		command  string
		posts    []models.PostCommand
		wantOK   bool
		wantNext bool // whether what follows the first step ran
	}{
		{name: "without post-commands", command: "false\ntouch next"},
		{name: "with post-commands", command: "false\ntouch next", posts: posts},
		{name: "a failed cd with post-commands", command: "cd missing\ntouch next", posts: posts},
		{name: "every line succeeding", command: "true\ntouch next", posts: posts, wantOK: true, wantNext: true},
		// set -e lets a failure inside a && list pass.
		{name: "a failed && list in a pre-command", pre: []string{"false && true"}, command: "touch next"},
		{name: "the same with post-commands", pre: []string{"false && true"}, command: "touch next", posts: posts},
		{name: "a step that may be skipped", pre: []string{"if false; then true; fi"}, command: "touch next", wantOK: true, wantNext: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			r := NewRunner()
			sink := &fakeSink{}
			r.SetRunSink(sink)

			r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", PreCommands: tc.pre, Command: tc.command, PostCommands: tc.posts}, dir, "run", nil, "p")
			r.wg.Wait()

			records := sink.all()
			if len(records) != 1 {
				t.Fatalf("got %d records, want 1: %+v", len(records), records)
			}
			if got := records[0].OK; got != tc.wantOK {
				t.Errorf("%q: ok = %v (exit %d), want %v", tc.command, got, records[0].ExitCode, tc.wantOK)
			}
			_, err := os.Stat(filepath.Join(dir, "next"))
			if got := err == nil; got != tc.wantNext {
				t.Errorf("%q: the next line ran = %v, want %v", tc.command, got, tc.wantNext)
			}
		})
	}
}

func TestAFailedLineEndsAPostCommand(t *testing.T) {
	tests := []struct {
		name     string
		command  string
		wantCode int
		wantNext bool // whether what follows the first step ran
	}{
		{name: "a failed line", command: "false\ntouch next", wantCode: 1},
		{name: "a failed step on one line", command: "false; touch next", wantCode: 1},
		{name: "every line succeeding", command: "true\ntouch next", wantNext: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			posts := []models.PostCommand{{Command: tc.command}}

			got := NewRunner().runPostCommands(context.Background(), "c", posts, dir, []string{"PATH=/usr/bin:/bin"}, func(string) {})

			if got.ExitCode != tc.wantCode {
				t.Errorf("%q: exit = %d, want %d", tc.command, got.ExitCode, tc.wantCode)
			}
			_, err := os.Stat(filepath.Join(dir, "next"))
			if ran := err == nil; ran != tc.wantNext {
				t.Errorf("%q: what follows ran = %v, want %v", tc.command, ran, tc.wantNext)
			}
		})
	}
}
