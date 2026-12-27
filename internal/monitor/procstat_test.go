package monitor

import (
	"math"
	"testing"
	"time"
)

func TestParseProcStat(t *testing.T) {
	// The fields after the name: state ppid pgrp session tty tpgid flags, four
	// fault counts, utime stime cutime cstime priority nice threads
	// itrealvalue starttime vsize rss.
	const rest = ") R 1 40 40 0 -1 4194304 107 0 0 0 250 50 9 9 20 0 1 0 1234 4083712 416 1844"
	tests := []struct {
		name string
		line string
		want procStat
		ok   bool
	}{
		{name: "a plain name", line: "41 (make" + rest, want: procStat{pid: 41, pgrp: 40, ticks: 300, started: 1234, rssPages: 416}, ok: true},
		{name: "spaces and brackets in the name", line: "41 (a) (b c" + rest, want: procStat{pid: 41, pgrp: 40, ticks: 300, started: 1234, rssPages: 416}, ok: true},
		{name: "cut short", line: "41 (make) R 1 40"},
		{name: "no name", line: "41 make R 1 40"},
		{name: "not a number", line: "x (make" + rest},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := parseProcStat(tc.line)
			if ok != tc.ok || got != tc.want {
				t.Errorf("parseProcStat(%q) = %+v, %v, want %+v, %v", tc.line, got, ok, tc.want, tc.ok)
			}
		})
	}
}

func TestCPUTracker(t *testing.T) {
	// Started 1s after boot and read 10s later with 2s of CPU used: 20%.
	first := procStat{pid: 7, ticks: 200, started: 100}
	const up = 11 * time.Second
	tests := []struct {
		name string
		gap  time.Duration
		next procStat
		want float64
	}{
		{name: "busy since the last reading", gap: 2 * time.Second, next: procStat{pid: 7, ticks: 400, started: 100}, want: 100},
		{name: "idle since, however busy before", gap: 2 * time.Second, next: procStat{pid: 7, ticks: 200, started: 100}, want: 0},
		{name: "too soon to measure", gap: 10 * time.Millisecond, next: procStat{pid: 7, ticks: 201, started: 100}, want: 20},
		{name: "a reused pid is a new process", gap: 2 * time.Second, next: procStat{pid: 7, ticks: 100, started: 1100}, want: 50},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var tracker cpuTracker
			start := time.Now()
			if got := tracker.percents([]procStat{first}, start, up)[7]; math.Abs(got-20) > 0.01 {
				t.Fatalf("first reading = %v%%, want 20%%", got)
			}
			got := tracker.percents([]procStat{tc.next}, start.Add(tc.gap), up+tc.gap)[7]
			if math.Abs(got-tc.want) > 0.01 {
				t.Errorf("second reading = %v%%, want %v%%", got, tc.want)
			}
		})
	}
}

func TestCPUTrackerForgetsGoneProcesses(t *testing.T) {
	var tracker cpuTracker
	tracker.percents([]procStat{{pid: 7}, {pid: 8}}, time.Now(), time.Minute)

	tracker.percents([]procStat{{pid: 8}}, time.Now(), time.Minute)

	if len(tracker.last) != 1 {
		t.Errorf("kept %d processes, want only the one still there", len(tracker.last))
	}
}
