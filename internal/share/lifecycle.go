package share

import (
	"context"
	"fmt"

	"github.com/libp2p/go-libp2p"
	"github.com/libp2p/go-libp2p/core/host"
	"github.com/libp2p/go-libp2p/core/network"
	"github.com/libp2p/go-libp2p/core/peer"
	mdns "github.com/libp2p/go-libp2p/p2p/discovery/mdns"
)

// Start brings up the libp2p host, registers the stream handlers, and begins
// advertising and browsing. Calling Start on a running Node is a no-op, so the
// Discovery view can mount more than once without leaking hosts.
//
// wailsCtx is taken here rather than in New because the Wails runtime context
// does not exist until the app has started, whereas the Node is constructed
// alongside the other stores.
func (n *Node) Start(wailsCtx context.Context) error {
	n.life.Lock()
	defer n.life.Unlock()

	if n.started {
		return nil
	}

	// Published under the lock: a sweepLoop or handler goroutine left over from
	// a previous Start may still be reading these while this one writes them.
	// Stop -> Start is not exotic here, it is what a rescan does.
	ctx, cancel := context.WithCancel(context.Background())
	n.mu.Lock()
	n.wails = wailsCtx
	n.ctx, n.cancel = ctx, cancel
	n.mu.Unlock()

	h, err := n.newHost()
	if err != nil {
		n.teardown()
		return fmt.Errorf("libp2p host: %w", err)
	}
	n.mu.Lock()
	n.host = h
	n.mu.Unlock()

	h.SetStreamHandler(HelloProto, n.handleHello)
	h.SetStreamHandler(ShareProto, n.handleShare)
	h.SetStreamHandler(FileProto, n.handleFiles)

	h.Network().Notify(&network.NotifyBundle{
		DisconnectedF: func(_ network.Network, c network.Conn) {
			n.onDisconnected(c.RemotePeer())
		},
	})

	svc := mdns.NewMdnsService(h, ServiceTag, n)
	if err := svc.Start(); err != nil {
		n.teardown()
		return fmt.Errorf("mdns: %w", err)
	}
	n.mdns = svc

	n.started = true
	go n.sweepLoop(ctx)
	return nil
}

// Stop closes everything and forgets all peers. The frontend clears its own
// list on unmount, so no peer:lost storm is emitted here.
func (n *Node) Stop() {
	n.life.Lock()
	defer n.life.Unlock()

	if !n.started {
		return
	}
	n.started = false
	n.teardown()
}

// listen opens a host on every interface, on ports the system picks.
func listen() (host.Host, error) {
	return libp2p.New(
		libp2p.ListenAddrStrings(
			"/ip4/0.0.0.0/udp/0/quic-v1",
			"/ip4/0.0.0.0/tcp/0",
		),
	)
}

// context returns the context of the current Start, or a cancelled one when the
// node is stopped. Guarded because handler goroutines can still be in flight
// while Stop runs.
func (n *Node) context() context.Context {
	n.mu.Lock()
	defer n.mu.Unlock()
	if n.ctx == nil {
		return stoppedCtx
	}
	return n.ctx
}

// stoppedCtx stands in for "this node is not running": already cancelled, so
// every select on it takes the shutdown branch immediately.
var stoppedCtx = func() context.Context {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	return ctx
}()

// hostRef returns the running host, or nil when the node is stopped. Read the
// field through this outside Start and teardown: Stop runs while handlers,
// callbacks and sends are still going.
func (n *Node) hostRef() host.Host {
	n.mu.Lock()
	defer n.mu.Unlock()
	return n.host
}

func (n *Node) teardown() {
	if n.cancel != nil {
		n.cancel()
	}
	if n.mdns != nil {
		_ = n.mdns.Close()
		n.mdns = nil
	}
	if h := n.hostRef(); h != nil {
		_ = h.Close()
	}

	n.mu.Lock()
	n.host = nil
	n.peers = make(map[peer.ID]*peerRec)
	n.mu.Unlock()

	// Connections do not survive discovery being switched off: the codes that
	// opened them are gone from every screen by then.
	n.conns.Clear()
}
