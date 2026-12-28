---
"yv": patch
---

The board no longer keeps redrawing after a replay. Every beat of a replay started another drawing loop, and these carried on after pausing, when the replay ended and on other tabs, using CPU until you quit.
