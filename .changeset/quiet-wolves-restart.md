---
"yv": patch
---

Running a command that is still running (from a shortcut or ⌘K) now waits for the old run to exit before starting the new one, so a server can take its port back. A command or post-command that ignores SIGTERM is killed after three seconds, whether it was stopped, replaced or timed out, and quitting no longer waits the full three seconds when everything exits at once.
