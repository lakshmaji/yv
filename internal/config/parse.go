package config

// Turning config files into projects and back.

import (
	"errors"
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

// errNoID refuses a project with nothing to match it by.
var errNoID = errors.New("no id — a config needs a stable id so it can be matched to a project")

// unmarshalOneProject parses a single Project, accepting either a lone object
// or a list (taking the first entry). Its errors are shown to the user as they
// are, so they say what is wrong with the file.
func unmarshalOneProject(data []byte) (models.Project, error) {
	var doc any
	if err := fromYAML(data, &doc); err != nil {
		return models.Project{}, fmt.Errorf("cannot parse: %w", err)
	}
	switch doc.(type) {
	case []any:
		ps, err := unmarshalProjects(data)
		if err != nil {
			return models.Project{}, fmt.Errorf("cannot parse: %w", err)
		}
		if len(ps) > 0 {
			return ps[0], nil
		}
	case map[string]any:
		var p models.Project
		if err := fromYAML(data, &p); err != nil {
			return models.Project{}, fmt.Errorf("cannot parse: %w", err)
		}
		if p.ID == "" {
			return models.Project{}, errNoID
		}
		return p, nil
	}
	return models.Project{}, errors.New("no project found in file")
}
