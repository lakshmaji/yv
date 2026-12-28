---
"yv": patch
---

A command with post-commands now stops at its first failing line, as commands without them already did. Before, the lines after a failure still ran and the run was reported as a success.
