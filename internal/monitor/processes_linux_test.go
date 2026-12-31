package monitor

import (
	"context"
	"os/exec"
	"syscall"
	"testing"
	"time"

	"yv/internal/models"
	"yv/internal/runner"
)

// What a command did while nobody was measuring is not its figure afterwards.
func TestCPUAfterAPauseIsWhatHappensNow(t *testing.T) {
	r := runner.NewRunner()
	var noWails context.Context
	r.ExecuteCommand(noWails, models.CommandConfig{ID: "spin", Command: "while :; do :; done"}, t.TempDir(), "run", nil, "p")
	t.Cleanup(r.StopAll)
	var pid int
	for deadline := time.Now().Add(10 * time.Second); pid == 0; time.Sleep(20 * time.Millisecond) {
		if entries := r.GetProcessSnapshot(); len(entries) == 1 {
			pid = entries[0].PID
		} else if time.Now().After(deadline) {
			t.Fatal("the command did not start")
		}
	}

	m := NewMonitor(r, nil)
	m.Poll(time.Now(), true)
	m.Poll(time.Now(), false)
	time.Sleep(2 * time.Second) // busy all through the pause
	if err := syscall.Kill(-pid, syscall.SIGSTOP); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = syscall.Kill(-pid, syscall.SIGCONT) })

	if _, publish := m.Poll(time.Now(), true); publish {
		t.Error("the first poll after a pause published an average over it")
	}
	time.Sleep(1500 * time.Millisecond)
	stats, publish := m.Poll(time.Now(), true)
	if !publish || len(stats.Commands) != 1 || stats.Commands[0].CPU > 10 {
		t.Errorf("publish = %v, commands = %+v; want the stopped command idle", publish, stats.Commands)
	}
}

// A process's figure is what it is doing now: busy while it spins, and idle once
// it stops, where ps would go on reporting its average since it started.
func TestProcessesReportCurrentCPUUse(t *testing.T) {
	spin := exec.Command("sh", "-c", "while :; do :; done")
	if err := spin.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = spin.Process.Kill()
		_ = spin.Wait()
	})
	var s sampler
	read := func() psRow {
		t.Helper()
		rows, err := s.processes()
		if err != nil {
			t.Fatal(err)
		}
		return rows[spin.Process.Pid]
	}

	read()
	time.Sleep(1500 * time.Millisecond)
	if got := read(); got.cpu < 25 || got.rss <= 0 {
		t.Errorf("a spinning shell = %.0f%% CPU, %d bytes, want it busy and in memory", got.cpu, got.rss)
	}

	if err := spin.Process.Signal(syscall.SIGSTOP); err != nil {
		t.Fatal(err)
	}
	time.Sleep(1500 * time.Millisecond)
	if got := read(); got.cpu > 10 {
		t.Errorf("the stopped shell = %.0f%% CPU, want idle", got.cpu)
	}
}
