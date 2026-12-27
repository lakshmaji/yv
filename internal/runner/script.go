package runner

import (
	"fmt"
	"path/filepath"
	"strings"
)

// shellScript is what shell is given to run the pre-commands in order and then
// command, if there is one, under set -e: a line that fails ends the script
// instead of letting what follows it run.
func shellScript(shell string, pre []string, command string) string {
	var script strings.Builder
	// fish has no such setting: its set -e erases a variable, and printed an
	// error into every command's output for being given none.
	if filepath.Base(shell) != "fish" {
		script.WriteString("set -e\n")
	}
	for i, preCmd := range pre {
		escaped := strings.ReplaceAll(preCmd, "'", `'\''`)
		fmt.Fprintf(&script, "echo '[PRE] %d/%d: %s'\n", i+1, len(pre), escaped)
		script.WriteString(preCmd + "\n")
		// A pre-command's background jobs finish before the next step.
		script.WriteString("wait\n")
	}
	if command != "" {
		script.WriteString(command + "\n")
	}
	return script.String()
}
