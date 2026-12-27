package metrics

import (
	"testing"
	"time"

	"yv/internal/models"
)

var (
	west = time.FixedZone("UTC-5", -5*60*60)
	east = time.FixedZone("UTC+5:30", 5*60*60+30*60)
)

func at(t *testing.T, stamp string) int64 {
	t.Helper()
	when, err := time.Parse(time.RFC3339, stamp)
	if err != nil {
		t.Fatal(err)
	}
	return when.Unix()
}

func TestBucketStart(t *testing.T) {
	tests := []struct {
		name       string
		at         string
		resolution int
		loc        *time.Location
		want       string
	}{
		{name: "an evening west of Greenwich", at: "2026-03-10T21:00:00-05:00", resolution: 86400, loc: west, want: "2026-03-10T00:00:00-05:00"},
		{name: "a small hour east of Greenwich", at: "2026-03-10T02:00:00+05:30", resolution: 86400, loc: east, want: "2026-03-10T00:00:00+05:30"},
		{name: "a week starts on a Thursday, as 1970 did", at: "2026-03-11T23:00:00-05:00", resolution: 604800, loc: west, want: "2026-03-05T00:00:00-05:00"},
		{name: "under a day stays on the absolute grid", at: "2026-03-10T10:45:00+05:30", resolution: 3600, loc: east, want: "2026-03-10T10:30:00+05:30"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := bucketStart(at(t, tc.at), tc.resolution, tc.loc)
			if want := at(t, tc.want); got != want {
				t.Errorf("bucketStart(%s, %d) = %s, want %s", tc.at, tc.resolution, time.Unix(got, 0).In(tc.loc).Format(time.RFC3339), tc.want)
			}
		})
	}
}

// Both charts cut their days the same way the calendar does.
func TestDailyBucketsFollowTheLocalDay(t *testing.T) {
	ran := at(t, "2026-03-10T21:00:00-05:00")
	want := at(t, "2026-03-10T00:00:00-05:00")
	q := models.MetricsQuery{From: ran - 86400, To: ran + 1, GroupBy: "command"}

	runs := FoldRunFrequency([]models.RunRecord{{T: ran, CmdID: "c1"}}, q, 86400, west)
	if len(runs) != 1 || len(runs[0].Points) != 1 || runs[0].Points[0].T != want {
		t.Errorf("FoldRunFrequency = %+v, want one point at %d", runs, want)
	}

	samples := Fold([]models.SampleRecord{{T: ran, CmdID: "c1", N: 1}}, q, 86400, west)
	if len(samples) != 1 || len(samples[0].Points) != 1 || samples[0].Points[0].T != want {
		t.Errorf("Fold = %+v, want one point at %d", samples, want)
	}
}
