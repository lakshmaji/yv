package models

// The board types are the exchange format for yv board: what YAML export
// writes, what import validates, and what crosses the Wails bridge. The
// frontend's working copy lives in PGlite; these structs are how a board
// leaves and enters it.
//
// Zero values mean "default" throughout (Disabled rather than Enabled, empty
// Mode meaning sync), so a hand-written file can leave out everything it does
// not care about.

// BoardFormatVersion is the only board file version this build reads.
const BoardFormatVersion = 1

type Board struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	Version     int    `json:"version"`
	// NodeStyle is how boxes are drawn: "" or "card" (a box with the icon in
	// its corner) or "icon" (the icon itself, named underneath).
	NodeStyle string `json:"nodeStyle,omitempty"`
	// Layout arranges each group's children in the bird's-eye view: "" or
	// "grid" (reading order, packed into rows), "layered-lr" or "layered-tb"
	// (columns or rows that follow the connections).
	Layout string `json:"layout,omitempty"`
	// EdgeStyle is how connections are drawn: "" or "straight", "orthogonal"
	// (right-angle bends around boxes), "curved" or "bus" (right-angle bends,
	// the arrows into one box sharing a trunk).
	EdgeStyle string `json:"edgeStyle,omitempty"`
	// EdgeColors is "" or "protocol" (each protocol its own colour, unless a
	// relation sets one) or "plain" (only relations that set a colour).
	EdgeColors string `json:"edgeColors,omitempty"`
	// FillComponents fills every box that holds no other boxes with its
	// component's own colour (its badge's). Containers are never filled.
	// Nil is the node style's default: filled in "icon", not in "card".
	FillComponents *bool           `json:"fillComponents,omitempty"`
	Elements       []BoardElement  `json:"elements"`
	Relations      []BoardRelation `json:"relations"`
	// Transforms here apply to every hop of every workflow on the board.
	Transforms []Transform `json:"transforms,omitempty"`
	Workflows  []Workflow  `json:"workflows,omitempty"`
}

// BoardElement is one C4 box. ParentID builds the hierarchy; an element with
// no parent is on the level the board opens at.
type BoardElement struct {
	ID          string         `json:"id"`
	ParentID    string         `json:"parentId,omitempty"`
	Level       string         `json:"level"` // context | container | component | code
	CatalogID   string         `json:"catalogId,omitempty"`
	Name        string         `json:"name"`
	Description string         `json:"description,omitempty"`
	Technology  string         `json:"technology,omitempty"`
	Props       map[string]any `json:"props,omitempty"`
	X           float64        `json:"x,omitempty"`
	Y           float64        `json:"y,omitempty"`
	W           float64        `json:"w,omitempty"`
	H           float64        `json:"h,omitempty"`
	// BirdsEye is where the user moved this box in the bird's-eye view,
	// relative to the top-left of its parent frame's contents (or of the
	// board, at the top level). Nil means the layout places it.
	BirdsEye *BoardPoint `json:"birdsEye,omitempty"`
	// Fill and Stroke colour this box, #rgb or #rrggbb; empty uses the
	// board's FillComponents colour, or the theme's. Fill may also be
	// "transparent": no background.
	Fill   string `json:"fill,omitempty"`
	Stroke string `json:"stroke,omitempty"`
	// Corners is "" or "round", or "sharp".
	Corners    string      `json:"corners,omitempty"`
	Transforms []Transform `json:"transforms,omitempty"`
	// VersionName names the version drawn; empty is "version 1".
	VersionName string `json:"versionName,omitempty"`
	// Versions lists every version of this box, oldest first: the drawn one
	// by name only, the others with what they hold. Empty until there is a
	// second one.
	Versions []ComponentVersion `json:"versions,omitempty"`
}

// ComponentVersion is one version of a box: its details, what is inside it,
// the connections it makes and the workflows that start inside. Connections
// from callers belong to the board, not to a version.
type ComponentVersion struct {
	Name string `json:"name"`
	// Component is nil for the version drawn, whose details are on the box.
	Component *VersionedComponent `json:"component,omitempty"`
	Elements  []BoardElement      `json:"elements,omitempty"`
	Relations []BoardRelation     `json:"relations,omitempty"`
	Workflows []Workflow          `json:"workflows,omitempty"`
}

// VersionedComponent is what a version keeps of the box itself. Its id,
// parent, level and position are the same in every version.
type VersionedComponent struct {
	Name        string         `json:"name"`
	Description string         `json:"description,omitempty"`
	Technology  string         `json:"technology,omitempty"`
	CatalogID   string         `json:"catalogId,omitempty"`
	Props       map[string]any `json:"props,omitempty"`
	Fill        string         `json:"fill,omitempty"`
	Stroke      string         `json:"stroke,omitempty"`
	Corners     string         `json:"corners,omitempty"`
	Transforms  []Transform    `json:"transforms,omitempty"`
}

// BoardPoint is a position on a board.
type BoardPoint struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// BoardRelation connects the two elements that actually talk, however deep.
// Shallower views roll it up to the visible ancestors.
// BoardPort is where an arrow meets a box: a side ("left", "right", "top",
// "bottom") and how far along it, 0 at the top or left end and 1 at the
// other.
type BoardPort struct {
	Side string  `json:"side"`
	At   float64 `json:"at"`
}

// BoardRoute is an arrow the user routed by hand. Via are its corners (for
// a bent arrow) or waypoints (straight or curved), in order, each an offset
// from the point halfway between the two boxes' centres so the route moves
// with the boxes. From and To pin the ends to a side; either may be absent,
// leaving that end to face the other box.
type BoardRoute struct {
	From *BoardPort   `json:"from,omitempty"`
	To   *BoardPort   `json:"to,omitempty"`
	Via  []BoardPoint `json:"via,omitempty"`
}

type BoardRelation struct {
	ID       string `json:"id"`
	From     string `json:"from"`
	To       string `json:"to"`
	Protocol string `json:"protocol,omitempty"`
	Mode     string `json:"mode,omitempty"` // "" (sync) | async
	Label    string `json:"label,omitempty"`
	// Group puts subscribers of a fan-out in a consumer group: members of
	// one group compete for each message, like a NATS queue group.
	Group string `json:"group,omitempty"`
	// Color overrides the arrow's colour: #rgb or #rrggbb.
	Color string `json:"color,omitempty"`
	// StrokeWidth is "" (thin), "bold" or "extra".
	StrokeWidth string `json:"strokeWidth,omitempty"`
	// StrokeStyle is "" (dashed when async, else solid), "solid", "dashed"
	// or "dotted".
	StrokeStyle string `json:"strokeStyle,omitempty"`
	// EdgeStyle is this arrow's shape, overriding the board's: "",
	// "straight", "orthogonal", "curved" or "bus".
	EdgeStyle string `json:"edgeStyle,omitempty"`
	// StartHead and EndHead are what each end is drawn with: "none",
	// "arrow", "triangle", "dot" or "bar". Empty is none at the start and
	// a triangle at the end.
	StartHead string `json:"startHead,omitempty"`
	EndHead   string `json:"endHead,omitempty"`
	// Route is the arrow as the user drew it, instead of the automatic one.
	Route      *BoardRoute `json:"route,omitempty"`
	Transforms []Transform `json:"transforms,omitempty"`
}

// Transform changes a packet as it passes the scope it is attached to. Ops
// are declarative; Script is an optional JS function body for anything they
// cannot express, and runs only in the frontend's simulation worker.
type Transform struct {
	ID       string        `json:"id"`
	Name     string        `json:"name,omitempty"`
	Disabled bool          `json:"disabled,omitempty"`
	When     string        `json:"when,omitempty"`
	Ops      []TransformOp `json:"ops,omitempty"`
	Script   string        `json:"script,omitempty"`
}

type TransformOp struct {
	Op   string         `json:"op"`
	Args map[string]any `json:"args,omitempty"`
}

// Workflow is a request entering the board at Entry, replayed hop by hop.
type Workflow struct {
	ID         string      `json:"id"`
	Name       string      `json:"name"`
	Entry      string      `json:"entry"`
	Request    Packet      `json:"request"`
	Seed       int64       `json:"seed,omitempty"`
	Transforms []Transform `json:"transforms,omitempty"`
}

type Packet struct {
	Kind     string            `json:"kind,omitempty"` // request | response | message | event
	Protocol string            `json:"protocol,omitempty"`
	Headers  map[string]string `json:"headers,omitempty"`
	Body     any               `json:"body,omitempty"`
	Meta     map[string]any    `json:"meta,omitempty"`
}

// BoardSnapshot carries the PGlite data directory as base64 gzip'd tar.
// Notice is set when the stored snapshot could not be used and was moved
// aside, so the frontend can say so instead of silently showing no boards.
type BoardSnapshot struct {
	Data   string `json:"data"`
	Notice string `json:"notice,omitempty"`
}

// BoardImportResult is the outcome of reading a board file. Errors lists every
// reason the file was rejected; Board is set only when there are none.
type BoardImportResult struct {
	Path   string   `json:"path,omitempty"`
	Board  *Board   `json:"board,omitempty"`
	Errors []string `json:"errors,omitempty"`
}

// CustomComponent is a palette component the user made: their own icon and
// default behaviour, used exactly like a prebuilt one. Elements placed from it
// carry catalogId "custom.<ID>". Stored in the yv config directory, never in
// a board file — a board names the component, it does not contain it.
type CustomComponent struct {
	ID          string      `json:"id"`
	Label       string      `json:"label"`
	Badge       string      `json:"badge,omitempty"`
	Kind        string      `json:"kind"`
	Level       string      `json:"level"`
	Category    string      `json:"category,omitempty"`
	Description string      `json:"description,omitempty"`
	Protocols   []string    `json:"protocols,omitempty"`
	LatencyMs   float64     `json:"latencyMs,omitempty"`
	Holds       bool        `json:"holds,omitempty"`
	Defaults    []Transform `json:"defaults,omitempty"`
	// Icon is a file in the icons folder, named by the SHA-256 of its bytes.
	Icon string `json:"icon,omitempty"`
	// Design is the id of a drawn design (kept in the board database) used as
	// the picture instead of an uploaded icon.
	Design string `json:"design,omitempty"`
	// IconURL is the icon as a data: URL, filled in when listing for the
	// frontend and never stored.
	IconURL string `json:"iconUrl,omitempty"`
}

// IconPick is the outcome of choosing an icon file: its stored name and a
// data: URL to preview it, or why it was refused. All empty means cancelled.
type IconPick struct {
	Icon  string `json:"icon,omitempty"`
	URL   string `json:"url,omitempty"`
	Error string `json:"error,omitempty"`
}
