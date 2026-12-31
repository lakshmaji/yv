package board

// The rules for the user's own components and their icons: what is acceptable,
// how a list of them changes, and which icon a change lets go. Nothing here
// touches a disk, so the browser build shares it (see wasmapi); components.go
// is the desktop's storage round it.

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"regexp"
	"slices"
	"sort"
	"strings"
	"unicode/utf8"

	"yv/internal/models"
)

const (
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

// NewIcon checks data and returns the name it is stored under, which is the
// hash of its bytes, and a data: URL to draw it from.
func NewIcon(data []byte) (name, url string, err error) {
	ext, err := CheckIcon(data)
	if err != nil {
		return "", "", err
	}
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:]) + "." + ext, dataURL(ext, data), nil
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

// CheckComponent returns every reason c is unacceptable, or nil. stored says
// whether an icon of that name is held; it is asked only about a well-formed
// name, so it may use one as a file name.
func CheckComponent(c *models.CustomComponent, stored func(icon string) bool) []string {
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
		} else if !stored(c.Icon) {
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
	return slices.Contains(list, s)
}

// UpsertComponent returns list with c added, or in place of the component with
// its id. released is the icon the replaced one let go of, "" if none.
func UpsertComponent(list []models.CustomComponent, c models.CustomComponent) (next []models.CustomComponent, released string, err error) {
	replaced, previous := false, ""
	for i := range list {
		if list[i].ID == c.ID {
			previous = list[i].Icon
			list[i], replaced = c, true
		}
	}
	if !replaced {
		if len(list) >= MaxComponents {
			return list, "", fmt.Errorf("already %d components, limit %d", len(list), MaxComponents)
		}
		list = append(list, c)
	}
	return list, unused(list, previous), nil
}

// RemoveComponent returns list without the component with id, and the icon it
// let go of, "" if none.
func RemoveComponent(list []models.CustomComponent, id string) (next []models.CustomComponent, released string, err error) {
	kept, previous := list[:0], ""
	for _, c := range list {
		if c.ID == id {
			previous = c.Icon
		} else {
			kept = append(kept, c)
		}
	}
	if len(kept) == len(list) {
		return list, "", fmt.Errorf("no component %q", id)
	}
	return kept, unused(kept, previous), nil
}

// unused returns name if it is an icon no component in list uses any more.
// Only the icon a change let go is considered: one picked in an editor that has
// not been saved yet is used by nothing, and must survive other saves.
func unused(list []models.CustomComponent, name string) string {
	if !iconNameRe.MatchString(name) {
		return ""
	}
	for _, c := range list {
		if c.Icon == name {
			return ""
		}
	}
	return name
}

// SortComponents orders list by label, ignoring case.
func SortComponents(list []models.CustomComponent) {
	sort.SliceStable(list, func(i, j int) bool { return strings.ToLower(list[i].Label) < strings.ToLower(list[j].Label) })
}
