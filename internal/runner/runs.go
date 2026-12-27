package runner

import (
	"context"
	"errors"
	"time"
)

// errStopped is why a run ends when the user stops it: with Stop, by running the
// command again, or by quitting.
var errStopped = errors.New("stopped")

// stopGrace is how long a process group has to exit after SIGTERM before it is
// killed.
const stopGrace = 3 * time.Second

// run is one ExecuteCommand call. Stopping it cancels the context from startRun,
// which ends the processes it started, post-commands included, and keeps it from
// starting more.
type run struct {
	stop context.CancelCauseFunc
	done chan struct{} // closed once its processes have exited
}

// startRun makes a new run the command's current one, stopping the one it
// replaces. ctx ends when the run is stopped.
func (r *Runner) startRun(cmdID string) (ctx context.Context, next, replaced *run) {
	ctx, stop := context.WithCancelCause(context.Background())
	next = &run{stop: stop, done: make(chan struct{})}

	r.runsMu.Lock()
	replaced = r.runs[cmdID]
	r.runs[cmdID] = next
	r.runsMu.Unlock()

	if replaced != nil {
		replaced.stop(errStopped)
	}
	return ctx, next, replaced
}

// endRun marks a run finished, and forgets it unless a newer one took its place.
func (r *Runner) endRun(cmdID string, ended *run) {
	r.runsMu.Lock()
	if r.runs[cmdID] == ended {
		delete(r.runs, cmdID)
	}
	r.runsMu.Unlock()
	ended.stop(nil) // releases the context
	close(ended.done)
}

// awaitReplaced waits for the replaced run to be gone, since it may still hold
// the port the new one needs. Whatever holds its terminal after it has been
// killed has left the process group, and is not waited for.
func (r *Runner) awaitReplaced(replaced *run) {
	if replaced == nil {
		return
	}
	select {
	case <-replaced.done:
	case <-time.After(r.grace + time.Second):
	}
}

// StopCommand stops the command's run: SIGTERM to its process group, then
// SIGKILL if that has not ended it within the grace period.
func (r *Runner) StopCommand(cmdID string) string {
	r.runsMu.Lock()
	current := r.runs[cmdID]
	r.runsMu.Unlock()
	if current == nil {
		return "not running"
	}
	current.stop(errStopped)
	return "stopping"
}

// StopAll stops every run and waits for them to end. It gives up shortly after
// the grace period, so quitting cannot hang on a process that outlives it.
func (r *Runner) StopAll() {
	r.runsMu.Lock()
	for _, current := range r.runs {
		current.stop(errStopped)
	}
	r.runsMu.Unlock()

	ended := make(chan struct{})
	go func() {
		r.wg.Wait()
		close(ended)
	}()
	select {
	case <-ended:
	case <-time.After(r.grace + 2*time.Second):
	}
}
