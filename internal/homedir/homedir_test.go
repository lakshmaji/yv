package homedir

import "testing"

func TestExpand(t *testing.T) {
	t.Setenv("HOME", "/home/dev")
	tests := []struct {
		name, path, want string
	}{
		{name: "~ is home", path: "~", want: "/home/dev"},
		{name: "and a folder in it", path: "~/code/app", want: "/home/dev/code/app"},
		{name: "another user's is left alone", path: "~sam/code", want: "~sam/code"},
		{name: "so is a ~ further in", path: "/tmp/~/x", want: "/tmp/~/x"},
		{name: "and no path", path: "", want: ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := Expand(tc.path); got != tc.want {
				t.Errorf("Expand(%q) = %q, want %q", tc.path, got, tc.want)
			}
		})
	}
}
