package board

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

// makeArchive builds a gzip'd tar shaped like PGlite's dumpDataDir output.
func makeArchive(t *testing.T, files map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := gzip.NewWriter(&buf)
	tw := tar.NewWriter(zw)
	for name, body := range files {
		if err := tw.WriteHeader(&tar.Header{Name: name, Mode: 0o600, Size: int64(len(body))}); err != nil {
			t.Fatal(err)
		}
		if _, err := tw.Write([]byte(body)); err != nil {
			t.Fatal(err)
		}
	}
	if err := tw.Close(); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func testStore(t *testing.T) (*Store, string) {
	t.Helper()
	dir := t.TempDir()
	return &Store{
		dir: func() (string, error) { return dir, nil },
		now: func() time.Time { return time.Unix(1700000000, 0) },
	}, dir
}

func TestCheckSnapshot(t *testing.T) {
	good := makeArchive(t, map[string]string{"pgdata/PG_VERSION": "17"})
	tests := []struct {
		name    string
		data    []byte
		wantErr string
	}{
		{"valid archive", good, ""},
		{"not gzip", []byte("hello"), "not a gzip archive"},
		{"truncated", good[:len(good)/2], "corrupt archive"},
		{"empty tar", makeArchive(t, nil), "archive is empty"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			err := checkSnapshot(tc.data)
			if tc.wantErr == "" {
				if err != nil {
					t.Fatalf("checkSnapshot = %v, want nil", err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Errorf("checkSnapshot = %v, want error containing %q", err, tc.wantErr)
			}
		})
	}
}

func TestStoreLoad(t *testing.T) {
	good := makeArchive(t, map[string]string{"pgdata/PG_VERSION": "17"})
	tests := []struct {
		name        string
		onDisk      []byte // nil = no file
		wantData    bool
		wantNotice  string
		wantAsideAt bool
	}{
		{name: "no snapshot yet", onDisk: nil},
		{name: "valid snapshot", onDisk: good, wantData: true},
		{name: "corrupt snapshot moved aside", onDisk: []byte("garbage"), wantNotice: "kept as", wantAsideAt: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s, dir := testStore(t)
			path := filepath.Join(dir, SnapshotFileName)
			if tc.onDisk != nil {
				if err := os.WriteFile(path, tc.onDisk, 0o644); err != nil {
					t.Fatal(err)
				}
			}
			got := s.Load()
			if (got.Data != "") != tc.wantData {
				t.Errorf("Data set = %v, want %v", got.Data != "", tc.wantData)
			}
			if tc.wantData {
				raw, _ := base64.StdEncoding.DecodeString(got.Data)
				if !bytes.Equal(raw, good) {
					t.Error("Data does not decode to the stored bytes")
				}
			}
			if !strings.Contains(got.Notice, tc.wantNotice) {
				t.Errorf("Notice = %q, want it to contain %q", got.Notice, tc.wantNotice)
			}
			if tc.wantAsideAt {
				if _, err := os.Stat(path + ".corrupt-1700000000"); err != nil {
					t.Errorf("corrupt file was not kept aside: %v", err)
				}
				if _, err := os.Stat(path); !os.IsNotExist(err) {
					t.Errorf("corrupt file still in place: %v", err)
				}
			}
		})
	}
}

func TestStoreSave(t *testing.T) {
	good := makeArchive(t, map[string]string{"pgdata/PG_VERSION": "17"})
	tests := []struct {
		name    string
		in      string
		wantErr string
	}{
		{"valid", base64.StdEncoding.EncodeToString(good), ""},
		{"not base64", "%%%", "decode snapshot"},
		{"not an archive", base64.StdEncoding.EncodeToString([]byte("nope")), "not a gzip archive"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s, dir := testStore(t)
			err := s.Save(tc.in)
			path := filepath.Join(dir, SnapshotFileName)
			if tc.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
					t.Fatalf("Save = %v, want error containing %q", err, tc.wantErr)
				}
				if _, statErr := os.Stat(path); !os.IsNotExist(statErr) {
					t.Error("a rejected snapshot was written")
				}
				return
			}
			if err != nil {
				t.Fatalf("Save = %v", err)
			}
			if got := s.Load(); got.Data != tc.in {
				t.Error("Load after Save returned different data")
			}
		})
	}
}

// Concurrent saves must each land whole; run under -race.
func TestStoreConcurrentSaves(t *testing.T) {
	s, _ := testStore(t)
	var wg sync.WaitGroup
	payloads := make([]string, 8)
	for i := range payloads {
		payloads[i] = base64.StdEncoding.EncodeToString(makeArchive(t, map[string]string{"v": strings.Repeat("x", i+1)}))
	}
	for _, p := range payloads {
		wg.Add(1)
		go func(p string) {
			defer wg.Done()
			if err := s.Save(p); err != nil {
				t.Errorf("Save: %v", err)
			}
		}(p)
	}
	wg.Wait()
	got := s.Load().Data
	for _, p := range payloads {
		if got == p {
			return
		}
	}
	t.Error("final snapshot is none of the saved payloads")
}

func TestStoreSetAside(t *testing.T) {
	good := makeArchive(t, map[string]string{"pgdata/PG_VERSION": "17"})
	tests := []struct {
		name       string
		onDisk     []byte // nil = no file
		wantNotice string
	}{
		{name: "nothing stored is nothing to move", onDisk: nil, wantNotice: ""},
		{
			name:       "a stored snapshot is kept beside, not replaced",
			onDisk:     good,
			wantNotice: "the board database could not be opened (schema v12); it was kept as ",
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s, dir := testStore(t)
			path := filepath.Join(dir, SnapshotFileName)
			if tc.onDisk != nil {
				if err := os.WriteFile(path, tc.onDisk, 0o644); err != nil {
					t.Fatal(err)
				}
			}
			notice, err := s.SetAside("schema v12")
			if err != nil {
				t.Fatalf("SetAside = %v", err)
			}
			if tc.wantNotice == "" {
				if notice != "" {
					t.Errorf("notice = %q, want none", notice)
				}
				return
			}
			if !strings.HasPrefix(notice, tc.wantNotice) {
				t.Errorf("notice = %q, want prefix %q", notice, tc.wantNotice)
			}
			kept, err := os.ReadFile(path + ".corrupt-1700000000")
			if err != nil || !bytes.Equal(kept, tc.onDisk) {
				t.Errorf("snapshot not kept aside intact: %v", err)
			}
			if _, err := os.Stat(path); !os.IsNotExist(err) {
				t.Errorf("snapshot still in place: %v", err)
			}
		})
	}
}
