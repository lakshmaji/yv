---
"yv": patch
---

Fix creating, editing and deleting shortcuts, and "Change Path" for a group:
since the move to SolidJS none of them did anything, and creating the first
shortcut of a project raised an error. Deleting a group now also forgets the
folder it ran in.
