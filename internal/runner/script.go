package runner

import (
	"fmt"
	"path/filepath"
	"strings"
)

// shellScript is what shell is given to run the pre-commands in order and then
// command, if there is one, under set -e: a line that fails ends the script
// instead of letting what follows it run.
//
// set -e lets a failure inside a && or || list pass, so what each pre-command
// ends with is checked too.
func shellScript(shell string, pre []string, command string) string {
	var script strings.Builder
	// fish has no such setting: its set -e erases a variable, and printed an
	// error into every command's output for being given none.
	posix := filepath.Base(shell) != "fish"
	if posix {
		script.WriteString("set -e\n")
	}
	for i, preCmd := range pre {
		escaped := strings.ReplaceAll(preCmd, "'", `'\''`)
		// printf, not echo: zsh's and sh's echo read \n and \c in the command.
		fmt.Fprintf(&script, "printf '%%s\\n' '[PRE] %d/%d: %s'\n", i+1, len(pre), escaped)
		script.WriteString(preCmd + "\n")
		// A pre-command's background jobs finish before the next step.
		if !posix {
			script.WriteString("wait\n")
			continue
		}
		fmt.Fprintf(&script, "__yv=$?; wait; [ $__yv -eq 0 ] || { echo \"[PRE] %d/%d: failed (exit $__yv)\"; exit $__yv; }\n", i+1, len(pre))
	}
	if command != "" {
		script.WriteString(command + "\n")
	}
	return script.String()
}
