// Package homedir reads ~ in a folder a person typed or wrote, as a shell would.
package homedir

import (
	"os"
	"path/filepath"
	"strings"
)

// Expand returns path with a leading ~ or ~/ replaced by the home folder.
// Anything else, ~user included, is returned as it is.
func Expand(path string) string {
	if path != "~" && !strings.HasPrefix(path, "~/") {
		return path
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return path
	}
	return filepath.Join(home, path[1:])
}
