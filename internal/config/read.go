package config

// Reading one config file from disk, for the scan's review and for the import
// that follows it.

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"yv/internal/models"
)

// maxImportSize bounds a file the user picks, which may be an export of every
// project they have.
const maxImportSize = 64 << 20

// refusedFile is why a file was not read. key stands in for its content hash,
// so it can be answered for and is offered again only when it changes.
type refusedFile struct{ key, reason string }

func (r refusedFile) Error() string { return r.reason }

// readBounded reads the config at path, at most limit bytes of it. A config
// arrives by git clone, so it may be a link to something with no end, as
// /dev/zero is: only a regular file is opened. os.Stat follows a link, as
// opening does.
func readBounded(path string, limit int64) ([]byte, error) {
	info, err := os.Stat(path)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, refusedFile{"not-a-file", "not a regular file"}
	}
	// Checked before opening, so an enormous file costs no read.
	if size := info.Size(); size > limit {
		return nil, refusedFile{
			fmt.Sprintf("oversize-%d", size),
			fmt.Sprintf("file is %d KB, larger than the %d KB limit", size/1024, limit/1024),
		}
	}
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return readAtMost(f, limit)
}

// readAtMost reads all of r, refusing more than limit bytes. A size can be
// wrong: Linux says the files in /proc are empty.
func readAtMost(r io.Reader, limit int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(r, limit+1))
	if err == nil && int64(len(data)) > limit {
		return nil, refusedFile{"oversize", fmt.Sprintf("file is larger than the %d KB limit", limit/1024)}
	}
	return data, err
}

// readHit reads and validates one config file. It never returns an error: a
// file that cannot be used becomes a hit carrying the reason, so the dialog can
// show it greyed out rather than leaving a gap the user cannot account for.
func readHit(path string, existing map[string]int, seen map[string]string) models.ScanHit {
	hit := models.ScanHit{Path: path, Dir: filepath.Dir(path)}

	data, err := readBounded(path, maxYAMLSize)
	var refused refusedFile
	switch {
	case errors.As(err, &refused):
		hit.Error = refused.reason
		hit.Hash = refused.key
		hit.Unchanged = seen[path] == hit.Hash
		return hit
	case err != nil:
		hit.Error = "cannot read: " + err.Error()
		return hit
	}
	sum := sha256.Sum256(data)
	hit.Hash = hex.EncodeToString(sum[:])
	hit.Unchanged = seen[path] == hit.Hash

	p, err := unmarshalOneProject(data)
	if err != nil {
		hit.Error = "cannot parse: " + err.Error()
		return hit
	}

	dropped, err := validateScanned(&p, hit.Dir)
	if err != nil {
		hit.Error = err.Error()
		return hit
	}

	hit.Project = p
	hit.Dropped = dropped
	if n, ok := existing[p.ID]; ok {
		hit.Exists = true
		hit.ExistingCommands = n
	}
	return hit
}

// readProjectFile reads and validates one config file from disk.
func readProjectFile(path string) (models.Project, error) {
	data, err := readBounded(path, maxYAMLSize)
	if err != nil {
		return models.Project{}, err
	}
	p, err := unmarshalOneProject(data)
	if err != nil {
		return models.Project{}, fmt.Errorf("cannot parse: %w", err)
	}
	if _, err := validateScanned(&p, filepath.Dir(path)); err != nil {
		return models.Project{}, err
	}
	return p, nil
}
