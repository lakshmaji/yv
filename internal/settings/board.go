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
