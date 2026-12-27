package runner

import (
	"os"
	"path/filepath"
	"testing"

	"yv/internal/models"
)

func TestShellScript(t *testing.T) {
	tests := []struct {
		name    string
		pre     []string
		command string
		want    string
	}{
		{name: "a command alone", command: "make build", want: "set -e\nmake build\n"},
		{
			name:    "pre-commands first, each announced and waited for",
			pre:     []string{"export A=1", "up &"},
			command: "serve",
			want: "set -e\n" +
				"echo '[PRE] 1/2: export A=1'\nexport A=1\nwait\n" +
				"echo '[PRE] 2/2: up &'\nup &\nwait\n" +
				"serve\n",
		},
		{
			name: "pre-commands on their own",
			pre:  []string{"echo 'hi'"},
			want: "set -e\necho '[PRE] 1/1: echo '\\''hi'\\'''\necho 'hi'\nwait\n",
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := shellScript(tc.pre, tc.command); got != tc.want {
				t.Errorf("shellScript(%q, %q) = %q, want %q", tc.pre, tc.command, got, tc.want)
			}
		})
	}
}

func TestAFailedLineEndsTheRun(t *testing.T) {
	posts := []models.PostCommand{{Command: "true"}}
	tests := []struct {
		name     string
		command  string
		posts    []models.PostCommand
		wantOK   bool
		wantNext bool // whether the line after the first one ran
	}{
		{name: "without post-commands", command: "false\ntouch next"},
		{name: "with post-commands", command: "false\ntouch next", posts: posts},
		{name: "a failed cd with post-commands", command: "cd missing\ntouch next", posts: posts},
		{name: "every line succeeding", command: "true\ntouch next", posts: posts, wantOK: true, wantNext: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			r := NewRunner()
			sink := &fakeSink{}
			r.SetRunSink(sink)

			r.ExecuteCommand(noWails, models.CommandConfig{ID: "c", Command: tc.command, PostCommands: tc.posts}, dir, "run", nil, "p")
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
