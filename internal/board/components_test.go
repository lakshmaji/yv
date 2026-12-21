package board

import (
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"

	"yv/internal/models"
)

const goodSVG = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 8 8"><defs><path id="p" d="M0 0h8v8z"/></defs><use xlink:href="#p"/></svg>`

func testComponentStore(t *testing.T) (*ComponentStore, string) {
	t.Helper()
	dir := t.TempDir()
	return &ComponentStore{dir: func() (string, error) { return dir, nil }}, dir
}

// writeIcon puts data in a temp file and returns its path, as a file picker would.
func writeIcon(t *testing.T, name string, data []byte) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), name)
	if err := os.WriteFile(p, data, 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

func validComponent() models.CustomComponent {
	return models.CustomComponent{
		ID: "billing", Label: "Billing API", Kind: "service", Level: "container",
		Protocols: []string{"http"}, LatencyMs: 12,
		Defaults: []models.Transform{{ID: "d1", Name: "tag", Ops: []models.TransformOp{{Op: "setHeader"}}}},
	}
}

func TestCheckIcon(t *testing.T) {
	big := make([]byte, MaxIconBytes+1)
	copy(big, "\x89PNG\r\n\x1a\n")
	tests := []struct {
		name    string
		data    string
		wantExt string
		wantErr string
	}{
		{"png", "\x89PNG\r\n\x1a\nrest", "png", ""},
		{"jpeg", "\xFF\xD8\xFF\xE0rest", "jpg", ""},
		{"webp", "RIFF\x10\x00\x00\x00WEBPVP8 ", "webp", ""},
		{"plain svg", `<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>`, "svg", ""},
		{"svg with prolog, defs and fragment href", goodSVG, "svg", ""},
		{"svg with embedded data image", `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,AAAA"/></svg>`, "svg", ""},
		{"empty", "", "", "empty"},
		{"too big", string(big), "", "limit"},
		{"text file", "hello world", "", "not a PNG, JPEG, WebP or SVG"},
		{"gif", "GIF89a....", "", "not a PNG, JPEG, WebP or SVG"},
		{"html root", `<html><body/></html>`, "", "not a PNG, JPEG, WebP or SVG"},
		{"invalid utf8", "<svg>\xff</svg>", "", "not a PNG, JPEG, WebP or SVG"},
		{"script", `<svg><script>alert(1)</script></svg>`, "", "<script>"},
		{"script any case", `<svg><SCRIPT>alert(1)</SCRIPT></svg>`, "", "<SCRIPT>"},
		{"namespaced script", `<svg xmlns:h="http://www.w3.org/1999/xhtml"><h:script>x</h:script></svg>`, "", "<script>"},
		{"foreignObject", `<svg><foreignObject><div/></foreignObject></svg>`, "", "<foreignObject>"},
		{"iframe", `<svg><iframe/></svg>`, "", "<iframe>"},
		{"onload", `<svg onload="alert(1)"/>`, "", "event handler"},
		{"onclick on child", `<svg><rect onClick="x"/></svg>`, "", "event handler"},
		{"external href", `<svg><use href="https://evil.example/x.svg#a"/></svg>`, "", "links outside"},
		{"javascript xlink", `<svg xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href="javascript:alert(1)"/></svg>`, "", "links outside"},
		{"file href on image", `<svg><image href="file:///etc/passwd"/></svg>`, "", "links outside"},
		{"doctype with entity", `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "y">]><svg>&x;</svg>`, "", "DOCTYPE"},
		{"stylesheet instruction", `<?xml-stylesheet href="http://evil/x.css"?><svg/>`, "", "<?xml-stylesheet?>"},
		{"truncated svg", `<svg><rect`, "", "not well-formed"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			ext, err := CheckIcon([]byte(tc.data))
			if tc.wantErr == "" {
				if err != nil || ext != tc.wantExt {
					t.Fatalf("CheckIcon = %q, %v; want %q, nil", ext, err, tc.wantExt)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("CheckIcon error = %v; want one containing %q", err, tc.wantErr)
			}
		})
	}
}

func TestValidateComponent(t *testing.T) {
	icons := t.TempDir()
	stored := strings.Repeat("a", 64) + ".svg"
	if err := os.WriteFile(filepath.Join(icons, stored), []byte(goodSVG), 0o644); err != nil {
		t.Fatal(err)
	}
	tests := []struct {
		name    string
		edit    func(c *models.CustomComponent)
		wantErr string
	}{
		{"valid", func(*models.CustomComponent) {}, ""},
		{"valid with stored icon", func(c *models.CustomComponent) { c.Icon = stored }, ""},
		{"valid with no defaults or protocols", func(c *models.CustomComponent) { c.Defaults, c.Protocols = nil, nil }, ""},
		{"id with dot", func(c *models.CustomComponent) { c.ID = "a.b" }, "id"},
		{"id uppercase", func(c *models.CustomComponent) { c.ID = "Billing" }, "id"},
		{"id empty", func(c *models.CustomComponent) { c.ID = "" }, "id"},
		{"id too long", func(c *models.CustomComponent) { c.ID = strings.Repeat("a", 49) }, "id"},
		{"no name", func(c *models.CustomComponent) { c.Label = "  " }, "name is required"},
		{"name too long", func(c *models.CustomComponent) { c.Label = strings.Repeat("n", MaxComponentLabel+1) }, "name is longer"},
		{"badge too long", func(c *models.CustomComponent) { c.Badge = "ABCDE" }, "badge"},
		{"unknown kind", func(c *models.CustomComponent) { c.Kind = "spaceship" }, "kind"},
		{"unknown level", func(c *models.CustomComponent) { c.Level = "galaxy" }, "level"},
		{"category too long", func(c *models.CustomComponent) { c.Category = strings.Repeat("c", MaxCategoryLen+1) }, "category"},
		{"bad protocol", func(c *models.CustomComponent) { c.Protocols = []string{"HTTP/2"} }, "protocol"},
		{"too many protocols", func(c *models.CustomComponent) { c.Protocols = make([]string, MaxProtocols+1) }, "protocols, limit"},
		{"negative latency", func(c *models.CustomComponent) { c.LatencyMs = -1 }, "latency"},
		{"huge latency", func(c *models.CustomComponent) { c.LatencyMs = MaxLatencyMs + 1 }, "latency"},
		{"unknown op in defaults", func(c *models.CustomComponent) { c.Defaults[0].Ops[0].Op = "launchMissiles" }, "unknown op"},
		{"icon path traversal", func(c *models.CustomComponent) { c.Icon = "../../etc/passwd" }, "not a stored icon name"},
		{"icon not stored", func(c *models.CustomComponent) { c.Icon = strings.Repeat("b", 64) + ".png" }, "not stored"},
		{"valid design", func(c *models.CustomComponent) { c.Design = "d-k3x9" }, ""},
		{"design id with a path", func(c *models.CustomComponent) { c.Design = "../x" }, "not a design id"},
		{"design id too long", func(c *models.CustomComponent) { c.Design = strings.Repeat("d", 33) }, "not a design id"},
		{"both a picture and a design", func(c *models.CustomComponent) { c.Icon, c.Design = stored, "d1" }, "keep one"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := validComponent()
			tc.edit(&c)
			errs := ValidateComponent(&c, icons)
			if tc.wantErr == "" {
				if len(errs) != 0 {
					t.Fatalf("ValidateComponent = %v; want none", errs)
				}
				return
			}
			if !slices.ContainsFunc(errs, func(e string) bool { return strings.Contains(e, tc.wantErr) }) {
				t.Fatalf("ValidateComponent = %v; want one containing %q", errs, tc.wantErr)
			}
		})
	}
}

func TestComponentStoreRoundTrip(t *testing.T) {
	s, dir := testComponentStore(t)
	if list, err := s.List(); err != nil || list == nil || len(list) != 0 {
		t.Fatalf("empty List = %#v, %v; want an empty, non-nil slice (null breaks the frontend)", list, err)
	}

	name, url, err := s.ImportIcon(writeIcon(t, "logo.svg", []byte(goodSVG)))
	if err != nil {
		t.Fatalf("ImportIcon: %v", err)
	}
	if !iconNameRe.MatchString(name) || !strings.HasPrefix(url, "data:image/svg+xml;base64,") {
		t.Fatalf("ImportIcon = %q, %q", name, url)
	}
	again, _, err := s.ImportIcon(writeIcon(t, "copy-of-logo.svg", []byte(goodSVG)))
	if err != nil || again != name {
		t.Fatalf("same bytes imported as %q (%v); want %q", again, err, name)
	}

	zeta := validComponent()
	zeta.ID, zeta.Label, zeta.Icon = "zeta", "zeta queue", name
	alpha := validComponent()
	alpha.ID, alpha.Label = "alpha", "Alpha"
	for _, c := range []models.CustomComponent{zeta, alpha} {
		if errs := s.Save(c); errs != nil {
			t.Fatalf("Save(%s) = %v", c.ID, errs)
		}
	}

	list, err := s.List()
	if err != nil {
		t.Fatal(err)
	}
	if got := []string{list[0].ID, list[1].ID}; !slices.Equal(got, []string{"alpha", "zeta"}) {
		t.Fatalf("List order = %v; want by label, case-insensitively", got)
	}
	if list[1].IconURL != url || list[0].IconURL != "" {
		t.Fatalf("IconURL = %q / %q; want the icon only on zeta", list[0].IconURL, list[1].IconURL)
	}

	raw, err := os.ReadFile(filepath.Join(dir, componentsFileName))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(raw), "iconUrl") || strings.Contains(string(raw), "base64") {
		t.Fatalf("components.json stores the derived data URL:\n%s", raw)
	}

	zeta.Label = "Zeta stream"
	if errs := s.Save(zeta); errs != nil {
		t.Fatalf("re-Save = %v", errs)
	}
	if list, _ = s.List(); len(list) != 2 || list[1].Label != "Zeta stream" {
		t.Fatalf("after replace List = %+v; want 2 with the new label", list)
	}
}

func TestComponentStoreRejectsInvalid(t *testing.T) {
	s, dir := testComponentStore(t)
	c := validComponent()
	c.Kind = "spaceship"
	if errs := s.Save(c); len(errs) == 0 {
		t.Fatal("Save accepted an unknown kind")
	}
	if _, err := os.Stat(filepath.Join(dir, componentsFileName)); !os.IsNotExist(err) {
		t.Fatalf("a rejected Save wrote components.json (stat err %v)", err)
	}
}

func TestComponentStoreDeleteCollectsIcons(t *testing.T) {
	s, dir := testComponentStore(t)
	icons := filepath.Join(dir, iconsDirName)
	shared, _, err := s.ImportIcon(writeIcon(t, "a.svg", []byte(goodSVG)))
	if err != nil {
		t.Fatal(err)
	}
	only, _, err := s.ImportIcon(writeIcon(t, "b.png", []byte("\x89PNG\r\n\x1a\nB")))
	if err != nil {
		t.Fatal(err)
	}
	stray, _, err := s.ImportIcon(writeIcon(t, "c.png", []byte("\x89PNG\r\n\x1a\nC")))
	if err != nil {
		t.Fatal(err)
	}

	a, b, c := validComponent(), validComponent(), validComponent()
	a.ID, a.Icon = "a", shared
	b.ID, b.Icon = "b", shared
	c.ID, c.Icon = "c", only
	for _, x := range []models.CustomComponent{a, b, c} {
		if errs := s.Save(x); errs != nil {
			t.Fatal(errs)
		}
	}
	exists := func(name string) bool {
		_, err := os.Stat(filepath.Join(icons, name))
		return err == nil
	}
	if !exists(stray) {
		t.Fatal("a Save removed an icon picked for a component not saved yet")
	}

	tests := []struct {
		del        string
		wantShared bool
		wantOnly   bool
	}{
		{"c", true, false},
		{"a", true, false}, // b still uses it
		{"b", false, false},
	}
	for _, tc := range tests {
		if err := s.Delete(tc.del); err != nil {
			t.Fatalf("Delete(%s): %v", tc.del, err)
		}
		if exists(shared) != tc.wantShared || exists(only) != tc.wantOnly {
			t.Fatalf("after Delete(%s): shared=%v only=%v; want %v %v",
				tc.del, exists(shared), exists(only), tc.wantShared, tc.wantOnly)
		}
	}
	if err := s.Delete("b"); err == nil || !strings.Contains(err.Error(), "no component") {
		t.Fatalf("Delete of a missing id = %v; want an error", err)
	}
	if !exists(stray) {
		t.Fatal("a Delete removed an icon it did not release")
	}
	s.SweepIcons()
	if exists(stray) {
		t.Fatal("SweepIcons left an icon no component uses")
	}
}

func TestSaveReleasesReplacedIcon(t *testing.T) {
	s, dir := testComponentStore(t)
	first, _, _ := s.ImportIcon(writeIcon(t, "a.png", []byte("\x89PNG\r\n\x1a\nA")))
	second, _, _ := s.ImportIcon(writeIcon(t, "b.png", []byte("\x89PNG\r\n\x1a\nB")))
	c := validComponent()
	c.Icon = first
	if errs := s.Save(c); errs != nil {
		t.Fatal(errs)
	}
	c.Icon = second
	if errs := s.Save(c); errs != nil {
		t.Fatal(errs)
	}
	if _, err := os.Stat(filepath.Join(dir, iconsDirName, first)); !os.IsNotExist(err) {
		t.Fatalf("the replaced icon is still stored (stat err %v)", err)
	}
}

func TestSweepIconsKeepsAllWhenListUnreadable(t *testing.T) {
	s, dir := testComponentStore(t)
	name, _, _ := s.ImportIcon(writeIcon(t, "a.png", []byte("\x89PNG\r\n\x1a\nA")))
	if err := os.WriteFile(filepath.Join(dir, componentsFileName), []byte("{"), 0o644); err != nil {
		t.Fatal(err)
	}
	s.SweepIcons()
	if _, err := os.Stat(filepath.Join(dir, iconsDirName, name)); err != nil {
		t.Fatal("SweepIcons deleted icons while the component list was unreadable")
	}
}

func TestComponentStoreMissingIconStillLists(t *testing.T) {
	s, dir := testComponentStore(t)
	name, _, err := s.ImportIcon(writeIcon(t, "a.svg", []byte(goodSVG)))
	if err != nil {
		t.Fatal(err)
	}
	c := validComponent()
	c.Icon = name
	if errs := s.Save(c); errs != nil {
		t.Fatal(errs)
	}
	if err := os.Remove(filepath.Join(dir, iconsDirName, name)); err != nil {
		t.Fatal(err)
	}
	list, err := s.List()
	if err != nil || len(list) != 1 || list[0].IconURL != "" {
		t.Fatalf("List = %+v, %v; want the component, with no icon", list, err)
	}
}

func TestComponentStoreCorruptFile(t *testing.T) {
	s, dir := testComponentStore(t)
	if err := os.WriteFile(filepath.Join(dir, componentsFileName), []byte("{not json"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := s.List(); err == nil || !strings.Contains(err.Error(), "not readable") {
		t.Fatalf("List = %v; want a not-readable error", err)
	}
	if errs := s.Save(validComponent()); len(errs) == 0 {
		t.Fatal("Save over an unreadable file succeeded; it would have dropped every component in it")
	}
}

func TestImportIconRejects(t *testing.T) {
	s, dir := testComponentStore(t)
	tests := []struct {
		name    string
		path    func() string
		wantErr string
	}{
		{"missing file", func() string { return filepath.Join(t.TempDir(), "nope.png") }, "no such file"},
		{"oversize", func() string { return writeIcon(t, "big.png", make([]byte, MaxIconBytes+1)) }, "limit"},
		{"hostile svg", func() string { return writeIcon(t, "x.svg", []byte(`<svg onload="x"/>`)) }, "event handler"},
		{"png named svg is still a png", func() string { return writeIcon(t, "x.svg", []byte("\x89PNG\r\n\x1a\n")) }, ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			name, _, err := s.ImportIcon(tc.path())
			if tc.wantErr == "" {
				if err != nil || !strings.HasSuffix(name, ".png") {
					t.Fatalf("ImportIcon = %q, %v; want a .png", name, err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("ImportIcon error = %v; want %q", err, tc.wantErr)
			}
		})
	}
	entries, _ := os.ReadDir(filepath.Join(dir, iconsDirName))
	if len(entries) != 1 {
		t.Fatalf("icons folder holds %d files; want only the accepted png", len(entries))
	}
}

func TestComponentStoreConcurrentSaves(t *testing.T) {
	s, _ := testComponentStore(t)
	var wg sync.WaitGroup
	for i := range 20 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			c := validComponent()
			c.ID = "c" + strings.Repeat("x", i)
			if errs := s.Save(c); errs != nil {
				t.Error(errs)
			}
		}()
	}
	wg.Wait()
	if list, err := s.List(); err != nil || len(list) != 20 {
		t.Fatalf("List after concurrent saves = %d, %v; want 20 — a save was lost", len(list), err)
	}
}

// TestKindsMatchFrontend keeps Kinds and the TypeScript ComponentKind union
// equal; a kind one side does not know is a component that cannot be drawn.
func TestKindsMatchFrontend(t *testing.T) {
	src, err := os.ReadFile("../../frontend/src/board/catalog/types.ts")
	if err != nil {
		t.Fatal(err)
	}
	block := regexp.MustCompile(`(?s)export type ComponentKind =(.*?);`).FindSubmatch(src)
	if block == nil {
		t.Fatal("ComponentKind union not found in types.ts")
	}
	var ts []string
	for _, m := range regexp.MustCompile(`'([a-z]+)'`).FindAllSubmatch(block[1], -1) {
		ts = append(ts, string(m[1]))
	}
	got, want := slices.Sorted(slices.Values(Kinds)), slices.Sorted(slices.Values(ts))
	if !slices.Equal(got, want) {
		t.Fatalf("Go Kinds = %v\nTS ComponentKind = %v", got, want)
	}
}
