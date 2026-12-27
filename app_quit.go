package main

import (
	"context"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"yv/internal/logger"
)

const (
	// flushEvent asks the frontend to save what it holds before the app goes.
	flushEvent = "app:flush"
	// flushWait bounds the wait: a webview that cannot answer must not keep yv
	// open.
	flushWait = 5 * time.Second
)

// quitFlush holds a quit until the frontend has saved. The board keeps its
// edits in the webview and writes them after a pause, and nothing there gets to
// finish once the window goes, so quitting straight after an edit lost it.
type quitFlush struct {
	mu     sync.Mutex
	needed bool          // the board has been opened, so it may hold edits
	asked  bool          // flushEvent sent, and no answer consumed yet
	saved  chan struct{} // closed by the answer
	ready  bool          // the next quit goes through

	wait time.Duration                 // flushWait; shorter in tests
	emit func(context.Context, string) // wailsRuntime.EventsEmit
	quit func(context.Context)         // wailsRuntime.Quit
}

// hold reports whether quitting must wait. If so, it asks the frontend to save,
// and quits again once it has, or after the wait.
func (q *quitFlush) hold(ctx context.Context) bool {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.ready {
		q.ready, q.asked = false, false
		return false
	}
	if !q.needed {
		return false
	}
	if q.asked {
		return true
	}
	q.asked = true
	saved := make(chan struct{})
	q.saved = saved

	wait, emit, quit := q.wait, q.emit, q.quit
	if wait == 0 {
		wait = flushWait
	}
	if emit == nil {
		emit = func(ctx context.Context, name string) { wailsRuntime.EventsEmit(ctx, name) }
	}
	if quit == nil {
		quit = wailsRuntime.Quit
	}
	emit(ctx, flushEvent)
	go func() {
		defer logger.Recover("quit-flush")
		select {
		case <-saved:
		case <-time.After(wait):
			logger.Warn("quitting without an answer from the frontend")
		}
		q.mu.Lock()
		q.ready = true
		q.mu.Unlock()
		quit(ctx)
	}()
	return true
}

func (q *quitFlush) answer() {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.saved != nil {
		close(q.saved)
		q.saved = nil
	}
}

func (q *quitFlush) expect() {
	q.mu.Lock()
	defer q.mu.Unlock()
	q.needed = true
}

// FlushDone is the frontend's answer to app:flush: what it held is saved.
func (a *App) FlushDone() {
	a.quitting.answer()
}
