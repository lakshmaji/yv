package monitor

import (
	"context"
	"os"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"yv/internal/logger"
	"yv/internal/models"
	"yv/internal/runner"
)

// Sink receives every polled sample. Declared here rather than imported so the
// monitor has no dependency on the metrics package; a nil sink is a no-op.
type Sink interface {
	Observe(now time.Time, stats models.ResourceStats)
}

type Monitor struct {
	runner *runner.Runner
	sink   Sink
	procs  sampler
	// measuring is whether the window has figures from the last Poll, and gap
	// whether a Poll has been skipped since the last reading. Only Poll touches
	// either.
	measuring, gap bool
}

func NewMonitor(r *runner.Runner, sink Sink) *Monitor {
	return &Monitor{runner: r, sink: sink}
}

// Start begins the 3-second resource polling loop, measuring only while wanted
// says so. It exits cleanly when ctx is cancelled.
func (m *Monitor) Start(ctx context.Context, wanted func() bool) {
	go func() {
		defer logger.Recover("resource-monitor")
		ticker := time.NewTicker(3 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if stats, publish := m.Poll(time.Now(), wanted()); publish {
					wailsRuntime.EventsEmit(ctx, "resource-stats", stats)
				}
			}
		}
	}()
}

// Poll takes one reading, if wanted. publish is whether the window should hear
// of it: after the last wanted reading it is told once more, with nothing, so
// old figures do not stay on screen. The first reading after a pause is not
// reported or recorded: CPU use is worked out since the previous reading, so it
// would be an average over the whole pause. It only sets the baseline.
//
// The sink is fed from here only, and only when the reading succeeded — a
// failed one must not be recorded as a genuine zero-RSS sample. It runs
// synchronously: on the common path it is a mutex-guarded map update, and once
// a minute it is a single buffered append, which keeps the shutdown flush
// trivially correct.
func (m *Monitor) Poll(now time.Time, wanted bool) (stats models.ResourceStats, publish bool) {
	if !wanted {
		stopped := m.measuring
		m.measuring, m.gap = false, true
		return models.ResourceStats{}, stopped
	}
	stats, ok := m.collectStats()
	if m.gap {
		m.gap = false
		return models.ResourceStats{}, false
	}
	m.measuring = true
	if ok && m.sink != nil {
		m.sink.Observe(now, stats)
	}
	return stats, true
}

// GetResourceStats returns current resource usage on demand.
//
// It deliberately does not feed the sink: this is called from the UI, and
// injecting extra samples into the current minute would skew the N-weighted
// averages the dashboard computes.
func (m *Monitor) GetResourceStats() models.ResourceStats {
	stats, _ := m.collectStats()
	return stats
}

// collectStats returns a snapshot and whether the processes could be read.
func (m *Monitor) collectStats() (models.ResourceStats, bool) {
	appPid := os.Getpid()

	entries := m.runner.GetProcessSnapshot()

	// Every process, to add up each command's group: the work is often done by
	// children of the shell, such as npm's node or a Gradle build's java.
	parsed, err := m.procs.processes()
	if err != nil {
		return models.ResourceStats{}, false
	}

	stats := models.ResourceStats{}
	if row, ok := parsed[appPid]; ok {
		stats.AppRSS = row.rss
		stats.AppCPU = row.cpu
	}

	groups := byGroup(parsed)
	for _, e := range entries {
		// Each command leads its own session, so its group has its PID.
		row := groups[e.PID]
		cmdStats := models.ProcessStats{
			Key:       e.Key,
			CmdID:     e.CmdID,
			Label:     e.Label,
			ProjectID: e.ProjectID,
			Group:     e.Group,
			RSS:       row.rss,
			CPU:       row.cpu,
		}
		stats.Commands = append(stats.Commands, cmdStats)
		stats.TotalCmdRSS += row.rss
		stats.TotalCmdCPU += row.cpu
	}

	return stats, true
}

type psRow struct {
	pgid int
	rss  int64
	cpu  float64
}

// byGroup adds up the usage of each process group.
func byGroup(rows map[int]psRow) map[int]psRow {
	groups := make(map[int]psRow)
	for _, row := range rows {
		g := groups[row.pgid]
		g.pgid = row.pgid
		g.rss += row.rss
		g.cpu += row.cpu
		groups[row.pgid] = g
	}
	return groups
}
