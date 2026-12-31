package board

import (
	"os"
	"reflect"
	"testing"

	"yv/internal/models"
)

// specExample is the complete example in docs/board.md. It is read from the
// docs tree rather than copied here: a specification that drifts from the
// parser is worse than none, and the only way to stop that is to make the
// parser read it.
const specExample = "../../docs/examples/board.yaml"

func TestDocumentedExample(t *testing.T) {
	data, err := os.ReadFile(specExample)
	if err != nil {
		t.Fatalf("the documented example is missing: %v", err)
	}
	res := Parse(data)
	if len(res.Errors) > 0 {
		t.Fatalf("the documented example is rejected: %v", res.Errors)
	}
	b := res.Board

	if b.ID != "orders" || b.Name != "Orders" || b.Version != 1 || b.Description == "" || b.NodeStyle != "icon" {
		t.Errorf("board header: got %q %q v%d %q style %q", b.ID, b.Name, b.Version, b.Description, b.NodeStyle)
	}
	if b.Layout != "layered-lr" || b.EdgeStyle != "orthogonal" || b.EdgeColors != "" || b.FillComponents == nil || !*b.FillComponents {
		t.Errorf("look: layout %q edgeStyle %q edgeColors %q fillComponents %v", b.Layout, b.EdgeStyle, b.EdgeColors, b.FillComponents)
	}
	if len(b.Elements) != 12 || len(b.Relations) != 9 || len(b.Workflows) != 1 || len(b.Transforms) != 1 {
		t.Fatalf("counts: %d elements, %d relations, %d workflows, %d transforms",
			len(b.Elements), len(b.Relations), len(b.Workflows), len(b.Transforms))
	}

	el := map[string]int{}
	for i, e := range b.Elements {
		el[e.ID] = i
	}
	// Every field the doc shows must survive parsing; a silently ignored key
	// is exactly the failure this guards.
	elementCases := []struct {
		id, parent, level, catalog string
	}{
		{"customer", "", "context", "generic.person"},
		{"gateway", "orders-system", "container", "aws.api-gateway"},
		{"handler", "api", "component", "generic.component"},
		{"events", "orders-system", "container", "generic.nats"},
	}
	for _, tc := range elementCases {
		e := b.Elements[el[tc.id]]
		if e.ParentID != tc.parent || e.Level != tc.level || e.CatalogID != tc.catalog {
			t.Errorf("%s: got parent %q level %q catalog %q", tc.id, e.ParentID, e.Level, e.CatalogID)
		}
	}
	if p := b.Elements[el["mailer"]].BirdsEye; p == nil || p.X != 600 || p.Y != -40 {
		t.Errorf("mailer birdsEye: %+v", p)
	}
	api := b.Elements[el["api"]]
	if api.Technology != "Go" || api.Props["replicas"] != float64(3) { // numbers decode as JSON numbers
		t.Errorf("api: technology %q props %v", api.Technology, api.Props)
	}
	if api.Fill != "#ffec99" || api.Stroke != "" {
		t.Errorf("api colours: fill %q stroke %q", api.Fill, api.Stroke)
	}
	if db := b.Elements[el["db"]]; db.Fill != "transparent" || db.Corners != "sharp" {
		t.Errorf("db look: fill %q corners %q", db.Fill, db.Corners)
	}

	if api.VersionName != "version 2" || len(api.Versions) != 2 || api.Versions[1].Name != "version 2" || api.Versions[1].Component != nil {
		t.Fatalf("api versions: drawn %q, %+v", api.VersionName, api.Versions)
	}
	first := api.Versions[0]
	if first.Name != "version 1" || first.Component == nil || first.Component.Technology != "Node.js" ||
		len(first.Elements) != 1 || first.Elements[0].ParentID != "api" ||
		len(first.Relations) != 1 || first.Relations[0].From != "express" ||
		len(first.Workflows) != 1 || first.Workflows[0].Entry != "express" {
		t.Errorf("api version 1: %+v", first)
	}

	gw := b.Elements[el["gateway"]].Transforms
	if len(gw) != 1 || gw[0].Name != "Stamp a request id" ||
		!reflect.DeepEqual(gw[0].Ops[0].Args, map[string]any{"name": "X-Request-Id", "value": "$id"}) {
		t.Errorf("gateway transform: %+v", gw)
	}
	price := b.Elements[el["handler"]].Transforms[0]
	if price.When == "" || price.Script == "" || len(price.Ops) != 0 {
		t.Errorf("handler script transform: %+v", price)
	}

	rels := map[string]int{}
	for i, r := range b.Relations {
		rels[r.ID] = i
	}
	if r := b.Relations[rels["r-customer-gateway"]]; r.Protocol != "https" || r.Label != "POST /orders" || r.Color != "#bc8cff" ||
		!reflect.DeepEqual(r.Route, &models.BoardRoute{
			From: &models.BoardPort{Side: "right", At: 0.5},
			Via:  []models.BoardPoint{{X: -20, Y: -60}, {X: 20, Y: -60}},
		}) {
		t.Errorf("r-customer-gateway: %+v", r)
	}
	groupCases := []struct{ id, mode, group string }{
		{"r-events-mailer", "async", ""},
		{"r-events-billing-1", "async", "billing"},
		{"r-events-billing-2", "async", "billing"},
	}
	for _, tc := range groupCases {
		if r := b.Relations[rels[tc.id]]; r.Mode != tc.mode || r.Group != tc.group {
			t.Errorf("%s: mode %q group %q, want %q %q", tc.id, r.Mode, r.Group, tc.mode, tc.group)
		}
	}
	sso := b.Relations[rels["r-handler-sso"]]
	if sso.StrokeWidth != "bold" || sso.StrokeStyle != "dotted" || sso.EdgeStyle != "curved" || sso.StartHead != "dot" || sso.EndHead != "arrow" {
		t.Errorf("r-handler-sso look: width %q style %q edge %q heads %q→%q", sso.StrokeWidth, sso.StrokeStyle, sso.EdgeStyle, sso.StartHead, sso.EndHead)
	}
	if r := b.Relations[rels["r-handler-db"]]; r.EdgeStyle != "bus" {
		t.Errorf("r-handler-db edgeStyle %q, want bus", r.EdgeStyle)
	}
	if r := b.Relations[rels["r-handler-events"]]; len(r.Transforms) != 1 || r.Transforms[0].Ops[0].Op != "setField" {
		t.Errorf("r-handler-events transforms: %+v", r.Transforms)
	}

	w := b.Workflows[0]
	if w.Entry != "customer" || w.Seed != 42 || w.Request.Kind != "request" ||
		w.Request.Headers["authorization"] != "Bearer demo" || len(w.Transforms) != 1 {
		t.Errorf("workflow: %+v", w)
	}
	if !reflect.DeepEqual(w.Request.Body, map[string]any{"items": []any{"book", "pen"}}) {
		t.Errorf("workflow body: %#v", w.Request.Body)
	}
}

// TestDocumentedExampleRoundTrips pins that exporting the example and reading
// it back loses nothing, so the doc's file and an exported file agree.
func TestDocumentedExampleRoundTrips(t *testing.T) {
	data, err := os.ReadFile(specExample)
	if err != nil {
		t.Fatal(err)
	}
	res := Parse(data)
	if len(res.Errors) > 0 {
		t.Fatal(res.Errors)
	}
	b := res.Board
	out, err := Marshal(b)
	if err != nil {
		t.Fatal(err)
	}
	again := Parse(out)
	if len(again.Errors) > 0 {
		t.Fatalf("an exported example does not re-import: %v", again.Errors)
	}
	if !reflect.DeepEqual(b, again.Board) {
		t.Errorf("round trip changed the board:\n%+v\n%+v", b, again.Board)
	}
}
