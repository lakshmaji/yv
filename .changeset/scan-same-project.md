---
"yv": patch
---

A scan that finds two files for the same project, as in two clones or worktrees
of a repo, now ticks only one of them and says why. Importing both kept
whichever came last, without saying so.
