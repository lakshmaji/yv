package board

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestParse(t *testing.T) {
	tests := []struct {
		name      string
		in        string
		wantBoard bool
		wantErr   string
	}{
		{
			name: "minimal board",
			in: `id: b
name: B
version: 1
elements:
  - {id: a, level: context, name: A}
relations: []
`,
			wantBoard: true,
		},
		{name: "not yaml", in: "id: [", wantErr: "parse:"},
		{
			name:    "a key this build does not know is refused, not dropped",
			in:      "id: b\nname: B\nversion: 1\nelements:\n  - {id: a, level: context, name: A, shadow: true}\nrelations: []\n",
			wantErr: `parse: json: unknown field "shadow"`,
		},
		{name: "valid yaml, invalid board", in: "id: b\nname: B\nversion: 1\nelements: [{id: a, level: x, name: A}]\n", wantErr: `level "x"`},
		{name: "oversized", in: strings.Repeat("#", MaxFileBytes+1), wantErr: "limit"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			res := Parse([]byte(tc.in))
			if (res.Board != nil) != tc.wantBoard {
				t.Fatalf("Board set = %v, want %v (errors %v)", res.Board != nil, tc.wantBoard, res.Errors)
			}
			if tc.wantErr != "" && (len(res.Errors) == 0 || !strings.Contains(strings.Join(res.Errors, "\n"), tc.wantErr)) {
				t.Errorf("errors %q do not mention %q", res.Errors, tc.wantErr)
			}
		})
	}
}

func TestWriteReadRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "board.yaml")
	b := validBoard()
	if err := WriteFile(path, &b); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	res := ReadFile(path)
	if res.Board == nil {
		t.Fatalf("ReadFile errors: %v", res.Errors)
	}
	if res.Path != path {
		t.Errorf("Path = %q, want %q", res.Path, path)
	}
	if !reflect.DeepEqual(*res.Board, b) {
		t.Errorf("round trip changed the board:\n got %+v\nwant %+v", *res.Board, b)
	}
}

func TestWriteFileRefusesInvalidBoard(t *testing.T) {
	path := filepath.Join(t.TempDir(), "board.yaml")
	b := validBoard()
	b.Version = 0
	if err := WriteFile(path, &b); err == nil {
		t.Fatal("WriteFile accepted an invalid board")
	}
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Errorf("an invalid board left a file behind: %v", err)
	}
}

func TestReadFileErrors(t *testing.T) {
	dir := t.TempDir()
	big := filepath.Join(dir, "big.yaml")
	if err := os.WriteFile(big, make([]byte, MaxFileBytes+1), 0o644); err != nil {
		t.Fatal(err)
	}
	tests := []struct {
		name string
		path string
		want string
	}{
		{"missing", filepath.Join(dir, "nope.yaml"), "no such file"},
		{"too large", big, "limit"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			res := ReadFile(tc.path)
			if res.Board != nil || len(res.Errors) == 0 || !strings.Contains(res.Errors[0], tc.want) {
				t.Errorf("ReadFile(%s) = %+v, want error mentioning %q", tc.name, res, tc.want)
			}
		})
	}
}
