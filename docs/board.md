# Board files — the yv board format

[← back to the README](https://github.com/lakshmaji/yv/blob/main/README.md)

A board is a C4 model of a system — people and systems at the top, containers
inside them, components inside those, code at the bottom — plus **workflows**:
requests that enter the system somewhere and are replayed hop by hop, packet by
packet, through gateways, load balancers, pods, caches, queues and identity
providers.

yv keeps boards in its own database. A board **file** is how one leaves the app
and comes back: **Export** writes one, **Import** reads one. It is YAML, meant to
be read in review and committed beside the code it describes.

The complete, working example is [`examples/board.yaml`](./examples/board.yaml).
It is not just an illustration: `internal/board/spec_test.go` parses and
validates it, and `frontend/src/board/spec.test.ts` replays its workflow and
checks what this page says it does.

## The shortest useful file

```yaml
id: shop
name: Shop
version: 1
elements:
  - { id: web, level: context, name: Web shop }
relations: []
```

## Top level

| Key | Required | Meaning |
|---|---|---|
| `id` | yes | 1–64 characters of `A-Z a-z 0-9 _ . : -`. Importing a board whose `id` is already taken creates a copy with a fresh id — an import never overwrites a board. |
| `name` | yes | Shown in the board list. |
| `description` | | Free text. |
| `version` | yes | The format version. This build reads `1`. |
| `nodeStyle` | | How boxes are drawn: `card` (the default — a box with the component's icon in its corner) or `icon` (the icon itself, with the name underneath, like an AWS architecture diagram). Toggled from the board's toolbar. |
| `layout` | | How the bird's-eye view arranges each group's children: `grid` (the default — reading order, packed into rows), `layered-lr` (columns that follow the connections, left to right) or `layered-tb` (rows, top to bottom). See [Arrangement](#arrangement-and-arrows). |
| `edgeStyle` | | How connections are drawn: `straight` (the default), `orthogonal` (right-angle bends routed around boxes), `curved` or `bus` (right-angle bends, with the arrows into one box sharing a trunk). |
| `edgeColors` | | `protocol` (the default — each protocol its own colour, with a legend) or `plain` (grey, except relations that set a `color`). |
| `fillComponents` | | `true` fills every box that holds no other boxes with its component's own colour (its badge's); `false` does not. Left out, it follows `nodeStyle`: filled in `icon` style, not in `card`. In icon style the colour goes on the icon itself. Containers are never filled; a box's own `fill` wins. |
| `elements` | yes | The boxes, at every level. |
| `relations` | yes | Who calls whom. |
| `transforms` | | Board-wide transforms: they run at every element, first. |
| `workflows` | | Requests to replay. |

Keys are the JSON field names, matched case-insensitively.

## Elements

```yaml
- id: api
  parentId: orders-system      # omit for the top level
  level: container             # context | container | component | code
  catalogId: generic.http-service
  name: Orders API
  technology: Go
  description: Takes orders.
  props: { replicas: 3 }       # free-form, shown in the inspector
  x: 40                        # position and size on the canvas; optional,
  y: 120                       # laid out automatically when absent
  w: 200
  h: 96
  birdsEye: { x: 260, y: 0 }   # where you moved it in the bird's-eye view; optional
  fill: "#ffec99"              # optional: its own background, #rgb or #rrggbb (quote it)
                               # or transparent; wins over the board's fillComponents.
                               # In icon style it colours the icon itself.
  stroke: "#e03131"            # optional: its own border
  corners: sharp               # optional: round (the default) or sharp
  transforms: [...]
  versionName: version 2       # optional: what the drawn version is called
  versions: [...]              # optional: see Versions below
```

- **The hierarchy is `parentId`.** Opening a board shows the elements with no
  parent; opening an element shows its children; and so on down.
- **Levels never get shallower going down**: a `component` can sit in a
  `container` or another `component`, never the other way round. At most 8
  levels deep, and no cycles.
- **`catalogId`** names a prebuilt component (`aws.alb`, `generic.worker`, …):
  it chooses the badge, the colour and the simulated latency. Behaviour does
  **not** come from the catalog at replay time — a catalog entry's default
  transforms are copied into the element when it is placed from the palette, so
  everything an element does is written in the file. A board that says what it
  does is one a reviewer can read.

### Catalog

AWS: `aws.route53` `aws.cloudfront` `aws.waf` `aws.api-gateway` `aws.alb`
`aws.nlb` `aws.vpc` `aws.subnet` `aws.eks` `aws.eks-nodegroup` `aws.eks-pod`
`aws.ecs-service` `aws.lambda` `aws.ec2` `aws.rds` `aws.dynamodb`
`aws.elasticache` `aws.s3` `aws.sqs` `aws.sns` `aws.eventbridge` `aws.kinesis`
`aws.msk` `aws.cognito` `aws.step-functions`.

Generic: `generic.person` `generic.external-system` `generic.system`
`generic.desktop` `generic.browser` `generic.android-phone` `generic.tablet`
`generic.ipad` `generic.payment-terminal`
`generic.traefik` `generic.nginx` `generic.http-service` `generic.grpc-service`
`generic.ws-gateway` `generic.component` `generic.worker` `generic.cron-job`
`generic.kafka` `generic.rabbitmq` `generic.nats` `generic.redis` `generic.postgres`
`generic.oidc`.

Kubernetes, one per resource kind: `k8s.pod` `k8s.deployment` `k8s.replicaset`
`k8s.statefulset` `k8s.daemonset` `k8s.job` `k8s.cronjob` `k8s.hpa`
`k8s.service` `k8s.ingress` `k8s.endpoints` `k8s.networkpolicy`
`k8s.configmap` `k8s.secret` `k8s.pvc` `k8s.pv` `k8s.storageclass` `k8s.volume`
`k8s.namespace` `k8s.node` `k8s.control-plane` `k8s.api-server` `k8s.crd`
`k8s.serviceaccount` `k8s.role` `k8s.rolebinding`.

Tech stack — languages, runtimes, frameworks and databases: `tech.go` `tech.html`
`tech.css` `tech.javascript` `tech.typescript` `tech.python` `tech.java`
`tech.kotlin` `tech.swift` `tech.csharp` `tech.c` `tech.cpp` `tech.rust`
`tech.ruby` `tech.php` `tech.dart` `tech.scala` `tech.elixir` `tech.nodejs`
`tech.deno` `tech.bun` `tech.dotnet` `tech.react` `tech.vue` `tech.angular`
`tech.svelte` `tech.solid` `tech.nextjs` `tech.django` `tech.flask`
`tech.fastapi` `tech.spring` `tech.laravel` `tech.express` `tech.nestjs`
`tech.flutter` `tech.graphql` `tech.mysql` `tech.mongodb` `tech.sqlite`.

An unknown `catalogId` of the right shape (`provider.name`) is accepted and
drawn as a plain box, so a file written by a newer yv still opens.

### Your own components — `custom.<id>`

Components a user makes in the palette ("My components") are named
`custom.<id>`, where `<id>` is 1–48 characters of `a-z 0-9 -`. They are not
stored in the board: the definitions and their pictures live in yv's config
directory on the machine that made them (see [Storage](#storage)). A board only
names one, and — as with every catalog entry — its default transforms were
copied onto the element when it was placed.

So a board that uses them opens anywhere. On a machine that does not have the
component, those elements draw as plain boxes with a text badge instead of the
picture; their names, connections and behaviour are in the file and replay the
same. yv says this before it exports such a board.

## Versions

A box can keep several versions of itself and what is inside it, say the
design before and after a rewrite. One is **drawn**, and it is simply the
board; the others are stored on the box and switched in from the inspector.

```yaml
- id: api
  level: container
  name: Orders API
  versionName: version 2        # the drawn one; omit for "version 1"
  versions:                     # oldest first
    - name: version 1           # stored
      component: { name: Orders API, technology: Node.js }
      elements: [...]           # everything inside the box
      relations: [...]          # the arrows it makes, and any reaching inside it
      workflows: [...]          # workflows that start inside it
    - name: version 2           # the drawn one, by name alone
```

- A version holds the box's own `name`, `description`, `technology`,
  `catalogId`, `props`, `fill`, `stroke`, `corners` and `transforms` (its
  `component`), and its contents. Its `id`, parent, level and position are the same in every
  version.
- **Arrows into the box itself stay on the board**, so what calls the
  component keeps calling it whichever version is drawn.
- Every version is checked as if it were drawn: its boxes sit inside this one,
  its arrows end inside it or outside the box, and its workflows start inside.
  An id kept in more than one version is the same thing in each: a box keeps
  its `parentId`, an arrow its `from` and `to`, a transform what it is on.
- At most 20 versions of one box, and stored elements, relations and workflows
  count toward the board's limits.
- Version names are unique within a box.

To keep two whole architectures, copy the project or folder in the app instead.

## Relations

```yaml
- id: r-handler-db
  from: handler      # any element, at any depth
  to: db
  protocol: sql      # short lowercase token: https, grpc, tcp, ws, amqp, kafka, sql, redis…
  mode: async        # omit for a synchronous call
  label: INSERT order
  group: billing     # optional consumer group; see below
  color: "#d29922"   # optional arrow colour, #rgb or #rrggbb (quote it: # starts a YAML comment)
  strokeWidth: bold  # optional: bold or extra; omit for thin
  strokeStyle: dotted  # optional: solid, dashed or dotted; omit for dashed when async, else solid
  edgeStyle: curved  # optional: this arrow's shape (straight, orthogonal, curved, bus); omit for the board's
  startHead: dot     # optional: none, arrow, triangle, dot or bar; omit for none
  endHead: arrow     # optional: the same; omit for a triangle
  route:             # optional: the arrow drawn by hand; see below
    from: { side: right, at: 0.5 }       # pin where it leaves: a side, and how far along it (0..1)
    via: [{ x: -20, y: -60 }, { x: 20, y: -60 }]   # corners, from halfway between the boxes' centres
  transforms: [...]  # run on the packet as it crosses
```

**Declare a relation between the two things that actually talk**, however deep
they are. When you look at a higher level, yv rolls it up to the nearest visible
ancestors, merges duplicates and shows a count — the usual C4 behaviour. An
element outside the one you have opened appears as a dashed "ghost" so a call
leaving it is still visible.

`group` matters only on a relation leaving something that **fans out** — NATS,
Kafka, SNS, EventBridge, or any element with a `fanOut` op. Subscribers with no
group each get every message. Subscribers sharing a group **compete**: one of
them, chosen by the workflow's seed, gets each message — a NATS queue group, a
Kafka consumer group. A group is letters, digits, `.`, `_` and `-`, at most 64,
starting with a letter or digit.

## Arrangement and arrows

Two views draw a board. **Levels** shows one level at a time, at the `x`/`y`
you dragged each box to; a box expanded in place there is drawn round its
children at their own `x`/`y`, and nothing about that is stored in the file.
**Bird's-eye** shows every level at once, each group as a frame round its
children, and arranges them itself:

- `layout` picks how each group's children are placed. `grid` keeps the order
  they read in on their level. The `layered` layouts put a box after the boxes
  that call it — in columns (`layered-lr`) or rows (`layered-tb`) — ordered to
  cross as few connections as they can, so a request reads in one direction.
- **Arrange → Auto arrange** lays out what is on screen with ELK, the Eclipse
  Layout Kernel, following the connections in the direction `layout` gives
  (`layered-tb` top to bottom, anything else left to right). It writes the
  same fields a drag does, as one undoable edit: `x`/`y` for the open level
  and for the level inside each box expanded in place, or `birdsEye` for
  every element in the bird's-eye view.
- **Drag a box in the bird's-eye view** (Edit mode) and its position is kept as
  `birdsEye`: `x`/`y` from the top-left of its parent frame's contents, or of
  the board at the top level. It may be negative: drag a box up or left past
  its frame's edge and the frame grows that way to hold it, just as it grows
  right and down. Growing up or left never pushes the boxes the layout put
  after it; a frame that ends up narrower or shorter on its right or bottom
  lets them close up.
  Boxes you have not moved stay where the layout puts them; **Arrange → Reset
  dragged boxes** hands them all back to it.
- `edgeStyle: orthogonal` routes each connection with right-angle bends around
  the boxes in its way; `curved` draws a smooth curve leaving and entering each
  box square on. `bus` is orthogonal routing with edge bundling: the arrows
  coming into one box from the same side share one trunk, half way across
  the gap in front of it, then fan out to their own ports along its side in
  the order they come from, so they never cross on the way in. An arrow
  whose source is on another side, or whose bus would cross a box, is
  routed as a bent one, and an arrow drawn by hand keeps its own path.
  Packets in a replay follow the drawn path.
- Arrows take their protocol's colour (http blue, grpc teal, nats green, queues
  and topics orange, databases and caches pink, …), listed in a legend. A
  relation's `color` overrides it; `edgeColors: plain` keeps only those.
- **Draw an arrow by hand** in Edit mode: press its line and drag, or select
  it and use its handles — one per run on a bent (orthogonal) arrow, which
  moves the run square to itself; one per corner on a straight or curved
  arrow, plus a "+" half way along each span that adds a corner
  (double-click a corner to remove it); and one at each end, which drags
  round its box to any side. The relation keeps a `route`:
  - `from` / `to` pin an end: a `side` (`left`, `right`, `top`, `bottom`)
    and `at`, how far along that side, 0 to 1. An end left out is placed
    automatically. A bent arrow pins both once drawn.
  - `via` are the corners, as offsets from the point halfway between the two
    boxes' centres, so the arrow follows when both boxes move.

  A straight arrow is drawn through the corners, a curved one as a smooth
  curve through them, and a bent one through them with right-angled elbows
  wherever two corners are not square to each other. A drawn arrow ignores
  the boxes in its way and is never spread apart from its neighbours. It
  applies wherever the arrow stands for that relation alone — in the
  bird's-eye view, and at a level where it is not rolled up with others.
  **Reset route** in the inspector, or **Reset drawn arrows** in the Arrange
  menu, hands it back to automatic.

Bird's-eye positions are separate from `x`/`y`: arranging the bird's-eye view
never moves anything in the Levels view. (The Arrange menu's **Arrange this
level** is the exception by design: it writes `x`/`y` for the open level,
using the same preset, as one undoable step.)

## Transforms

A transform changes a packet at the place it is attached. **They can be attached
anywhere**: the board, any element at any level, any relation, any workflow.

```yaml
- id: request-id                 # unique across the whole board
  name: Stamp a request id
  disabled: false
  when: headers['x-request-id'] === undefined   # optional JS expression
  ops:
    - op: setHeader
      args: { name: X-Request-Id, value: $id }
  script: |                      # optional, runs after the ops
    packet.meta.seenBy = ctx.elementId;
    return packet;
```

**Order at an element** is fixed, so you can predict a packet anywhere:

> board → each ancestor (outermost first) → the element → the workflow

A transform on a system therefore applies to every packet passing through
anything inside it. A relation's transforms run when a packet crosses it.

### Ops

| Op | Args | Does |
|---|---|---|
| `setHeader` | `name`, `value` (`$id` = a fresh id) | Sets a header (names are lowercased). |
| `removeHeader` | `name` | |
| `setField` | `path` (dotted), `value` | Sets a body field. |
| `removeField` | `path` | |
| `setMeta` | `key`, `value` | Sets packet metadata; meta set by a callee flows back to the caller. |
| `authCheck` | `header` (`authorization`), `status` (401) | Fails unless the header is present; sets `meta.authenticated`. |
| `cacheLookup` | `hitRate` (0.5), `respondOnHit` | Sets `meta.cacheHit`, randomly at that rate. |
| `route` | `to` (list of element ids) or `weights` (`{id: weight}`) | Restricts where the request goes next. |
| `fanOut` | | Answers 202 and delivers to **every** subscriber on async lanes — one per consumer `group`. |
| `enqueue` | | Answers 202 and delivers to **one** consumer on an async lane. |
| `delay` | `ms`, `jitter` | Adds simulated time. |
| `fail` | `status` (500), `probability` (1), `message` | Fails the request. |
| `respond` | `status` (200), `body` | Answers now; nothing further at this element runs. |
| `rateLimit` | `rejectRate`, `status` (429) | Rejects at that rate. |
| `skip` | | Ends this visit without calling anything further. |
| `log` | `message` | Adds a line to the frame log. |

On a relation, `route`, `fanOut`, `enqueue`, `respond` and `cacheLookup`'s
`respondOnHit` do nothing: they decide what an element does next.

Randomness (`hitRate`, `probability`, `weights`, `jitter`) is drawn from the
workflow's seed, so a replay is reproducible.

### `when` and `script`

`when` is a JavaScript expression over `packet`, `headers`, `body` and `meta`;
the transform runs only when it is truthy.

`script` is a JavaScript function body called as `(packet, ctx)`, where `ctx`
has `elementId`, `transformId`, `t` (simulated ms) and `rng()` (seeded). Return
the packet, or nothing to keep the one you changed in place.

Scripts **never run on import**. They run only when you press Run (or edit with
auto re-run on), inside a Web Worker with no access to the page or to yv. A
script that does not return in 3 seconds is stopped and reported as an error on
its frame.

## Workflows

```yaml
- id: create-order
  name: Create an order
  entry: customer        # the element the request starts at
  seed: 42
  request:
    kind: request        # request | response | message | event
    protocol: https
    headers: { authorization: Bearer demo }
    body: { items: [book, pen] }
    meta: {}
  transforms: [...]      # run at every element, last
```

How a request moves:

1. It **arrives** at an element and spends its latency.
2. The element's transforms run, in the order above. `fail`, `respond` and
   `skip` end the visit; `route` narrows where it goes next.
3. An element **with children** hands the request to one of them — an entry
   child, one no sibling calls.
4. Otherwise it **calls** each outgoing relation in order — its own, or, for a
   child with none, its nearest ancestor's — and the response's meta merges
   back, so a later call can see, say, `meta.cacheHit`.
5. `mode: async` relations, `enqueue` and `fanOut` start **async lanes**. Each
   lane begins when it was started and runs on its own clock, so lanes overlap
   in time: the replay orders every frame by simulated time, and consumers of
   one fan-out are seen working **in parallel**, alongside a request that is
   still running. A queue's or topic's arrow runs its transforms on the
   delivery, as a subscription would: `skip` keeps the message from that
   consumer, `delay` holds back its delivery and `fail` loses it. The publisher
   is answered 202 either way.

A loop, or nesting deeper than 32 calls, ends the request with 508.

## Validation

A board file may have come from anyone, so import validates every axis and
**rejects rather than repairs**, listing every reason at once:

| Limit | |
|---|---|
| File size | 4 MiB |
| Elements / relations / workflows | 2000 / 5000 / 200 |
| Nesting depth | 8 |
| Transforms per place / ops per transform | 32 / 32 |
| Script / `when` | 16384 / 512 characters |
| Box, board and transform names, arrow labels, technology, version names | 512 characters |
| Box descriptions | 2048 characters |
| Versions of one box | 20 |

Also rejected: duplicate ids (elements, relations, workflows, and transforms
across the whole board), a `parentId`, `from`, `to` or `entry` that names no
element, a relation from an element to itself, an unknown op, a transform with
neither ops nor a script, a malformed relation `group` or `color`, a `strokeWidth`, `strokeStyle`,
`edgeStyle`, `startHead` or `endHead` that is not one of its values, a stored
version that would not be a valid board once drawn, an element
`fill` or `stroke` that is not `#rgb`/`#rrggbb`, an unknown
`layout`, `edgeStyle` or `edgeColors`, a `birdsEye` position more than
1,000,000 either way from 0, a `route` with an unknown side, an `at` outside 0..1, more than 64
corners or a corner more than 1,000,000 from the middle, a `version` this
build does not read, and a key this build does not know.

That last rule is what keeps an import faithful. Keys match ignoring case, but
one with no meaning here — a typo, or a field a newer yv added — is refused by
name rather than dropped, because a board imported without it would say less
than its file does, and exporting it again would write the reduced board as if
it were the whole one. So adding a field never needs a new `version`: a build
that predates the field refuses the file instead of losing it. `version` goes
up only when an existing key changes what it means.

## Storage

Boards live in a Postgres database (PGlite) inside the app, saved to
`board.pgdata.tar.gz` in yv's config directory a moment after each change. A
snapshot that cannot be read is moved aside to `board.pgdata.tar.gz.corrupt-<time>`
and yv says so, rather than quietly showing no boards. The same happens to one
that is readable but that this build cannot open — most often a database a
newer yv has already upgraded: yv says so and starts empty, leaves the file
alone while you only look, and moves it aside just before the first save, so
nothing here can replace boards it never read. To go back to it, open the
newer yv and rename the kept file back to `board.pgdata.tar.gz`. Past runs of each
workflow are kept there too, so a replay can be reopened later.

Your own components are kept beside it, outside any board:

| Path | Holds |
|---|---|
| `board-components/components.json` | each component's name, kind, level, group, badge, latency, protocols and default transforms |
| `board-components/icons/<sha256>.<ext>` | their uploaded pictures, named by the hash of their bytes |

A component's picture is either an upload or a **design** drawn in yv. Designs
are kept as strokes and text in the board database (the `designs` table), so
they can be reopened and changed; a component names one by id (`design`), and
redrawing it redraws every component and box that uses it. Like uploads, they
stay on the machine that made them.

A picture is SVG, PNG, JPEG or WebP, at most 512 KB. Raster formats are
recognised by their content, not their file name. An SVG is refused if it
holds script, event handlers, `foreignObject`, a DOCTYPE or entities, or a
link to anything outside itself — and every icon is drawn through `<img>`,
where none of that could run anyway.
