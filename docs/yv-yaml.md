# `yv.yaml` — the project config format

[← back to the README](https://github.com/lakshmaji/yv/blob/main/README.md)

Commit a `yv.yaml` to a repository and yv can find it, import it, and keep it up to
date as your team changes it. It is the same file yv writes when you export a
project, so the usual way to start is to build the project in the app and export it.

## Where it goes

At the **root of a repository**, named exactly `yv.yaml` (or `yv.yml`). Nothing else
matches — `yv.yaml.example`, `.yv.yaml` and `config/yv.yaml` are all ignored by the
scanner, though you can still import them by hand.

It is at most 1 MB. It may be a link to another file, which is read in its place; a
link to anything else is refused.

## The shortest useful file

```yaml
id: checkout-api
name: Checkout API
commands:
  - id: checkout-api-up
    label: Start stack
    command: docker compose up -d
    group: Docker
```

That is everything required: an `id`, and at least one command with an `id` and a
`command`.

## A complete example

Every field below is exercised by
[`docs/examples/yv.yaml`](./examples/yv.yaml), which the test suite parses and
imports on every run — so this documentation cannot drift from what the app
actually accepts.

```yaml
id: checkout-api
name: Checkout API
labelBgColor: "#1f6feb"
labelTxColor: "#ffffff"

groups:
  - Docker
  - Test

groupPaths:
  Docker: deploy/local

commands:
  - id: checkout-api-up
    label: Start stack
    command: docker compose up -d
    group: Docker

  - id: checkout-api-logs
    label: Tail logs
    command: docker compose logs -f api
    group: Docker
    interactive: true

  - id: checkout-api-unit
    label: Unit tests
    command: go test ./... -short
    group: Test

  - id: checkout-api-it
    label: Integration tests
    command: ./scripts/integration.sh
    group: Test
    workingDir: /opt/fixtures
    description: |
      ### Why direnv first

      Loads `.envrc` before the suite runs, or the API client points at
      nothing and every test fails on connection refused.

      See [environments.md](https://github.com/lakshmaji/yv/blob/main/docs/environments.md) for the precedence rules.
    preCommands:
      - direnv exec . true
    postCommands:
      - command: docker compose down
        timeout: 60

shortcuts:
  - id: checkout-api-verify
    name: Verify
    commandIds:
      - checkout-api-up
      - checkout-api-unit
```

## Field reference

Keys marked `string` take text. Quote text that looks like a number or
`true`/`false`, such as `id: "42"` or `command: "true"`: unquoted it is read as
one, and the file is refused.

### Project

| Key | Type | Required | Default | Notes |
|---|---|---|---|---|
| `id` | string | **yes** | — | 1–64 characters of letters, digits, `.`, `-`, `_`. See [The id is the identity](#the-id-is-the-identity). |
| `name` | string | no | the folder name | What the sidebar shows. |
| `workingDir` | string | no | the folder holding the file | Usually best omitted — see [Paths](#paths). |
| `groups` | list of strings | no | derived from commands | Groups with no commands still appear. Max 50. |
| `groupPaths` | map of group → path | no | — | Per-group working directory override. |
| `commands` | list of [Command](#command) | **yes** | — | At least one usable entry. Max 500. |
| `shortcuts` | list of [Shortcut](#shortcut) | no | — | Runs several commands in order. Max 100. |
| `labelBgColor` | string | no | theme | `#rgb` or `#rrggbb`; anything else rejects the file. |
| `labelTxColor` | string | no | theme | `#rgb` or `#rrggbb`; anything else rejects the file. |

### Command

| Key | Type | Required | Default | Notes |
|---|---|---|---|---|
| `id` | string | **yes** | — | Must be unique within the file. |
| `command` | string | **yes** | — | The shell command. Max 8 KB. It runs under `set -e`: with several lines, the first one that fails ends it. fish has no `set -e`, so where `$SHELL` is fish the later lines still run. |
| `label` | string | no | — | Shown on the row. Max 200 characters. |
| `description` | string | no | — | Free-text notes about the command, rendered as markdown in the preview. Max 20,000 characters. |
| `group` | string | no | — | Which group tab it appears under. |
| `workingDir` | string | no | the group or project dir | Overrides both. |
| `interactive` | bool | no | `false` | Shows a stdin box while the command runs. |
| `preCommands` | list of strings | no | — | Run in order **before** the command. One that exits non-zero stops it starting, `a && b` with a failing `a` included; write `if a; then b; fi` for a step that may be skipped. |
| `postCommands` | list of [PostCommand](#postcommand) | no | — | Run one after another **once the command has started**, alongside it; skipped if it fails or is stopped. With post-commands, the pre-commands get a shell of their own, so their `export`s do not reach the command. |

### PostCommand

| Key | Type | Required | Default | Notes |
|---|---|---|---|---|
| `command` | string | **yes** | — | The shell command. It runs under `set -e`, like the command itself. |
| `timeout` | int | no | `120` | Seconds. |

### Shortcut

| Key | Type | Required | Default | Notes |
|---|---|---|---|---|
| `id` | string | **yes** | — | Must be unique within the file. |
| `name` | string | **yes** | — | |
| `commandIds` | list of strings | **yes** | — | Run in this order. Unknown ids are skipped. |

Keys are case-insensitive, so a file written by an older version of yv — which
emitted `workingdir` and `precommands` — still loads.

## The id is the identity

`id` is how yv decides whether a file is a **new** project or an update to one you
already have. Importing it from the scan's review, when a project has the same `id`,
**replaces that project entirely** — its commands become exactly what the file says.
**Import Project**, by hand, never replaces: it adds a project that is not there yet
and skips one that is.

That is the point of committing the file: when a colleague adds a command and you
pull, the scan offers you their list, including the commands they removed. It also
means:

- **Pick an id once and never change it.** Changing it makes a second, unrelated
  project rather than updating the first.
- Command ids only have to be unique within their project: two repos may both have an
  `up`, and each runs and stops on its own, and is charted on its own.
- Two repos sharing an `id` will overwrite each other. Use the repository name. When a
  scan finds two files with one `id`, as in two clones of a repo, only one can be ticked.

Nothing is ever replaced without you being asked, and the dialog shows every command
in the file before you agree.

## Paths

**Omit `workingDir` unless you have a reason not to.** When it is absent, yv uses the
folder the `yv.yaml` is in — so the same committed file works on every
teammate's machine regardless of where they cloned it.

The project's `workingDir`, each `groupPaths` entry and a command's `workingDir`
may be relative, and are then taken from that same folder: `deploy/local` is
`deploy/local` inside the clone. `~` and `~/…` are the home folder of whoever
imports the file, and work in a folder typed into the app too.

An absolute path from someone else's machine will not exist on yours. If a working
directory is missing when you press Run, yv asks you to pick one and remembers
your answer.

**Export** into the project's folder (or one above it) writes the paths inside it
as relative ones, so the exported `yv.yaml` can be committed as it is.

## Automatic scanning

In **Settings → Project scanning**, choose the folder your repositories live in and
how often to look. yv then searches it in the background and asks about any
`yv.yaml` that is new or has changed since you last answered.

You can also scan at any time from **View → Scan for yv.yaml…** or the sidebar's
**Scan folder** button.

These directories are never searched:

| Skipped | Why |
|---|---|
| `node_modules`, `vendor`, `Pods`, `Carthage` | dependency trees |
| `build`, `dist`, `out`, `target`, `DerivedData`, `captures` | build output |
| `__pycache__` | tool cache |
| anything starting with `.` | `.git`, `.gradle`, `.cxx`, `.build`, `.next`, `.venv`, … |
| `*.xcodeproj`, `*.xcworkspace` | Xcode bundles |

The folder you choose may be a link to somewhere else; links inside it are not
followed.

If your config is not being found, check it is not inside one of these or behind such
a link, and that it is named exactly `yv.yaml` or `yv.yml`.

## What is deliberately not in this format

- **Environments and secrets.** Those live in a separate file with `0600` permissions
  and never travel with an exported or committed config. See the
  [environments guide](./environments.md).
- **Anything that runs on import.** There is no setup hook, and there will not be one.
  See below.

## A note on trust

A `yv.yaml` contains **shell commands written by whoever wrote the repository**. This
is the same trust you already extend to a `Makefile`, a `package.json` `scripts` block
or a `.envrc` — cloning a repository and building it means trusting its authors.

yv does not change that, but it does not make it quieter either:

1. **A scan never imports.** Nothing is written until you press Import.
2. **You see the commands first.** Every row in the review dialog expands to the full
   text of every command, including `preCommands` and `postCommands`, which are
   labelled because they run automatically around a command you did press Run on.
   A command that runs anywhere but the file's own folder says where, and a
   folder outside it is highlighted. A command or folder holding a Unicode
   direction override (U+202A–U+202E, U+2066–U+2069) is refused, since it would be
   shown in another order from the one it runs in.
3. **Importing never executes anything.** Import writes configuration. Commands run
   when you press Run, exactly as if you had typed them.

Read a `yv.yaml` from a repository you do not know before importing it, the same way
you would read its `Makefile` before running `make`.

## Where imports are recorded

Every import — from a scan, from the file picker, or from a nearby device — is
appended to `import-history.jsonl` beside your config, and shown under **Recent
imports** in the scan dialog.

| Platform | Path |
|---|---|
| macOS | `~/Library/Application Support/yv/import-history.jsonl` |
| Linux | `$XDG_CONFIG_HOME/yv/import-history.jsonl` (usually `~/.config/yv/`) |
| Windows | `%AppData%\yv\import-history.jsonl` |
