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

// keySep keeps a project's id apart from a command's in a key: a unit
// separator, which nobody types into an id.
const keySep = "\x1f"

// Key is what a command's run is known by. Command ids are only unique within
// their project, and two repos that both declare `up` must not stop each other
// or share output. The frontend builds the same one (lib/runKey.ts) for events,
// stdin and Stop.
func Key(projectID, cmdID string) string {
	if projectID == "" {
		return cmdID
	}
	return projectID + keySep + cmdID
}

// startRun makes a new run the command's current one, stopping the one it
// replaces. ctx ends when the run is stopped.
func (r *Runner) startRun(key string) (ctx context.Context, next, replaced *run) {
	ctx, stop := context.WithCancelCause(context.Background())
	next = &run{stop: stop, done: make(chan struct{})}

	r.runsMu.Lock()
	replaced = r.runs[key]
	r.runs[key] = next
	r.runsMu.Unlock()

	if replaced != nil {
		replaced.stop(errStopped)
	}
	return ctx, next, replaced
}

// endRun marks a run finished, and forgets it unless a newer one took its place.
func (r *Runner) endRun(key string, ended *run) {
	r.runsMu.Lock()
	if r.runs[key] == ended {
		delete(r.runs, key)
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
func (r *Runner) StopCommand(key string) string {
	r.runsMu.Lock()
	current := r.runs[key]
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
