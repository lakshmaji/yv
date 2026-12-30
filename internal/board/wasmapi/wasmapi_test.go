package wasmapi

import (
	"strings"
	"testing"
)

const goodBoard = "id: b\nname: Shop Platform\nversion: 1\nelements:\n  - {id: a, level: context, name: A}\nrelations: []\n"

const component = `{"id":"billing","label":"Billing","kind":"service","level":"container"}`

var png = strings.Repeat("a", 64) + ".png"

func TestCall(t *testing.T) {
	tests := []struct {
		name    string
		op      string
		payload string
		want    []string // substrings the answer holds
		not     []string // substrings it must not
	}{
		{name: "limits", op: "limits", want: []string{`{"maxFileBytes":4194304,"maxIconBytes":524288}`}},
		{name: "parses a board", op: "parse", payload: goodBoard, want: []string{`"board":{"id":"b","name":"Shop Platform"`}, not: []string{`"errors"`}},
		{name: "refuses an unknown key", op: "parse", payload: goodBoard + "shadow: true\n", want: []string{`unknown field \"shadow\"`}, not: []string{`"board"`}},
		{
			name: "writes a board as a file", op: "marshal",
			payload: `{"id":"b","name":"Shop Platform","version":1,"elements":[],"relations":[]}`,
			want:    []string{`"fileName":"shop-platform.board.yaml"`, `name: Shop Platform`},
		},
		{name: "never writes a file it would refuse", op: "marshal", payload: `{"id":"b","name":"B","version":0}`, want: []string{`board is not valid`}, not: []string{`"yaml"`}},
		{name: "marshal of what is not JSON", op: "marshal", payload: "{", want: []string{`read board:`}},
		{name: "accepts an image", op: "icon", payload: "\x89PNG\r\n\x1a\n", want: []string{`"icon":"4c4b6a3b`, `"url":"data:image/png;base64,iVBORw0KGgo="`}},
		{name: "refuses a script in an SVG", op: "icon", payload: `<svg><script/></svg>`, want: []string{`"error":"the SVG contains`}},
		{
			name: "saves a component", op: "saveComponent",
			payload: `{"list":[],"component":` + component + `,"icons":[]}`,
			want:    []string{`"list":[{"id":"billing"`}, not: []string{`"errors"`},
		},
		{
			name: "sorts the list by label", op: "saveComponent",
			payload: `{"list":[{"id":"z","label":"zeta","kind":"db","level":"container"}],"component":` + component + `}`,
			want:    []string{`"list":[{"id":"billing"`},
		},
		{
			name: "never stores the derived URL", op: "saveComponent",
			payload: `{"list":[],"component":{"id":"a","label":"A","kind":"db","level":"container","iconUrl":"data:x"}}`,
			not:     []string{"iconUrl"},
		},
		{
			name: "takes an icon the host holds", op: "saveComponent",
			payload: `{"component":{"id":"a","label":"A","kind":"db","level":"container","icon":"` + png + `"},"icons":["` + png + `"]}`,
			want:    []string{`"icon":"` + png + `"`}, not: []string{`"errors"`},
		},
		{
			name: "refuses an icon it does not", op: "saveComponent",
			payload: `{"component":{"id":"a","label":"A","kind":"db","level":"container","icon":"` + png + `"},"icons":[]}`,
			want:    []string{"is not stored", `"list":null`},
		},
		{
			name: "refuses an unknown kind", op: "saveComponent",
			payload: `{"component":{"id":"a","label":"A","kind":"spaceship","level":"container"}}`,
			want:    []string{`kind \"spaceship\"`, `"list":null`},
		},
		{
			name: "releases the icon of a deleted component", op: "deleteComponent",
			payload: `{"id":"a","list":[{"id":"a","label":"A","kind":"db","level":"container","icon":"` + png + `"}]}`,
			want:    []string{`"list":[]`, `"released":"` + png + `"`},
		},
		{name: "deleting what is not there", op: "deleteComponent", payload: `{"id":"x","list":[]}`, want: []string{`no component \"x\"`}},
		{name: "an operation nobody has", op: "format", want: []string{`{"error":"unknown operation \"format\""}`}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := string(Call(tc.op, []byte(tc.payload)))
			for _, w := range tc.want {
				if !strings.Contains(got, w) {
					t.Errorf("Call(%s) = %s\nwant it to hold %s", tc.op, got, w)
				}
			}
			for _, n := range tc.not {
				if strings.Contains(got, n) {
					t.Errorf("Call(%s) = %s\nwant it without %s", tc.op, got, n)
				}
			}
		})
	}
}

func TestCallRecoversFromAPanic(t *testing.T) {
	operations["boom"] = func([]byte) any { panic("kaboom") }
	t.Cleanup(func() { delete(operations, "boom") })

	if got := string(Call("boom", nil)); got != `{"error":"boom failed: kaboom"}` {
		t.Errorf("Call = %s", got)
	}
}
