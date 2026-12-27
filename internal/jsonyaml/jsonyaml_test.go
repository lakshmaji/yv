package jsonyaml

import (
	"reflect"
	"strings"
	"testing"
)

type sample struct {
	WorkingDir string            `json:"workingDir"`
	PreCmds    []string          `json:"preCommands,omitempty"`
	Props      map[string]string `json:"props,omitempty"`
}

func TestMarshalUsesJSONTagKeys(t *testing.T) {
	tests := []struct {
		name    string
		in      sample
		want    []string
		notWant []string
	}{
		{
			name:    "camelCase key from json tag",
			in:      sample{WorkingDir: "/src"},
			want:    []string{"workingDir: /src"},
			notWant: []string{"workingdir"},
		},
		{
			name:    "omitempty is honoured",
			in:      sample{WorkingDir: "x"},
			notWant: []string{"preCommands", "props"},
		},
		{
			name: "nested map and list",
			in:   sample{PreCmds: []string{"a"}, Props: map[string]string{"k": "v"}},
			want: []string{"preCommands:", "- a", "props:", "k: v"},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			out, err := Marshal(tc.in)
			if err != nil {
				t.Fatalf("Marshal: %v", err)
			}
			s := string(out)
			for _, w := range tc.want {
				if !strings.Contains(s, w) {
					t.Errorf("output missing %q:\n%s", w, s)
				}
			}
			for _, w := range tc.notWant {
				if strings.Contains(s, w) {
					t.Errorf("output contains %q:\n%s", w, s)
				}
			}
		})
	}
}

// yaml.v3 writes a multi-line string whose first line is blank or indented as a
// block it cannot read back, or reads back without the blank line.
func TestMultiLineStringsSurviveARoundTrip(t *testing.T) {
	tests := []struct {
		name string
		in   string
	}{
		{name: "a blank first line", in: "\necho hi"},
		{name: "two blank first lines", in: "\n\necho hi"},
		{name: "an indented first line", in: "  cd web\nbun install"},
		{name: "a tab on the first line", in: "\tcd web\nbun install"},
		{name: "a blank line before an indented one", in: "\n  echo hi"},
		{name: "a newline alone", in: "\n"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			// Inside a list, as commands are: the block's indentation is what breaks.
			data, err := Marshal([]sample{{PreCmds: []string{tc.in}}})
			if err != nil {
				t.Fatalf("Marshal(%q): %v", tc.in, err)
			}
			var got []sample
			if err := Unmarshal(data, &got); err != nil {
				t.Fatalf("Unmarshal of %q written as %q: %v", tc.in, data, err)
			}
			if want := []sample{{PreCmds: []string{tc.in}}}; !reflect.DeepEqual(got, want) {
				t.Errorf("round trip of %q = %+v, want %+v", tc.in, got, want)
			}
		})
	}
}

// Only what a block would spoil is quoted: scripts stay readable in the file.
func TestAnOrdinaryScriptIsWrittenAsABlock(t *testing.T) {
	data, err := Marshal(sample{PreCmds: []string{"cd web\n  bun install"}})
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	if want := "- |-\n"; !strings.Contains(string(data), want) {
		t.Errorf("Marshal = %q, want it to contain %q", data, want)
	}
}

func TestUnmarshal(t *testing.T) {
	tests := []struct {
		name    string
		in      string
		want    sample
		wantErr bool
	}{
		{name: "exact keys", in: "workingDir: /a\npreCommands: [x]\n", want: sample{WorkingDir: "/a", PreCmds: []string{"x"}}},
		{name: "legacy lowercase keys", in: "workingdir: /b\nprecommands: [y]\n", want: sample{WorkingDir: "/b", PreCmds: []string{"y"}}},
		{name: "JSON is YAML", in: `{"workingDir":"/c"}`, want: sample{WorkingDir: "/c"}},
		// Decoded as a time, it came back as "2024-01-01T00:00:00Z".
		{name: "a date stays as written", in: "workingDir: 2024-01-01\npreCommands: [2024-01-01 10:00:00]", want: sample{WorkingDir: "2024-01-01", PreCmds: []string{"2024-01-01 10:00:00"}}},
		{name: "a date aliased stays as written", in: "workingDir: &d 2024-01-01\npreCommands: [*d]", want: sample{WorkingDir: "2024-01-01", PreCmds: []string{"2024-01-01"}}},
		{name: "an empty file is nothing", in: "", want: sample{}},
		// Nine levels of nine aliases: 387 million strings if expanded.
		{name: "an alias bomb is refused", in: aliasBomb(), wantErr: true},
		{name: "malformed", in: "workingDir: [unclosed", wantErr: true},
		{name: "wrong type", in: "workingDir: [1, 2]", wantErr: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var got sample
			err := Unmarshal([]byte(tc.in), &got)
			if (err != nil) != tc.wantErr {
				t.Fatalf("err = %v, wantErr %v", err, tc.wantErr)
			}
			if !tc.wantErr && !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %+v, want %+v", got, tc.want)
			}
		})
	}
}

// The file's author reads these, so they name the key and what it takes, not
// Go's types.
func TestAValueOfTheWrongKindIsNamed(t *testing.T) {
	type command struct {
		Command     string            `json:"command"`
		Interactive bool              `json:"interactive"`
		Timeout     int               `json:"timeout"`
		X           float64           `json:"x"`
		Pre         []string          `json:"preCommands"`
		Props       map[string]string `json:"props"`
	}
	type file struct {
		Commands []command `json:"commands"`
	}
	tests := []struct {
		name, in, want string
	}{
		{name: "a number for text", in: "commands: [{command: 42}]", want: "commands.command must be text: put it in quotes"},
		{name: "true for text", in: "commands: [{preCommands: [true]}]", want: "commands.preCommands must be text: put it in quotes"},
		{name: "a list for text", in: "commands: [{command: [a]}]", want: "commands.command must be text"},
		{name: "yes for a switch", in: "commands: [{interactive: yes}]", want: "commands.interactive must be true or false"},
		{name: "quoted seconds", in: `commands: [{timeout: "60"}]`, want: "commands.timeout must be a whole number"},
		{name: "half a second", in: "commands: [{timeout: 0.5}]", want: "commands.timeout must be a whole number"},
		{name: "a word for a position", in: "commands: [{x: left}]", want: "commands.x must be a number"},
		{name: "text for a list", in: "commands: [{preCommands: make}]", want: "commands.preCommands must be a list"},
		{name: "a list for keys", in: "commands: [{props: [a]}]", want: "commands.props must be a set of keys"},
		{name: "text for a command", in: "commands: [make]", want: "commands must be a set of keys"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			for _, decode := range []func([]byte, any) error{Unmarshal, UnmarshalStrict} {
				var got file
				if err := decode([]byte(tc.in), &got); err == nil || err.Error() != tc.want {
					t.Errorf("decoding %q: error %v, want %q", tc.in, err, tc.want)
				}
			}
		})
	}
}

// aliasBomb is a small document that expands without end: each level is nine
// aliases of the one before.
func aliasBomb() string {
	doc := "a: &a [x, x, x, x, x, x, x, x, x]\n"
	for _, level := range []string{"ba", "cb", "dc", "ed", "fe", "gf", "hg", "ih"} {
		name, of := level[:1], level[1:]
		doc += name + ": &" + name + " [" + strings.Repeat("*"+of+", ", 8) + "*" + of + "]\n"
	}
	return doc
}

func TestRoundTrip(t *testing.T) {
	in := sample{WorkingDir: "/w", PreCmds: []string{"a", "b"}, Props: map[string]string{"x": "1"}}
	out, err := Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	var got sample
	if err := Unmarshal(out, &got); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, in) {
		t.Errorf("round trip: got %+v, want %+v", got, in)
	}
}

func TestUnmarshalStrict(t *testing.T) {
	tests := []struct {
		name    string
		in      string
		want    sample
		wantErr string // "" means no error
	}{
		{name: "known keys", in: "workingDir: /a\n", want: sample{WorkingDir: "/a"}},
		{name: "keys still match ignoring case", in: "workingdir: /b\n", want: sample{WorkingDir: "/b"}},
		{name: "a map's own keys are data, not fields", in: "props: {anything: v}\n", want: sample{Props: map[string]string{"anything": "v"}}},
		{name: "an unknown key is named", in: "workingDir: /c\nroute: x\n", wantErr: `unknown field "route"`},
		{name: "malformed", in: "workingDir: [unclosed", wantErr: "yaml"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var got sample
			err := UnmarshalStrict([]byte(tc.in), &got)
			if tc.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
					t.Fatalf("err = %v, want %q", err, tc.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %+v, want %+v", got, tc.want)
			}
		})
	}
}
