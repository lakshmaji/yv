package board

import (
	"os"
	"testing"
)

// The frontend offers this board to new users and its tests replay it. If
// it stops passing Validate, exporting it would produce a file nobody can
// import — so the importer checks the very file the app ships.
const sampleBoard = "../../frontend/src/board/sample-board.json"

func TestShippedSampleBoardIsValid(t *testing.T) {
	data, err := os.ReadFile(sampleBoard)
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
}
