package board

import (
	"cmp"
	"fmt"

	"yv/internal/models"
)

// A box's versions are kept on it: the drawn one is the board itself, the
// others hold the box's details, what was inside it, the connections it made
// and the workflows that started inside. Switching one in is a click away,
// so each is checked as if it were drawn.

// MaxVersions bounds the versions of one box.
const MaxVersions = 20

// firstVersion is what a box's only version is called.
const firstVersion = "version 1"

// contents is the board as drawn, or what one stored version holds.
type contents struct {
	elements  []models.BoardElement
	relations []models.BoardRelation
	workflows []models.Workflow
}

// boardIndex is what every version must agree on: a box keeps its parent, an
// arrow its ends and a transform the thing it is on. Then no choice of
// versions can put two of one id on the board.
type boardIndex struct {
	parents map[string]string    // element id → parent id
	ends    map[string][2]string // relation id → from, to
	owners  map[string]string    // transform id → what it is on

	elements, relations, workflows int
}

func newBoardIndex() *boardIndex {
	return &boardIndex{parents: map[string]string{}, ends: map[string][2]string{}, owners: map[string]string{}}
}

// depth is how many levels down id sits, the top being 1. It stops just past
// MaxDepth, which also ends a loop.
func (x *boardIndex) depth(id string) int {
	d := 1
	for p := x.parents[id]; p != "" && d <= MaxDepth; p = x.parents[p] {
		d++
	}
	return d
}

// under reports whether id is ancestor or sits anywhere inside it.
func (x *boardIndex) under(id, ancestor string) bool {
	for i := 0; id != "" && i <= MaxDepth; i++ {
		if id == ancestor {
			return true
		}
		id = x.parents[id]
	}
	return false
}

// index records c and everything stored in it; depth is 0 for the board as
// drawn, whose own duplicates are reported by the caller. It reports false
// once the board holds more than it may, which also bounds the recursion.
func (v *validator) index(x *boardIndex, c contents, depth int) bool {
	x.elements += len(c.elements)
	x.relations += len(c.relations)
	x.workflows += len(c.workflows)
	for _, limit := range []struct {
		what      string
		have, max int
	}{{"elements", x.elements, MaxElements}, {"relations", x.relations, MaxRelations}, {"workflows", x.workflows, MaxWorkflows}} {
		if limit.have > limit.max {
			v.add("board: over %d %s with stored versions", limit.max, limit.what)
			return false
		}
	}
	if depth > MaxDepth {
		v.add("board: versions are nested more than %d deep", MaxDepth)
		return false
	}
	// Everything at this depth is recorded before going down, so a stored
	// version is compared with the board as drawn, not the other way round.
	for i := range c.elements {
		e := &c.elements[i]
		if p, ok := x.parents[e.ID]; !ok {
			x.parents[e.ID] = e.ParentID
		} else if p != e.ParentID && depth > 0 {
			v.add("element %q: is inside %q in one version and %q in another", e.ID, p, e.ParentID)
		}
		v.own(x, fmt.Sprintf("element %q", e.ID), e.Transforms, depth)
	}
	for i := range c.relations {
		r := &c.relations[i]
		ends := [2]string{r.From, r.To}
		if was, ok := x.ends[r.ID]; !ok {
			x.ends[r.ID] = ends
		} else if was != ends && depth > 0 {
			v.add("relation %q: joins different boxes in different versions", r.ID)
		}
		v.own(x, fmt.Sprintf("relation %q", r.ID), r.Transforms, depth)
	}
	for i := range c.workflows {
		w := &c.workflows[i]
		v.own(x, fmt.Sprintf("workflow %q", w.ID), w.Transforms, depth)
	}
	for i := range c.elements {
		e := &c.elements[i]
		for j := range e.Versions {
			s := &e.Versions[j]
			if s.Component != nil {
				v.own(x, fmt.Sprintf("element %q", e.ID), s.Component.Transforms, depth+1)
			}
			if !v.index(x, contents{s.Elements, s.Relations, s.Workflows}, depth+1) {
				return false
			}
		}
	}
	return true
}

// own records what each transform is on: one id on two things would collide
// when the versions holding them are drawn together.
func (v *validator) own(x *boardIndex, owner string, ts []models.Transform, depth int) {
	for _, t := range ts {
		if was, ok := x.owners[t.ID]; !ok {
			x.owners[t.ID] = owner
		} else if was != owner && depth > 0 {
			v.add("%s transform %q: duplicate transform id, also on %s", owner, t.ID, was)
		}
	}
}

// versions checks every box's version names, and each stored version as if it
// were drawn.
func (v *validator) versions(x *boardIndex, elements []models.BoardElement) {
	for i := range elements {
		e := &elements[i]
		v.text(fmt.Sprintf("element %q", e.ID), "versionName", e.VersionName)
		if len(e.Versions) == 0 {
			continue
		}
		if len(e.Versions) > MaxVersions {
			v.add("element %q: %d versions, limit %d", e.ID, len(e.Versions), MaxVersions)
			continue
		}
		drawn := cmp.Or(e.VersionName, firstVersion)
		names := map[string]bool{}
		for j := range e.Versions {
			s := &e.Versions[j]
			where := fmt.Sprintf("element %q version %q", e.ID, s.Name)
			if s.Name == "" {
				v.add("element %q: version #%d needs a name", e.ID, j+1)
			} else if names[s.Name] {
				v.add("%s: another version has this name", where)
				continue
			}
			names[s.Name] = true
			v.text(where, "name", s.Name)
			switch {
			case s.Name == drawn:
				if s.Component != nil || len(s.Elements)+len(s.Relations)+len(s.Workflows) > 0 {
					v.add("%s: is the version drawn, so it is listed by name alone", where)
				}
			case s.Component == nil:
				v.add("%s: needs its component", where)
			default:
				v.stored(x, e, where, s)
				v.versions(x, s.Elements)
			}
		}
		if !names[drawn] {
			v.add("element %q: versions must list the drawn one, %q", e.ID, drawn)
		}
	}
}

// stored checks what version s would put on the board in place of what is
// inside e.
func (v *validator) stored(x *boardIndex, e *models.BoardElement, where string, s *models.ComponentVersion) {
	transforms := map[string]bool{}
	v.details(where, s.Component, transforms)

	// Inside the box: a tree under it, no shallower, within MaxDepth.
	inside := make(map[string]*models.BoardElement, len(s.Elements))
	for i := range s.Elements {
		el := &s.Elements[i]
		if !v.id(fmt.Sprintf("%s element #%d", where, i+1), el.ID) {
			continue
		}
		if el.ID == e.ID || inside[el.ID] != nil {
			v.add("%s element %q: duplicate id", where, el.ID)
			continue
		}
		inside[el.ID] = el
		v.element(fmt.Sprintf("%s element %q", where, el.ID), el, transforms)
	}
	for i := range s.Elements {
		el := &s.Elements[i]
		if inside[el.ID] != el {
			continue
		}
		parent := e
		if el.ParentID != e.ID {
			parent = inside[el.ParentID]
		}
		if parent == nil {
			v.add("%s element %q: parentId %q is not inside %q in this version", where, el.ID, el.ParentID, e.ID)
			continue
		}
		if li, pi := levelIndex(el.Level), levelIndex(parent.Level); li >= 0 && pi >= 0 && li < pi {
			v.add("%s element %q: a %s cannot sit inside a %s", where, el.ID, el.Level, parent.Level)
		}
		// Walk up to the box: a loop never arrives, and a long chain is too deep.
		depth := x.depth(e.ID) + 1
		for p := el.ParentID; p != e.ID && inside[p] != nil && depth <= MaxDepth; p = inside[p].ParentID {
			depth++
		}
		if depth > MaxDepth {
			v.add("%s element %q: nested deeper than %d levels, or in a loop", where, el.ID, MaxDepth)
		}
	}

	seen := map[string]bool{}
	for i := range s.Relations {
		r := &s.Relations[i]
		rwhere := fmt.Sprintf("%s relation %q", where, r.ID)
		if !v.id(fmt.Sprintf("%s relation #%d", where, i+1), r.ID) {
			continue
		}
		if seen[r.ID] {
			v.add("%s: duplicate id", rwhere)
			continue
		}
		seen[r.ID] = true
		v.relation(rwhere, r, transforms)
		// A version takes the box's own arrows and any reaching inside it;
		// arrows into the box itself stay on the board.
		if r.From != e.ID && inside[r.From] == nil && inside[r.To] == nil {
			v.add("%s: does not come from %q or reach inside it", rwhere, e.ID)
		}
		for _, end := range []struct{ name, id string }{{"from", r.From}, {"to", r.To}} {
			_, known := x.parents[end.id]
			if end.id != e.ID && inside[end.id] == nil && (!known || x.under(end.id, e.ID)) {
				v.add("%s: %s %q is not an element in this version or outside %q", rwhere, end.name, end.id, e.ID)
			}
		}
	}

	wfIDs := map[string]bool{}
	for i := range s.Workflows {
		w := &s.Workflows[i]
		wwhere := fmt.Sprintf("%s workflow %q", where, w.ID)
		if !v.id(fmt.Sprintf("%s workflow #%d", where, i+1), w.ID) {
			continue
		}
		if wfIDs[w.ID] {
			v.add("%s: duplicate id", wwhere)
			continue
		}
		wfIDs[w.ID] = true
		v.workflow(wwhere, w, transforms)
		if inside[w.Entry] == nil {
			v.add("%s: entry %q is not inside %q in this version", wwhere, w.Entry, e.ID)
		}
	}
}
