package monitor

import (
	"errors"
	"strconv"
	"strings"
	"sync"
	"time"
)

// What Linux's /proc says about processes, and the CPU rate taken from it. Used
// by processes_linux.go; kept free of build tags so it is tested everywhere.

// ticksPerSecond is USER_HZ, the unit /proc counts time in. Linux fixes it at
// 100 for userspace on every architecture yv is built for.
const ticksPerSecond = 100

// minInterval is the shortest span a rate is taken over: CPU time moves in
// hundredths of a second, so a shorter one reads as nothing or far too much.
const minInterval = time.Second

type procStat struct {
	pid, pgrp int
	ticks     uint64 // user and system CPU time so far
	started   uint64 // ticks after boot
	rssPages  int64
}

// parseProcStat reads a /proc/<pid>/stat line. The command's name is in
// parentheses and may itself hold spaces and parentheses, so the fields after it
// are counted from the last ")".
func parseProcStat(line string) (procStat, bool) {
	open, end := strings.IndexByte(line, '('), strings.LastIndexByte(line, ')')
	if open < 0 || end < open {
		return procStat{}, false
	}
	pid, err := strconv.Atoi(strings.TrimSpace(line[:open]))
	if err != nil {
		return procStat{}, false
	}
	// f[0] is the state, the third field in proc(5).
	f := strings.Fields(line[end+1:])
	if len(f) < 22 {
		return procStat{}, false
	}
	pgrp, errGroup := strconv.Atoi(f[2])
	user, errUser := strconv.ParseUint(f[11], 10, 64)
	system, errSystem := strconv.ParseUint(f[12], 10, 64)
	started, errStarted := strconv.ParseUint(f[19], 10, 64)
	rss, errRSS := strconv.ParseInt(f[21], 10, 64)
	if errors.Join(errGroup, errUser, errSystem, errStarted, errRSS) != nil {
		return procStat{}, false
	}
	return procStat{pid: pid, pgrp: pgrp, ticks: user + system, started: started, rssPages: rss}, true
}

type cpuReading struct {
	ticks   uint64
	started uint64 // tells a reused pid from the process read before
	at      time.Time
	percent float64
}

// cpuTracker turns each process's total CPU time into how busy it is now. It is
// locked because the UI asks for stats while the polling loop does.
type cpuTracker struct {
	mu   sync.Mutex
	last map[int]cpuReading
}

// percents returns each process's CPU use, by pid: since it was last read, or
// over its whole life the first time it is seen. uptime, how long the machine
// has been up, dates that life. Processes not in stats are forgotten.
func (t *cpuTracker) percents(stats []procStat, now time.Time, uptime time.Duration) map[int]float64 {
	t.mu.Lock()
	defer t.mu.Unlock()

	next := make(map[int]cpuReading, len(stats))
	out := make(map[int]float64, len(stats))
	for _, s := range stats {
		reading, seen := t.last[s.pid]
		switch {
		case !seen || reading.started != s.started:
			life := uptime - time.Duration(s.started)*time.Second/ticksPerSecond
			reading = cpuReading{ticks: s.ticks, started: s.started, at: now, percent: percent(s.ticks, life)}
		case now.Sub(reading.at) >= minInterval:
			used := percent(s.ticks-reading.ticks, now.Sub(reading.at))
			reading = cpuReading{ticks: s.ticks, started: s.started, at: now, percent: used}
		}
		next[s.pid] = reading
		out[s.pid] = reading.percent
	}
	t.last = next
	return out
}

// percent is the share of one CPU that ticks of work over a span amount to.
func percent(ticks uint64, over time.Duration) float64 {
	if over <= 0 {
		return 0
	}
	return float64(ticks) / ticksPerSecond / over.Seconds() * 100
}
