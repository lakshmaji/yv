package board

import (
	"fmt"
	"os"

	"yv/internal/jsonyaml"
	"yv/internal/models"
)

// Parse decodes and validates a board file. A file that fails either step
// comes back with Errors and no Board.
func Parse(data []byte) models.BoardImportResult {
	if len(data) > MaxFileBytes {
		return models.BoardImportResult{Errors: []string{
			fmt.Sprintf("file is %d bytes, limit %d", len(data), MaxFileBytes),
		}}
	}
	var b models.Board
	if err := jsonyaml.Unmarshal(data, &b); err != nil {
		return models.BoardImportResult{Errors: []string{"parse: " + err.Error()}}
	}
	if errs := Validate(&b); len(errs) > 0 {
		return models.BoardImportResult{Errors: errs}
	}
	return models.BoardImportResult{Board: &b}
}

// ReadFile reads and validates the board file at path.
func ReadFile(path string) models.BoardImportResult {
	info, err := os.Stat(path)
	if err != nil {
		return models.BoardImportResult{Path: path, Errors: []string{err.Error()}}
	}
	// Checked before reading so a multi-gigabyte file is never loaded.
	if info.Size() > MaxFileBytes {
		return models.BoardImportResult{Path: path, Errors: []string{
			fmt.Sprintf("file is %d bytes, limit %d", info.Size(), MaxFileBytes),
		}}
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return models.BoardImportResult{Path: path, Errors: []string{err.Error()}}
	}
	res := Parse(data)
	res.Path = path
	return res
}

// Marshal validates b and encodes it as YAML. A board this build would refuse
// to import is never written: exporting it would hand someone a file that
// fails for them.
func Marshal(b *models.Board) ([]byte, error) {
	if errs := Validate(b); len(errs) > 0 {
		return nil, fmt.Errorf("board is not valid: %s", errs[0])
	}
	return jsonyaml.Marshal(b)
}

// WriteFile exports b to path. Export files are the user's own, so a plain
// write is fine; the config files the app depends on go through atomicfile.
func WriteFile(path string, b *models.Board) error {
	data, err := Marshal(b)
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}
