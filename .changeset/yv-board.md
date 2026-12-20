---
"yv": minor
---

Add **yv board**, a second tab (`⌘2`) for designing systems as C4 models and replaying requests through them. Open a board on its top level and click down through containers and components to code; build from prebuilt AWS and generic components; attach transforms to the board, any box, any connection or any workflow; then run a workflow and step through it packet by packet with play, pause, step back and forward, scrubbing and a packet diff at every hop. Boards are stored in an embedded Postgres (PGlite) and export to and import from YAML ([format](https://github.com/lakshmaji/yv/blob/main/docs/board.md)).
