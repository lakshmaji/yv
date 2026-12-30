package board

import (
	"slices"
	"strings"
	"testing"

	"yv/internal/models"
)

// icon returns a well-formed stored icon name made of one repeated hex digit.
func icon(digit string) string { return strings.Repeat(digit, 64) + ".png" }

func comp(id, iconName string) models.CustomComponent {
	return models.CustomComponent{ID: id, Label: id, Icon: iconName}
}

func ids(list []models.CustomComponent) []string {
	out := []string{}
	for _, c := range list {
		out = append(out, c.ID)
	}
	return out
}

func TestUpsertComponent(t *testing.T) {
	full := make([]models.CustomComponent, MaxComponents)
	tests := []struct {
		name         string
		list         []models.CustomComponent
		add          models.CustomComponent
		wantIDs      []string
		wantReleased string
		wantErr      string
	}{
		{name: "adds to an empty list", add: comp("a", ""), wantIDs: []string{"a"}},
		{name: "appends a new id", list: []models.CustomComponent{comp("a", "")}, add: comp("b", ""), wantIDs: []string{"a", "b"}},
		{name: "replaces the same id", list: []models.CustomComponent{comp("a", "")}, add: comp("a", ""), wantIDs: []string{"a"}},
		{
			name: "releases the replaced icon", list: []models.CustomComponent{comp("a", icon("1"))},
			add: comp("a", icon("2")), wantIDs: []string{"a"}, wantReleased: icon("1"),
		},
		{
			name: "keeps an icon another component uses", list: []models.CustomComponent{comp("a", icon("1")), comp("b", icon("1"))},
			add: comp("a", ""), wantIDs: []string{"a", "b"},
		},
		{name: "keeps an icon still used", list: []models.CustomComponent{comp("a", icon("1"))}, add: comp("a", icon("1")), wantIDs: []string{"a"}},
		{name: "refuses one past the limit", list: full, add: comp("z", ""), wantErr: "limit 500"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			next, released, err := UpsertComponent(tc.list, tc.add)
			if tc.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
					t.Fatalf("err = %v, want %q", err, tc.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if got := ids(next); !slices.Equal(got, tc.wantIDs) {
				t.Errorf("ids = %v, want %v", got, tc.wantIDs)
			}
			if released != tc.wantReleased {
				t.Errorf("released = %q, want %q", released, tc.wantReleased)
			}
		})
	}
}

func TestRemoveComponent(t *testing.T) {
	tests := []struct {
		name         string
		list         []models.CustomComponent
		id           string
		wantIDs      []string
		wantReleased string
		wantErr      string
	}{
		{name: "removes and releases its icon", list: []models.CustomComponent{comp("a", icon("1")), comp("b", "")}, id: "a", wantIDs: []string{"b"}, wantReleased: icon("1")},
		{name: "keeps a shared icon", list: []models.CustomComponent{comp("a", icon("1")), comp("b", icon("1"))}, id: "a", wantIDs: []string{"b"}},
		{name: "never releases a name that is not an icon", list: []models.CustomComponent{comp("a", "../../x")}, id: "a", wantIDs: []string{}},
		{name: "a missing id is an error", list: []models.CustomComponent{comp("a", "")}, id: "b", wantErr: `no component "b"`},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			next, released, err := RemoveComponent(tc.list, tc.id)
			if tc.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
					t.Fatalf("err = %v, want %q", err, tc.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if got := ids(next); !slices.Equal(got, tc.wantIDs) {
				t.Errorf("ids = %v, want %v", got, tc.wantIDs)
			}
			if released != tc.wantReleased {
				t.Errorf("released = %q, want %q", released, tc.wantReleased)
			}
		})
	}
}

func TestNewIcon(t *testing.T) {
	tests := []struct {
		name, data, wantName, wantURL, wantErr string
	}{
		{
			name: "named by the hash of its bytes", data: "\x89PNG\r\n\x1a\n",
			wantName: "4c4b6a3be1314ab86138bef4314dde022e600960d8689a2c8f8631802d20dab6.png",
			wantURL:  "data:image/png;base64,iVBORw0KGgo=",
		},
		{name: "refuses what is not an image", data: "hello", wantErr: "not a PNG, JPEG, WebP or SVG"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			name, url, err := NewIcon([]byte(tc.data))
			if tc.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
					t.Fatalf("err = %v, want %q", err, tc.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if name != tc.wantName || url != tc.wantURL {
				t.Errorf("NewIcon = %q, %q; want %q, %q", name, url, tc.wantName, tc.wantURL)
			}
		})
	}
}
