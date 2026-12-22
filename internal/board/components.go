package board

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"unicode/utf8"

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

	MaxComponents     = 500
	MaxIconBytes      = 512 << 10
	MaxComponentLabel = 64
	MaxCategoryLen    = 48
	MaxProtocols      = 8
	MaxLatencyMs      = 600000
)

// Kinds mirrors ComponentKind in frontend/src/board/catalog/types.ts; a kind
// the frontend does not know would draw with no colour and default behaviour.
var Kinds = []string{
	"person", "external", "dns", "cdn", "waf", "gateway", "lb", "ingress",
	"network", "cluster", "service", "pod", "function", "vm", "worker", "job",
	"queue", "topic", "stream", "cache", "db", "store", "identity", "ws", "orchestrator", "device",
}

var (
	componentIDRe = regexp.MustCompile(`^[a-z0-9-]{1,48}$`)
	iconNameRe    = regexp.MustCompile(`^[0-9a-f]{64}\.(svg|png|jpg|webp)$`)
	designIDRe    = regexp.MustCompile(`^[A-Za-z0-9_-]{1,32}$`)
)

var iconMIME = map[string]string{
	"svg":  "image/svg+xml",
	"png":  "image/png",
	"jpg":  "image/jpeg",
	"webp": "image/webp",
}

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
	sort.SliceStable(list, func(i, j int) bool { return strings.ToLower(list[i].Label) < strings.ToLower(list[j].Label) })
	if list == nil {
		list = []models.CustomComponent{} // JSON [], not null: the frontend maps over it
	}
	return list, nil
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
	replaced, previous := false, ""
	for i := range list {
		if list[i].ID == c.ID {
			previous = list[i].Icon
			list[i], replaced = c, true
		}
	}
	if !replaced {
		if len(list) >= MaxComponents {
			return []string{fmt.Sprintf("already %d components, limit %d", len(list), MaxComponents)}
		}
		list = append(list, c)
	}
	if err := s.write(list); err != nil {
		return []string{err.Error()}
	}
	releaseIcon(list, icons, previous)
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
	kept, previous := list[:0], ""
	for _, c := range list {
		if c.ID == id {
			previous = c.Icon
		} else {
			kept = append(kept, c)
		}
	}
	if len(kept) == len(list) {
		return fmt.Errorf("no component %q", id)
	}
	if err := s.write(kept); err != nil {
		return err
	}
	if _, icons, err := s.paths(); err == nil {
		releaseIcon(kept, icons, previous)
	}
	return nil
}

// releaseIcon removes name if no component in list uses it any more. Only the
// icon a change let go is considered: an icon picked in an editor that has not
// been saved yet is used by nothing, and must survive other components' saves.
// Best effort — a file left behind costs a few kilobytes.
func releaseIcon(list []models.CustomComponent, icons, name string) {
	if !iconNameRe.MatchString(name) {
		return
	}
	for _, c := range list {
		if c.Icon == name {
			return
		}
	}
	_ = os.Remove(filepath.Join(icons, name))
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
			_ = os.Remove(filepath.Join(icons, e.Name()))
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
	ext, err := CheckIcon(data)
	if err != nil {
		return "", "", err
	}
	sum := sha256.Sum256(data)
	name = hex.EncodeToString(sum[:]) + "." + ext

	s.mu.Lock()
	defer s.mu.Unlock()
	_, icons, err := s.paths()
	if err != nil {
		return "", "", err
	}
	if err := atomicfile.Write(filepath.Join(icons, name), data, 0o644); err != nil {
		return "", "", err
	}
	return name, dataURL(ext, data), nil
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

func dataURL(ext string, data []byte) string {
	return "data:" + iconMIME[ext] + ";base64," + base64.StdEncoding.EncodeToString(data)
}

// CheckIcon returns the stored extension for an acceptable icon, or why it is
// not one. Raster images are recognised by their signature, never by their
// file name. An SVG must parse as SVG and may not carry script, event
// handlers, embedded HTML, entity declarations or references outside itself.
// The frontend only ever draws icons through <img>, where none of that could
// run anyway; refusing it here as well means a stored icon is inert wherever
// it is used later — another app, a shared board, a future sync.
func CheckIcon(data []byte) (string, error) {
	switch {
	case len(data) == 0:
		return "", errors.New("the file is empty")
	case len(data) > MaxIconBytes:
		return "", fmt.Errorf("the image is %d KB; the limit is %d KB", len(data)>>10, MaxIconBytes>>10)
	case bytes.HasPrefix(data, []byte("\x89PNG\r\n\x1a\n")):
		return "png", nil
	case bytes.HasPrefix(data, []byte{0xFF, 0xD8, 0xFF}):
		return "jpg", nil
	case len(data) >= 12 && bytes.Equal(data[:4], []byte("RIFF")) && bytes.Equal(data[8:12], []byte("WEBP")):
		return "webp", nil
	}
	if err := checkSVG(data); err != nil {
		return "", err
	}
	return "svg", nil
}

func checkSVG(data []byte) error {
	if !utf8.Valid(data) {
		return errors.New("not a PNG, JPEG, WebP or SVG image")
	}
	d := xml.NewDecoder(bytes.NewReader(data))
	d.Strict = true
	root := true
	for {
		tok, err := d.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			if root {
				return errors.New("not a PNG, JPEG, WebP or SVG image")
			}
			return fmt.Errorf("the SVG is not well-formed: %v", err)
		}
		switch t := tok.(type) {
		case xml.Directive:
			return errors.New("the SVG declares a DOCTYPE or entities, which icons do not need")
		case xml.ProcInst:
			if t.Target != "xml" {
				return fmt.Errorf("the SVG contains a <?%s?> instruction", t.Target)
			}
		case xml.StartElement:
			name := strings.ToLower(t.Name.Local)
			if root {
				if name != "svg" {
					return errors.New("not a PNG, JPEG, WebP or SVG image")
				}
				root = false
			}
			if name == "script" || name == "foreignobject" || name == "iframe" || name == "embed" || name == "object" {
				return fmt.Errorf("the SVG contains <%s>, which icons may not", t.Name.Local)
			}
			for _, a := range t.Attr {
				attr := strings.ToLower(a.Name.Local)
				if strings.HasPrefix(attr, "on") {
					return fmt.Errorf("the SVG has an event handler (%s), which icons may not", a.Name.Local)
				}
				if attr == "href" && !strings.HasPrefix(strings.TrimSpace(a.Value), "#") &&
					!strings.HasPrefix(strings.TrimSpace(a.Value), "data:image/") {
					return fmt.Errorf("the SVG links outside itself (%q); icons must be self-contained", a.Value)
				}
			}
		}
	}
	if root {
		return errors.New("not a PNG, JPEG, WebP or SVG image")
	}
	return nil
}

// ValidateComponent returns every reason c is unacceptable, or nil. icons is
// the folder its Icon must exist in.
func ValidateComponent(c *models.CustomComponent, icons string) []string {
	v := &validator{}
	if !componentIDRe.MatchString(c.ID) {
		v.add("component: id %q must be 1-48 characters of a-z 0-9 -", c.ID)
	}
	label := strings.TrimSpace(c.Label)
	if label == "" {
		v.add("component: a name is required")
	} else if utf8.RuneCountInString(label) > MaxComponentLabel {
		v.add("component: name is longer than %d characters", MaxComponentLabel)
	}
	if utf8.RuneCountInString(c.Badge) > 4 {
		v.add("component: badge %q is longer than 4 characters", c.Badge)
	}
	if !contains(Kinds, c.Kind) {
		v.add("component: kind %q is not one of %v", c.Kind, Kinds)
	}
	if levelIndex(c.Level) < 0 {
		v.add("component: level %q is not one of %v", c.Level, Levels)
	}
	if utf8.RuneCountInString(c.Category) > MaxCategoryLen {
		v.add("component: category is longer than %d characters", MaxCategoryLen)
	}
	v.text("component", "description", c.Description)
	if len(c.Protocols) > MaxProtocols {
		v.add("component: %d protocols, limit %d", len(c.Protocols), MaxProtocols)
	}
	for _, p := range c.Protocols {
		if !protocolRe.MatchString(p) {
			v.add("component: protocol %q must be a short lowercase token", p)
		}
	}
	if c.LatencyMs < 0 || c.LatencyMs > MaxLatencyMs {
		v.add("component: latency %v ms must be between 0 and %d", c.LatencyMs, MaxLatencyMs)
	}
	v.transforms("component", c.Defaults, map[string]bool{})
	if c.Icon != "" {
		if !iconNameRe.MatchString(c.Icon) {
			v.add("component: icon %q is not a stored icon name", c.Icon)
		} else if _, err := os.Stat(filepath.Join(icons, c.Icon)); err != nil {
			v.add("component: icon %q is not stored; choose the image again", c.Icon)
		}
	}
	if c.Design != "" {
		// The design lives in the board database, which Go cannot see; only
		// the reference's shape is checked here.
		if !designIDRe.MatchString(c.Design) {
			v.add("component: design %q is not a design id", c.Design)
		}
		if c.Icon != "" {
			v.add("component: has both an uploaded picture and a design; keep one")
		}
	}
	return v.errs
}

func contains(list []string, s string) bool {
	for _, x := range list {
		if x == s {
			return true
		}
	}
	return false
}
