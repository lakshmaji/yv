# 003 — The board as a web page

**Status:** being implemented in the same pull request as this file.
**Scope:** a second build of the board that runs in an ordinary browser from any static
host. The desktop app keeps behaving exactly as it does.

---

## Context

The board already does its work in the webview: PGlite holds the data, a worker runs the
simulation. Go is asked for only three things: keep the database snapshot, read and write
board files (where validation lives), and keep the user's own components.

The command runner, discovery, sharing and environments need a real machine and are not
part of the web build.

## Shape: one port, two adapters

```
                      ┌──────────────────────────┐
   board (UI, store,  │  BoardHost (the port)    │
   PGlite, worker) ──▶│  snapshot · board files  │
                      │  components · icons      │
                      └──────────┬───────────────┘
                   desktop       │        web
              Wails bindings ◀───┴───▶ src/web/host.ts
                    │                   ├─ IndexedDB
             internal/board             ├─ file pickers
             (files on disk)            └─ internal/board as WASM
```

- The port is `frontend/src/board/ports.ts`. The Go bindings already satisfy it, so the
  desktop adapter is the bindings themselves.
- `components/BoardView.tsx` stays the desktop composition: bindings and app settings.
  `frontend/web/main.tsx` is the web one. Both render `components/BoardMount.tsx`.
- **One validator.** Board files, components and icons are checked by the same Go code in
  both builds. In the browser it is compiled to WebAssembly and loaded on first use.
  Rules live in portable files; disk storage is behind `//go:build !js`, so the WASM does
  not carry the logger, Sentry or `net/http`.

## Decisions

**Storage is IndexedDB.** It holds the same base64 snapshot Go writes to disk, the
component list, icons and folded panels. A read that fails stops the board from opening:
starting empty would let the next save replace boards that were never read.

**Export is the backup.** A browser may delete site data. Export writes the YAML file to
the user's disk: a save dialog where the browser has one, a download otherwise. Persistent
storage is requested after the first save.

**Relative asset paths (`base: './'`).** The same folder works at a domain root and under
any subpath. No setting, and no host is assumed.

**Imported scripts.** A board file can carry `when` expressions and scripts, which run in
the visitor's browser on simulate. Import asks first. A host that can set headers should
also send the policy below, which stops them sending anything to another origin. It does
**not** stop a script reading or changing what this site has stored.

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval';
  worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:;
  style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'
```

**Saved boards belong to one origin.** Moving the site to another domain leaves them
behind; export first.

## Loading

Measured in Playwright WebKit against a local static server with gzip, median
of three, time until the board can be used:

| | First visit, local | First visit, 1.5 MB/s + 100 ms | Return visit, local |
|---|---|---|---|
| Before | 7.8 s | 11.5 s | 4.0 s |
| Prepared empty database | 4.6 s | 11.3 s | 4.0 s |

- **A first visit restores an empty database made at build time** rather than
  running `initdb` in the browser. It is 4.2 MB, so below roughly 1.5 MB/s the
  download costs more than it saves.
- **`<link rel="preload">` for PGlite's files was tried and removed.** WebKit
  fetched each file twice: 14.6 s on the slow connection.
- Folding the board's chunk into the first one made no measurable difference.
- Already there: PGlite and the rules compile while they download, and the
  simulator, ELK and the rules load only when used.

The host should compress `.wasm` and `.data` (15.8 MB raw, about 5.3 MB
gzipped) and may cache `assets/` for good: every name carries its hash.

## Ruled out

**Rewriting validation in TypeScript.** Two validators drift, and a file one accepts and
the other refuses is the failure the format cannot afford.

**Server-side rendering or streamed HTML.** The target is a static host. What can appear
early is a static skeleton in `index.html`.

**GitHub Pages wiring, host configs, a service worker.** The host is not chosen yet; the
output is a plain folder.

## Later

- Two tabs overwrite each other's saves. Deferred.
- Running user scripts in an opaque-origin sandbox, so they cannot reach stored boards.
- `beforeunload` cannot wait for a save; the web build saves when the page is hidden.

## Commits

| # | Commit | Touches existing code |
|---|---|---|
| 1 | this spec | — |
| 2 | Go: separate board rules from disk storage | `internal/board`, `app_board.go` |
| 3 | Go: the rules as a WASM module | none |
| 4 | TS: the port and the shared mount | `bootstrap.ts`, `BoardView.tsx` |
| 5 | TS: the web adapter | `lib/quitFlush.ts` |
| 6 | web shell and build | `Makefile`, `.gitignore`, `tsconfig.json` |
| 7 | load sooner, measured | web files only |
| 8 | developer docs and changeset | docs |
