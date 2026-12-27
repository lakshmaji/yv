package main

import (
	"context"
	"sync"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"yv/internal/models"
	"yv/internal/updater"
)

// What the app holds around the updater: the state that spans calls, and the
// claim that keeps a second check or download from starting on the first.

// updateSession is the part of an update that spans calls.
type updateSession struct {
	mu sync.Mutex

	// state is the last thing published. Kept so a dialog opening late can be
	// handed the current position rather than starting blank and waiting for
	// the next event.
	state models.UpdateState

	// pending is a downloaded, verified artifact waiting on a restart. Held in
	// memory only: after a quit, the file is still on disk but there is no
	// longer anything asserting it was verified, and re-verifying it would mean
	// re-fetching the sidecars anyway.
	pending string
	// ready is what was published when it landed, to be shown again after a
	// check.
	ready models.UpdateState

	// busy stops a second check or download from starting on top of the first.
	// The UI disables its buttons, but a menu item and a keyboard shortcut reach
	// the same calls, and two downloads writing one .part file is not something
	// to leave to the UI.
	busy bool

	// applying blocks quit. Exiting between "old bundle moved aside" and "new
	// one renamed into place" is how an install ends up with no application.
	applying bool
}

// appUpdater is the updater plus the session state the App holds around it.
type appUpdater struct {
	*updater.Updater
	session *updateSession
	// install and quit are fields so a test can restart without replacing the
	// test binary.
	install installer
	quit    func(context.Context)
}

// installer is the part of the updater that replaces this install.
type installer interface {
	Apply(ctx context.Context, artifact string) error
	Relaunch() error
}

func newAppUpdater(version string) *appUpdater {
	u := updater.New(version)
	return &appUpdater{
		Updater: u,
		session: &updateSession{state: models.UpdateState{Status: models.UpdateIdle, Current: version}},
		install: u,
		quit:    wailsRuntime.Quit,
	}
}

// downloaded returns the state of the download waiting on a restart, if one is.
func (u *appUpdater) downloaded() (models.UpdateState, bool) {
	u.session.mu.Lock()
	defer u.session.mu.Unlock()
	return u.session.ready, u.session.pending != ""
}

// begin claims the updater, or reports that something else already has it.
func (u *appUpdater) begin() bool {
	u.session.mu.Lock()
	defer u.session.mu.Unlock()
	if u.session.busy {
		return false
	}
	u.session.busy = true
	return true
}

func (u *appUpdater) end() {
	u.session.mu.Lock()
	u.session.busy = false
	u.session.mu.Unlock()
}
