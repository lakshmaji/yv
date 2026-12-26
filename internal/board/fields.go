package board

// The checks on one box, arrow, workflow or transform: its own fields. How
// they join up is validate.go's.

import (
	"fmt"
	"math"

	"yv/internal/models"
)

// element checks one box's own fields; where it sits is checked apart.
func (v *validator) element(where string, e *models.BoardElement, transforms map[string]bool) {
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
	v.transforms(where, e.Transforms, transforms)
}

// relation checks an arrow's own fields; which boxes it may join is the
// caller's to check.
func (v *validator) relation(where string, r *models.BoardRelation, transforms map[string]bool) {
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
	v.transforms(where, r.Transforms, transforms)
}

func (v *validator) workflow(where string, w *models.Workflow, transforms map[string]bool) {
	if w.Name == "" {
		v.add("%s: name is required", where)
	}
	v.transforms(where, w.Transforms, transforms)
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
