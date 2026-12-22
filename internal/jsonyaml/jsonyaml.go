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
	return yaml.Marshal(tree)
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
	return json.Unmarshal(j, out)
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
	return d.Decode(out)
}

func toJSON(data []byte) ([]byte, error) {
	var tree any
	if err := yaml.Unmarshal(data, &tree); err != nil {
		return nil, err
	}
	return json.Marshal(tree)
}
