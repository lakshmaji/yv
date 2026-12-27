package config

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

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
	if err := checkShortcuts(p.Shortcuts); err != nil {
		return err
	}
	if err := checkShownAsRun(p); err != nil {
		return err
	}
	return checkLabelColors(p)
}

// reorders reports the Unicode embeddings, overrides and isolates, which change
// the order text is shown in without changing the order it runs in. The marks
// that right-to-left languages use (U+200E, U+200F, U+061C) cannot do that.
func reorders(r rune) bool {
	return r >= '\u202a' && r <= '\u202e' || r >= '\u2066' && r <= '\u2069'
}

// checkShownAsRun refuses a command or folder that would be shown to the user,
// in the import review and on its row, in another order than the shell reads it.
func checkShownAsRun(p models.Project) error {
	for _, c := range p.Commands {
		texts := append([]string{c.Command, c.WorkingDir}, c.PreCommands...)
		for _, post := range c.PostCommands {
			texts = append(texts, post.Command)
		}
		if slices.ContainsFunc(texts, hasReordering) {
			return fmt.Errorf("command %q holds a direction override character, which shows it in another order than it runs", c.ID)
		}
	}
	folders := append(slices.Collect(maps.Values(p.GroupPaths)), p.WorkingDir)
	if slices.ContainsFunc(folders, hasReordering) {
		return errors.New("a folder holds a direction override character, which shows it as another one")
	}
	return nil
}

func hasReordering(s string) bool { return strings.ContainsFunc(s, reorders) }

// checkShortcuts refuses shortcuts that would share one run state, and be
// edited and deleted as one, as two with one id, or with none, do.
func checkShortcuts(shortcuts []models.Shortcut) error {
	seen := make(map[string]bool, len(shortcuts))
	for _, s := range shortcuts {
		if s.ID == "" {
			return fmt.Errorf("shortcut %q has no id", s.Name)
		}
		if seen[s.ID] {
			return fmt.Errorf("duplicate shortcut id %q", s.ID)
		}
		seen[s.ID] = true
	}
	return nil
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
