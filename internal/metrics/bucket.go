package metrics

import "time"

const secondsPerDay = 86400

// bucketStart is where the resolution-wide bucket holding t begins. Buckets of a
// day or more begin at local midnight: a chart labels each by the local date of
// its start, so one cut at UTC midnight puts runs on the wrong date.
func bucketStart(t int64, resolution int, loc *time.Location) int64 {
	if resolution < secondsPerDay {
		return t - t%int64(resolution)
	}
	// Floor the local calendar date, counted in days since 1970-01-01, to a
	// whole number of buckets, then take that date's midnight.
	y, m, d := time.Unix(t, 0).In(loc).Date()
	day := time.Date(y, m, d, 0, 0, 0, 0, time.UTC).Unix() / secondsPerDay
	day -= day % int64(resolution/secondsPerDay)
	y, m, d = time.Unix(day*secondsPerDay, 0).UTC().Date()
	return time.Date(y, m, d, 0, 0, 0, 0, loc).Unix()
}
