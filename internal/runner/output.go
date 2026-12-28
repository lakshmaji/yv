package runner

import (
	"bytes"
	"regexp"
	"sync"
	"time"
	"unicode/utf8"
)

// ansiRe matches ANSI/VT escape sequences emitted by PTY-attached processes:
// window titles (OSC) and other strings first, then CSI, then the sequences
// without a bracket, such as a terminal reset (ESC c) or a saved cursor (ESC 7).
var ansiRe = regexp.MustCompile(`\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[PX^_][^\x1b]*\x1b\\|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[ -/]*[0-~]`)

const (
	// partialAfter is how long output may pause mid-line before the part so far
	// is shown: long enough to bridge two reads of one line, short enough that a
	// "[y/N] " prompt appears at once.
	partialAfter = 100 * time.Millisecond
	// maxLine cuts a line that never ends, such as binary output.
	maxLine = 64 * 1024
)

// lineWriter turns PTY reads into lines. A read ends wherever the kernel cut it,
// about every kilobyte on macOS, so a line is emitted when its newline arrives
// (or a lone carriage return, or a move to the first column, rewrites it), and
// an unfinished one once output pauses. emit is called with mu held, which keeps
// the lines in order.
type lineWriter struct {
	emit func(string)

	mu    sync.Mutex
	line  []byte      // the unfinished line
	cr    bool        // a carriage return whose newline may still come
	shown bool        // part of this line has been emitted
	pause *time.Timer // emits the unfinished line
}

func newLineWriter(emit func(string)) *lineWriter {
	w := &lineWriter{emit: emit}
	w.pause = time.AfterFunc(partialAfter, w.showPartial)
	w.pause.Stop()
	return w
}

// write takes one read from the PTY.
func (w *lineWriter) write(p []byte) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.pause.Stop()
	for _, c := range p {
		switch c {
		case '\n':
			w.end()
		case '\r':
			w.cr = true
		case '\b':
			// Striking over the last character, as man does for bold and
			// underline, and spinners do to animate.
			_, size := utf8.DecodeLastRune(w.line)
			w.line = w.line[:len(w.line)-size]
		default:
			if c == 'G' {
				if before, ok := cutColumnOne(w.line); ok {
					w.line, w.cr = before, true
					continue
				}
			}
			if w.cr && len(w.line) > 0 {
				// Without a newline the line is being rewritten, as a progress
				// bar does: keep what it said.
				w.show()
				w.shown = false
			}
			w.cr = false
			// Cut between characters, as half of one shows as � on both lines.
			// Bytes that never start one are cut anyway, a little later.
			if len(w.line) >= maxLine && (utf8.RuneStart(c) || len(w.line) >= maxLine+utf8.UTFMax) {
				w.show()
			}
			w.line = append(w.line, c)
		}
	}
	if len(w.line) > 0 {
		w.pause.Reset(partialAfter)
	}
}

// cutColumnOne is for a G that has just arrived: when it ends a move to the
// first column (ESC[G, ESC[0G, ESC[1G), it returns the line without that move.
// The move rewrites the line as a carriage return does, and is what Node's
// cursorTo(0), and so many progress bars, send instead of one.
func cutColumnOne(line []byte) ([]byte, bool) {
	for _, start := range []string{"\x1b[", "\x1b[0", "\x1b[1"} {
		if before, ok := bytes.CutSuffix(line, []byte(start)); ok {
			return before, true
		}
	}
	return line, false
}

// close emits what is left and stops the timer.
func (w *lineWriter) close() {
	w.pause.Stop()
	w.showPartial()
}

func (w *lineWriter) showPartial() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.show()
}

// end finishes the line at its newline. When a part was already shown and
// nothing came after it, the newline is not a blank line of its own.
func (w *lineWriter) end() {
	if s := plain(w.line); s != "" || !w.shown {
		w.emit(s)
	}
	w.line, w.cr, w.shown = w.line[:0], false, false
}

// show emits the unfinished line; what follows starts afresh.
func (w *lineWriter) show() {
	if s := plain(w.line); s != "" {
		w.emit(s)
		w.shown = true
	}
	w.line = w.line[:0]
}

func plain(b []byte) string { return ansiRe.ReplaceAllString(string(b), "") }
