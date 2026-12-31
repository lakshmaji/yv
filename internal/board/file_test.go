package board

import (
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"yv/internal/models"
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

func TestFileName(t *testing.T) {
	tests := []struct{ name, in, want string }{
		{"words become a slug", "Shop Platform", "shop-platform.board.yaml"},
		{"a path cannot escape", "  ../../etc/passwd ", "etc-passwd.board.yaml"},
		{"empty falls back", "", "board.board.yaml"},
		{"nothing latin falls back", "日本", "board.board.yaml"},
		{"trailing punctuation is dropped", "API v2!!", "api-v2.board.yaml"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := FileName(tc.in); got != tc.want {
				t.Errorf("FileName(%q) = %q, want %q", tc.in, got, tc.want)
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

// Export never writes a file that Import would refuse.
func TestWriteFileRefuses(t *testing.T) {
	tests := []struct {
		name  string
		spoil func(*models.Board)
		want  string
	}{
		{"an invalid board", func(b *models.Board) { b.Version = 0 }, "board is not valid"},
		{"a file too large to import", func(b *models.Board) {
			// Valid element by element, but over MaxFileBytes together.
			script := strings.Repeat("/", MaxScriptLen)
			for i := range MaxFileBytes/MaxScriptLen + 1 {
				b.Elements = append(b.Elements, models.BoardElement{
					ID: fmt.Sprintf("big%d", i), Level: "context", Name: "Big",
					Transforms: []models.Transform{{ID: fmt.Sprintf("tbig%d", i), Script: script}},
				})
			}
		}, "limit 4194304"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "board.yaml")
			b := validBoard()
			tc.spoil(&b)
			if err := WriteFile(path, &b); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("WriteFile() error = %v, want one mentioning %q", err, tc.want)
			}
			if _, err := os.Stat(path); !os.IsNotExist(err) {
				t.Errorf("a refused board left a file behind: %v", err)
			}
		})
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
