---
"yv": patch
---

A `yv.yaml` that is a link is now held to the 1 MB limit, and one linked to a device such as `/dev/zero` is refused. A scan could read it until the app ran out of memory.
