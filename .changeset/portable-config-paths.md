---
"yv": patch
---

Relative paths in a `yv.yaml` now work: `workingDir`, `groupPaths` and command folders are taken from the folder holding the file, and `~` is your home folder. Exporting into the project's folder writes relative paths, so the file can be committed as it is, and the export dialog now opens there.
