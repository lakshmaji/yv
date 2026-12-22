---
"yv": minor
---

Board: style each arrow, Excalidraw style. Selecting an arrow opens a floating panel with its colour, stroke width (thin, bold, extra bold), stroke style (solid, dashed, dotted), its own shape (straight, curved or elbow, overriding the board's) and the head at each end (none, arrow, triangle, dot or bar). Board files gain a relation's `strokeWidth`, `strokeStyle`, `edgeStyle`, `startHead` and `endHead`.

Fixed in the macOS and Linux app: dragging a box no longer selects its text instead of moving it, and dragging a component from the palette onto the canvas adds it where it is dropped (it did nothing there before). Components can now also be dragged from the palette into the bird's-eye view: onto a frame to go inside it, or onto the board for the top level. In Edit mode a tool strip on the canvas adds a Line tool (`L`): press on a box and drag to another to connect them, in the level view or bird's-eye.
