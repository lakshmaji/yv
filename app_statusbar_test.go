package main

import (
	"testing"
	"time"

	"yv/internal/models"
)

// The saved setting decides whether anything is measured, now and after a
// restart.
func TestStatusBarSettingDecidesMeasuring(t *testing.T) {
	tests := []struct {
		name            string
		hidden, metrics bool
		measures        bool
	}{
		{name: "shown, as a new install is", measures: true},
		{name: "hidden measures nothing", hidden: true},
		{name: "hidden still measures for the history asked for", hidden: true, metrics: true, measures: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			isolateAppHome(t)
			a := NewApp("dev")
			defer a.closeMetrics()
			res := a.SaveSettings(models.Settings{StatusBarHidden: tc.hidden, MetricsEnabled: tc.metrics, RetentionDays: 30})
			if res != "ok" {
				t.Fatalf("SaveSettings = %q", res)
			}

			stats, publish := a.mon.Poll(time.Now(), a.wantsReadings())
			if publish != tc.measures || (stats.AppRSS > 0) != tc.measures {
				t.Errorf("publish = %v, app memory = %d; want measuring %v", publish, stats.AppRSS, tc.measures)
			}

			again := NewApp("dev")
			defer again.closeMetrics()
			if got := again.GetSettings().StatusBarHidden; got != tc.hidden {
				t.Errorf("after a restart StatusBarHidden = %v, want %v", got, tc.hidden)
			}
			if got := again.wantsReadings(); got != tc.measures {
				t.Errorf("after a restart wantsReadings = %v, want %v", got, tc.measures)
			}
		})
	}
}
