---
"yv": patch
---

Memory and CPU for a running command now include its child processes. A command that only starts the real work (npm, Gradle, `cd web && …`) showed a few megabytes however much it used.
