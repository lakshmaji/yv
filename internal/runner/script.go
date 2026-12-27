package runner

import (
	"fmt"
	"strings"
)

// shellScript runs the pre-commands in order and then command, if there is one,
// under set -e: a line that fails ends the script instead of letting what
// follows it run.
func shellScript(pre []string, command string) string {
	var script strings.Builder
	script.WriteString("set -e\n")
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
