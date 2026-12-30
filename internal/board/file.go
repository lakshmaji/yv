package board

import (
	"fmt"
	"os"
	"strings"

	"yv/internal/jsonyaml"
	"yv/internal/models"
)

// Parse decodes and validates a board file. A file that fails either step
// comes back with Errors and no Board.
//
// Decoding is strict: a key this build has no field for is refused, not
// dropped. It is either a typo or a field from a newer build, and importing
// that file here would quietly lose what the field says — then a re-export
// would write the reduced board as if it were the whole one.
func Parse(data []byte) models.BoardImportResult {
	if len(data) > MaxFileBytes {
		return models.BoardImportResult{Errors: []string{
			fmt.Sprintf("file is %d bytes, limit %d", len(data), MaxFileBytes),
		}}
	}
	var b models.Board
	if err := jsonyaml.UnmarshalStrict(data, &b); err != nil {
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
	data, err := jsonyaml.Marshal(b)
	if err != nil {
		return nil, err
	}
	if len(data) > MaxFileBytes {
		return nil, fmt.Errorf("board is %d bytes as a file, limit %d; delete some versions or scripts", len(data), MaxFileBytes)
	}
	return data, nil
}

// FileName turns a board name into a safe default file name for its export.
func FileName(name string) string {
	var sb strings.Builder
	for _, r := range strings.ToLower(name) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			sb.WriteRune(r)
		case sb.Len() > 0 && !strings.HasSuffix(sb.String(), "-"):
			sb.WriteByte('-')
		}
	}
	slug := strings.TrimSuffix(sb.String(), "-")
	if slug == "" {
		slug = "board"
	}
	return slug + ".board.yaml"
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
