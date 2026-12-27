// Package jsonyaml reads and writes YAML whose keys are the ones the json
// struct tags name.
//
// yaml.v3 ignores json tags and lowercases the Go field name instead, so
// marshalling a struct directly emits "workingdir" and "precommands". Routing
// through JSON keeps one set of field names for the whole app rather than a
// second set of yaml tags to forget to add. Both yv.yaml and the board file
// format depend on it, which is why it is its own package.
package jsonyaml

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"unicode"
	"unicode/utf8"

	"gopkg.in/yaml.v3"
)

// Marshal encodes v as YAML with the keys its json struct tags name.
func Marshal(v any) ([]byte, error) {
	j, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	// JSON is valid YAML, and yaml.v3 decodes mappings as map[string]any, so
	// this survives the round trip unchanged.
	var tree any
	if err := yaml.Unmarshal(j, &tree); err != nil {
		return nil, err
	}
	return yaml.Marshal(quoteIndented(tree))
}

// indented is a multi-line string whose first line is blank or indented.
// yaml.v3 writes one as a block that it cannot read back, or that loses the
// blank line.
type indented string

// MarshalYAML writes it in double quotes instead.
func (s indented) MarshalYAML() (any, error) {
	return &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Style: yaml.DoubleQuotedStyle, Value: string(s)}, nil
}

// quoteIndented marks, in a decoded tree, the strings that need the quotes.
// It changes the tree in place.
func quoteIndented(v any) any {
	switch v := v.(type) {
	case string:
		if first, _ := utf8.DecodeRuneInString(v); strings.Contains(v, "\n") && unicode.IsSpace(first) {
			return indented(v)
		}
	case map[string]any:
		for key, value := range v {
			v[key] = quoteIndented(value)
		}
	case []any:
		for i, value := range v {
			v[i] = quoteIndented(value)
		}
	}
	return v
}

// Unmarshal decodes YAML into out through the same JSON round trip.
//
// This is also what keeps files written by older builds readable: their keys
// are lowercased ("workingdir"), and encoding/json matches object keys to
// struct fields ignoring case, preferring an exact match. Decoding into the
// struct with yaml.v3 directly would match exactly and silently drop them.
func Unmarshal(data []byte, out any) error {
	j, err := toJSON(data)
	if err != nil {
		return err
	}
	return inFileTerms(json.Unmarshal(j, out))
}

// UnmarshalStrict is Unmarshal, except that a key out has no field for is an
// error naming it rather than being dropped. Keys still match ignoring case.
func UnmarshalStrict(data []byte, out any) error {
	j, err := toJSON(data)
	if err != nil {
		return err
	}
	d := json.NewDecoder(bytes.NewReader(j))
	d.DisallowUnknownFields()
	return inFileTerms(d.Decode(out))
}

// inFileTerms rewords a value of the wrong kind: the decoder names Go types,
// and whoever wrote the file reads the error.
func inFileTerms(err error) error {
	var wrong *json.UnmarshalTypeError
	if !errors.As(err, &wrong) || wrong.Field == "" {
		return err
	}
	var want string
	switch wrong.Type.Kind() {
	case reflect.String:
		want = "text"
		// Unquoted, YAML reads 42 as a number and true as a switch.
		if wrong.Value == "number" || wrong.Value == "bool" {
			want += ": put it in quotes"
		}
	case reflect.Bool:
		want = "true or false"
	case reflect.Int, reflect.Int64:
		want = "a whole number"
	case reflect.Float64:
		want = "a number"
	case reflect.Slice:
		want = "a list"
	case reflect.Struct, reflect.Map:
		want = "a set of keys"
	default:
		return err
	}
	return fmt.Errorf("%s must be %s", wrong.Field, want)
}

func toJSON(data []byte) ([]byte, error) {
	var doc yaml.Node
	if err := yaml.Unmarshal(data, &doc); err != nil {
		return nil, err
	}
	datesAsText(&doc)
	var tree any
	if err := doc.Decode(&tree); err != nil {
		return nil, err
	}
	return json.Marshal(tree)
}

// datesAsText keeps a date the text its author wrote: decoded as a time,
// "2024-01-01" would be passed on as "2024-01-01T00:00:00Z".
func datesAsText(n *yaml.Node) {
	if n.ShortTag() == "!!timestamp" {
		n.Tag = "!!str"
	}
	for _, child := range n.Content {
		datesAsText(child)
	}
}
