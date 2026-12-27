---
"yv": patch
---

A pre-command such as `a && b` whose first half fails now stops the run, as the docs say a failed pre-command does. A step that may be skipped is written `if a; then b; fi`.
