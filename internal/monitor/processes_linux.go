package monitor

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// sampler reads /proc. ps on Linux gives CPU use averaged over each process's
// whole life, so a server idle after a heavy start looks busy, and one that
// starts spinning looks idle; busybox's ps gives none at all.
type sampler struct{ cpu cpuTracker }

// processes returns every process's group, memory and CPU use, by pid.
func (s *sampler) processes() (map[int]psRow, error) {
	up, err := uptime()
	if err != nil {
		return nil, err
	}
	entries, err := os.ReadDir("/proc")
	if err != nil {
		return nil, fmt.Errorf("list processes: %w", err)
	}
	var stats []procStat
	for _, e := range entries {
		if _, err := strconv.Atoi(e.Name()); err != nil {
			continue
		}
		raw, err := os.ReadFile("/proc/" + e.Name() + "/stat")
		if err != nil {
			continue // it exited since the listing
		}
		if st, ok := parseProcStat(string(raw)); ok {
			stats = append(stats, st)
		}
	}

	cpu := s.cpu.percents(stats, time.Now(), up)
	page := int64(os.Getpagesize())
	rows := make(map[int]psRow, len(stats))
	for _, st := range stats {
		rows[st.pid] = psRow{pgid: st.pgrp, rss: st.rssPages * page, cpu: cpu[st.pid]}
	}
	return rows, nil
}

// uptime is how long the machine has been up.
func uptime() (time.Duration, error) {
	raw, err := os.ReadFile("/proc/uptime")
	if err != nil {
		return 0, fmt.Errorf("read uptime: %w", err)
	}
	first, _, _ := strings.Cut(string(raw), " ")
	seconds, err := strconv.ParseFloat(first, 64)
	if err != nil {
		return 0, fmt.Errorf("parse uptime %q: %w", first, err)
	}
	return time.Duration(seconds * float64(time.Second)), nil
}
