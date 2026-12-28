package config

import (
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"yv/internal/models"
)

func TestResolvePath(t *testing.T) {
	t.Setenv("HOME", "/home/dev")
	tests := []struct {
		name, path, want string
	}{
		{name: "none stays none", path: "", want: ""},
		{name: "an absolute one is kept", path: "/opt/fixtures", want: "/opt/fixtures"},
		{name: "but shows where it really is", path: "/repo/../etc/", want: "/etc"},
		{name: "a relative one is from the file's folder", path: "deploy/local", want: "/repo/deploy/local"},
		{name: "so is a dot", path: ".", want: "/repo"},
		{name: "and a sibling", path: "../shared", want: "/shared"},
		{name: "~ is home", path: "~/code/app", want: "/home/dev/code/app"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := resolvePath(tc.path, "/repo"); got != tc.want {
				t.Errorf("resolvePath(%q) = %q, want %q", tc.path, got, tc.want)
			}
		})
	}
}

// A project exported into its repository must work on another machine, where
// the repository is somewhere else.
func TestAnExportedConfigWorksWhereverItIsCloned(t *testing.T) {
	isolateHome(t)
	mine := models.Project{
		ID: "shop", Name: "Shop", WorkingDir: "/Users/me/code/shop",
		GroupPaths: map[string]string{"web": "/Users/me/code/shop/web"},
		Commands: []models.CommandConfig{
			{ID: "up", Command: "make up", Group: "web", WorkingDir: "/Users/me/code/shop"},
			{ID: "lint", Command: "make lint", WorkingDir: "/opt/tools"},
		},
	}
	data, err := marshalForFile(mine, "/Users/me/code/shop/yv.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(data), "/Users/me") {
		t.Errorf("the file names this machine's folders:\n%s", data)
	}

	root := writeTree(t, map[string]string{"shop/yv.yaml": string(data)})
	clone := filepath.Join(root, "shop")
	got, err := readProjectFile(filepath.Join(clone, "yv.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	if got.WorkingDir != clone || got.GroupPaths["web"] != filepath.Join(clone, "web") {
		t.Errorf("working dir %q, web %q; want them inside the clone %q", got.WorkingDir, got.GroupPaths["web"], clone)
	}
	dirs := []string{got.Commands[0].WorkingDir, got.Commands[1].WorkingDir}
	if want := []string{clone, "/opt/tools"}; !reflect.DeepEqual(dirs, want) {
		t.Errorf("command dirs = %v, want %v", dirs, want)
	}
	// The export leaves the stored project alone.
	if mine.GroupPaths["web"] != "/Users/me/code/shop/web" || mine.Commands[0].WorkingDir != "/Users/me/code/shop" {
		t.Errorf("the project being exported changed: %+v", mine)
	}
}

// A hook typed under a blank line, or pasted indented, must not spoil the file
// for everyone who clones it.
func TestAnExportedHookThatStartsBlankOrIndentedReadsBack(t *testing.T) {
	isolateHome(t)
	mine := models.Project{
		ID: "shop", Name: "Shop",
		Commands: []models.CommandConfig{{
			ID: "up", Command: "make up",
			PreCommands:  []string{"\nnvm use", "    export A=1\n    export B=2"},
			PostCommands: []models.PostCommand{{Command: "\techo up\necho ready"}},
		}},
	}
	data, err := marshalForFile(mine, "/repo/yv.yaml")
	if err != nil {
		t.Fatal(err)
	}

	root := writeTree(t, map[string]string{"shop/yv.yaml": string(data)})
	got, err := readProjectFile(filepath.Join(root, "shop", "yv.yaml"))
	if err != nil {
		t.Fatalf("reading back %q: %v", data, err)
	}
	if !reflect.DeepEqual(got.Commands[0].PreCommands, mine.Commands[0].PreCommands) {
		t.Errorf("preCommands = %q, want %q", got.Commands[0].PreCommands, mine.Commands[0].PreCommands)
	}
	if !reflect.DeepEqual(got.Commands[0].PostCommands, mine.Commands[0].PostCommands) {
		t.Errorf("postCommands = %+v, want %+v", got.Commands[0].PostCommands, mine.Commands[0].PostCommands)
	}
}

func TestExportKeepsPathsElsewhere(t *testing.T) {
	p := models.Project{ID: "shop", WorkingDir: "/Users/me/code/shop"}
	tests := []struct {
		name, file string
	}{
		{name: "a file outside the project", file: "/Users/me/Desktop/yv.yaml"},
		{name: "a file of another name", file: "/Users/me/code/shop/backup.yaml"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			data, err := marshalForFile(p, tc.file)
			if err != nil {
				t.Fatal(err)
			}
			if !strings.Contains(string(data), "workingDir: /Users/me/code/shop") {
				t.Errorf("got:\n%s", data)
			}
		})
	}
}

func TestTheExportDialogStartsInTheProjectFolder(t *testing.T) {
	dir := t.TempDir()
	tests := []struct {
		name, workingDir, want string
	}{
		{name: "the project's folder", workingDir: dir, want: dir},
		{name: "none when it is gone", workingDir: filepath.Join(dir, "gone"), want: ""},
		{name: "none without one", workingDir: "", want: ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			options := exportDialog(models.Project{WorkingDir: tc.workingDir})
			if options.DefaultDirectory != tc.want {
				t.Errorf("DefaultDirectory = %q, want %q", options.DefaultDirectory, tc.want)
			}
		})
	}
}

// Picking a yv.yaml by hand gives what scanning it would.
func TestAPickedConfigMeansItsOwnFolder(t *testing.T) {
	p := models.Project{ID: "p", GroupPaths: map[string]string{"web": "web"}}
	fromFile(&p, "/repo/yv.yml")
	if p.WorkingDir != "/repo" || p.GroupPaths["web"] != "/repo/web" {
		t.Errorf("working dir %q, web %q", p.WorkingDir, p.GroupPaths["web"])
	}
}
