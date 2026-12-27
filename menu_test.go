package main

import (
	"reflect"
	"testing"

	"github.com/wailsapp/wails/v2/pkg/menu/keys"
)

// Ctrl+D ends a command's input in its terminal, and a menu takes the key first.
func TestDashboardAccelerator(t *testing.T) {
	tests := []struct {
		goos string
		want *keys.Accelerator
	}{
		{goos: "darwin", want: keys.CmdOrCtrl("d")},
		{goos: "windows", want: keys.Combo("d", keys.CmdOrCtrlKey, keys.ShiftKey)},
		{goos: "linux", want: keys.Combo("d", keys.CmdOrCtrlKey, keys.ShiftKey)},
	}
	for _, tc := range tests {
		t.Run(tc.goos, func(t *testing.T) {
			if got := dashboardAccelerator(tc.goos); !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %+v, want %+v", got, tc.want)
			}
		})
	}
}
