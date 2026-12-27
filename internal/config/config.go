package config

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"yv/internal/atomicfile"
	"yv/internal/homedir"
	"yv/internal/jsonyaml"
	"yv/internal/logger"
	"yv/internal/models"
)

// ConfigFileName is the name a project's committed config must have for the
// folder scanner to find it. yv.yml is accepted as an alternative spelling.
const (
	ConfigFileName    = "yv.yaml"
	ConfigFileNameAlt = "yv.yml"
)

// yamlFilter is the save-dialog filter. Export is YAML and nothing else: two
// interchangeable formats means two ways to spell the same file and a format
// argument threaded through the API for no benefit anyone can see.
var yamlFilter = wailsRuntime.FileFilter{
	DisplayName: "YAML (*.yaml;*.yml)",
	Pattern:     "*.yaml;*.yml",
}

// importFilter still admits .json, because JSON is valid YAML and so files
// exported by an older build cost nothing to keep reading.
var importFilter = wailsRuntime.FileFilter{
	DisplayName: "yv config (*.yaml;*.yml;*.json)",
	Pattern:     "*.yaml;*.yml;*.json",
}

// Store is a file-backed persistence layer. All state lives on disk; the mutex
// exists only to serialise the read-modify-write cycles.
//
// Every mutating method here is load -> mutate -> write. Two of those
// interleaving means one silently discards the other's changes, and there are
// now several writers: the frontend saves on every command edit, an inbound
// peer share merges projects, and a folder scan rewrites the file wholesale.
// The lock is never held across a file dialog — a modal open for a minute must
// not block the app.
type Store struct {
	mu sync.Mutex
}

func NewStore() *Store { return &Store{} }

// LoadProjects reads the stored projects; a new install has none.
//
// A file that cannot be read is an error, and every writer loads first, so it
// is never written over: it holds projects the app has not seen.
//
// Deliberately takes no lock: writeProjects renames a fully-written file into
// place, so a reader observes either the previous file or the next one and can
// never see a torn write. Taking the lock here would only make an ordinary read
// wait behind an unrelated save.
func (s *Store) LoadProjects() ([]models.Project, error) { return loadProjects() }

func loadProjects() ([]models.Project, error) {
	path, err := configPath()
	if err != nil {
		return nil, err
	}

	data, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return []models.Project{}, nil
	}
	if err != nil {
		return nil, unreadable(path, err)
	}

	var projects []models.Project
	if err := json.Unmarshal(data, &projects); err != nil {
		return nil, unreadable(path, err)
	}
	// Never nil: it crosses to the frontend, which wants a list.
	if projects == nil {
		projects = []models.Project{}
	}
	return projects, nil
}

func unreadable(path string, err error) error {
	logger.Error("LoadProjects", err)
	return fmt.Errorf("%s cannot be read, so nothing is written over it; fix or move it: %w", path, err)
}

func (s *Store) SaveProjects(projects []models.Project) string {
	s.mu.Lock()
	defer s.mu.Unlock()

	path, err := configPath()
	if err != nil {
		return "error: " + err.Error()
	}
	// The list being saved came from a load, which cannot have seen a file that
	// does not read.
	if _, err := loadProjects(); err != nil {
		return "error: " + err.Error()
	}
	if err := writeProjects(path, projects); err != nil {
		return "error: " + err.Error()
	}
	return "ok"
}

func (s *Store) UpdateProject(projectID, name, workingDir, labelBgColor, labelTxColor string) string {
	s.mu.Lock()
	defer s.mu.Unlock()

	path, err := configPath()
	if err != nil {
		return "error: " + err.Error()
	}

	projects, err := loadProjects()
	if err != nil {
		return "error: " + err.Error()
	}
	for i, p := range projects {
		if p.ID == projectID {
			projects[i].Name = name
			projects[i].WorkingDir = workingDir
			projects[i].LabelBgColor = labelBgColor
			projects[i].LabelTxColor = labelTxColor
			if err := writeProjects(path, projects); err != nil {
				return "error: " + err.Error()
			}
			return "ok"
		}
	}
	return "error: project not found"
}

// ExportProject opens a save dialog and writes a single project as YAML.
//
// The default filename is yv.yaml rather than the project's name because the
// point of exporting one project is to drop it into that project's repository,
// where the scanner will find it.
func (s *Store) ExportProject(ctx context.Context, projectID string) (string, error) {
	projects, err := s.LoadProjects()
	if err != nil {
		return "", err
	}
	var p *models.Project
	for _, proj := range projects {
		if proj.ID == projectID {
			p = &proj
			break
		}
	}
	if p == nil {
		return "", fmt.Errorf("project not found")
	}

	path, err := wailsRuntime.SaveFileDialog(ctx, exportDialog(*p))
	if err != nil {
		return "", err
	}
	if path == "" {
		return "", nil
	}

	out, err := marshalForFile(*p, path)
	if err != nil {
		return "", err
	}
	return path, os.WriteFile(path, out, 0o644)
}

// exportDialog starts in the project's folder, where the file belongs.
func exportDialog(p models.Project) wailsRuntime.SaveDialogOptions {
	options := wailsRuntime.SaveDialogOptions{
		Title:           "Export Project",
		DefaultFilename: ConfigFileName,
		Filters:         []wailsRuntime.FileFilter{yamlFilter},
	}
	// Wails refuses to open a dialog on a folder that is not there.
	dir := homedir.Expand(p.WorkingDir)
	if info, err := os.Stat(dir); err == nil && info.IsDir() {
		options.DefaultDirectory = dir
	}
	return options
}

// ExportProjects opens a save dialog and writes all projects to the chosen file (JSON or YAML).
func (s *Store) ExportProjects(ctx context.Context) (string, error) {
	path, err := wailsRuntime.SaveFileDialog(ctx, wailsRuntime.SaveDialogOptions{
		Title:           "Export Projects",
		DefaultFilename: "yv-projects.yaml",
		Filters:         []wailsRuntime.FileFilter{yamlFilter},
	})
	if err != nil {
		return "", err
	}
	if path == "" {
		return "", nil
	}

	projects, err := s.LoadProjects()
	if err != nil {
		return "", err
	}
	out, err := marshalProjects(projects)
	if err != nil {
		return "", err
	}
	return path, os.WriteFile(path, out, 0o644)
}

// ImportProjects opens an open dialog, reads the chosen file, and merges new projects (by ID) into the config.
func (s *Store) ImportProjects(ctx context.Context) (string, error) {
	path, err := wailsRuntime.OpenFileDialog(ctx, wailsRuntime.OpenDialogOptions{
		Title:   "Import Projects",
		Filters: []wailsRuntime.FileFilter{importFilter},
	})
	if err != nil {
		return "", err
	}
	if path == "" {
		return "", nil
	}

	data, err := readBounded(path, maxImportSize)
	if err != nil {
		return "", err
	}

	incoming, err := unmarshalProjects(data)
	if err != nil {
		return "", fmt.Errorf("parse: %w", err)
	}
	for i := range incoming {
		fromFile(&incoming[i], path)
	}

	return s.importSlice(incoming, path)
}

// ImportProjectsFromSlice merges projects into the stored config by ID: a
// project with an unseen ID is appended, one whose ID already exists is skipped
// rather than overwritten, and one that fails checkImported is refused. Returns
// a human-readable summary.
//
// Separate from ImportProjects because the merge is also the landing point for
// projects arriving over the network from another device — one implementation
// for both paths, so a change to the merge rule cannot apply to only one of them.
func (s *Store) ImportProjectsFromSlice(incoming []models.Project) (string, error) {
	return s.importSlice(incoming, "")
}

// importSlice is the merge, with the source path the audit log wants. The
// exported wrapper keeps the peer-share caller's signature unchanged; a share
// has no file path, and "" is what the log records for it.
func (s *Store) importSlice(incoming []models.Project, source string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	existing, err := loadProjects()
	if err != nil {
		return "", err
	}
	seen := make(map[string]bool, len(existing))
	for _, p := range existing {
		seen[p.ID] = true
	}

	added, skipped := 0, 0
	var records []models.ImportRecord
	var refused []string
	for _, p := range incoming {
		if err := checkImported(p); err != nil {
			refused = append(refused, fmt.Sprintf("%q (%v)", p.Name, err))
			continue
		}
		if seen[p.ID] {
			skipped++
			continue
		}
		seen[p.ID] = true
		existing = append(existing, p)
		added++
		records = append(records, models.ImportRecord{
			Source:      importSource(source),
			Path:        source,
			ProjectID:   p.ID,
			ProjectName: p.Name,
			Action:      "added",
			Commands:    len(p.Commands),
		})
	}

	configP, err := configPath()
	if err != nil {
		return "", err
	}
	if err := writeProjects(configP, existing); err != nil {
		return "", err
	}
	appendImports(records)

	summary := fmt.Sprintf("Imported %d project(s)", added)
	if skipped > 0 {
		summary += fmt.Sprintf(", skipped %d (already exist)", skipped)
	}
	if len(refused) > 0 {
		summary += ", refused " + strings.Join(refused, ", ")
	}
	return summary, nil
}

// ImportProject opens a file dialog and imports exactly one project from JSON or YAML.
// If the file contains an array, only the first project is imported.
// Existing projects are never modified.
func (s *Store) ImportProject(ctx context.Context) (string, error) {
	path, err := wailsRuntime.OpenFileDialog(ctx, wailsRuntime.OpenDialogOptions{
		Title:   "Import Project",
		Filters: []wailsRuntime.FileFilter{importFilter},
	})
	if err != nil {
		return "", err
	}
	if path == "" {
		return "", nil
	}

	data, err := readBounded(path, maxImportSize)
	if err != nil {
		return "", err
	}

	p, err := unmarshalOneProject(data)
	if err != nil {
		return "", fmt.Errorf("parse: %w", err)
	}
	fromFile(&p, path)
	if err := checkImported(p); err != nil {
		return "", fmt.Errorf("project %q: %w", p.Name, err)
	}

	// The lock is taken here, not around the dialog: a file picker sitting open
	// must not block every other write in the app.
	s.mu.Lock()
	defer s.mu.Unlock()

	existing, err := loadProjects()
	if err != nil {
		return "", err
	}
	for _, e := range existing {
		if e.ID == p.ID {
			return skippedImport(p.Name, path), nil
		}
	}

	existing = append(existing, p)
	configP, err := configPath()
	if err != nil {
		return "", err
	}
	if err := writeProjects(configP, existing); err != nil {
		return "", err
	}
	appendImports([]models.ImportRecord{{
		Source:      "file",
		Path:        path,
		ProjectID:   p.ID,
		ProjectName: p.Name,
		Action:      "added",
		Commands:    len(p.Commands),
	}})
	return fmt.Sprintf("Imported project %q", p.Name), nil
}

// skippedImport says a picked file's project is already there, and how a
// committed config updates it: only the scan's review replaces.
func skippedImport(name, path string) string {
	msg := fmt.Sprintf("Skipped: project %q already exists", name)
	if isConfigName(filepath.Base(path)) {
		msg += ". Use Scan folder to update it."
	}
	return msg
}

// importSource distinguishes a file the user chose from a project pushed over
// the network, since only one of those is something they went and found.
func importSource(path string) string {
	if path == "" {
		return "peer"
	}
	return "file"
}

func configPath() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("UserConfigDir: %w", err)
	}
	appDir := filepath.Join(dir, "yv")
	if err := os.MkdirAll(appDir, 0o755); err != nil {
		return "", fmt.Errorf("MkdirAll: %w", err)
	}
	return filepath.Join(appDir, "projects.json"), nil
}

func writeProjects(path string, projects []models.Project) error {
	data, err := json.MarshalIndent(projects, "", "  ")
	if err != nil {
		return err
	}
	return atomicfile.Write(path, data, 0o644)
}

// toYAML and fromYAML keep their names inside this package; the encoding
// itself is jsonyaml's, shared with the board file format.
func toYAML(v any) ([]byte, error) { return jsonyaml.Marshal(v) }

func fromYAML(data []byte, out any) error { return jsonyaml.Unmarshal(data, out) }

func marshalProjects(projects []models.Project) ([]byte, error) {
	return toYAML(projects)
}

func unmarshalProjects(data []byte) ([]models.Project, error) {
	var projects []models.Project
	err := fromYAML(data, &projects)
	return projects, err
}

// unmarshalOneProject parses a single Project, accepting either a lone object
// or a list (taking the first entry).
func unmarshalOneProject(data []byte) (models.Project, error) {
	var p models.Project
	if err := fromYAML(data, &p); err == nil && p.ID != "" {
		return p, nil
	}
	var ps []models.Project
	if err := fromYAML(data, &ps); err == nil && len(ps) > 0 {
		return ps[0], nil
	}
	return models.Project{}, fmt.Errorf("no project found in file")
}
