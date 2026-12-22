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

func TestBoardCollapsedSurvivesTheStore(t *testing.T) {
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
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := s.Save(models.Settings{BoardCollapsed: tt.save}); err != nil {
				t.Fatalf("Save: %v", err)
			}
			// A fresh store reads the file back, not the cached value.
			if got := NewStore().Get().BoardCollapsed; !reflect.DeepEqual(got, tt.want) {
				t.Errorf("reloaded BoardCollapsed = %v, want %v", got, tt.want)
			}
		})
	}
}
