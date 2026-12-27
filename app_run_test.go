package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"yv/internal/models"
)

// Running a command that is still running, as a shortcut or Spotlight can, must
// not start it until the old run has let go of what it holds.
func TestRunningAgainStopsTheOldRunFirst(t *testing.T) {
	isolateAppHome(t)
	a := NewApp("test")
	t.Cleanup(a.StopAllCommands)
	dir := t.TempDir()
	exists := func(name string) bool {
		_, err := os.Stat(filepath.Join(dir, name))
		return err == nil
	}
	wait := func(name string, cond func() bool) {
		t.Helper()
		for deadline := time.Now().Add(20 * time.Second); !cond(); time.Sleep(10 * time.Millisecond) {
			if time.Now().After(deadline) {
				t.Fatal("never happened: " + name)
			}
		}
	}

	server := "trap 'sleep 0.3; touch released; exit' TERM; touch up; sleep 30 & wait"
	a.ExecuteCommand(models.CommandConfig{ID: "serve", Command: server}, dir, "run1", "")
	wait("the server starts", func() bool { return exists("up") })

	a.ExecuteCommand(models.CommandConfig{ID: "serve", Command: "if [ -f released ]; then touch after; else touch during; fi"}, dir, "run2", "")
	wait("the second run", func() bool { return exists("after") || exists("during") })
	if exists("during") {
		t.Error("the second run started while the first still held on")
	}
	wait("nothing left running", func() bool { return len(a.GetRunningCommands()) == 0 })
}

// Run asks for a folder only when the one typed is not there, and ~ is there.
func TestAFolderTypedWithATildeExists(t *testing.T) {
	isolateAppHome(t)
	home := os.Getenv("HOME")
	if err := os.Mkdir(filepath.Join(home, "app"), 0o755); err != nil {
		t.Fatal(err)
	}
	a := NewApp("test")
	for path, want := range map[string]bool{"~/app": true, "~": true, "~/gone": false} {
		if got := a.CheckPath(path); got != want {
			t.Errorf("CheckPath(%q) = %v, want %v", path, got, want)
		}
	}
}
