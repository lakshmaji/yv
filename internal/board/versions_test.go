package board

import (
	"fmt"
	"reflect"
	"strings"
	"testing"

	"yv/internal/models"
)

// versionedBoard is validBoard with a second version of the API: "version 2",
// drawn, has a handler inside; "version 1", stored, had a servlet.
func versionedBoard() models.Board {
	b := validBoard()
	b.Elements = append(b.Elements, models.BoardElement{ID: "handler", ParentID: "api", Level: "component", Name: "Handler"})
	b.Relations = append(b.Relations, models.BoardRelation{ID: "r-handler", From: "handler", To: "db"})
	b.Elements[1].VersionName = "version 2"
	b.Elements[1].Versions = []models.ComponentVersion{
		{
			Name: "version 1",
			Component: &models.VersionedComponent{
				Name: "API", CatalogID: "aws.alb",
				Transforms: []models.Transform{{ID: "t-api", Ops: []models.TransformOp{op("log")}}},
			},
			Elements:  []models.BoardElement{{ID: "servlet", ParentID: "api", Level: "component", Name: "Servlet"}},
			Relations: []models.BoardRelation{{ID: "r1", From: "api", To: "db"}, {ID: "r-servlet", From: "servlet", To: "db"}},
			Workflows: []models.Workflow{{ID: "w-servlet", Name: "Old checkout", Entry: "servlet"}},
		},
		{Name: "version 2"},
	}
	return b
}

// stored is the API's parked version in versionedBoard.
func stored(b *models.Board) *models.ComponentVersion { return &b.Elements[1].Versions[0] }

func TestValidateAcceptsVersions(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(b *models.Board)
	}{
		{"two versions of a component", func(*models.Board) {}},
		{"a name for the only version", func(b *models.Board) { b.Elements[2].VersionName = "beta" }},
		{"a stored workflow whose drawn twin now starts outside", func(b *models.Board) {
			b.Workflows = append(b.Workflows, models.Workflow{ID: "w-servlet", Name: "Moved", Entry: "db"})
		}},
		{"a stored arrow to a box held only in another component's version", func(b *models.Board) {
			b.Elements[2].Versions = []models.ComponentVersion{
				{Name: "version 1"},
				{Name: "next", Component: &models.VersionedComponent{Name: "DB"},
					Elements: []models.BoardElement{{ID: "replica", ParentID: "db", Level: "component", Name: "Replica"}}},
			}
			stored(b).Relations = append(stored(b).Relations, models.BoardRelation{ID: "r-x", From: "servlet", To: "replica"})
		}},
		{"versions inside a stored version", func(b *models.Board) {
			stored(b).Elements[0].Versions = []models.ComponentVersion{
				{Name: "version 1"},
				{Name: "next", Component: &models.VersionedComponent{Name: "Servlet 2"}},
			}
		}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := versionedBoard()
			tc.mutate(&b)
			if errs := Validate(&b); errs != nil {
				t.Errorf("Validate(%s) = %q, want nil", tc.name, errs)
			}
		})
	}
}

func TestValidateRejectsVersions(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(b *models.Board)
		want   string
	}{
		{"the drawn one not listed", func(b *models.Board) { b.Elements[1].Versions = b.Elements[1].Versions[:1] },
			`element "api": versions must list the drawn one, "version 2"`},
		{"the drawn one holding content", func(b *models.Board) { b.Elements[1].Versions[1].Workflows = stored(b).Workflows },
			`version "version 2": is the version drawn, so it is listed by name alone`},
		{"a stored one without its component", func(b *models.Board) { stored(b).Component = nil },
			`version "version 1": needs its component`},
		{"two of one name", func(b *models.Board) {
			b.Elements[1].Versions = append(b.Elements[1].Versions, *stored(b))
		}, `version "version 1": another version has this name`},
		{"one without a name", func(b *models.Board) { stored(b).Name = "" }, `element "api": version #1 needs a name`},
		{"more than the limit", func(b *models.Board) {
			for i := 0; i < MaxVersions; i++ {
				b.Elements[1].Versions = append(b.Elements[1].Versions, models.ComponentVersion{Name: fmt.Sprint(i)})
			}
		}, "22 versions, limit 20"},
		{"a long version name", func(b *models.Board) { b.Elements[2].VersionName = strings.Repeat("x", MaxTextLen+1) },
			"versionName is 513 characters"},
		{"a stored component without a name", func(b *models.Board) { stored(b).Component.Name = "" },
			`version "version 1": name is required`},
		{"a stored colour that is not one", func(b *models.Board) { stored(b).Component.Fill = "red" }, `fill "red"`},
		{"a stored box outside the component", func(b *models.Board) { stored(b).Elements[0].ParentID = "db" },
			`element "servlet": parentId "db" is not inside "api"`},
		{"a stored box shallower than the component", func(b *models.Board) { stored(b).Elements[0].Level = "context" },
			"a context cannot sit inside a container"},
		{"a box that is elsewhere in the drawn version", func(b *models.Board) {
			stored(b).Elements = append(stored(b).Elements, models.BoardElement{ID: "handler", ParentID: "servlet", Level: "component", Name: "H"})
		}, `element "handler": is inside "api" in one version and "servlet" in another`},
		{"stored boxes in a loop", func(b *models.Board) {
			stored(b).Elements = []models.BoardElement{
				{ID: "a", ParentID: "b", Level: "component", Name: "A"},
				{ID: "b", ParentID: "a", Level: "component", Name: "B"},
			}
		}, "or in a loop"},
		{"a stored id twice", func(b *models.Board) { stored(b).Elements = append(stored(b).Elements, stored(b).Elements[0]) },
			`element "servlet": duplicate id`},
		{"the component's own id inside it", func(b *models.Board) { stored(b).Elements[0].ID = "api" },
			`element "api": duplicate id`},
		{"a stored arrow from elsewhere", func(b *models.Board) {
			stored(b).Relations = append(stored(b).Relations, models.BoardRelation{ID: "r-x", From: "sys", To: "db"})
		}, `does not come from "api" or reach inside it`},
		{"a stored arrow to a box only the drawn version has", func(b *models.Board) {
			stored(b).Relations = append(stored(b).Relations, models.BoardRelation{ID: "r-x", From: "servlet", To: "handler"})
		}, `to "handler" is not an element in this version or outside "api"`},
		{"a stored arrow to nothing", func(b *models.Board) { stored(b).Relations[1].To = "ghost" }, `to "ghost" is not an element`},
		{"a stored arrow joining other boxes", func(b *models.Board) { stored(b).Relations[0].To = "sys" },
			`relation "r1": joins different boxes in different versions`},
		{"a stored arrow style", func(b *models.Board) { stored(b).Relations[0].Protocol = "HTTP/2" }, `protocol "HTTP/2"`},
		{"a stored arrow twice", func(b *models.Board) { stored(b).Relations = append(stored(b).Relations, stored(b).Relations[0]) },
			`relation "r1": duplicate id`},
		{"a stored workflow starting outside", func(b *models.Board) { stored(b).Workflows[0].Entry = "db" },
			`workflow "w-servlet": entry "db" is not inside "api"`},
		{"a stored workflow without a name", func(b *models.Board) { stored(b).Workflows[0].Name = "" },
			`workflow "w-servlet": name is required`},
		{"a stored transform id used elsewhere", func(b *models.Board) { stored(b).Component.Transforms[0].ID = "t-board" },
			"duplicate transform id, also on the board"},
		{"a stored transform id twice", func(b *models.Board) {
			c := stored(b).Component
			c.Transforms = append(c.Transforms, c.Transforms[0])
		}, `transform "t-api": duplicate transform id`},
		{"a stored version inside a stored version", func(b *models.Board) {
			stored(b).Elements[0].Versions = []models.ComponentVersion{{Name: "version 1"}, {Name: "next"}}
		}, `element "servlet" version "next": needs its component`},
		{"stored boxes counted toward the limit", func(b *models.Board) {
			for i := 0; i < MaxElements; i++ {
				stored(b).Elements = append(stored(b).Elements, models.BoardElement{ID: fmt.Sprint("x", i), ParentID: "api", Level: "component", Name: "X"})
			}
		}, "over 2000 elements with stored versions"},
		{"versions nested past the depth limit", func(b *models.Board) {
			versions := []models.ComponentVersion{{Name: "version 1"}}
			for i := 0; i <= MaxDepth; i++ {
				versions = []models.ComponentVersion{{Name: "version 1"}, {
					Name: "next", Component: &models.VersionedComponent{Name: "N"},
					Elements: []models.BoardElement{{ID: fmt.Sprint("n", i), ParentID: "api", Level: "component", Name: "N", Versions: versions}},
				}}
			}
			b.Elements[2].Versions = versions
		}, "versions are nested more than 8 deep"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := versionedBoard()
			tc.mutate(&b)
			errs := Validate(&b)
			for _, e := range errs {
				if strings.Contains(e, tc.want) {
					return
				}
			}
			t.Errorf("Validate(%s) = %q, want an error with %q", tc.name, errs, tc.want)
		})
	}
}

// Export then import keeps every version.
func TestVersionsRoundTrip(t *testing.T) {
	b := versionedBoard()
	data, err := Marshal(&b)
	if err != nil {
		t.Fatalf("Marshal(versioned) = %v", err)
	}
	res := Parse(data)
	if len(res.Errors) > 0 {
		t.Fatalf("Parse(Marshal(versioned)) errors %q", res.Errors)
	}
	if !reflect.DeepEqual(res.Board.Elements, b.Elements) {
		t.Errorf("Parse(Marshal(versioned)) elements = %+v, want %+v", res.Board.Elements, b.Elements)
	}
}
