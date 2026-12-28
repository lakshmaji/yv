package share

import (
	"context"
	"testing"
	"time"
)

// A request its asker gives up on must not leave its prompt on the other
// device, where typing the code would let in someone who is no longer asking.
func TestAWithdrawnRequestTakesItsPromptDown(t *testing.T) {
	const code = "ABCD2345"
	tests := []struct {
		name  string
		leave func(t *testing.T, sender, receiver *Node)
	}{
		{name: "the asker cancels", leave: func(_ *testing.T, sender, _ *Node) {
			sender.CancelConnect(code)
		}},
		{name: "the asker's app goes away", leave: func(t *testing.T, sender, receiver *Node) {
			if err := sender.host.Network().ClosePeer(receiver.host.ID()); err != nil {
				t.Fatalf("ClosePeer: %v", err)
			}
		}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			receiver := newTestNode(t, "Bronte", nil)
			sender := newTestNode(t, "Rexy", nil)
			connect(t, sender, receiver)
			// Far longer than noticing takes, so a prompt that merely timed
			// out cannot pass.
			receiver.decisionWait = time.Minute
			sent := watch(receiver)

			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			asked := make(chan error, 1)
			go func() { asked <- sender.RequestConnect(ctx, receiver.host.ID().String(), code) }()

			id := waitForRequest(t, sent, EventConnectRequest)
			tc.leave(t, sender, receiver)

			if got := waitForRequest(t, sent, EventConnectClosed); got != id {
				t.Errorf("closed request %q, want %q", got, id)
			}
			select {
			case err := <-asked:
				if err == nil {
					t.Error("RequestConnect = nil after leaving, want an error")
				}
			case <-time.After(10 * time.Second):
				t.Fatal("RequestConnect never returned")
			}
			if receiver.conns.Connected(sender.host.ID(), time.Now()) {
				t.Error("the asker was let in")
			}
		})
	}
}

// waitForRequest returns the request a node's next event of this name is about.
func waitForRequest(t *testing.T, sent <-chan sentEvent, name string) string {
	t.Helper()
	deadline := time.After(10 * time.Second)
	for {
		select {
		case e := <-sent:
			if e.name == name {
				return e.data.(map[string]string)["requestId"]
			}
		case <-deadline:
			t.Fatalf("no %s was sent", name)
		}
	}
}
