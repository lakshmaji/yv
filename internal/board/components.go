//go:build !js

package board

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"yv/internal/atomicfile"
	"yv/internal/models"
)

// The user's own palette components live beside the board snapshot:
//
//	<config>/yv/board-components/components.json   the definitions
//	<config>/yv/board-components/icons/<sha256>.<ext>
//
// Icons are named by the hash of their bytes, so the same image uploaded twice
// is stored once, a name says exactly which bytes it means, and a future sync
// can compare names instead of contents.
const (
	ComponentsDirName  = "board-components"
	componentsFileName = "components.json"
	iconsDirName       = "icons"
)

// ComponentStore owns the custom component files. Every mutating method holds
// the mutex across its whole read → change → write, and every write is atomic.
type ComponentStore struct {
	mu  sync.Mutex
	dir func() (string, error)
}

// NewComponentStore returns a store under the user's yv config directory.
func NewComponentStore() *ComponentStore {
	return &ComponentStore{dir: func() (string, error) {
		base, err := configDir()
		if err != nil {
			return "", err
		}
		return filepath.Join(base, ComponentsDirName), nil
	}}
}

func (s *ComponentStore) paths() (file, icons string, err error) {
	dir, err := s.dir()
	if err != nil {
		return "", "", err
	}
	icons = filepath.Join(dir, iconsDirName)
	if err := os.MkdirAll(icons, 0o755); err != nil {
		return "", "", fmt.Errorf("MkdirAll: %w", err)
	}
	return filepath.Join(dir, componentsFileName), icons, nil
}

func (s *ComponentStore) read() ([]models.CustomComponent, error) {
	file, _, err := s.paths()
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(file)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read components: %w", err)
	}
	var list []models.CustomComponent
	if err := json.Unmarshal(data, &list); err != nil {
		return nil, fmt.Errorf("components.json is not readable: %w", err)
	}
	return list, nil
}

func (s *ComponentStore) write(list []models.CustomComponent) error {
	file, _, err := s.paths()
	if err != nil {
		return err
	}
	for i := range list {
		list[i].IconURL = "" // derived, never stored
	}
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	return atomicfile.Write(file, append(data, '\n'), 0o644)
}

// List returns every component, sorted by label, each with its icon as a
// data: URL. A component whose icon file has gone missing is still listed —
// it draws with its badge — rather than dropped.
func (s *ComponentStore) List() ([]models.CustomComponent, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	list, err := s.read()
	if err != nil {
		return nil, err
	}
	_, icons, err := s.paths()
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].Icon != "" {
			list[i].IconURL, _ = iconDataURL(icons, list[i].Icon)
		}
	}
	SortComponents(list)
	if list == nil {
		list = []models.CustomComponent{} // JSON [], not null: the frontend maps over it
	}
	return list, nil
}

// ValidateComponent is CheckComponent against the icons folder.
func ValidateComponent(c *models.CustomComponent, icons string) []string {
	return CheckComponent(c, func(name string) bool {
		_, err := os.Stat(filepath.Join(icons, name))
		return err == nil
	})
}

// Save adds c, or replaces the component with the same id. It returns every
// reason c is unacceptable, or nil.
func (s *ComponentStore) Save(c models.CustomComponent) []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, icons, err := s.paths()
	if err != nil {
		return []string{err.Error()}
	}
	if errs := ValidateComponent(&c, icons); len(errs) > 0 {
		return errs
	}
	list, err := s.read()
	if err != nil {
		return []string{err.Error()}
	}
	list, released, err := UpsertComponent(list, c)
	if err != nil {
		return []string{err.Error()}
	}
	if err := s.write(list); err != nil {
		return []string{err.Error()}
	}
	removeIcon(icons, released)
	return nil
}

// Delete removes the component with id. Boxes already placed from it keep
// their behaviour (its transforms were copied onto them) and lose its icon.
func (s *ComponentStore) Delete(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	list, err := s.read()
	if err != nil {
		return err
	}
	kept, released, err := RemoveComponent(list, id)
	if err != nil {
		return err
	}
	if err := s.write(kept); err != nil {
		return err
	}
	if _, icons, err := s.paths(); err == nil {
		removeIcon(icons, released)
	}
	return nil
}

// removeIcon deletes a released icon; "" is none. Best effort — a file left
// behind costs a few kilobytes.
func removeIcon(icons, name string) {
	if name != "" {
		_ = os.Remove(filepath.Join(icons, name))
	}
}

// SweepIcons removes every stored icon no component uses — those picked in an
// editor that was then cancelled. Call it only when no editor can be open, at
// startup. Best effort.
func (s *ComponentStore) SweepIcons() {
	s.mu.Lock()
	defer s.mu.Unlock()
	list, err := s.read()
	if err != nil {
		return // an unreadable list says nothing about which icons are used
	}
	_, icons, err := s.paths()
	if err != nil {
		return
	}
	used := map[string]bool{}
	for _, c := range list {
		used[c.Icon] = true
	}
	entries, err := os.ReadDir(icons)
	if err != nil {
		return
	}
	for _, e := range entries {
		if iconNameRe.MatchString(e.Name()) && !used[e.Name()] {
			removeIcon(icons, e.Name())
		}
	}
}

// ImportIcon checks the image at path and stores it, returning its stored
// name and a data: URL to preview it. An icon no component ends up using is
// removed by the next SweepIcons.
func (s *ComponentStore) ImportIcon(path string) (name, url string, err error) {
	info, err := os.Stat(path)
	if err != nil {
		return "", "", err
	}
	if info.Size() > MaxIconBytes {
		return "", "", fmt.Errorf("the image is %d KB; the limit is %d KB", info.Size()>>10, MaxIconBytes>>10)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return "", "", err
	}
	name, url, err = NewIcon(data)
	if err != nil {
		return "", "", err
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	_, icons, err := s.paths()
	if err != nil {
		return "", "", err
	}
	if err := atomicfile.Write(filepath.Join(icons, name), data, 0o644); err != nil {
		return "", "", err
	}
	return name, url, nil
}

func iconDataURL(icons, name string) (string, error) {
	if !iconNameRe.MatchString(name) {
		return "", fmt.Errorf("bad icon name %q", name)
	}
	data, err := os.ReadFile(filepath.Join(icons, name))
	if err != nil {
		return "", err
	}
	return dataURL(name[strings.LastIndexByte(name, '.')+1:], data), nil
}
