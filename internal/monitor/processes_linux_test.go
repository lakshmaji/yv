package monitor

import (
	"os/exec"
	"syscall"
	"testing"
	"time"
)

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
