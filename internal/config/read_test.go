package config

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// A config arrives by git clone: a link must not get round the size limit, and
// one to a device such as /dev/zero would be read until memory ran out.
func TestALinkedConfigIsHeldToTheSameRules(t *testing.T) {
	big := filepath.Join(t.TempDir(), "big.yaml")
	if err := os.WriteFile(big, []byte(cfg("big")+"# "+strings.Repeat("x", maxYAMLSize)), 0o644); err != nil {
		t.Fatal(err)
	}
	tests := []struct {
		name   string
		target string // what yv.yaml links to
		want   string // in why it is refused
	}{
		{name: "a file past the limit", target: big, want: "larger than"},
		{name: "a device", target: os.DevNull, want: "not a regular file"},
		{name: "a folder", target: t.TempDir(), want: "not a regular file"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			isolateHome(t)
			root := t.TempDir()
			link := filepath.Join(root, ConfigFileName)
			if err := os.Symlink(tc.target, link); err != nil {
				t.Fatal(err)
			}
			s := NewStore()

			res := s.ScanForConfigs(context.Background(), root)

			if len(res.Hits) != 1 || !strings.Contains(res.Hits[0].Error, tc.want) {
				t.Fatalf("ScanForConfigs = %+v, want one hit refused as %q", res.Hits, tc.want)
			}
			// Without a hash it could never be answered for, and would be
			// offered on every scan.
			if res.Hits[0].Hash == "" {
				t.Errorf("ScanForConfigs gave %q no hash", link)
			}
			msg, err := s.ApplyScanned([]string{link})
			if err != nil || !strings.Contains(msg, tc.want) {
				t.Errorf("ApplyScanned(%q) = %q, %v, want it refused as %q", link, msg, err, tc.want)
			}
		})
	}
}

// The size is checked before opening, but a size can be wrong.
func TestReadAtMost(t *testing.T) {
	tests := []struct {
		name    string
		in      string
		wantErr bool
	}{
		{name: "nothing", in: ""},
		{name: "exactly the limit", in: "12345"},
		{name: "past the limit", in: "123456", wantErr: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := readAtMost(strings.NewReader(tc.in), 5)

			if tc.wantErr {
				if err == nil {
					t.Fatalf("readAtMost(%q, 5) = %q, want an error", tc.in, got)
				}
				return
			}
			if err != nil || string(got) != tc.in {
				t.Errorf("readAtMost(%q, 5) = %q, %v, want it whole", tc.in, got, err)
			}
		})
	}
}
