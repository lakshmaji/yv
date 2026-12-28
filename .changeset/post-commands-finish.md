---
"yv": patch
---

Wait for post-commands. When the command itself exited first, their output was
dropped and a failing post-command still showed success; Stop could not stop
them, and running the command again left the old ones going.
