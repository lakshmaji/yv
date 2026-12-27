package runner

import "context"

// Post-commands run beside their command and can outlive it, so Stop, a new run
// and shutdown cancel them by command rather than by process.

type postRun struct{ cancel context.CancelFunc }

// trackPost records the command's running post-commands and returns a func that
// forgets them.
func (r *Runner) trackPost(cmdID string, cancel context.CancelFunc) (untrack func()) {
	p := &postRun{cancel: cancel}
	r.postsMu.Lock()
	r.posts[cmdID] = p
	r.postsMu.Unlock()
	return func() {
		r.postsMu.Lock()
		defer r.postsMu.Unlock()
		if r.posts[cmdID] == p {
			delete(r.posts, cmdID)
		}
	}
}

// cancelPost stops the command's post-commands, reporting whether any had yet
// to finish.
func (r *Runner) cancelPost(cmdID string) bool {
	r.postsMu.Lock()
	defer r.postsMu.Unlock()
	p, ok := r.posts[cmdID]
	if ok {
		p.cancel()
		delete(r.posts, cmdID)
	}
	return ok
}

func (r *Runner) cancelAllPosts() {
	r.postsMu.Lock()
	defer r.postsMu.Unlock()
	for id, p := range r.posts {
		p.cancel()
		delete(r.posts, id)
	}
}
