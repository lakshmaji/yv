---
"yv": patch
---

Stop commands that are removed while running: deleting a running command or
its project, or importing a config without it, left it running with no way to
stop it short of quitting. A project whose delete fails to save keeps its
environments, and deleting another project no longer switches the view.
