package board

import (
	"fmt"
	"math"
	"strings"
	"testing"

	"yv/internal/models"
)

func op(name string) models.TransformOp { return models.TransformOp{Op: name} }

// validBoard is the smallest board exercising every collection.
func validBoard() models.Board {
	return models.Board{
		ID: "shop", Name: "Shop", Version: models.BoardFormatVersion,
		Layout: "layered-lr", EdgeStyle: "orthogonal", EdgeColors: "plain",
		Elements: []models.BoardElement{
			{ID: "sys", Level: "context", Name: "Shop"},
			{ID: "api", ParentID: "sys", Level: "container", Name: "API", CatalogID: "aws.alb", BirdsEye: &models.BoardPoint{X: 12, Y: 0}, Fill: "#1f6feb", Stroke: "#fff"},
			{ID: "db", ParentID: "sys", Level: "container", Name: "DB", Fill: "transparent", Corners: "sharp",
				Transforms: []models.Transform{{ID: "t-db", Ops: []models.TransformOp{op("log")}}}},
		},
		Relations:  []models.BoardRelation{{ID: "r1", From: "api", To: "db", Protocol: "sql", Group: "db.writers-1", Color: "#3fb950", StrokeWidth: "bold", StrokeStyle: "dotted", EdgeStyle: "curved", StartHead: "dot", EndHead: "arrow", Route: &models.BoardRoute{From: &models.BoardPort{Side: "right", At: 0.25}, Via: []models.BoardPoint{{X: -40, Y: 25}, {X: 30, Y: 25}}}}},
		Transforms: []models.Transform{{ID: "t-board", Ops: []models.TransformOp{op("setHeader")}}},
		Workflows:  []models.Workflow{{ID: "w1", Name: "Checkout", Entry: "api"}},
	}
}

func TestValidateAcceptsValidBoard(t *testing.T) {
	b := validBoard()
	if errs := Validate(&b); errs != nil {
		t.Fatalf("Validate(valid) = %v, want nil", errs)
	}
}

// Negative is above or left of the parent frame's content, which grows that
// way to hold it: a box dragged up past its frame's top in the bird's-eye view.
func TestValidateAcceptsBirdsEyeEitherSideOfZero(t *testing.T) {
	tests := []struct {
		name string
		at   models.BoardPoint
	}{
		{"above and left", models.BoardPoint{X: -30, Y: -1}},
		{"at the negative bound", models.BoardPoint{X: -1_000_000, Y: -1_000_000}},
		{"at the positive bound", models.BoardPoint{X: 1_000_000, Y: 1_000_000}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			for _, i := range []int{0, 1} { // top level and inside a frame
				b := validBoard()
				at := tc.at
				b.Elements[i].BirdsEye = &at
				if errs := Validate(&b); errs != nil {
					t.Fatalf("Validate(element %d birdsEye %+v) = %v, want nil", i, tc.at, errs)
				}
			}
		})
	}
}

func TestValidateAcceptsEveryEdgeStyle(t *testing.T) {
	tests := []struct {
		name  string
		style string
	}{
		{"unset", ""},
		{"straight", "straight"},
		{"orthogonal", "orthogonal"},
		{"curved", "curved"},
		{"bus", "bus"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := validBoard()
			b.EdgeStyle = tc.style
			b.Relations[0].EdgeStyle = tc.style
			if errs := Validate(&b); errs != nil {
				t.Fatalf("Validate(edgeStyle %q) = %v, want nil", tc.style, errs)
			}
		})
	}
}

func TestValidateRejects(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(b *models.Board)
		want   string
	}{
		{"wrong version", func(b *models.Board) { b.Version = 2 }, "version is 2"},
		{"missing version", func(b *models.Board) { b.Version = 0 }, "version is 0"},
		{"unknown node style", func(b *models.Board) { b.NodeStyle = "hexagon" }, `nodeStyle "hexagon"`},
		{"bad board id", func(b *models.Board) { b.ID = "has space" }, `id "has space"`},
		{"missing board name", func(b *models.Board) { b.Name = "" }, "board: name is required"},
		{"long board name", func(b *models.Board) { b.Name = strings.Repeat("x", MaxTextLen+1) }, "name is 513 characters"},
		{"duplicate element", func(b *models.Board) { b.Elements = append(b.Elements, b.Elements[0]) }, `element "sys": duplicate id`},
		{"element without name", func(b *models.Board) { b.Elements[0].Name = "" }, `element "sys": name is required`},
		{"unknown level", func(b *models.Board) { b.Elements[0].Level = "galaxy" }, `level "galaxy"`},
		{"bad catalog id", func(b *models.Board) { b.Elements[1].CatalogID = "ALB" }, `catalogId "ALB"`},
		{"element fill not a colour", func(b *models.Board) { b.Elements[1].Fill = "red" }, `element "api": fill "red"`},
		{"element stroke injecting css", func(b *models.Board) { b.Elements[1].Stroke = "#fff;background:url(x)" }, `stroke "#fff;background:url(x)"`},
		{"element stroke transparent", func(b *models.Board) { b.Elements[1].Stroke = "transparent" }, `stroke "transparent"`},
		{"element corners unknown", func(b *models.Board) { b.Elements[1].Corners = "bevel" }, `corners "bevel" must be one of round, sharp`},
		{"negative size", func(b *models.Board) { b.Elements[1].W = -1 }, "size must not be negative"},
		{"dangling parent", func(b *models.Board) { b.Elements[1].ParentID = "ghost" }, `parentId "ghost"`},
		{"level shallower than parent", func(b *models.Board) { b.Elements[0].Level, b.Elements[1].Level = "container", "context" }, "a context cannot sit inside a container"},
		{"parent cycle", func(b *models.Board) { b.Elements[0].ParentID = "api" }, "parent chain is a cycle"},
		{"self parent", func(b *models.Board) { b.Elements[0].ParentID = "sys" }, "parent chain is a cycle"},
		{"relation to ghost", func(b *models.Board) { b.Relations[0].To = "ghost" }, `to "ghost" is not an element`},
		{"relation from ghost", func(b *models.Board) { b.Relations[0].From = "ghost" }, `from "ghost" is not an element`},
		{"self relation", func(b *models.Board) { b.Relations[0].To = "api" }, "connects \"api\" to itself"},
		{"duplicate relation", func(b *models.Board) { b.Relations = append(b.Relations, b.Relations[0]) }, `relation "r1": duplicate id`},
		{"bad protocol", func(b *models.Board) { b.Relations[0].Protocol = "HTTP/2" }, `protocol "HTTP/2"`},
		{"bad layout", func(b *models.Board) { b.Layout = "radial" }, `layout "radial"`},
		{"bad edge style", func(b *models.Board) { b.EdgeStyle = "wavy" }, `edgeStyle "wavy"`},
		{"bad edge colours", func(b *models.Board) { b.EdgeColors = "rainbow" }, `edgeColors "rainbow"`},
		{"colour name", func(b *models.Board) { b.Relations[0].Color = "red" }, `color "red"`},
		{"colour with css", func(b *models.Board) { b.Relations[0].Color = "#fff;background:url(x)" }, `color "#fff;`},
		{"colour too short", func(b *models.Board) { b.Relations[0].Color = "#ff" }, `color "#ff"`},
		{"huge birds-eye", func(b *models.Board) { b.Elements[1].BirdsEye = &models.BoardPoint{X: 0, Y: 2e6} }, "birdsEye must be"},
		{"huge negative birds-eye", func(b *models.Board) { b.Elements[1].BirdsEye = &models.BoardPoint{X: -2e6, Y: 0} }, "birdsEye must be"},
		{"birds-eye NaN", func(b *models.Board) { b.Elements[1].BirdsEye = &models.BoardPoint{X: 0, Y: math.NaN()} }, "birdsEye must be"},
		{"route side unknown", func(b *models.Board) { b.Relations[0].Route.From.Side = "middle" }, `route.from.side "middle"`},
		{"route at past the end", func(b *models.Board) { b.Relations[0].Route.To = &models.BoardPort{Side: "top", At: 1.5} }, "route.to.at must be"},
		{"route at NaN", func(b *models.Board) { b.Relations[0].Route.From.At = math.NaN() }, "route.from.at must be"},
		{"route corner far away", func(b *models.Board) { b.Relations[0].Route.Via[0].X = -2e6 }, "route corners must be"},
		{"route corner NaN", func(b *models.Board) { b.Relations[0].Route.Via[0].Y = math.NaN() }, "route corners must be"},
		{"route with too many corners", func(b *models.Board) { b.Relations[0].Route.Via = make([]models.BoardPoint, MaxVia+1) }, "at most 64"},
		{"group with a space", func(b *models.Board) { b.Relations[0].Group = "order workers" }, `group "order workers"`},
		{"group too long", func(b *models.Board) { b.Relations[0].Group = strings.Repeat("g", 65) }, `group "ggg`},
		{"bad mode", func(b *models.Board) { b.Relations[0].Mode = "sometimes" }, `mode "sometimes"`},
		{"stroke width by number", func(b *models.Board) { b.Relations[0].StrokeWidth = "3" }, `strokeWidth "3" must be one of bold, extra`},
		{"stroke width thin is the default, not a value", func(b *models.Board) { b.Relations[0].StrokeWidth = "thin" }, `strokeWidth "thin"`},
		{"stroke style css", func(b *models.Board) { b.Relations[0].StrokeStyle = "dashed;x" }, `strokeStyle "dashed;x"`},
		{"arrow edge style unknown", func(b *models.Board) { b.Relations[0].EdgeStyle = "zigzag" }, `edgeStyle "zigzag" must be one of straight, orthogonal, curved, bus`},
		{"start head unknown", func(b *models.Board) { b.Relations[0].StartHead = "diamond" }, `startHead "diamond"`},
		{"end head upper case", func(b *models.Board) { b.Relations[0].EndHead = "Arrow" }, `endHead "Arrow"`},
		{"workflow entry ghost", func(b *models.Board) { b.Workflows[0].Entry = "ghost" }, `entry "ghost"`},
		{"workflow without name", func(b *models.Board) { b.Workflows[0].Name = "" }, `workflow "w1": name is required`},
		{"duplicate workflow", func(b *models.Board) { b.Workflows = append(b.Workflows, b.Workflows[0]) }, `workflow "w1": duplicate id`},
		{"unknown op", func(b *models.Board) { b.Transforms[0].Ops[0].Op = "rm -rf" }, `unknown op "rm -rf"`},
		{"empty transform", func(b *models.Board) { b.Transforms[0].Ops = nil }, "needs at least one op or a script"},
		{"duplicate transform id across scopes", func(b *models.Board) { b.Elements[2].Transforms[0].ID = "t-board" }, "duplicate transform id"},
		{"script too large", func(b *models.Board) { b.Transforms[0].Script = strings.Repeat("x", MaxScriptLen+1) }, "script is"},
		{"when too large", func(b *models.Board) { b.Transforms[0].When = strings.Repeat("x", MaxWhenLen+1) }, "when is"},
		{"too many ops", func(b *models.Board) {
			b.Transforms[0].Ops = make([]models.TransformOp, MaxOpsPerTransform+1)
		}, "ops, limit"},
		{"too many transforms", func(b *models.Board) {
			b.Transforms = make([]models.Transform, MaxTransformsPerSite+1)
		}, "transforms, limit"},
		{"too many elements", func(b *models.Board) {
			b.Elements = make([]models.BoardElement, MaxElements+1)
		}, "elements, limit"},
		{"too many relations", func(b *models.Board) {
			b.Relations = make([]models.BoardRelation, MaxRelations+1)
		}, "relations, limit"},
		{"too many workflows", func(b *models.Board) {
			b.Workflows = make([]models.Workflow, MaxWorkflows+1)
		}, "workflows, limit"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := validBoard()
			tc.mutate(&b)
			errs := Validate(&b)
			for _, e := range errs {
				if strings.Contains(e, tc.want) {
					return
				}
			}
			t.Errorf("Validate errors %q do not mention %q", errs, tc.want)
		})
	}
}

// The app's fields stop at so many characters, so a file must hold that many in
// any script: counted in bytes, an accented name that fit could not be exported.
func TestValidateCountsCharacters(t *testing.T) {
	tests := []struct {
		name  string
		limit int
		set   func(b *models.Board, s string)
	}{
		{"board name", 512, func(b *models.Board, s string) { b.Name = s }},
		{"box name", 512, func(b *models.Board, s string) { b.Elements[0].Name = s }},
		{"technology", 512, func(b *models.Board, s string) { b.Elements[0].Technology = s }},
		{"description", 2048, func(b *models.Board, s string) { b.Elements[0].Description = s }},
		{"arrow label", 512, func(b *models.Board, s string) { b.Relations[0].Label = s }},
		{"transform name", 512, func(b *models.Board, s string) { b.Transforms[0].Name = s }},
		{"version name", 512, func(b *models.Board, s string) { b.Elements[0].VersionName = s }},
		{"when", 512, func(b *models.Board, s string) { b.Transforms[0].When = s }},
		{"script", 16384, func(b *models.Board, s string) { b.Transforms[0].Script = s }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := validBoard()
			tc.set(&b, strings.Repeat("é", tc.limit))
			if errs := Validate(&b); errs != nil {
				t.Fatalf("%d characters = %v, want accepted", tc.limit, errs)
			}
			tc.set(&b, strings.Repeat("é", tc.limit+1))
			want := fmt.Sprintf("%d characters, limit %d", tc.limit+1, tc.limit)
			if errs := Validate(&b); len(errs) != 1 || !strings.Contains(errs[0], want) {
				t.Fatalf("%d characters = %v, want %q", tc.limit+1, errs, want)
			}
		})
	}
}

// TestValidateCatalogIDs pins the providers the palette ships, so a tighter
// catalogId rule cannot quietly reject boards that use them.
func TestValidateCatalogIDs(t *testing.T) {
	tests := []struct {
		id string
		ok bool
	}{
		{"aws.alb", true},
		{"generic.payment-terminal", true},
		{"k8s.secret", true},
		{"k8s.api-server", true},
		{"tech.go", true},
		{"tech.cpp", true},
		{"custom.ledger", true},
		{"K8s.pod", false},
		{"tech", false},
		{"tech.c++", false},
	}
	for _, tc := range tests {
		t.Run(tc.id, func(t *testing.T) {
			b := validBoard()
			b.Elements[1].CatalogID = tc.id
			err := Validate(&b)
			if (err == nil) != tc.ok {
				t.Errorf("Validate with catalogId %q: err = %v, want ok = %v", tc.id, err, tc.ok)
			}
		})
	}
}

func TestValidateNodeStyle(t *testing.T) {
	tests := []struct {
		style   string
		wantErr bool
	}{
		{"", false},
		{"card", false},
		{"icon", false},
		{"Icon", true}, // values are exact; a typo should be reported, not guessed at
		{"cards", true},
	}
	for _, tc := range tests {
		t.Run(tc.style, func(t *testing.T) {
			b := validBoard()
			b.NodeStyle = tc.style
			if got := len(Validate(&b)) > 0; got != tc.wantErr {
				t.Errorf("nodeStyle %q: rejected = %v, want %v (%v)", tc.style, got, tc.wantErr, Validate(&b))
			}
		})
	}
}

func TestValidateDepthLimit(t *testing.T) {
	tests := []struct {
		name    string
		depth   int
		wantErr bool
	}{
		{"at limit", MaxDepth, false},
		{"one past limit", MaxDepth + 1, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := validBoard()
			b.Relations, b.Workflows = nil, nil
			b.Elements = nil
			parent := ""
			for i := 0; i < tc.depth; i++ {
				id := "e" + string(rune('a'+i))
				b.Elements = append(b.Elements, models.BoardElement{ID: id, ParentID: parent, Level: "code", Name: id})
				parent = id
			}
			errs := Validate(&b)
			got := false
			for _, e := range errs {
				got = got || strings.Contains(e, "nested deeper")
			}
			if got != tc.wantErr {
				t.Errorf("depth %d: nested-deeper error = %v, want %v (%v)", tc.depth, got, tc.wantErr, errs)
			}
		})
	}
}

// Ops must match frontend/src/types.ts OpName exactly; an op one side knows
// and the other does not either fails import or does nothing at replay.
func TestOpsMatchFrontend(t *testing.T) {
	want := []string{"setHeader", "removeHeader", "setField", "removeField", "setMeta",
		"authCheck", "cacheLookup", "route", "fanOut", "enqueue", "delay", "fail",
		"respond", "rateLimit", "skip", "log"}
	if len(Ops) != len(want) {
		t.Errorf("Ops has %d entries, want %d", len(Ops), len(want))
	}
	for _, name := range want {
		t.Run(name, func(t *testing.T) {
			if !Ops[name] {
				t.Errorf("Ops is missing %q", name)
			}
		})
	}
}

func TestValidateReportsEveryProblem(t *testing.T) {
	b := validBoard()
	b.Name = ""
	b.Relations[0].To = "ghost"
	b.Workflows[0].Entry = "ghost"
	if errs := Validate(&b); len(errs) != 3 {
		t.Errorf("got %d errors %q, want 3", len(errs), errs)
	}
}
