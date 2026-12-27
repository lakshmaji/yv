package config

import (
	"errors"
	"fmt"

	"yv/internal/env"
	"yv/internal/models"
)

// checkImported refuses a project from a file or a nearby device that would
// harm the app. A yv.yaml is held to more (validateScanned), but an export may
// be an unfinished project, with no commands yet.
func checkImported(p models.Project) error {
	if p.ID == "" {
		return errors.New("it has no id")
	}
	seen := make(map[string]bool, len(p.Commands))
	for _, c := range p.Commands {
		if c.ID == "" {
			return fmt.Errorf("command %q has no id", c.Label)
		}
		// Output and Stop are keyed by it, so two sharing one cross-wire.
		if seen[c.ID] {
			return fmt.Errorf("duplicate command id %q", c.ID)
		}
		seen[c.ID] = true
	}
	return checkLabelColors(p)
}

// checkLabelColors holds a project's sidebar colours to #rgb or #rrggbb, as the
// yv.yaml spec promises. They go into style attributes, where CSS such as url()
// would reach out to the network.
func checkLabelColors(p models.Project) error {
	if err := env.ValidateColor(p.LabelBgColor); err != nil {
		return fmt.Errorf("labelBgColor: %w", err)
	}
	if err := env.ValidateColor(p.LabelTxColor); err != nil {
		return fmt.Errorf("labelTxColor: %w", err)
	}
	return nil
}
