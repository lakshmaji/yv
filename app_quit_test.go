package main

import (
	"context"
	"slices"
	"testing"
	"time"

	"yv/internal/board"
)

func TestQuittingWaitsForTheBoardToSave(t *testing.T) {
	tests := []struct {
		name   string
		opened bool          // the board has been opened this session
		answer bool          // the frontend answers app:flush
		wait   time.Duration // how long hold waits for that answer
		held   bool
	}{
		{name: "a session that never opened the board quits at once"},
		{name: "one that did saves first", opened: true, answer: true, wait: time.Minute, held: true},
		{name: "a frontend that does not answer does not keep it open", opened: true, wait: 20 * time.Millisecond, held: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			isolateAppHome(t)
			a := &App{boards: board.NewStore()}
			var asked []string
			quit := make(chan struct{}, 2)
			a.quitting.wait = tc.wait
			a.quitting.emit = func(_ context.Context, name string) { asked = append(asked, name) }
			a.quitting.quit = func(context.Context) { quit <- struct{}{} }
			if tc.opened {
				a.LoadBoardSnapshot()
			}

			ctx := context.Background()
			if got := a.quitting.hold(ctx); got != tc.held {
				t.Fatalf("hold = %v, want %v", got, tc.held)
			}
			if !tc.held {
				return
			}
			// Asking to quit again while waiting asks the frontend nothing new.
			if !a.quitting.hold(ctx) || !slices.Equal(asked, []string{"app:flush"}) {
				t.Fatalf("asked %v, want app:flush once", asked)
			}
			if tc.answer {
				a.FlushDone()
			}
			select {
			case <-quit:
			case <-time.After(5 * time.Second):
				t.Fatal("never quit again")
			}
			if a.quitting.hold(ctx) {
				t.Error("the second quit was held too")
			}
		})
	}
}
