package runner

import "testing"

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
