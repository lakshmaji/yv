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
	openFile(title string, filter wailsRuntime.FileFilter) (string, error)
	saveFile(title, defaultName string) (string, error)
}

var boardFilter = wailsRuntime.FileFilter{
	DisplayName: "yv board (*.yaml;*.yml)",
	Pattern:     "*.yaml;*.yml",
}

var imageFilter = wailsRuntime.FileFilter{
	DisplayName: "Image (*.svg;*.png;*.jpg;*.jpeg;*.webp)",
	Pattern:     "*.svg;*.png;*.jpg;*.jpeg;*.webp",
}

// wailsDialogs shows the native dialogs.
type wailsDialogs struct{ app *App }

func (d wailsDialogs) openFile(title string, filter wailsRuntime.FileFilter) (string, error) {
	return wailsRuntime.OpenFileDialog(d.app.getCtx(), wailsRuntime.OpenDialogOptions{
		Title:   title,
		Filters: []wailsRuntime.FileFilter{filter},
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
	// The board is open from now on, and holds edits until it saves them.
	a.quitting.expect()
	return a.boards.Load()
}

// SaveBoardSnapshot replaces the stored PGlite data directory.
func (a *App) SaveBoardSnapshot(b64 string) string {
	if err := a.boards.Save(b64); err != nil {
		return "error: " + err.Error()
	}
	return "ok"
}

// SetAsideBoardSnapshot moves the stored snapshot aside, for a session that
// could not open it and must not replace it. Returns the notice to show, ""
// when there was no snapshot.
func (a *App) SetAsideBoardSnapshot(reason string) (string, error) {
	return a.boards.SetAside(reason)
}

// ImportBoard asks for a board file and returns it validated. Nothing is
// stored here: the frontend inserts it into PGlite, under a new id if one
// already exists, so an import never overwrites a board. An empty result
// (no Path, no Errors) means the user cancelled.
func (a *App) ImportBoard() models.BoardImportResult {
	path, err := a.dialogs.openFile("Import Board", boardFilter)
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

// ListBoardComponents returns the user's own palette components, each with
// its icon inlined as a data: URL.
func (a *App) ListBoardComponents() ([]models.CustomComponent, error) {
	return a.components.List()
}

// SaveBoardComponent adds c, or replaces the component with its id. Returns
// "" on success, or every reason it was refused, one per line.
func (a *App) SaveBoardComponent(c models.CustomComponent) string {
	return strings.Join(a.components.Save(c), "\n")
}

// DeleteBoardComponent removes the component with id. Boxes already placed
// from it keep their behaviour; they lose its icon.
func (a *App) DeleteBoardComponent(id string) string {
	if err := a.components.Delete(id); err != nil {
		return err.Error()
	}
	return ""
}

// PickBoardComponentIcon asks for an image and stores it if it is acceptable.
// An empty result means the user cancelled.
func (a *App) PickBoardComponentIcon() models.IconPick {
	path, err := a.dialogs.openFile("Choose an icon", imageFilter)
	if err != nil {
		return models.IconPick{Error: err.Error()}
	}
	if path == "" {
		return models.IconPick{}
	}
	name, url, err := a.components.ImportIcon(path)
	if err != nil {
		return models.IconPick{Error: err.Error()}
	}
	return models.IconPick{Icon: name, URL: url}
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
