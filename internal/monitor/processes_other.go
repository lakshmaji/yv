//go:build !linux

package monitor

import "os/exec"

// sampler asks ps, whose CPU figure on macOS is recent use.
type sampler struct{}

// processes returns every process's group, memory and CPU use, by pid.
func (*sampler) processes() (map[int]psRow, error) {
	out, err := exec.Command("ps", "-A", "-o", "pid=,pgid=,rss=,pcpu=").Output()
	if err != nil {
		return nil, err
	}
	return parsePsOutput(string(out)), nil
}
