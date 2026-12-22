package main

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"yv/internal/board"
	"yv/internal/models"
)

// fakeDialogs answers file dialogs without a window.
type fakeDialogs struct {
	open, save string
	err        error
	savedAs    string
}

func (f *fakeDialogs) openFile(string, wailsRuntime.FileFilter) (string, error) {
	return f.open, f.err
}
func (f *fakeDialogs) saveFile(_, def string) (string, error) {
	f.savedAs = def
	return f.save, f.err
}

func newBoardApp(t *testing.T, d *fakeDialogs) *App {
	t.Helper()
	isolateAppHome(t)
	return &App{boards: board.NewStore(), dialogs: d, components: board.NewComponentStore()}
}

const sampleBoardYAML = `id: shop
name: Shop Platform
version: 1
elements:
  - {id: edge, level: context, name: Edge, catalogId: aws.alb}
  - {id: api, parentId: edge, level: container, name: API, catalogId: generic.http-service}
  - {id: cache, level: context, name: Cache, catalogId: aws.elasticache,
     transforms: [{id: hit, ops: [{op: cacheLookup, args: {hitRate: 0.8}}]}]}
relations:
  - {id: r1, from: api, to: cache, protocol: redis}
transforms:
  - {id: reqid, ops: [{op: setHeader, args: {name: x-request-id, value: abc}}]}
workflows:
  - id: checkout
    name: Checkout
    entry: edge
    seed: 7
    request: {kind: request, protocol: http, headers: {host: shop.example}, body: {sku: 42}}
`

// Import → export → import must give the same board, and the second export
// must be byte-identical to the first: a file that changes every time it is
// exported makes a noisy diff in whatever repo it is committed to.
func TestBoardImportExportRoundTrip(t *testing.T) {
	d := &fakeDialogs{}
	a := newBoardApp(t, d)
	dir := t.TempDir()
	in := filepath.Join(dir, "in.yaml")
	if err := os.WriteFile(in, []byte(sampleBoardYAML), 0o644); err != nil {
		t.Fatal(err)
	}

	d.open = in
	first := a.ImportBoard()
	if first.Board == nil {
		t.Fatalf("ImportBoard errors: %v", first.Errors)
	}

	outs := []string{filepath.Join(dir, "a.yaml"), filepath.Join(dir, "b.yaml")}
	var exported [][]byte
	for _, out := range outs {
		d.save = out
		got, err := a.ExportBoard(*first.Board)
		if err != nil || got != out {
			t.Fatalf("ExportBoard = %q, %v", got, err)
		}
		data, err := os.ReadFile(out)
		if err != nil {
			t.Fatal(err)
		}
		exported = append(exported, data)
	}
	if d.savedAs != "shop-platform.board.yaml" {
		t.Errorf("default file name = %q", d.savedAs)
	}
	if !bytes.Equal(exported[0], exported[1]) {
		t.Error("two exports of the same board differ")
	}

	d.open = outs[0]
	second := a.ImportBoard()
	if second.Board == nil {
		t.Fatalf("re-import errors: %v", second.Errors)
	}
	if !reflect.DeepEqual(first.Board, second.Board) {
		t.Errorf("round trip changed the board:\n got %+v\nwant %+v", second.Board, first.Board)
	}
}

func TestImportBoardOutcomes(t *testing.T) {
	dir := t.TempDir()
	bad := filepath.Join(dir, "bad.yaml")
	if err := os.WriteFile(bad, []byte("id: x\nname: X\nversion: 1\nelements: [{id: a, level: nope, name: A}]\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	// A file from a newer build: a key this one has no field for.
	newer := filepath.Join(dir, "newer.yaml")
	if err := os.WriteFile(newer, []byte("id: x\nname: X\nversion: 1\nshadows: true\nelements: [{id: a, level: context, name: A}]\nrelations: []\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	tests := []struct {
		name      string
		d         fakeDialogs
		wantBoard bool
		wantErr   string
	}{
		{name: "cancelled", d: fakeDialogs{}},
		{name: "dialog failed", d: fakeDialogs{err: errors.New("boom")}, wantErr: "boom"},
		{name: "invalid file", d: fakeDialogs{open: bad}, wantErr: `level "nope"`},
		{name: "unknown key refused, not dropped", d: fakeDialogs{open: newer}, wantErr: `unknown field "shadows"`},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			a := newBoardApp(t, &tc.d)
			res := a.ImportBoard()
			if (res.Board != nil) != tc.wantBoard {
				t.Errorf("Board set = %v", res.Board != nil)
			}
			joined := strings.Join(res.Errors, "\n")
			if tc.wantErr == "" && joined != "" || !strings.Contains(joined, tc.wantErr) {
				t.Errorf("Errors = %q, want %q", joined, tc.wantErr)
			}
		})
	}
}

func TestExportBoardCancelledWritesNothing(t *testing.T) {
	a := newBoardApp(t, &fakeDialogs{})
	if got, err := a.ExportBoard(models.Board{Name: "x"}); got != "" || err != nil {
		t.Errorf("ExportBoard cancelled = %q, %v", got, err)
	}
}

func snapshotB64(t *testing.T, body string) string {
	t.Helper()
	var buf bytes.Buffer
	zw := gzip.NewWriter(&buf)
	tw := tar.NewWriter(zw)
	if err := tw.WriteHeader(&tar.Header{Name: "pgdata/PG_VERSION", Mode: 0o600, Size: int64(len(body))}); err != nil {
		t.Fatal(err)
	}
	tw.Write([]byte(body))
	tw.Close()
	zw.Close()
	return base64.StdEncoding.EncodeToString(buf.Bytes())
}

// The snapshot goes through the real config directory under a temp HOME.
func TestBoardSnapshotThroughApp(t *testing.T) {
	a := newBoardApp(t, &fakeDialogs{})
	if got := a.LoadBoardSnapshot(); got.Data != "" || got.Notice != "" {
		t.Fatalf("fresh LoadBoardSnapshot = %+v, want empty", got)
	}
	tests := []struct {
		name, in, want string
	}{
		{"valid", snapshotB64(t, "17"), "ok"},
		{"garbage refused", base64.StdEncoding.EncodeToString([]byte("x")), "error: not a gzip archive"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := a.SaveBoardSnapshot(tc.in); !strings.HasPrefix(got, tc.want) {
				t.Errorf("SaveBoardSnapshot = %q, want prefix %q", got, tc.want)
			}
		})
	}
	// The refused save must not have replaced the good one.
	if got := a.LoadBoardSnapshot(); got.Data != snapshotB64(t, "17") {
		t.Error("stored snapshot is not the last valid one")
	}

	var wg sync.WaitGroup
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if got := a.SaveBoardSnapshot(snapshotB64(t, strings.Repeat("v", i+1))); got != "ok" {
				t.Errorf("concurrent save = %q", got)
			}
		}(i)
	}
	wg.Wait()
	if a.LoadBoardSnapshot().Data == "" {
		t.Error("no snapshot after concurrent saves")
	}
}

func TestBoardSnapshotCorruptOnDisk(t *testing.T) {
	a := newBoardApp(t, &fakeDialogs{})
	if got := a.SaveBoardSnapshot(snapshotB64(t, "17")); got != "ok" {
		t.Fatal(got)
	}
	cfg, _ := os.UserConfigDir()
	path := filepath.Join(cfg, "yv", board.SnapshotFileName)
	if err := os.WriteFile(path, []byte("torn"), 0o644); err != nil {
		t.Fatal(err)
	}
	got := a.LoadBoardSnapshot()
	if got.Data != "" || !strings.Contains(got.Notice, "kept as") {
		t.Errorf("corrupt load = %+v, want empty data with a notice", got)
	}
	matches, _ := filepath.Glob(path + ".corrupt-*")
	if len(matches) != 1 {
		t.Errorf("corrupt snapshot kept aside %d times, want 1", len(matches))
	}
}

// A session that could not open the snapshot moves it aside before its first
// save, so the save cannot replace boards it never read.
func TestBoardSnapshotSetAsideBeforeSave(t *testing.T) {
	a := newBoardApp(t, &fakeDialogs{})
	if got := a.SaveBoardSnapshot(snapshotB64(t, "newer")); got != "ok" {
		t.Fatal(got)
	}
	notice, err := a.SetAsideBoardSnapshot("schema v12")
	if err != nil || !strings.Contains(notice, "kept as") {
		t.Fatalf("SetAsideBoardSnapshot = %q, %v; want a notice naming the kept file", notice, err)
	}
	if got := a.SaveBoardSnapshot(snapshotB64(t, "empty")); got != "ok" {
		t.Fatal(got)
	}
	cfg, _ := os.UserConfigDir()
	path := filepath.Join(cfg, "yv", board.SnapshotFileName)
	matches, _ := filepath.Glob(path + ".corrupt-*")
	if len(matches) != 1 {
		t.Fatalf("snapshot kept aside %d times, want 1", len(matches))
	}
	kept, err := os.ReadFile(matches[0])
	if err != nil {
		t.Fatal(err)
	}
	if base64.StdEncoding.EncodeToString(kept) != snapshotB64(t, "newer") {
		t.Error("the kept file is not the snapshot that was on disk")
	}
	if got := a.LoadBoardSnapshot(); got.Data != snapshotB64(t, "empty") {
		t.Error("the new session's save did not land")
	}
}

func TestExportFileName(t *testing.T) {
	tests := []struct{ in, want string }{
		{"Shop Platform", "shop-platform.board.yaml"},
		{"  ../../etc/passwd ", "etc-passwd.board.yaml"},
		{"", "board.board.yaml"},
		{"日本", "board.board.yaml"},
		{"API v2!!", "api-v2.board.yaml"},
	}
	for _, tc := range tests {
		t.Run(tc.in, func(t *testing.T) {
			if got := exportFileName(tc.in); got != tc.want {
				t.Errorf("exportFileName(%q) = %q, want %q", tc.in, got, tc.want)
			}
		})
	}
}

func TestPickBoardComponentIcon(t *testing.T) {
	dir := t.TempDir()
	write := func(name, body string) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
		return p
	}
	good := write("logo.svg", `<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>`)
	hostile := write("evil.svg", `<svg><script>alert(1)</script></svg>`)

	tests := []struct {
		name     string
		d        fakeDialogs
		wantIcon bool
		wantErr  string
	}{
		{name: "cancelled", d: fakeDialogs{}},
		{name: "dialog failed", d: fakeDialogs{err: errors.New("boom")}, wantErr: "boom"},
		{name: "hostile svg refused", d: fakeDialogs{open: hostile}, wantErr: "<script>"},
		{name: "good svg stored", d: fakeDialogs{open: good}, wantIcon: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			a := newBoardApp(t, &tc.d)
			got := a.PickBoardComponentIcon()
			if !strings.Contains(got.Error, tc.wantErr) || (tc.wantErr == "") != (got.Error == "") {
				t.Fatalf("Error = %q; want %q", got.Error, tc.wantErr)
			}
			if (got.Icon != "") != tc.wantIcon || (got.URL != "") != tc.wantIcon {
				t.Fatalf("pick = %+v; want an icon: %v", got, tc.wantIcon)
			}
		})
	}
}

// A component saved through the app comes back from List with its icon, and
// a component the store refuses reports every reason in the returned string.
func TestBoardComponentsThroughApp(t *testing.T) {
	icon := filepath.Join(t.TempDir(), "a.png")
	if err := os.WriteFile(icon, []byte("\x89PNG\r\n\x1a\nA"), 0o644); err != nil {
		t.Fatal(err)
	}
	a := newBoardApp(t, &fakeDialogs{open: icon})
	pick := a.PickBoardComponentIcon()
	if pick.Error != "" {
		t.Fatal(pick.Error)
	}

	c := models.CustomComponent{ID: "ledger", Label: "Ledger", Kind: "db", Level: "container", Icon: pick.Icon}
	if msg := a.SaveBoardComponent(c); msg != "" {
		t.Fatalf("SaveBoardComponent = %q", msg)
	}
	list, err := a.ListBoardComponents()
	if err != nil || len(list) != 1 || list[0].IconURL != pick.URL {
		t.Fatalf("ListBoardComponents = %+v, %v; want ledger with its icon", list, err)
	}

	bad := models.CustomComponent{ID: "Bad.Id", Kind: "nope", Level: "container"}
	msg := a.SaveBoardComponent(bad)
	for _, want := range []string{"id", "name is required", "kind"} {
		if !strings.Contains(msg, want) {
			t.Errorf("SaveBoardComponent(bad) = %q; want it to mention %q", msg, want)
		}
	}

	if msg := a.DeleteBoardComponent("ledger"); msg != "" {
		t.Fatalf("DeleteBoardComponent = %q", msg)
	}
	if msg := a.DeleteBoardComponent("ledger"); !strings.Contains(msg, "no component") {
		t.Fatalf("second DeleteBoardComponent = %q; want no component", msg)
	}
	if list, _ := a.ListBoardComponents(); len(list) != 0 {
		t.Fatalf("after delete List = %+v", list)
	}
}
