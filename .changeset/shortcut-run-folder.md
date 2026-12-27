---
"yv": patch
---

Run every shortcut step in its own group's folder and its own project. A
shortcut started from a group tab ran all its steps in that group's folder,
and selecting another project while it ran sent the remaining steps into that
project's folder with its environment variables. A command with its own
working folder is no longer asked to pick the project folder first.
