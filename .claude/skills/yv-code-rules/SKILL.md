---
name: yv-code-rules
description: The yv repo's code rules as a working checklist — where logic goes, the file-size budget, Go and TypeScript style, and the board's performance hot paths. Use before writing or reviewing any change in this repo, and before committing.
---

# yv code rules

CLAUDE.md's "Code rules" section is the rule; this is how to apply it.

## Before writing

1. **Find the module the logic belongs in.** Pure logic goes in its own module
   (`frontend/src/board/{render,model,sim,replay,transform}/`, `frontend/src/lib/`,
   `internal/<pkg>/`). Components and `app.go` wrappers only wire it up. If you
   are about to add an `if` to a component or wrapper, it belongs in the module.
2. **Check the size of every file you will touch:**
   ```bash
   wc -l <files> | sort -rn
   ```
   Past ~400 lines: do not add a new concern. If your change there is
   substantial, first move the part you touch into its own module, in its own
   `refactor ♻️` commit, with tests passing before and after.
3. **No new dependency** for what a few lines do.

## While writing

- Go: `gofmt`; accept interfaces, return concrete types; wrap with `%w`; no
  package-level mutable state; every goroutine has an owner that stops it;
  every loop over user input is bounded; no lock held across a dialog or a
  network call. Load the `go-styleguide` skill for anything non-trivial.
- TypeScript: `strict`; no `any` except at the Wails boundary (`wails.ts`);
  prefer a check to a non-null `!`; types shared with Go are mirrored in
  `frontend/src/types.ts`.
- Comments say why, or what breaks if this changes. No dead or commented-out
  code; no options nobody asked for.
- Every config write goes through `atomicfile`; colours that reach inline
  styles are validated on both sides (see CLAUDE.md).

## Performance: the board's hot paths

`BoardCanvas.tsx` rebuilds the scene (`render/scene.ts`) every animation
frame while a replay plays, and on every pointer move during a drag. On that
path:

- Allocate nothing per frame that can be cached; cache on inputs that change
  (routing is cached by geometry — keep per-frame state such as progress,
  lanes and selection out of its key).
- Do work proportional to what changed, not to the whole board.
- In Solid, read the narrowest signal. Derive with `createMemo` (pass
  `equals` when a fresh array can mean "nothing changed", e.g. `sameIds`).
  Do not read `s.board()` in an effect that must not rerun on every edit —
  read `boardId` or a memo instead.
- A change made for speed is measured before and after, and the numbers go
  in the commit body.

## Before committing

```bash
gofmt -l . ; go vet ./... ; go test ./... -race     # when Go changed
cd frontend && bunx tsc --noEmit && bunx vitest run  # when the frontend changed
```

Then check:

- [ ] Unit tests are table-driven and integration tests cover the feature
      end to end (use the `yv-tests` skill).
- [ ] A bug fix has a test that fails without it — you saw it fail.
- [ ] Anything about pointer, drag or `-webkit-` CSS behaviour was checked in
      real WebKit (use the `yv-webkit-check` skill), not only Chromium.
- [ ] No file you touched grew a second concern.
- [ ] Docs that describe the behaviour changed with it (FEATURES.md,
      `docs/board.md` / `docs/yv-yaml.md` and their tested examples), and
      CLAUDE.md if a new trap was found.
- [ ] One change per commit, `type emoji subject` with a Why/What body, and a
      changeset in the PR.
