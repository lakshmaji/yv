package config

import (
	"os"
	"strings"
	"testing"

	"yv/internal/models"
)

// A projects file the app cannot read holds projects it has not seen, so every
// way of writing must leave it alone.
func TestAnUnreadableProjectsFileIsNeverWrittenOver(t *testing.T) {
	const damaged = `[{"id": "mine", "name": "Mine",` // cut short mid-edit
	failed := func(res string) string {
		if strings.HasPrefix(res, "error:") {
			return res
		}
		return ""
	}
	tests := []struct {
		name string
		act  func(t *testing.T, s *Store) (reason string)
	}{
		{"loading", func(t *testing.T, s *Store) string {
			_, err := s.LoadProjects()
			return errString(err)
		}},
		{"saving from the app", func(t *testing.T, s *Store) string {
			return failed(s.SaveProjects([]models.Project{proj("new", 1)}))
		}},
		{"editing project settings", func(t *testing.T, s *Store) string {
			return failed(s.UpdateProject("mine", "Renamed", "/tmp", "", ""))
		}},
		{"a share from another device", func(t *testing.T, s *Store) string {
			_, err := s.ImportProjectsFromSlice([]models.Project{proj("theirs", 1)})
			return errString(err)
		}},
		{"importing a scanned config", func(t *testing.T, s *Store) string {
			path := writeTree(t, map[string]string{"repo/yv.yaml": "id: repo\nname: Repo\ncommands:\n  - id: b\n    label: B\n    command: make\n"}) + "/repo/yv.yaml"
			_, err := s.ApplyScanned([]string{path})
			return errString(err)
		}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			isolateHome(t)
			path, err := configPath()
			if err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, []byte(damaged), 0o644); err != nil {
				t.Fatal(err)
			}
			if reason := tc.act(t, NewStore()); !strings.Contains(reason, path) {
				t.Errorf("reason = %q, want it to name %s", reason, path)
			}
			got, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			if string(got) != damaged {
				t.Errorf("file = %q, want it untouched", got)
			}
		})
	}
}

func errString(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}
