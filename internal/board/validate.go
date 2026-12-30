// Package board owns the yv board file format and the on-disk snapshot of
// the frontend's PGlite database.
//
// A board file is YAML that may have come from anyone — a colleague, a repo,
// a download — so Validate bounds every axis and rejects rather than repairs:
// a file quietly fixed is one whose author never learns it was wrong. Nothing
// in a board is ever executed on import; scripts run only when the user
// presses Play, inside the frontend's simulation worker.
package board

import (
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"yv/internal/models"
)

// Limits. Each is generous for a hand-drawn architecture and small enough
// that a hostile file cannot make the canvas or the simulator unusable.
const (
	MaxFileBytes = 4 << 20
	MaxElements  = 2000
	MaxRelations = 5000
	// MaxCoord bounds a stored bird's-eye position either way from 0: far beyond any real
	// board, small enough that a hand-edited file cannot blow up a layout.
	MaxCoord = 1_000_000
	// MaxVia bounds the corners of one hand-drawn arrow.
	MaxVia               = 64
	MaxWorkflows         = 200
	MaxDepth             = 8
	MaxTransformsPerSite = 32
	MaxOpsPerTransform   = 32
	// Text is limited in characters, as the app's fields are: counted in bytes,
	// an accented or non-Latin name that fit its field could not be exported.
	MaxScriptLen = 16 << 10
	MaxTextLen   = 512
	MaxWhenLen   = 512
)

// Levels are the C4 abstraction levels, outermost first.
var Levels = []string{"context", "container", "component", "code"}

// Ops is every declarative transform op the simulator implements. An op it
// does not know would silently do nothing at replay, so it is rejected here.
var Ops = map[string]bool{
	"setHeader": true, "removeHeader": true, "setField": true, "removeField": true,
	"setMeta": true, "authCheck": true, "cacheLookup": true, "route": true,
	"fanOut": true, "enqueue": true, "delay": true, "fail": true, "respond": true,
	"rateLimit": true, "skip": true, "log": true,
}

var (
	idRe        = regexp.MustCompile(`^[A-Za-z0-9_.:-]{1,64}$`)
	catalogIDRe = regexp.MustCompile(`^[a-z0-9]+\.[a-z0-9-]{1,48}$`)
	protocolRe  = regexp.MustCompile(`^[a-z0-9+-]{1,16}$`)
	groupRe     = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`)
	// Hex only: the colour reaches a canvas and inline styles, so nothing
	// that could carry anything else gets through.
	colorRe = regexp.MustCompile(`^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$`)
)

func levelIndex(l string) int {
	for i, v := range Levels {
		if v == l {
			return i
		}
	}
	return -1
}

// Validate returns every reason b is unacceptable, or nil. It reports all
// problems rather than the first, so one round of fixes is enough.
func Validate(b *models.Board) []string {
	v := &validator{}
	v.board(b)
	return v.errs
}

type validator struct {
	errs []string
}

func (v *validator) add(format string, args ...any) {
	v.errs = append(v.errs, fmt.Sprintf(format, args...))
}

func (v *validator) id(where, id string) bool {
	if !idRe.MatchString(id) {
		v.add("%s: id %q must be 1-64 characters of A-Z a-z 0-9 _ . : -", where, id)
		return false
	}
	return true
}

func (v *validator) text(where, field, s string) {
	v.length(where, field, s, MaxTextLen)
}

func (v *validator) length(where, field, s string, limit int) {
	if n := utf8.RuneCountInString(s); n > limit {
		v.add("%s: %s is %d characters, limit %d", where, field, n, limit)
	}
}

// How arrows and boxes may be drawn; empty is always allowed and means the default.
var (
	strokeWidths = []string{"bold", "extra"}
	strokeStyles = []string{"solid", "dashed", "dotted"}
	edgeStyles   = []string{"straight", "orthogonal", "curved", "bus"}
	arrowHeads   = []string{"none", "arrow", "triangle", "dot", "bar"}
	boxCorners   = []string{"round", "sharp"}
)

// oneOf checks an optional field against the values it may take.
func (v *validator) oneOf(where, field, val string, allowed []string) {
	if val != "" && !slices.Contains(allowed, val) {
		v.add("%s: %s %q must be one of %s", where, field, val, strings.Join(allowed, ", "))
	}
}

// color checks a colour that will be written into an inline style: only
// #rgb or #rrggbb, so nothing else can reach the CSS.
func (v *validator) color(where, field, c string) {
	if c != "" && !colorRe.MatchString(c) {
		v.add("%s: %s %q must be #rgb or #rrggbb", where, field, c)
	}
}

func (v *validator) board(b *models.Board) {
	if b.Version != models.BoardFormatVersion {
		v.add("board: version is %d, this build reads version %d", b.Version, models.BoardFormatVersion)
	}
	v.id("board", b.ID)
	switch b.NodeStyle {
	case "", "card", "icon":
	default:
		v.add("board: nodeStyle %q must be card or icon", b.NodeStyle)
	}
	switch b.Layout {
	case "", "grid", "layered-lr", "layered-tb":
	default:
		v.add("board: layout %q must be grid, layered-lr or layered-tb", b.Layout)
	}
	switch b.EdgeStyle {
	case "", "straight", "orthogonal", "curved", "bus":
	default:
		v.add("board: edgeStyle %q must be straight, orthogonal, curved or bus", b.EdgeStyle)
	}
	switch b.EdgeColors {
	case "", "protocol", "plain":
	default:
		v.add("board: edgeColors %q must be protocol or plain", b.EdgeColors)
	}
	if b.Name == "" {
		v.add("board: name is required")
	}
	v.text("board", "name", b.Name)
	if len(b.Elements) > MaxElements {
		v.add("board: %d elements, limit %d", len(b.Elements), MaxElements)
		return
	}
	if len(b.Relations) > MaxRelations {
		v.add("board: %d relations, limit %d", len(b.Relations), MaxRelations)
		return
	}
	if len(b.Workflows) > MaxWorkflows {
		v.add("board: %d workflows, limit %d", len(b.Workflows), MaxWorkflows)
		return
	}

	transformIDs := map[string]bool{}
	v.transforms("board", b.Transforms, transformIDs)

	elems := make(map[string]*models.BoardElement, len(b.Elements))
	for i := range b.Elements {
		e := &b.Elements[i]
		where := fmt.Sprintf("element %q", e.ID)
		if !v.id(fmt.Sprintf("element #%d", i+1), e.ID) {
			continue
		}
		if elems[e.ID] != nil {
			v.add("%s: duplicate id", where)
			continue
		}
		elems[e.ID] = e
		v.element(where, e, transformIDs)
	}
	v.hierarchy(elems)

	relIDs := map[string]bool{}
	for i := range b.Relations {
		r := &b.Relations[i]
		where := fmt.Sprintf("relation %q", r.ID)
		if !v.id(fmt.Sprintf("relation #%d", i+1), r.ID) {
			continue
		}
		if relIDs[r.ID] {
			v.add("%s: duplicate id", where)
			continue
		}
		relIDs[r.ID] = true
		if elems[r.From] == nil {
			v.add("%s: from %q is not an element on this board", where, r.From)
		}
		if elems[r.To] == nil {
			v.add("%s: to %q is not an element on this board", where, r.To)
		}
		v.relation(where, r, transformIDs)
	}

	wfIDs := map[string]bool{}
	for i := range b.Workflows {
		w := &b.Workflows[i]
		where := fmt.Sprintf("workflow %q", w.ID)
		if !v.id(fmt.Sprintf("workflow #%d", i+1), w.ID) {
			continue
		}
		if wfIDs[w.ID] {
			v.add("%s: duplicate id", where)
			continue
		}
		wfIDs[w.ID] = true
		if elems[w.Entry] == nil {
			v.add("%s: entry %q is not an element on this board", where, w.Entry)
		}
		v.workflow(where, w, transformIDs)
	}

	x := newBoardIndex()
	v.own(x, "the board", b.Transforms, 0)
	if v.index(x, contents{b.Elements, b.Relations, b.Workflows}, 0) {
		v.versions(x, b.Elements)
	}
}

// hierarchy checks parents exist, levels never get shallower going down, and
// there are no cycles or trees deeper than MaxDepth.
func (v *validator) hierarchy(elems map[string]*models.BoardElement) {
	for id, e := range elems {
		if e.ParentID == "" {
			continue
		}
		p := elems[e.ParentID]
		if p == nil {
			v.add("element %q: parentId %q is not an element on this board", id, e.ParentID)
			continue
		}
		if li, pi := levelIndex(e.Level), levelIndex(p.Level); li >= 0 && pi >= 0 && li < pi {
			v.add("element %q: a %s cannot sit inside a %s", id, e.Level, p.Level)
		}
		// depth counts levels on the path from the root to e, inclusive.
		depth := 2
		for cur := p; cur != nil && cur.ParentID != ""; cur = elems[cur.ParentID] {
			depth++
			if cur.ParentID == id || depth > len(elems)+1 {
				v.add("element %q: parent chain is a cycle", id)
				break
			}
			if depth > MaxDepth {
				v.add("element %q: nested deeper than %d levels", id, MaxDepth)
				break
			}
		}
	}
}
