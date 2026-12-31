package monitor

import (
	"context"
	"maps"
	"sync"
	"testing"
	"time"

	"yv/internal/models"
	"yv/internal/runner"
)

func TestParsePsOutput(t *testing.T) {
	cases := []struct {
		name    string
		input   string
		wantLen int
		checks  []struct {
			pid      int
			rssBytes int64
			cpu      float64
		}
	}{
		{
			name:    "single process",
			input:   "  1234  1234  4096  0.5",
			wantLen: 1,
			checks: []struct {
				pid      int
				rssBytes int64
				cpu      float64
			}{
				{pid: 1234, rssBytes: 4096 * 1024, cpu: 0.5},
			},
		},
		{
			name:    "multiple processes",
			input:   "  1  1  2048  1.0\n  2  1  8192  2.5\n  3  3  512   0.0",
			wantLen: 3,
			checks: []struct {
				pid      int
				rssBytes int64
				cpu      float64
			}{
				{pid: 1, rssBytes: 2048 * 1024, cpu: 1.0},
				{pid: 2, rssBytes: 8192 * 1024, cpu: 2.5},
				{pid: 3, rssBytes: 512 * 1024, cpu: 0.0},
			},
		},
		{
			name:    "empty output",
			input:   "",
			wantLen: 0,
		},
		{
			name:    "header-only line skipped",
			input:   "  PID  PGID   RSS  %CPU\n  99  99  1024  0.1",
			wantLen: 1, // PID line fails Atoi, only pid 99 parsed
		},
		{
			name:    "short line skipped",
			input:   "  1234  1234  4096\n  5678  5678  1024  0.3",
			wantLen: 1, // first line has only 3 fields
			checks: []struct {
				pid      int
				rssBytes int64
				cpu      float64
			}{
				{pid: 5678, rssBytes: 1024 * 1024, cpu: 0.3},
			},
		},
		{
			name:    "whitespace-only output",
			input:   "   \n   ",
			wantLen: 0,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			result := parsePsOutput(tc.input)
			if len(result) != tc.wantLen {
				t.Fatalf("len = %d, want %d; result = %v", len(result), tc.wantLen, result)
			}
			for _, c := range tc.checks {
				row, ok := result[c.pid]
				if !ok {
					t.Errorf("pid %d not found in result", c.pid)
					continue
				}
				if row.rss != c.rssBytes {
					t.Errorf("pid %d rss = %d, want %d", c.pid, row.rss, c.rssBytes)
				}
				if row.cpu != c.cpu {
					t.Errorf("pid %d cpu = %v, want %v", c.pid, row.cpu, c.cpu)
				}
			}
		})
	}
}

// countingSink records how many times Observe was called.
type countingSink struct {
	mu sync.Mutex
	n  int
}

func (c *countingSink) Observe(_ time.Time, _ models.ResourceStats) {
	c.mu.Lock()
	c.n++
	c.mu.Unlock()
}

func (c *countingSink) count() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.n
}

// GetResourceStats is called from the UI on demand. Feeding the sink from there
// would inject extra samples into the current minute and skew the N-weighted
// averages the dashboard computes, so it must stay read-only.
func TestGetResourceStatsDoesNotFeedSink(t *testing.T) {
	sink := &countingSink{}
	m := NewMonitor(runner.NewRunner(), sink)

	for i := 0; i < 3; i++ {
		m.GetResourceStats()
	}

	if got := sink.count(); got != 0 {
		t.Errorf("sink observed %d samples from GetResourceStats, want 0", got)
	}
}

func TestPoll(t *testing.T) {
	tests := []struct {
		name     string
		wanted   []bool
		publish  []bool
		observed int
	}{
		{name: "measures while wanted", wanted: []bool{true, true}, publish: []bool{true, true}, observed: 2},
		{name: "measures nothing while unwanted", wanted: []bool{false, false}, publish: []bool{false, false}},
		{name: "tells the window once that it stopped", wanted: []bool{true, false, false}, publish: []bool{true, true, false}, observed: 1},
		{name: "only takes a baseline on the first poll after a pause", wanted: []bool{false, true}, publish: []bool{false, false}},
		{name: "reports again from the second", wanted: []bool{false, true, true}, publish: []bool{false, false, true}, observed: 1},
		{name: "needs a new baseline after each pause", wanted: []bool{true, false, true, false}, publish: []bool{true, true, false, false}, observed: 1},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			sink := &countingSink{}
			m := NewMonitor(runner.NewRunner(), sink)
			for i, wanted := range tc.wanted {
				stats, publish := m.Poll(time.Now(), wanted)
				if publish != tc.publish[i] {
					t.Errorf("poll %d: publish = %v, want %v", i, publish, tc.publish[i])
				}
				if !wanted && (stats.AppRSS != 0 || len(stats.Commands) != 0) {
					t.Errorf("poll %d: unwanted, yet measured %+v", i, stats)
				}
			}
			if got := sink.count(); got != tc.observed {
				t.Errorf("sink observed %d samples, want %d", got, tc.observed)
			}
		})
	}
}

func TestNilSinkIsSafe(t *testing.T) {
	m := NewMonitor(runner.NewRunner(), nil)
	if stats := m.GetResourceStats(); stats.AppRSS == 0 {
		t.Log("app RSS unavailable in this environment; the point is that it did not panic")
	}
}

func TestByGroup(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  map[int]psRow
	}{
		{name: "nothing running", input: "", want: map[int]psRow{}},
		{
			name:  "children count towards their leader's group",
			input: "10 10 1 1.0\n11 10 100 40.0\n12 10 200 2.5\n20 20 5 0.0",
			want: map[int]psRow{
				10: {pgid: 10, rss: 301 * 1024, cpu: 43.5},
				20: {pgid: 20, rss: 5 * 1024},
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := byGroup(parsePsOutput(tc.input)); !maps.Equal(got, tc.want) {
				t.Errorf("byGroup() = %+v, want %+v", got, tc.want)
			}
		})
	}
}

// A command whose work is done by children, as most dev servers' is, must be
// measured with them.
func TestACommandIsMeasuredWithItsChildren(t *testing.T) {
	r := runner.NewRunner()
	var noWails context.Context
	cmd := models.CommandConfig{ID: "grouped", Label: "Grouped", Command: "sleep 30 & sleep 30 & wait"}
	r.ExecuteCommand(noWails, cmd, t.TempDir(), "run", nil, "p")
	defer r.StopAll()

	m := NewMonitor(r, nil)
	var measured, leader int64
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		entries := r.GetProcessSnapshot()
		if len(entries) == 1 {
			rows, err := m.procs.processes()
			if err != nil {
				t.Fatal(err)
			}
			leader = rows[entries[0].PID].rss
			if stats := m.GetResourceStats(); len(stats.Commands) == 1 {
				got := stats.Commands[0]
				if got.Key != runner.Key("p", "grouped") || got.CmdID != "grouped" {
					t.Fatalf("stats are for key %q, command %q", got.Key, got.CmdID)
				}
				measured = got.RSS
			}
			// The two sleeps take a moment to start.
			if leader > 0 && measured > leader+512*1024 {
				return
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Errorf("command measured at %d bytes, its shell alone at %d; want the children counted", measured, leader)
}
