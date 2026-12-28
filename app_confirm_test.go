package main

import "testing"

// Windows and Linux answer "Yes", which was not the button title waited for,
// so the app could not be quit while commands ran.
func TestConfirmed(t *testing.T) {
	tests := []struct {
		name   string
		answer string
		want   bool
	}{
		{name: "the action's button, on macOS", answer: "Quit", want: true},
		{name: "yes, on Windows and Linux", answer: "Yes", want: true},
		{name: "cancel", answer: "Cancel"},
		{name: "no", answer: "No"},
		{name: "closed without choosing", answer: ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := confirmed(tc.answer, "Quit"); got != tc.want {
				t.Errorf("confirmed(%q) = %v, want %v", tc.answer, got, tc.want)
			}
		})
	}
}

// The safe answer is the default everywhere.
func TestConfirmDefaultsToNotActing(t *testing.T) {
	tests := []struct{ goos, want string }{
		{goos: "darwin", want: "Cancel"},
		{goos: "windows", want: "No"},
		{goos: "linux", want: "No"},
	}
	for _, tc := range tests {
		t.Run(tc.goos, func(t *testing.T) {
			if got := confirmOptions(tc.goos, "Quit?", "Quit?", "Quit").DefaultButton; got != tc.want {
				t.Errorf("default button = %q, want %q", got, tc.want)
			}
		})
	}
}
