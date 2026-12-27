package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"yv/internal/config"
)

// A projects file that does not read, say after a hand edit, must survive the
// app: the screen loads nothing, and saving what it shows must not replace it.
func TestADamagedProjectsFileSurvivesTheApp(t *testing.T) {
	isolateAppHome(t)
	dir, err := os.UserConfigDir()
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(dir, "yv", "projects.json")
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	const damaged = `[{"id": "mine",`
	if err := os.WriteFile(path, []byte(damaged), 0o644); err != nil {
		t.Fatal(err)
	}
	a := &App{cfg: config.NewStore()}

	if _, err := a.LoadProjects(); err == nil || !strings.Contains(err.Error(), path) {
		t.Fatalf("LoadProjects err = %v, want it to name %s", err, path)
	}
	if res := a.SaveProjects(nil); !strings.HasPrefix(res, "error:") {
		t.Errorf("SaveProjects = %q, want an error", res)
	}
	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != damaged {
		t.Errorf("file = %q, want it untouched", got)
	}
}
