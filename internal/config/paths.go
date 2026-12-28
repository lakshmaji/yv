package config

import (
	"os"
	"path/filepath"
	"strings"

	"yv/internal/homedir"
	"yv/internal/models"
)

// A committed config has to mean the same on every machine that clones it: a
// relative path is taken from the folder holding the file, ~ is that machine's
// home, and Export writes paths back the same way.

// fromFile prepares a project read from the file at path. A yv.yaml with no
// workingDir means its own folder, whether it was scanned or picked.
func fromFile(p *models.Project, path string) {
	dir := filepath.Dir(path)
	if isConfigName(filepath.Base(path)) && strings.TrimSpace(p.WorkingDir) == "" {
		p.WorkingDir = dir
	}
	resolvePaths(p, dir)
}

// resolvePaths makes every path in p, read from a config in dir, usable here.
func resolvePaths(p *models.Project, dir string) {
	p.WorkingDir = resolvePath(p.WorkingDir, dir)
	for group, path := range p.GroupPaths {
		p.GroupPaths[group] = resolvePath(path, dir)
	}
	for i := range p.Commands {
		p.Commands[i].WorkingDir = resolvePath(p.Commands[i].WorkingDir, dir)
	}
}

func resolvePath(path, dir string) string {
	path = strings.TrimSpace(path)
	if path == "" {
		return ""
	}
	// On Windows /opt/tools is rooted but not "absolute"; it is not relative.
	// Cleaned, so a review of the file shows where "/repo/../x" really is.
	if filepath.IsAbs(path) || os.IsPathSeparator(path[0]) {
		return filepath.Clean(path)
	}
	if home := homedir.Expand(path); home != path {
		return home
	}
	return filepath.Join(dir, path)
}

// exportedProject leaves out an empty workingDir, which means the file's folder.
type exportedProject struct {
	models.Project
	WorkingDir string `json:"workingDir,omitempty"`
}

// marshalForFile writes p for the file at path. In a yv.yaml saved in the
// project's own folder, or above it, paths are written relative, so the file
// works wherever the repository is cloned.
func marshalForFile(p models.Project, path string) ([]byte, error) {
	dir := filepath.Dir(path)
	if isConfigName(filepath.Base(path)) && within(p.WorkingDir, dir) {
		p = relativeTo(p, dir)
	}
	return toYAML(exportedProject{Project: p, WorkingDir: p.WorkingDir})
}

func within(path, dir string) bool {
	rel, err := filepath.Rel(dir, path)
	return err == nil && filepath.IsAbs(path) && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

// relativeTo returns a copy of p with its paths inside dir made relative to it.
func relativeTo(p models.Project, dir string) models.Project {
	relative := func(path string) string {
		if !within(path, dir) {
			return path
		}
		rel, err := filepath.Rel(dir, path)
		if err != nil {
			return path
		}
		return filepath.ToSlash(rel)
	}
	if p.WorkingDir = relative(p.WorkingDir); p.WorkingDir == "." {
		p.WorkingDir = ""
	}
	if p.GroupPaths != nil {
		groups := make(map[string]string, len(p.GroupPaths))
		for group, path := range p.GroupPaths {
			groups[group] = relative(path)
		}
		p.GroupPaths = groups
	}
	commands := make([]models.CommandConfig, len(p.Commands))
	for i, c := range p.Commands {
		c.WorkingDir = relative(c.WorkingDir)
		commands[i] = c
	}
	p.Commands = commands
	return p
}
