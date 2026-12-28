---
"yv": patch
---

A post-command now stops at its first failing step. Before, `cd somewhere; do-something` carried on when the `cd` failed, and the post-command was reported as a success.
