package config

import (
	"strings"
	"testing"

	"yv/internal/models"
)

func TestCheckImported(t *testing.T) {
	build := models.CommandConfig{ID: "c1", Label: "Build", Command: "make"}
	tests := []struct {
		name string
		in   models.Project
		err  string // "" means accepted
	}{
		{name: "a project with no commands yet", in: models.Project{ID: "p"}},
		{name: "hex colours", in: models.Project{ID: "p", Commands: []models.CommandConfig{build}, LabelBgColor: "#1f6feb", LabelTxColor: "#FFF"}},
		{name: "no project id", in: models.Project{}, err: "it has no id"},
		{name: "no command id", in: models.Project{ID: "p", Commands: []models.CommandConfig{{Label: "Build"}}}, err: `command "Build" has no id`},
		{name: "two commands with one id", in: models.Project{ID: "p", Commands: []models.CommandConfig{build, build}}, err: `duplicate command id "c1"`},
		{name: "a colour that loads an image", in: models.Project{ID: "p", LabelBgColor: "url(https://example.com/x.png)"}, err: "labelBgColor: invalid colour"},
		{name: "a named text colour", in: models.Project{ID: "p", LabelTxColor: "red"}, err: "labelTxColor: invalid colour"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			err := checkImported(tc.in)
			if tc.err == "" {
				if err != nil {
					t.Fatal(err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.err) {
				t.Fatalf("err = %v, want %q", err, tc.err)
			}
		})
	}
}

// A device nearby, or a file, can hand over anything: what would cross-wire
// output or reach the network is refused, by name, and the rest still imports.
func TestImportRefusesWhatWouldHarmTheApp(t *testing.T) {
	isolateHome(t)
	s := NewStore()

	summary, err := s.ImportProjectsFromSlice([]models.Project{
		{ID: "good", Name: "Good"},
		{ID: "twice", Name: "Twice", Commands: []models.CommandConfig{{ID: "up"}, {ID: "up"}}},
		{ID: "paint", Name: "Paint", LabelBgColor: "url(//example.com)"},
	})
	if err != nil {
		t.Fatal(err)
	}
	want := `Imported 1 project(s), refused "Twice" (duplicate command id "up"), "Paint" (labelBgColor: invalid colour "url(//example.com)")`
	if summary != want {
		t.Errorf("summary = %s\nwant %s", summary, want)
	}

	stored, err := s.LoadProjects()
	if err != nil {
		t.Fatal(err)
	}
	var ids []string
	for _, p := range stored {
		ids = append(ids, p.ID)
	}
	if strings.Join(ids, ",") != "good" {
		t.Errorf("stored projects = %v, want only good", ids)
	}
}
