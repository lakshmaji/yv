package appendlog

import (
	"os"
	"path/filepath"
	"testing"
)

func TestOpen(t *testing.T) {
	tests := []struct {
		name   string
		before string // "" means no file yet
		want   string
	}{
		{name: "a new file", want: "next\n"},
		{name: "after a whole line", before: "one\n", want: "one\nnext\n"},
		{name: "after a line cut short", before: "one\n{\"tw", want: "one\n{\"tw\nnext\n"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "log.jsonl")
			if tc.before != "" {
				if err := os.WriteFile(path, []byte(tc.before), 0o600); err != nil {
					t.Fatal(err)
				}
			}
			f, err := Open(path, 0o600)
			if err != nil {
				t.Fatalf("Open: %v", err)
			}
			defer f.Close()
			if _, err := f.WriteString("next\n"); err != nil {
				t.Fatalf("write: %v", err)
			}
			got, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			if string(got) != tc.want {
				t.Errorf("file = %q, want %q", got, tc.want)
			}
		})
	}
}
