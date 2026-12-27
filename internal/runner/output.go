package runner

import (
	"regexp"
	"strings"
)

// ansiRe matches ANSI/VT escape sequences emitted by PTY-attached processes.
var ansiRe = regexp.MustCompile(`\x1b(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])`)

// emitRead hands one PTY read to emit, line by line. A part without its
// newline, such as a "[y/N] " prompt, is emitted at once.
func emitRead(p []byte, emit func(string)) {
	text := strings.ReplaceAll(string(p), "\r", "")
	text = ansiRe.ReplaceAllString(text, "")
	parts := strings.Split(text, "\n")
	for i, part := range parts {
		if i < len(parts)-1 {
			emit(part) // complete line
		} else if part != "" {
			emit(part) // partial line / prompt (no trailing \n)
		}
	}
}
