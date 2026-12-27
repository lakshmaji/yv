package config

// Reading one config file from disk, for the scan's review and for the import
// that follows it.

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"

	"yv/internal/models"
)

// readHit reads and validates one config file. It never returns an error: a
// file that cannot be used becomes a hit carrying the reason, so the dialog can
// show it greyed out rather than leaving a gap the user cannot account for.
func readHit(path string, d fs.DirEntry, existing map[string]int, seen map[string]string) models.ScanHit {
	hit := models.ScanHit{Path: path, Dir: filepath.Dir(path)}

	// Checked before opening, so an enormous file costs no read.
	if info, err := d.Info(); err == nil && info.Size() > maxYAMLSize {
		hit.Error = fmt.Sprintf("file is %d KB, larger than the %d KB limit", info.Size()/1024, maxYAMLSize/1024)
		// Stood in for the content hash, which cannot be computed without the
		// read this branch exists to avoid. Without one the file could never be
		// marked as answered and would be re-offered on every scan forever;
		// keying on the size means it comes back if it is ever rewritten.
		hit.Hash = fmt.Sprintf("oversize-%d", info.Size())
		hit.Unchanged = seen[path] == hit.Hash
		return hit
	}

	data, err := os.ReadFile(path)
	if err != nil {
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
	info, err := os.Stat(path)
	if err != nil {
		return models.Project{}, err
	}
	if info.Size() > maxYAMLSize {
		return models.Project{}, fmt.Errorf("file is larger than the %d KB limit", maxYAMLSize/1024)
	}

	data, err := os.ReadFile(path)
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
