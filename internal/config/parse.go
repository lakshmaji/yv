package config

// Turning config files into projects and back.

import (
	"fmt"

	"yv/internal/jsonyaml"
	"yv/internal/models"
)

// toYAML and fromYAML keep their names inside this package; the encoding
// itself is jsonyaml's, shared with the board file format.
func toYAML(v any) ([]byte, error) { return jsonyaml.Marshal(v) }

func fromYAML(data []byte, out any) error { return jsonyaml.Unmarshal(data, out) }

func marshalProjects(projects []models.Project) ([]byte, error) {
	return toYAML(projects)
}

func unmarshalProjects(data []byte) ([]models.Project, error) {
	var projects []models.Project
	err := fromYAML(data, &projects)
	return projects, err
}

// unmarshalOneProject parses a single Project, accepting either a lone object
// or a list (taking the first entry).
func unmarshalOneProject(data []byte) (models.Project, error) {
	var p models.Project
	if err := fromYAML(data, &p); err == nil && p.ID != "" {
		return p, nil
	}
	var ps []models.Project
	if err := fromYAML(data, &ps); err == nil && len(ps) > 0 {
		return ps[0], nil
	}
	return models.Project{}, fmt.Errorf("no project found in file")
}
