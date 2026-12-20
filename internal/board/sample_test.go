package board

import (
	"os"
	"testing"
)

// The frontend offers these boards to new users and its tests replay them.
// If one stops passing Validate, exporting it would produce a file nobody can
// import — so the importer checks the very files the app ships.
func TestShippedSampleBoardsAreValid(t *testing.T) {
	tests := []struct {
		name string
		path string
	}{
		{"aws shop", "../../frontend/src/board/sample-board.json"},
		{"chat app", "../../frontend/src/board/sample-chat.json"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			data, err := os.ReadFile(tc.path)
			if err != nil {
				t.Fatal(err)
			}
			res := Parse(data)
			if res.Board == nil {
				t.Fatalf("sample board rejected: %v", res.Errors)
			}
			if got := len(res.Board.Workflows); got == 0 {
				t.Error("sample board has no workflows to replay")
			}
		})
	}
}
