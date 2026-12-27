---
"yv": patch
---

Commands that page their output, such as `git log`, no longer hang at "Press RETURN to continue" in the packaged app. Commands now see `TERM=dumb`, `PAGER=cat` and `GIT_PAGER=cat`; variables in the active environment still override them.
