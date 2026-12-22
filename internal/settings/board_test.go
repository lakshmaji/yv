package settings

import (
	"reflect"
	"testing"

	"yv/internal/models"
)

func TestNormalizeBoardCollapsed(t *testing.T) {
	tests := []struct {
		name string
		in   []string
		want []string
	}{
		{"nil: nothing collapsed", nil, nil},
		{"empty: nothing collapsed", []string{}, nil},
		{"unknown sides are dropped", []string{"top", "left", "middle"}, []string{"left"}},
		{"only unknown: nothing collapsed", []string{"nope"}, nil},
		{"duplicates collapse", []string{"right", "right"}, []string{"right"}},
		{"canonical order", []string{"bottom", "left", "right"}, []string{"left", "right", "bottom"}},
		{"case matters: the frontend writes lowercase", []string{"LEFT"}, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := NormalizeBoardCollapsed(tt.in); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("NormalizeBoardCollapsed(%v) = %v, want %v", tt.in, got, tt.want)
			}
		})
	}
}

func TestSaveBoardCollapsed(t *testing.T) {
	tests := []struct {
		name string
		save []string
		want []string
	}{
		{"one side", []string{"right"}, []string{"right"}},
		{"cleaned on the way in", []string{"bottom", "top", "left", "left"}, []string{"left", "bottom"}},
		{"cleared again", nil, nil},
	}
	isolateHome(t)
	s := NewStore()
	stored := models.Settings{MetricsEnabled: true, RetentionDays: 30, Username: "ada"}
	if _, err := s.Save(stored); err != nil {
		t.Fatalf("Save: %v", err)
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := s.SaveBoardCollapsed(tt.save); err != nil {
				t.Fatalf("SaveBoardCollapsed: %v", err)
			}
			// A fresh store reads the file back, not the cached value.
			got := NewStore().Get()
			if !reflect.DeepEqual(got.BoardCollapsed, tt.want) {
				t.Errorf("reloaded BoardCollapsed = %v, want %v", got.BoardCollapsed, tt.want)
			}
			// A layout change must never touch the user's other choices.
			if !got.MetricsEnabled || got.RetentionDays != 30 || got.Username != "ada" {
				t.Errorf("other settings changed: metrics=%v retention=%d username=%q, want true 30 \"ada\"",
					got.MetricsEnabled, got.RetentionDays, got.Username)
			}
		})
	}
}

// Save is the Settings dialog's writer, and the dialog does not know which
// panels are folded: whatever its payload says, the stored value stands.
func TestSaveKeepsBoardCollapsed(t *testing.T) {
	tests := []struct {
		name    string
		payload []string
	}{
		{"payload without the field", nil},
		{"payload with a stale value", []string{"right", "bottom"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			isolateHome(t)
			s := NewStore()
			if err := s.SaveBoardCollapsed([]string{"left"}); err != nil {
				t.Fatalf("SaveBoardCollapsed: %v", err)
			}
			got, err := s.Save(models.Settings{RetentionDays: 60, BoardCollapsed: tt.payload})
			if err != nil {
				t.Fatalf("Save: %v", err)
			}
			if want := []string{"left"}; !reflect.DeepEqual(got.BoardCollapsed, want) {
				t.Errorf("Save returned BoardCollapsed = %v, want %v", got.BoardCollapsed, want)
			}
			reloaded := NewStore().Get()
			if want := []string{"left"}; !reflect.DeepEqual(reloaded.BoardCollapsed, want) {
				t.Errorf("reloaded BoardCollapsed = %v, want %v", reloaded.BoardCollapsed, want)
			}
			if reloaded.RetentionDays != 60 {
				t.Errorf("reloaded RetentionDays = %d, want 60", reloaded.RetentionDays)
			}
		})
	}
}
