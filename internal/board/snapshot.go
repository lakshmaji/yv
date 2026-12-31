//go:build !js

package board

// Desktop only: in a browser the snapshot is kept by the web adapter, and this
// file's logger would pull Sentry and net/http into the WASM.

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"sync"
	"time"

	"yv/internal/atomicfile"
	"yv/internal/logger"
	"yv/internal/models"
)

// SnapshotFileName is the PGlite data directory, as PGlite's
// dumpDataDir('gzip') produces it.
const SnapshotFileName = "board.pgdata.tar.gz"

// MaxSnapshotBytes bounds what is read back at startup. A board database is a
// few megabytes; anything near this is not one.
const MaxSnapshotBytes = 256 << 20

// Store persists the frontend's PGlite database.
//
// PGlite runs in memory in the webview; durability goes through here rather
// than IndexedDB, because WebKit ties IndexedDB to the page origin (which
// differs between `wails dev` and the packaged app) and may evict it. The
// mutex serialises writers; Load takes no lock because atomicfile makes a torn
// read impossible.
type Store struct {
	mu  sync.Mutex
	dir func() (string, error)
	now func() time.Time
}

// NewStore returns a Store under the user's yv config directory.
func NewStore() *Store {
	return &Store{dir: configDir, now: time.Now}
}

func configDir() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("UserConfigDir: %w", err)
	}
	appDir := filepath.Join(dir, "yv")
	if err := os.MkdirAll(appDir, 0o755); err != nil {
		return "", fmt.Errorf("MkdirAll: %w", err)
	}
	return appDir, nil
}

func (s *Store) path() (string, error) {
	dir, err := s.dir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, SnapshotFileName), nil
}

// Load returns the stored snapshot. A missing one is an empty Data (a fresh
// database). One that cannot be used is moved aside, never deleted, and
// reported in Notice — showing an empty board list without saying why would
// read as "my boards are gone".
func (s *Store) Load() models.BoardSnapshot {
	path, err := s.path()
	if err != nil {
		return models.BoardSnapshot{Notice: "board storage unavailable: " + err.Error()}
	}
	data, err := readBounded(path)
	if errors.Is(err, fs.ErrNotExist) {
		return models.BoardSnapshot{}
	}
	if err == nil {
		err = checkSnapshot(data)
	}
	if err != nil {
		return models.BoardSnapshot{Notice: s.quarantine(path, err)}
	}
	return models.BoardSnapshot{Data: base64.StdEncoding.EncodeToString(data)}
}

func readBounded(path string) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, MaxSnapshotBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > MaxSnapshotBytes {
		return nil, fmt.Errorf("snapshot is larger than %d bytes", MaxSnapshotBytes)
	}
	return data, nil
}

func (s *Store) quarantine(path string, cause error) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	aside, err := s.moveAside(path)
	if err != nil {
		logger.Error("board: could not move unreadable snapshot aside", err, "path", path)
		return fmt.Sprintf("the board database could not be read (%v) and could not be moved aside (%v)", cause, err)
	}
	logger.Error("board: unreadable snapshot moved aside", cause, "to", aside)
	return fmt.Sprintf("the board database could not be read (%v); it was kept as %s and a new one was started", cause, aside)
}

// SetAside moves the stored snapshot out of the way, for a session that
// could not open it (reason says why: a schema newer than that build, or a
// data directory PGlite refused). Such a session started from an empty
// database, so its first save would otherwise replace boards it never read.
// Returns the notice to show, or "" when there was nothing to move.
func (s *Store) SetAside(reason string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	path, err := s.path()
	if err != nil {
		return "", err
	}
	aside, err := s.moveAside(path)
	if errors.Is(err, fs.ErrNotExist) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("move the board database aside: %w", err)
	}
	logger.Warn("board: snapshot this build could not open moved aside", "reason", reason, "to", aside)
	return fmt.Sprintf("the board database could not be opened (%s); it was kept as %s before saving the new one", reason, aside), nil
}

// moveAside renames path beside itself and returns the new name. The caller
// holds s.mu.
func (s *Store) moveAside(path string) (string, error) {
	aside := fmt.Sprintf("%s.corrupt-%d", path, s.now().Unix())
	if err := os.Rename(path, aside); err != nil {
		return "", err
	}
	return aside, nil
}

// Save replaces the stored snapshot with the base64 gzip'd tar in b64.
func (s *Store) Save(b64 string) error {
	data, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		return fmt.Errorf("decode snapshot: %w", err)
	}
	if len(data) > MaxSnapshotBytes {
		return fmt.Errorf("snapshot is %d bytes, limit %d", len(data), MaxSnapshotBytes)
	}
	// Refuse to overwrite a good database with something that is not one; the
	// next startup would have nothing to load.
	if err := checkSnapshot(data); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	path, err := s.path()
	if err != nil {
		return err
	}
	return atomicfile.Write(path, data, 0o644)
}

// checkSnapshot reads the whole archive, which verifies the gzip checksum and
// that the tar is well formed — a truncated file fails here, not in PGlite.
func checkSnapshot(data []byte) error {
	zr, err := gzip.NewReader(bytes.NewReader(data))
	if err != nil {
		return fmt.Errorf("not a gzip archive: %w", err)
	}
	defer zr.Close()
	tr := tar.NewReader(zr)
	entries := 0
	for {
		_, err := tr.Next()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return fmt.Errorf("corrupt archive: %w", err)
		}
		if _, err := io.Copy(io.Discard, tr); err != nil {
			return fmt.Errorf("corrupt archive: %w", err)
		}
		entries++
	}
	if entries == 0 {
		return errors.New("archive is empty")
	}
	return nil
}
