package env

import (
	"os"
	"strings"
	"testing"

	"yv/internal/models"
)

// A file the store cannot read holds secrets it has not seen, so nothing may
// write over it.
func TestAnUnreadableEnvironmentsFileIsNeverWrittenOver(t *testing.T) {
	const damaged = `{"p1": {"environments": [{"id": "e1"`
	pe := models.ProjectEnvs{Environments: []models.Environment{{ID: "e2", Name: "dev"}}}
	tests := []struct {
		name string
		act  func(s *Store) error
	}{
		{"reading", func(s *Store) error { _, err := s.Get("p1"); return err }},
		{"saving another project", func(s *Store) error { return s.Save("p2", pe) }},
		{"deleting a project", func(s *Store) error { return s.Delete("p1") }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			isolateHome(t)
			path, err := storePath()
			if err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, []byte(damaged), 0o600); err != nil {
				t.Fatal(err)
			}
			if err := tc.act(NewStore()); err == nil || !strings.Contains(err.Error(), path) {
				t.Errorf("err = %v, want it to name %s", err, path)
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

// Rewritten in place, a crash part way through leaves a truncated file and
// every secret gone. A second name for the old file shows it is replaced whole.
func TestSaveReplacesTheFileInsteadOfRewritingIt(t *testing.T) {
	isolateHome(t)
	s := NewStore()
	save := func(name string) {
		t.Helper()
		if err := s.Save("p1", models.ProjectEnvs{Environments: []models.Environment{{ID: "e1", Name: name}}}); err != nil {
			t.Fatal(err)
		}
	}
	save("before")
	path, err := storePath()
	if err != nil {
		t.Fatal(err)
	}
	old := path + ".old"
	if err := os.Link(path, old); err != nil {
		t.Skipf("no hard links here: %v", err)
	}
	save("after")
	got, err := os.ReadFile(old)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(got), "before") {
		t.Errorf("the old file was rewritten: %s", got)
	}
}
