---
name: yv-tests
description: How to write yv's tests — table-driven Go and TypeScript unit tests, Go integration tests against a real App, and frontend integration tests with real PGlite, the store and jsdom — plus the jsdom traps the board tests work around. Use whenever adding or changing a test, or when a change needs tests before it is done.
---

# Writing yv's tests

Every change ships with **table-driven unit tests** for its logic and an
**integration test** that drives the feature end to end. A bug fix ships with
a test you have watched fail without the fix.

## Where tests go and how they run

| Kind | File | Runs with |
|---|---|---|
| Go unit | `internal/<pkg>/*_test.go` | `go test ./internal/<pkg> -race` |
| Go integration | root `app_*_test.go`, real `App` | `go test . -race` |
| TS unit (node) | `src/**/*.test.ts` | vitest project `unit` |
| TS integration (node) | `src/**/*.int.test.ts` — PGlite, store, worker | project `integration` |
| UI integration (jsdom) | `src/**/*.int.test.tsx` — rendered components | project `ui` |

`make test` runs all of it. In `frontend/`: `bunx vitest run <file>` for one
file, `-t "<name>"` for one case.

## Go unit: a table

```go
func TestThing(t *testing.T) {
	tests := []struct {
		name string
		in   Input
		want Output
		err  string // "" means no error
	}{
		{name: "the plain case", in: ..., want: ...},
		{name: "rejects an empty id", in: ..., err: "id is required"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := Thing(tc.in)
			if tc.err != "" {
				if err == nil || !strings.Contains(err.Error(), tc.err) {
					t.Fatalf("err = %v, want %q", err, tc.err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %+v, want %+v", got, tc.want)
			}
		})
	}
}
```

Standard `testing` only — no testify. Name each row for the behaviour it pins.
Use `t.Helper()` in helpers and `t.TempDir()` for files.

## Go integration: a real App

Root package, against the real facade. `isolateAppHome(t)` points
`HOME`/`XDG_CONFIG_HOME` at a temp dir so nothing touches the real config;
dialogs are faked through the injectable interface (see `fakeDialogs` in
`app_board_test.go`). Cover the round trip (write → read back → identical),
the rejection paths with their reasons, and concurrent calls under `-race`.

## TypeScript unit: `it.each`

```ts
const cases: { name: string; input: In; want: Out }[] = [
  { name: 'the plain case', input: ..., want: ... },
  { name: 'an empty list is none', input: ..., want: ... },
];
it.each(cases)('$name', ({ input, want }) => {
  expect(fn(input)).toEqual(want);
});
```

Assert against literals, never against a value computed by the code under
test.

## Frontend integration (`*.int.test.ts`): real PGlite and store

```ts
let db: BoardDb;
let store: BoardStore;
beforeEach(async () => {
  db = await openBoardDb();
  store = createBoardStore({
    db,
    persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
    sim: { run: async (b, w) => simulate(b, w, { evaluator: functionEvaluator() }) },
    bridge: { ImportBoard: async () => ({}), ExportBoard: async () => '' },
    saveDelayMs: 60_000,
    rerunDelayMs: 1,
  });
  await store.refresh();
});
afterEach(async () => {
  store.dispose();
  await db.close();
});
```

`store.createSample()` gives the AWS sample board (ids in
`board/sample-board.json`). Only Go is faked.

## UI integration (`*.int.test.tsx`): rendered, under jsdom

Render `<BoardWorkspace store={store} active={() => true} />` on top of the
setup above, open the sample with
`fireEvent.click(await screen.findByText('Open the AWS sample'))`, and drive
the DOM. jsdom lays nothing out, so:

- **No 2D context**: `vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)`.
- **No layout**: mock `Element.prototype.getBoundingClientRect` for the
  element whose position matters (e.g. `.board-canvas`); the canvas size stays
  0, so the camera stays at identity. Read the camera back from
  `.board-nodes`' `transform` and world rects from `.node-slot` styles.
- **No `document.elementFromPoint`**: define it in the test to return the
  element "under the pointer", and delete it in `afterEach`.
- **Pointer drags**: `fireEvent.pointerDown(el, { button: 0, clientX, clientY })`,
  then `pointerMove`/`pointerUp` on `window`. `fireEvent` returns `false`
  when the default was prevented — assert that every press starting a board
  drag is prevented (WebKit depends on it).
- **Events `fireEvent` lacks** (`selectstart`): dispatch
  `new Event(type, { bubbles: true, cancelable: true })` and check the result.
- `@vitest/web-worker` runs workers on the test thread: never test a runaway
  user script with a real worker there (see `sim/host.test.ts`).

## Proving a fix

```bash
cp <file> /tmp/fixed && git show HEAD:<path> > <file>   # the code without the fix
bunx vitest run <test> -t "<case>"                       # must fail
cp /tmp/fixed <file>                                     # restore
```

Say in the commit body that the test fails without the change.
