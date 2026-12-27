package monitor

import (
	"strconv"
	"strings"
)

// parsePsOutput parses the output of `ps -o pid=,pgid=,rss=,pcpu=` into a
// pid→stats map. Extracted as a pure function so it can be unit-tested without
// shelling out.
func parsePsOutput(out string) map[int]psRow {
	result := make(map[int]psRow)
	for _, line := range strings.Split(strings.TrimSpace(out), "\n") {
		fields := strings.Fields(line)
		if len(fields) < 4 {
			continue
		}
		pid, err := strconv.Atoi(fields[0])
		if err != nil {
			continue
		}
		pgid, _ := strconv.Atoi(fields[1])
		rssKB, _ := strconv.ParseInt(fields[2], 10, 64)
		cpu, _ := strconv.ParseFloat(fields[3], 64)
		result[pid] = psRow{pgid: pgid, rss: rssKB * 1024, cpu: cpu}
	}
	return result
}
