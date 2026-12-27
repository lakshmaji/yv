package runner

import (
	"context"
	"fmt"
	"time"

	"yv/internal/models"
)

// A post-command with no timeout of its own gets this long.
const defaultPostTimeoutSec = 120

// runPostCommands runs a command's post-commands in turn, stopping at the first
// failure, and reports how that went. ctx ends when the main command fails or
// the run is stopped.
func (r *Runner) runPostCommands(ctx context.Context, key string, posts []models.PostCommand, workDir string, environ []string, emit func(string)) models.CommandResult {
	ended := models.CommandResult{ExitCode: -1, Error: "main command failed or stopped"}
	for i, post := range posts {
		if ctx.Err() != nil {
			return ended
		}
		timeoutSec := post.Timeout
		if timeoutSec <= 0 {
			timeoutSec = defaultPostTimeoutSec
		}
		emit(fmt.Sprintf("[POST] %d/%d: %s", i+1, len(posts), post.Command))

		tCtx, cancel := context.WithTimeout(ctx, time.Duration(timeoutSec)*time.Second)
		exitCode, err := r.runShellCommand(tCtx, key+":post", shellScript(defaultShell(), nil, post.Command), workDir, environ, emit)
		timedOut := tCtx.Err() == context.DeadlineExceeded
		cancel()

		switch {
		case ctx.Err() != nil:
			return ended
		case timedOut:
			// Otherwise it just ends: the kill prints nothing.
			emit(fmt.Sprintf("[POST] %d/%d: timed out after %ds", i+1, len(posts), timeoutSec))
			return models.CommandResult{ExitCode: -1}
		case err != nil:
			return models.CommandResult{ExitCode: -1, Error: err.Error()}
		case exitCode != 0:
			return models.CommandResult{ExitCode: exitCode}
		}
	}
	return models.CommandResult{}
}
