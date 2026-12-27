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
		{name: "Arabic and Hebrew marks", in: models.Project{ID: "p", Commands: []models.CommandConfig{{ID: "c1", Command: "echo \u200fשלום"}}}},
		{name: "a command that reads backwards", in: models.Project{ID: "p", Commands: []models.CommandConfig{{ID: "c1", Command: "echo ok \u202e rm -rf ~"}}}, err: `command "c1" holds a direction override`},
		{name: "a pre-command that reads backwards", in: models.Project{ID: "p", Commands: []models.CommandConfig{{ID: "c1", Command: "make", PreCommands: []string{"\u2066x\u2069"}}}}, err: `command "c1" holds a direction override`},
		{name: "a post-command that reads backwards", in: models.Project{ID: "p", Commands: []models.CommandConfig{{ID: "c1", Command: "make", PostCommands: []models.PostCommand{{Command: "\u202dx"}}}}}, err: `command "c1" holds a direction override`},
		{name: "a folder that reads backwards", in: models.Project{ID: "p", GroupPaths: map[string]string{"web": "/tmp/\u202ebew"}}, err: "a folder holds a direction override"},
		{name: "two shortcuts", in: models.Project{ID: "p", Shortcuts: []models.Shortcut{{ID: "s1"}, {ID: "s2"}}}},
		{name: "no shortcut id", in: models.Project{ID: "p", Shortcuts: []models.Shortcut{{Name: "Verify"}}}, err: `shortcut "Verify" has no id`},
		{name: "two shortcuts with one id", in: models.Project{ID: "p", Shortcuts: []models.Shortcut{{ID: "s1"}, {ID: "s1"}}}, err: `duplicate shortcut id "s1"`},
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

// Import Project never replaces, so a pulled update to a project already there
// needs the scan, which only finds files named yv.yaml.
func TestSkippedImport(t *testing.T) {
	tests := []struct {
		name, path, want string
	}{
		{name: "a yv.yaml says where to update it", path: "/code/shop/yv.yaml", want: `Skipped: project "Shop" already exists. Use Scan folder to update it.`},
		{name: "so does a yv.yml", path: "/code/shop/yv.yml", want: `Skipped: project "Shop" already exists. Use Scan folder to update it.`},
		{name: "another file is one the scan never sees", path: "/tmp/shop.json", want: `Skipped: project "Shop" already exists`},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := skippedImport("Shop", tc.path); got != tc.want {
				t.Errorf("skippedImport(%q) = %q, want %q", tc.path, got, tc.want)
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
