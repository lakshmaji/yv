package main

import (
	"strings"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"yv/internal/board"
	"yv/internal/models"
)

// --- yv board ---
//
// The board database is PGlite in the webview; Go owns only its durable
// snapshot and the file boundary (YAML in, YAML out), where validation lives.

// fileDialogs is the seam that lets the board import/export wrappers run in
// tests without a window. An empty path with a nil error means cancelled.
type fileDialogs interface {
	openFile(title string) (string, error)
	saveFile(title, defaultName string) (string, error)
}

var boardFilter = wailsRuntime.FileFilter{
	DisplayName: "yv board (*.yaml;*.yml)",
	Pattern:     "*.yaml;*.yml",
}

// wailsDialogs shows the native dialogs.
type wailsDialogs struct{ app *App }

func (d wailsDialogs) openFile(title string) (string, error) {
	return wailsRuntime.OpenFileDialog(d.app.getCtx(), wailsRuntime.OpenDialogOptions{
		Title:   title,
		Filters: []wailsRuntime.FileFilter{boardFilter},
	})
}

func (d wailsDialogs) saveFile(title, defaultName string) (string, error) {
	return wailsRuntime.SaveFileDialog(d.app.getCtx(), wailsRuntime.SaveDialogOptions{
		Title:           title,
		DefaultFilename: defaultName,
		Filters:         []wailsRuntime.FileFilter{boardFilter},
	})
}

// LoadBoardSnapshot returns the stored PGlite data directory (base64), or an
// empty one for a fresh database.
func (a *App) LoadBoardSnapshot() models.BoardSnapshot {
	return a.boards.Load()
}

// SaveBoardSnapshot replaces the stored PGlite data directory.
func (a *App) SaveBoardSnapshot(b64 string) string {
	if err := a.boards.Save(b64); err != nil {
		return "error: " + err.Error()
	}
	return "ok"
}

// ImportBoard asks for a board file and returns it validated. Nothing is
// stored here: the frontend inserts it into PGlite, under a new id if one
// already exists, so an import never overwrites a board. An empty result
// (no Path, no Errors) means the user cancelled.
func (a *App) ImportBoard() models.BoardImportResult {
	path, err := a.dialogs.openFile("Import Board")
	if err != nil {
		return models.BoardImportResult{Errors: []string{err.Error()}}
	}
	if path == "" {
		return models.BoardImportResult{}
	}
	return board.ReadFile(path)
}

// ExportBoard asks where to save b and writes it as YAML. Returns the path,
// or "" when the user cancelled.
func (a *App) ExportBoard(b models.Board) (string, error) {
	path, err := a.dialogs.saveFile("Export Board", exportFileName(b.Name))
	if err != nil || path == "" {
		return "", err
	}
	if err := board.WriteFile(path, &b); err != nil {
		return "", err
	}
	return path, nil
}

// exportFileName turns a board name into a safe default file name.
func exportFileName(name string) string {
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
