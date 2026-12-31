// Package wasmapi is the board's rules as one call, an operation and its bytes
// in and JSON out, for a host that cannot call Go methods: the browser build.
// cmd/boardwasm only carries it across, so everything here tests natively.
package wasmapi

import (
	"encoding/json"
	"fmt"
	"slices"

	"yv/internal/board"
	"yv/internal/models"
)

// ComponentChange is the answer to saveComponent and deleteComponent. On
// Errors nothing changed, and there is no List to store.
type ComponentChange struct {
	List []models.CustomComponent `json:"list"`
	// Released is an icon no component uses any more, "" if none.
	Released string   `json:"released,omitempty"`
	Errors   []string `json:"errors,omitempty"`
}

// Exported is a board as a file, or why it was not written.
type Exported struct {
	YAML     string `json:"yaml,omitempty"`
	FileName string `json:"fileName,omitempty"`
	Error    string `json:"error,omitempty"`
}

// Limits lets a host refuse a file by its size, before reading it.
type Limits struct {
	MaxFileBytes int `json:"maxFileBytes"`
	MaxIconBytes int `json:"maxIconBytes"`
}

type failure struct {
	Error string `json:"error"`
}

type saveRequest struct {
	List      []models.CustomComponent `json:"list"`
	Component models.CustomComponent   `json:"component"`
	// Icons are the names of the icons the host holds.
	Icons []string `json:"icons"`
}

type deleteRequest struct {
	List []models.CustomComponent `json:"list"`
	ID   string                   `json:"id"`
}

// Call runs op on payload. It always answers JSON.
func Call(op string, payload []byte) []byte {
	return answer(op, func() any { return dispatch(op, payload) })
}

// answer encodes what run returns. A panic would otherwise end the Go runtime
// in the page, and every later call with it.
func answer(op string, run func() any) (out []byte) {
	defer func() {
		if r := recover(); r != nil {
			out = encode(failure{fmt.Sprintf("%s failed: %v", op, r)})
		}
	}()
	return encode(run())
}

func dispatch(op string, payload []byte) any {
	switch op {
	case "limits":
		return Limits{MaxFileBytes: board.MaxFileBytes, MaxIconBytes: board.MaxIconBytes}
	case "parse": // payload: the YAML file
		return board.Parse(payload)
	case "marshal": // payload: a board as JSON
		return marshal(payload)
	case "icon": // payload: the image file
		return icon(payload)
	case "saveComponent":
		return saveComponent(payload)
	case "deleteComponent":
		return deleteComponent(payload)
	}
	return failure{fmt.Sprintf("unknown operation %q", op)}
}

func icon(p []byte) any {
	name, url, err := board.NewIcon(p)
	if err != nil {
		return models.IconPick{Error: err.Error()}
	}
	return models.IconPick{Icon: name, URL: url}
}

func encode(v any) []byte {
	out, err := json.Marshal(v)
	if err != nil {
		out, _ = json.Marshal(failure{err.Error()})
	}
	return out
}

func marshal(p []byte) any {
	var b models.Board
	if err := json.Unmarshal(p, &b); err != nil {
		return Exported{Error: "read board: " + err.Error()}
	}
	data, err := board.Marshal(&b)
	if err != nil {
		return Exported{Error: err.Error()}
	}
	return Exported{YAML: string(data), FileName: board.FileName(b.Name)}
}

func saveComponent(p []byte) any {
	var req saveRequest
	if err := json.Unmarshal(p, &req); err != nil {
		return ComponentChange{Errors: []string{"read component: " + err.Error()}}
	}
	c := req.Component
	c.IconURL = "" // derived, never stored
	if errs := board.CheckComponent(&c, func(icon string) bool { return slices.Contains(req.Icons, icon) }); len(errs) > 0 {
		return ComponentChange{Errors: errs}
	}
	list, released, err := board.UpsertComponent(req.List, c)
	if err != nil {
		return ComponentChange{Errors: []string{err.Error()}}
	}
	board.SortComponents(list)
	return ComponentChange{List: list, Released: released}
}

func deleteComponent(p []byte) any {
	var req deleteRequest
	if err := json.Unmarshal(p, &req); err != nil {
		return ComponentChange{Errors: []string{"read request: " + err.Error()}}
	}
	list, released, err := board.RemoveComponent(req.List, req.ID)
	if err != nil {
		return ComponentChange{Errors: []string{err.Error()}}
	}
	return ComponentChange{List: list, Released: released}
}
