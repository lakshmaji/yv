package main

import (
	"reflect"
	"sync"
	"testing"

	"yv/internal/models"
	"yv/internal/settings"
)

// The Board's panel toggle and the Settings dialog share settings.json, and
// neither may undo the other: a toggle must leave the metrics choice alone and
// a dialog save must leave the folded panels alone.
func TestBoardCollapsedAndSettingsDialogKeepEachOthersFields(t *testing.T) {
	tests := []struct {
		name       string
		steps      func(a *App) []string
		wantFolded []string
		wantDays   int
	}{
		{
			name: "a toggle after the dialog keeps metrics on",
			steps: func(a *App) []string {
				return []string{
					a.SaveSettings(models.Settings{MetricsEnabled: true, RetentionDays: 30}),
					a.SaveBoardCollapsed([]string{"left"}),
				}
			},
			wantFolded: []string{"left"},
			wantDays:   30,
		},
		{
			name: "the dialog after a toggle keeps the fold",
			steps: func(a *App) []string {
				return []string{
					a.SaveBoardCollapsed([]string{"right", "bottom"}),
					// The dialog's payload never carries boardCollapsed.
					a.SaveSettings(models.Settings{MetricsEnabled: true, RetentionDays: 90}),
				}
			},
			wantFolded: []string{"right", "bottom"},
			wantDays:   90,
		},
		{
			name: "unfolding everything sticks",
			steps: func(a *App) []string {
				return []string{
					a.SaveSettings(models.Settings{MetricsEnabled: true, RetentionDays: 7}),
					a.SaveBoardCollapsed([]string{"left"}),
					a.SaveBoardCollapsed(nil),
				}
			},
			wantFolded: nil,
			wantDays:   7,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			isolateAppHome(t)
			a := &App{set: settings.NewStore()}
			for i, res := range tc.steps(a) {
				if res != "ok" {
					t.Fatalf("step %d returned %q, want \"ok\"", i, res)
				}
			}
			got := (&App{set: settings.NewStore()}).GetSettings()
			if !reflect.DeepEqual(got.BoardCollapsed, tc.wantFolded) {
				t.Errorf("BoardCollapsed = %v, want %v", got.BoardCollapsed, tc.wantFolded)
			}
			if !got.MetricsEnabled {
				t.Error("MetricsEnabled = false, want true")
			}
			if got.RetentionDays != tc.wantDays {
				t.Errorf("RetentionDays = %d, want %d", got.RetentionDays, tc.wantDays)
			}
		})
	}
}

// Toggles racing the dialog must never flip the metrics opt-in: each panel
// write rewrites only its own field, under the store's lock.
func TestSaveBoardCollapsedConcurrentWithSaveSettings(t *testing.T) {
	isolateAppHome(t)
	a := &App{set: settings.NewStore()}
	if res := a.SaveSettings(models.Settings{MetricsEnabled: true, RetentionDays: 30}); res != "ok" {
		t.Fatalf("SaveSettings = %q", res)
	}
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(2)
		go func() {
			defer wg.Done()
			if res := a.SaveBoardCollapsed([]string{"left"}); res != "ok" {
				t.Errorf("SaveBoardCollapsed = %q", res)
			}
		}()
		go func() {
			defer wg.Done()
			if res := a.SaveSettings(models.Settings{MetricsEnabled: true, RetentionDays: 30}); res != "ok" {
				t.Errorf("SaveSettings = %q", res)
			}
		}()
	}
	wg.Wait()
	got := a.GetSettings()
	if !got.MetricsEnabled || got.RetentionDays != 30 {
		t.Errorf("metrics=%v retention=%d, want true 30", got.MetricsEnabled, got.RetentionDays)
	}
	if !a.set.MetricsEnabled() {
		t.Error("hot-path mirror says metrics off")
	}
	if want := []string{"left"}; !reflect.DeepEqual(got.BoardCollapsed, want) {
		t.Errorf("BoardCollapsed = %v, want %v", got.BoardCollapsed, want)
	}
}
