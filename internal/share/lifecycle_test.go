package share

import (
	"errors"
	"testing"
	"time"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/host"
)

// The Discovery view calls Start each time it is opened. One that failed has to
// be tried again and fail aloud again: answering "fine" left the view searching
// with nothing running.
func TestAFailedStartCanBeTriedAgain(t *testing.T) {
	tests := []struct {
		name    string
		newHost func() (host.Host, error)
	}{
		{"the host cannot be made", func() (host.Host, error) { return nil, errors.New("no sockets") }},
		{"there is no address to advertise", func() (host.Host, error) { return libp2p.New(libp2p.NoListenAddrs) }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			n := New(nil)
			n.newHost = tc.newHost
			t.Cleanup(n.Stop)

			for attempt := 1; attempt <= 2; attempt++ {
				if err := n.Start(nil); err == nil {
					t.Fatalf("Start() attempt %d = nil, want an error", attempt)
				}
			}

			n.newHost = listen
			if err := n.Start(nil); err != nil {
				t.Fatalf("Start() once it can = %v, want nil", err)
			}
			if n.host == nil {
				t.Error("Start() = nil with no host running")
			}
		})
	}
}

// A rescan is a Stop followed by a Start, and can arrive while the Start from
// opening the view is still going. The Stop must not be lost.
func TestStopDuringStartLeavesNothingRunning(t *testing.T) {
	n := New(nil)
	entered, release := make(chan struct{}), make(chan struct{})
	n.newHost = func() (host.Host, error) {
		close(entered)
		<-release
		return listen()
	}

	started := make(chan error, 1)
	go func() { started <- n.Start(nil) }()
	<-entered

	stopped := make(chan struct{})
	go func() {
		n.Stop()
		close(stopped)
	}()
	// Stop either returns at once or waits for the Start to finish.
	select {
	case <-stopped:
	case <-time.After(100 * time.Millisecond):
	}

	close(release)
	if err := <-started; err != nil {
		t.Fatalf("Start() = %v, want nil", err)
	}
	<-stopped

	if n.host != nil {
		t.Error("a host is still running after Stop")
		_ = n.host.Close()
	}
}
