// Package appendlog opens files that are only ever appended to, a line at a
// time.
package appendlog

import (
	"fmt"
	"io/fs"
	"os"
)

// Open opens path to append lines to, creating it with perm. A hard kill can
// leave the last line cut short; Open ends it, so that the next line written is
// not joined to it and lost along with it.
func Open(path string, perm fs.FileMode) (*os.File, error) {
	f, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_RDWR, perm)
	if err != nil {
		return nil, fmt.Errorf("open log: %w", err)
	}
	if err := endLastLine(f); err != nil {
		_ = f.Close()
		return nil, fmt.Errorf("end the last line of %s: %w", path, err)
	}
	return f, nil
}

func endLastLine(f *os.File) error {
	info, err := f.Stat()
	if err != nil || info.Size() == 0 {
		return err
	}
	last := make([]byte, 1)
	if _, err := f.ReadAt(last, info.Size()-1); err != nil || last[0] == '\n' {
		return err
	}
	_, err = f.Write([]byte{'\n'})
	return err
}
