package settings

// BoardSides are the Board tab's collapsible panels, in canonical order.
var BoardSides = []string{"left", "right", "bottom"}

// NormalizeBoardCollapsed keeps the known sides, once each, in BoardSides
// order. Unlike NormalizePanels, empty stays empty: nothing collapsed is the
// default, so a stale or hand-edited value can only ever show more.
func NormalizeBoardCollapsed(sides []string) []string {
	seen := make(map[string]bool, len(sides))
	for _, s := range sides {
		seen[s] = true
	}
	var out []string
	for _, s := range BoardSides {
		if seen[s] {
			out = append(out, s)
		}
	}
	return out
}

// SaveBoardCollapsed persists which Board panels are folded and nothing else.
//
// A panel toggle is a layout change, so it must never carry the rest of the
// settings: a whole-object write from the board would replay whatever
// snapshot the webview held — before the first read landed, that is metrics
// off and the default retention — over the user's real choices. Observers are
// not notified; nothing they watch has changed.
//
// For the same reason it refuses to write when the stored file exists but
// cannot be read or decoded: the base for the write would be the defaults,
// and folding a panel would silently reset every other setting.
func (s *Store) SaveBoardCollapsed(sides []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	stored, err := s.loadStrict()
	if err != nil {
		return err
	}
	cur := Normalize(stored)
	cur.BoardCollapsed = NormalizeBoardCollapsed(sides)
	return s.write(cur)
}
