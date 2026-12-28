package share

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sync"
	"time"

	"github.com/libp2p/go-libp2p/core/network"
	"github.com/libp2p/go-libp2p/core/peer"

	"yv/internal/models"
)

// ConnTTL is how long an accepted connection lasts. It has to cover the sender
// browsing for a file, so it is minutes rather than seconds — but it does
// expire, so a device that connected once is not connected forever.
const ConnTTL = 15 * time.Minute

// MaxCodeAttempts is how many times the receiving user may mistype a connection
// code before the request is dropped.
//
// The code never crosses the network in the clear and is only ever entered by
// hand on this device, so there is no remote guessing to rate-limit — this is
// here so a request left on screen cannot be worked through by someone sitting
// at the keyboard.
const MaxCodeAttempts = 5

// connTable records which peers are currently allowed to send us something.
//
// Swept lazily on access rather than on a ticker: entries only matter while a
// peer is talking to us, so anything stale is by definition idle and costs
// nothing until the next look.
type connTable struct {
	mu sync.Mutex
	m  map[peer.ID]time.Time // peer -> expiry
	// held counts the accepted transfers running per peer. A held connection
	// does not lapse: one can outlast ConnTTL.
	held map[peer.ID]int
}

func newConnTable() *connTable {
	return &connTable{m: make(map[peer.ID]time.Time), held: make(map[peer.ID]int)}
}

// Open marks a peer as connected, starting its clock.
func (t *connTable) Open(id peer.ID, now time.Time) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.m[id] = now.Add(ConnTTL)
}

// Connected reports whether a peer may currently offer us a transfer.
func (t *connTable) Connected(id peer.ID, now time.Time) bool {
	t.mu.Lock()
	defer t.mu.Unlock()

	exp, ok := t.m[id]
	return ok && (now.Before(exp) || t.held[id] > 0)
}

// Hold keeps a connection open while a transfer this device accepted runs. The
// returned release, called when it ends, starts the connection's clock again.
// Neither reopens a connection closed by Forget or Clear.
func (t *connTable) Hold(id peer.ID) (release func(now time.Time)) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.held[id]++

	return func(now time.Time) {
		t.mu.Lock()
		defer t.mu.Unlock()
		if t.held[id]--; t.held[id] == 0 {
			delete(t.held, id)
		}
		if _, ok := t.m[id]; ok {
			t.m[id] = now.Add(ConnTTL)
		}
	}
}

// Touch extends a live connection, so a long browse for a file does not expire
// the connection that is plainly still in use.
func (t *connTable) Touch(id peer.ID, now time.Time) {
	t.mu.Lock()
	defer t.mu.Unlock()

	if exp, ok := t.m[id]; ok && now.Before(exp) {
		t.m[id] = now.Add(ConnTTL)
	}
}

// Forget closes a peer's connection immediately.
func (t *connTable) Forget(id peer.ID) {
	t.mu.Lock()
	defer t.mu.Unlock()
	delete(t.m, id)
}

// Clear closes every connection, for a node going off the network. The table
// itself stays: handlers still running hold on to it.
func (t *connTable) Clear() {
	t.mu.Lock()
	defer t.mu.Unlock()
	clear(t.m)
}

// Sweep drops connections that have run out.
func (t *connTable) Sweep(now time.Time) {
	t.mu.Lock()
	defer t.mu.Unlock()

	for id, exp := range t.m {
		if !now.Before(exp) && t.held[id] == 0 {
			delete(t.m, id)
		}
	}
}

// connReq is an inbound connection request waiting on its user.
//
// codeHash is what the sender's code hashes to. The plaintext never arrives, so
// this device cannot display the code even by accident — the only way its user
// gets it is from the person asking to connect, which is the entire point of
// the step.
type connReq struct {
	peer     peer.ID
	fromName string
	codeHash string

	mu       sync.Mutex
	attempts int
	done     bool
	decision chan bool
}

// Answer checks a typed code and, if it matches, releases the waiting handler.
//
// Reports whether the code was right, and how many attempts remain — the dialog
// says so, because "wrong code" with a silent counter behind it is how someone
// loses a request without understanding why.
func (r *connReq) Answer(code string) (matched bool, remaining int) {
	r.mu.Lock()
	defer r.mu.Unlock()

	if r.done {
		return false, 0
	}

	if PINMatches(r.codeHash, code) {
		r.done = true
		select {
		case r.decision <- true:
		default:
		}
		return true, 0
	}

	r.attempts++
	remaining = MaxCodeAttempts - r.attempts
	if remaining <= 0 {
		r.done = true
		select {
		case r.decision <- false:
		default:
		}
		return false, 0
	}
	return false, remaining
}

// Decline releases the waiting handler with a refusal.
func (r *connReq) Decline() {
	r.mu.Lock()
	defer r.mu.Unlock()

	if r.done {
		return
	}
	r.done = true
	select {
	case r.decision <- false:
	default:
	}
}

// handleConnect serves a connection request: put it in front of this device's
// user, wait for them to type the code the sender is reading out, and open the
// connection if it matches. Reports whether the exchange completed, which is
// what decides between a graceful close and a reset.
//
// Only the hash of the code arrives, so this device cannot show it — its user
// can only have got it from the person asking to connect. That is the whole
// mechanism: the code proves a conversation happened between two people, which
// is precisely what a stranger on the same Wi-Fi cannot produce.
func (n *Node) handleConnect(s network.Stream, remote peer.ID, offer models.ShareOffer, codeHash string) bool {
	// A request with no code behind it could only ever be accepted by guessing
	// nothing, so it is refused rather than shown.
	if codeHash == "" {
		_ = s.SetWriteDeadline(time.Now().Add(offerTimeout))
		_, err := s.Write([]byte{respDecline})
		return err == nil
	}

	req := &connReq{
		peer:     remote,
		fromName: offer.FromName,
		codeHash: codeHash,
		decision: make(chan bool, 1),
	}
	n.connPending.Store(offer.TransferID, req)
	defer n.connPending.Delete(offer.TransferID)

	n.emit(EventConnectRequest, map[string]string{
		"requestId": offer.TransferID,
		"peerId":    remote.String(),
		"fromName":  offer.FromName,
	})

	// The asker sends nothing more, so a read returns only once they are gone:
	// they gave up, or their app quit. The deadline and the close that follows
	// this exchange both end it.
	_ = s.SetReadDeadline(time.Now().Add(n.decisionWait + offerTimeout))
	gone := make(chan struct{})
	go func() {
		defer close(gone)
		_, _ = io.Copy(io.Discard, s)
	}()

	var accepted, answered bool
	select {
	case accepted = <-req.decision:
		answered = true
	case <-time.After(n.decisionWait):
	case <-gone:
		// Nobody to answer: the write below fails, and the stream is reset.
	case <-n.context().Done():
		return false
	}

	// Whatever happened, the prompt is finished with — including on a timeout,
	// where nobody pressed anything and the dialog would otherwise sit there.
	n.emit(EventConnectClosed, map[string]string{"requestId": offer.TransferID})

	resp := respNoAnswer
	switch {
	case accepted:
		n.conns.Open(remote, time.Now())
		resp = respAccept
	case answered:
		resp = respDecline
	}

	_ = s.SetWriteDeadline(time.Now().Add(offerTimeout))
	_, err := s.Write([]byte{resp})
	return err == nil
}

// AnswerConnect delivers a code typed into the connection prompt.
//
// Returns whether it matched and how many attempts are left, so the dialog can
// count down rather than silently dropping the request on the fifth try.
func (n *Node) AnswerConnect(requestID, code string) (matched bool, remaining int, found bool) {
	v, ok := n.connPending.Load(requestID)
	if !ok {
		return false, 0, false
	}
	req, ok := v.(*connReq)
	if !ok {
		return false, 0, false
	}
	matched, remaining = req.Answer(code)
	return matched, remaining, true
}

// DeclineConnect refuses a pending connection request.
func (n *Node) DeclineConnect(requestID string) bool {
	v, ok := n.connPending.Load(requestID)
	if !ok {
		return false
	}
	req, ok := v.(*connReq)
	if !ok {
		return false
	}
	req.Decline()
	return true
}

// DismissConnect closes an established connection, so a device that was let in
// earlier has to ask again.
func (n *Node) DismissConnect(peerID string) {
	id, err := peer.Decode(peerID)
	if err != nil {
		return
	}
	n.conns.Forget(id)
}

// RequestConnect asks a peer to open a conversation, before anything has been
// chosen to send.
//
// The code is generated and displayed here, on the sending side, and read out
// to the other person. Only its hash is sent, so the receiving device cannot
// display it — its user has to be told, which is what makes possession of the
// code evidence that two people actually spoke.
//
// Blocks until that user answers, or CancelConnect withdraws the request.
// Returns nil once they have typed the code correctly, and ErrDeclined if they
// refused, ran out of attempts, or never answered.
func (n *Node) RequestConnect(ctx context.Context, peerID, code string) error {
	h := n.hostRef()
	if h == nil {
		return errors.New("discovery is not running")
	}

	id, err := peer.Decode(peerID)
	if err != nil {
		return fmt.Errorf("bad peer id: %w", err)
	}

	defer n.beginTransfer(id)()

	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	n.asking.Store(code, cancel)
	defer n.asking.Delete(code)

	s, err := h.NewStream(ctx, id, ShareProto)
	if err != nil {
		if isUnsupported(err) {
			return ErrOldVersion
		}
		return fmt.Errorf("open stream: %w", err)
	}
	ok := false
	defer func() {
		if ok {
			_ = s.Close()
			return
		}
		_ = s.Reset()
	}()
	// The reset is what tells the other device the request is withdrawn, and
	// it ends the wait here.
	stop := context.AfterFunc(ctx, func() { _ = s.Reset() })
	defer stop()

	if err := s.SetWriteDeadline(time.Now().Add(offerTimeout)); err != nil {
		return err
	}
	// The code itself never leaves this machine.
	offer := models.ShareOffer{
		TransferID: fmt.Sprintf("%d", time.Now().UnixNano()),
		Kind:       models.OfferKindConnect,
		PIN:        HashPIN(code),
	}
	if err := json.NewEncoder(s).Encode(offer); err != nil {
		return fmt.Errorf("send connect request: %w", err)
	}

	// The same allowance the payload path gives: there is a person at the other
	// end reading eight characters off a screen and typing them.
	if err := s.SetReadDeadline(time.Now().Add(decisionTimeout)); err != nil {
		return err
	}
	var resp [1]byte
	if _, err := io.ReadFull(s, resp[:]); err != nil {
		return fmt.Errorf("await response: %w", err)
	}

	switch resp[0] {
	case respAccept:
		ok = true
		return nil
	case respDecline, respBadPIN:
		// Both mean the same thing to the sender: they said no. Which of the two
		// it was is the other user's business, not ours.
		ok = true
		return ErrDeclined
	case respNoAnswer:
		ok = true
		return ErrNoAnswer
	default:
		return fmt.Errorf("unexpected response %#x", resp[0])
	}
}

// CancelConnect withdraws the request waiting on code, so the other device
// stops asking its user for it. A code with no request waiting is ignored.
func (n *Node) CancelConnect(code string) {
	v, ok := n.asking.Load(code)
	if !ok {
		return
	}
	if cancel, ok := v.(context.CancelFunc); ok {
		cancel()
	}
}
