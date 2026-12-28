package metrics

import (
	"testing"
	"time"

	"yv/internal/models"
)

// The heatmap's oldest day is a whole day, not only what ran after this time of
// day.
func TestActivityHeatmapCountsItsWholeFirstDay(t *testing.T) {
	s := newTestStore(t, 365)
	s.SetEnabled(true)
	y, m, d := time.Now().AddDate(0, 0, -6).Date()
	s.RecordRun(models.RunRecord{T: time.Date(y, m, d, 0, 0, 0, 0, time.Local).Unix(), CmdID: "c1", OK: true})

	hm := s.ActivityHeatmap(7)

	if got := hm.Days[0].Total; got != 1 {
		t.Errorf("runs on %s = %d, want the one at its midnight", hm.Days[0].Date, got)
	}
}
