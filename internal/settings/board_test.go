package settings

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"yv/internal/models"
)

func TestNormalizeBoardCollapsed(t *testing.T) {
	tests := []struct {
		name string
		in   []string
		want []string
	}{
		{"nil: nothing collapsed", nil, nil},
		{"empty: nothing collapsed", []string{}, nil},
		{"unknown sides are dropped", []string{"top", "left", "middle"}, []string{"left"}},
		{"only unknown: nothing collapsed", []string{"nope"}, nil},
		{"duplicates collapse", []string{"right", "right"}, []string{"right"}},
		{"canonical order", []string{"bottom", "left", "right"}, []string{"left", "right", "bottom"}},
		{"case matters: the frontend writes lowercase", []string{"LEFT"}, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := NormalizeBoardCollapsed(tt.in); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("NormalizeBoardCollapsed(%v) = %v, want %v", tt.in, got, tt.want)
			}
		})
	}
}

func TestSaveBoardCollapsed(t *testing.T) {
	tests := []struct {
		name string
		save []string
		want []string
	}{
		{"one side", []string{"right"}, []string{"right"}},
		{"cleaned on the way in", []string{"bottom", "top", "left", "left"}, []string{"left", "bottom"}},
		{"cleared again", nil, nil},
	}
	isolateHome(t)
	s := NewStore()
	stored := models.Settings{MetricsEnabled: true, RetentionDays: 30, Username: "ada"}
	if _, err := s.Save(stored); err != nil {
		t.Fatalf("Save: %v", err)
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := s.SaveBoardCollapsed(tt.save); err != nil {
				t.Fatalf("SaveBoardCollapsed: %v", err)
			}
			// A fresh store reads the file back, not the cached value.
			got := NewStore().Get()
			if !reflect.DeepEqual(got.BoardCollapsed, tt.want) {
				t.Errorf("reloaded BoardCollapsed = %v, want %v", got.BoardCollapsed, tt.want)
			}
			// A layout change must never touch the user's other choices.
			if !got.MetricsEnabled || got.RetentionDays != 30 || got.Username != "ada" {
				t.Errorf("other settings changed: metrics=%v retention=%d username=%q, want true 30 \"ada\"",
					got.MetricsEnabled, got.RetentionDays, got.Username)
			}
		})
	}
}

// Save is the Settings dialog's writer, and the dialog does not know which
// panels are folded: whatever its payload says, the stored value stands.
func TestSaveKeepsBoardCollapsed(t *testing.T) {
	tests := []struct {
		name    string
		payload []string
	}{
		{"payload without the field", nil},
		{"payload with a stale value", []string{"right", "bottom"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			isolateHome(t)
			s := NewStore()
			if err := s.SaveBoardCollapsed([]string{"left"}); err != nil {
				t.Fatalf("SaveBoardCollapsed: %v", err)
			}
			got, err := s.Save(models.Settings{RetentionDays: 60, BoardCollapsed: tt.payload})
			if err != nil {
				t.Fatalf("Save: %v", err)
			}
			if want := []string{"left"}; !reflect.DeepEqual(got.BoardCollapsed, want) {
				t.Errorf("Save returned BoardCollapsed = %v, want %v", got.BoardCollapsed, want)
			}
			reloaded := NewStore().Get()
			if want := []string{"left"}; !reflect.DeepEqual(reloaded.BoardCollapsed, want) {
				t.Errorf("reloaded BoardCollapsed = %v, want %v", reloaded.BoardCollapsed, want)
			}
			if reloaded.RetentionDays != 60 {
				t.Errorf("reloaded RetentionDays = %d, want 60", reloaded.RetentionDays)
			}
		})
	}
}

// Both ways of saving write the stored settings back with fields changed. If
// the stored file cannot be read, that base would be the defaults, so saving
// must fail and leave the file alone rather than reset everything else.
func TestSavingRefusesAnUnreadableFile(t *testing.T) {
	saves := map[string]func(*Store) error{
		"a panel toggle": func(s *Store) error { return s.SaveBoardCollapsed([]string{"left"}) },
		"the settings dialog": func(s *Store) error {
			_, err := s.Save(models.Settings{RetentionDays: 7})
			return err
		},
	}
	tests := []struct {
		name    string
		prepare func(t *testing.T, path string)
		stored  string // the file's body, which a refused save must leave as is
		wantErr bool
	}{
		{
			name:    "missing file is a first run",
			prepare: func(t *testing.T, path string) {},
		},
		{
			name: "invalid JSON",
			prepare: func(t *testing.T, path string) {
				writeRaw(t, path, `{"metricsEnabled": true, "retentionDays": 30,`, 0o600)
			},
			stored:  `{"metricsEnabled": true, "retentionDays": 30,`,
			wantErr: true,
		},
		{
			name: "unreadable file",
			prepare: func(t *testing.T, path string) {
				if os.Geteuid() == 0 {
					t.Skip("root reads a 0000 file anyway")
				}
				writeRaw(t, path, `{"metricsEnabled": true, "retentionDays": 30}`, 0o000)
			},
			stored:  `{"metricsEnabled": true, "retentionDays": 30}`,
			wantErr: true,
		},
	}
	for how, save := range saves {
		for _, tt := range tests {
			t.Run(how+", "+tt.name, func(t *testing.T) {
				isolateHome(t)
				path, err := storePath()
				if err != nil {
					t.Fatalf("storePath: %v", err)
				}
				tt.prepare(t, path)

				err = save(NewStore())
				if (err != nil) != tt.wantErr {
					t.Fatalf("save error = %v, wantErr %v", err, tt.wantErr)
				}
				if !tt.wantErr {
					return
				}
				if !strings.Contains(err.Error(), path+" cannot be read") {
					t.Errorf("error %q does not name the file to fix", err)
				}
				_ = os.Chmod(path, 0o600)
				after, err := os.ReadFile(path)
				if err != nil {
					t.Fatalf("read back: %v", err)
				}
				if string(after) != tt.stored {
					t.Errorf("settings file was rewritten:\n got %s\nwant %s", after, tt.stored)
				}
			})
		}
	}
}

func writeRaw(t *testing.T, path, body string, mode os.FileMode) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(path, []byte(body), mode); err != nil {
		t.Fatalf("write: %v", err)
	}
	t.Cleanup(func() { _ = os.Chmod(path, 0o600) })
}
