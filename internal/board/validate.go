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
	"math"
	"regexp"
	"slices"
	"strings"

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
	MaxScriptBytes       = 16 << 10
	MaxTextLen           = 512
	MaxWhenLen           = 512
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
	if len(s) > MaxTextLen {
		v.add("%s: %s is %d bytes, limit %d", where, field, len(s), MaxTextLen)
	}
}

// How an arrow may be drawn; empty is always allowed and means the default.
var (
	strokeWidths = []string{"bold", "extra"}
	strokeStyles = []string{"solid", "dashed", "dotted"}
	edgeStyles   = []string{"straight", "orthogonal", "curved", "bus"}
	arrowHeads   = []string{"none", "arrow", "triangle", "dot", "bar"}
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
		if e.Name == "" {
			v.add("%s: name is required", where)
		}
		v.text(where, "name", e.Name)
		v.text(where, "technology", e.Technology)
		if len(e.Description) > 4*MaxTextLen {
			v.add("%s: description is %d bytes, limit %d", where, len(e.Description), 4*MaxTextLen)
		}
		if levelIndex(e.Level) < 0 {
			v.add("%s: level %q is not one of %v", where, e.Level, Levels)
		}
		if e.CatalogID != "" && !catalogIDRe.MatchString(e.CatalogID) {
			v.add("%s: catalogId %q must look like provider.name", where, e.CatalogID)
		}
		if e.W < 0 || e.H < 0 {
			v.add("%s: size must not be negative", where)
		}
		// Negative is above or left of the parent frame's content, which
		// grows that way to hold it.
		if p := e.BirdsEye; p != nil && (math.IsNaN(p.X) || math.IsNaN(p.Y) || math.Abs(p.X) > MaxCoord || math.Abs(p.Y) > MaxCoord) {
			v.add("%s: birdsEye must be within ±%d", where, MaxCoord)
		}
		v.color(where, "fill", e.Fill)
		v.color(where, "stroke", e.Stroke)
		v.transforms(where, e.Transforms, transformIDs)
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
		if r.From == r.To {
			v.add("%s: connects %q to itself", where, r.From)
		}
		if r.Protocol != "" && !protocolRe.MatchString(r.Protocol) {
			v.add("%s: protocol %q must be a short lowercase token", where, r.Protocol)
		}
		if r.Mode != "" && r.Mode != "async" {
			v.add("%s: mode %q must be empty (sync) or async", where, r.Mode)
		}
		v.text(where, "label", r.Label)
		if r.Color != "" && !colorRe.MatchString(r.Color) {
			v.add("%s: color %q must be #rgb or #rrggbb", where, r.Color)
		}
		v.oneOf(where, "strokeWidth", r.StrokeWidth, strokeWidths)
		v.oneOf(where, "strokeStyle", r.StrokeStyle, strokeStyles)
		v.oneOf(where, "edgeStyle", r.EdgeStyle, edgeStyles)
		v.oneOf(where, "startHead", r.StartHead, arrowHeads)
		v.oneOf(where, "endHead", r.EndHead, arrowHeads)
		if r.Route != nil {
			v.route(where, r.Route)
		}
		if r.Group != "" && !groupRe.MatchString(r.Group) {
			v.add("%s: group %q must be letters, digits, '.', '_' or '-', at most 64", where, r.Group)
		}
		v.transforms(where, r.Transforms, transformIDs)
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
		if w.Name == "" {
			v.add("%s: name is required", where)
		}
		if elems[w.Entry] == nil {
			v.add("%s: entry %q is not an element on this board", where, w.Entry)
		}
		v.transforms(where, w.Transforms, transformIDs)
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

func (v *validator) transforms(where string, ts []models.Transform, seen map[string]bool) {
	if len(ts) > MaxTransformsPerSite {
		v.add("%s: %d transforms, limit %d", where, len(ts), MaxTransformsPerSite)
		return
	}
	for i, t := range ts {
		tw := fmt.Sprintf("%s transform %q", where, t.ID)
		if !v.id(fmt.Sprintf("%s transform #%d", where, i+1), t.ID) {
			continue
		}
		if seen[t.ID] {
			v.add("%s: duplicate transform id", tw)
			continue
		}
		seen[t.ID] = true
		v.text(tw, "name", t.Name)
		if len(t.When) > MaxWhenLen {
			v.add("%s: when is %d bytes, limit %d", tw, len(t.When), MaxWhenLen)
		}
		if len(t.Script) > MaxScriptBytes {
			v.add("%s: script is %d bytes, limit %d", tw, len(t.Script), MaxScriptBytes)
		}
		if len(t.Ops) > MaxOpsPerTransform {
			v.add("%s: %d ops, limit %d", tw, len(t.Ops), MaxOpsPerTransform)
			continue
		}
		if len(t.Ops) == 0 && t.Script == "" {
			v.add("%s: needs at least one op or a script", tw)
		}
		for _, op := range t.Ops {
			if !Ops[op.Op] {
				v.add("%s: unknown op %q", tw, op.Op)
			}
		}
	}
}

var sides = map[string]bool{"left": true, "right": true, "top": true, "bottom": true}

// route checks a hand-drawn arrow: known sides, positions along them in
// 0..1, and a bounded number of finite corners near the middle.
func (v *validator) route(where string, r *models.BoardRoute) {
	for _, end := range []struct {
		name string
		p    *models.BoardPort
	}{{"from", r.From}, {"to", r.To}} {
		if end.p == nil {
			continue
		}
		if !sides[end.p.Side] {
			v.add("%s: route.%s.side %q must be left, right, top or bottom", where, end.name, end.p.Side)
		}
		if math.IsNaN(end.p.At) || end.p.At < 0 || end.p.At > 1 {
			v.add("%s: route.%s.at must be between 0 and 1", where, end.name)
		}
	}
	if len(r.Via) > MaxVia {
		v.add("%s: route has %d corners; at most %d", where, len(r.Via), MaxVia)
	}
	for _, p := range r.Via {
		if math.IsNaN(p.X) || math.IsNaN(p.Y) || math.Abs(p.X) > MaxCoord || math.Abs(p.Y) > MaxCoord {
			v.add("%s: route corners must be within %d of the middle", where, MaxCoord)
			break
		}
	}
}
