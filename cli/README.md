# EVD

Evidence Studio local development CLI.

## Quick Start

```bash
# Install dependencies (from monorepo root)
bun install

# Run a CLI command from source — instant, no build (defaults to cli/test-environment)
bun run evd query "select 1"
bun run evd help

# Run the dev server from source against the test playground
bun run evd dev

# Build the CLI binary (requires Bun installed globally)
bun run cli:build

# Run the binary
./cli/dist/evidence
./cli/dist/evidence --help
./cli/dist/evidence dev --port 8080
```

## Architecture

### Local SQLite and DuckDB reports

Put an existing database file in your project and add a `connection.yaml` next to
`evidence.config.yaml`. Paths are resolved from that project directory:

```yaml
type: sqlite # or duckdb
file: ./data/report.sqlite
```

Use `file: ./data/report.duckdb` for DuckDB. Start the report with `evidence dev`;
SQL fences and components query the file directly. Connections open read only.
For example, a page can contain:

````markdown
```sql orders
SELECT * FROM orders LIMIT 100
```

{% table data="orders" /%}
````

SQLite uses the built-in Node 24 or Bun driver. DuckDB uses `@duckdb/node-api`
and its platform native bindings. `evidence init --warehouse sqlite` and
`evidence init --warehouse duckdb` create starter configurations. These local
files are not uploaded by `evidence launch`; a published report needs a data
source available to Studio.

### DuckDB 2.0 SQL and file compatibility

Local DuckDB reports use DuckDB 2.0.1 LTS. DuckDB 2.0 can read existing 1.x
database files, and Evidence opens them read only. A file newly created by
DuckDB 2.0 uses a storage format that DuckDB 1.x cannot read.

Review SQL written for DuckDB 1.x before running it with 2.0:

- Replace single-arrow lambdas such as `x -> x + 1` with
  `lambda x: x + 1`. The old syntax is disabled by default.
- `~` and `!~` now test for a partial regular-expression match. Anchor the
  pattern with `^` and `$` when a whole-string match is intended.
- Factorial `!` binds more tightly: `2 * 3!` now means `2 * (3!)`.
- `X'…'` and `B'…'` literals now produce blob and bit string values.
- Integer division (`//`) and modulo (`%`) by zero now throw an error.

See the [DuckDB 2.0 migration guide](https://duckdb.org/docs/2.0/operations_manual/migration.html)
for the full list of changes. Evidence uses DuckDB 2.0 behavior without enabling
legacy compatibility settings.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Build Time                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  src/                    adapter/                    cli/                   │
│  (SvelteKit app)         (custom adapter)            (CLI entry point)      │
│       │                        │                          │                 │
│       ▼                        ▼                          ▼                 │
│  ┌─────────┐            ┌─────────────┐           ┌──────────────┐         │
│  │ vite    │───────────▶│ 1. Build SK │           │ index.ts     │         │
│  │ build   │            │ 2. Embed    │◀──────────│ args.ts      │         │
│  └─────────┘            │    assets   │           │ server.ts    │         │
│                         │ 3. Compile  │           └──────────────┘         │
│                         └──────┬──────┘                                    │
│                                │                                            │
│                                ▼                                            │
│                         ┌─────────────┐                                    │
│                         │  dist/evd   │  ← Single binary                   │
│                         └─────────────┘                                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                              Run Time                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  $ evd dev --port 3000                                                       │
│       │                                                                     │
│       ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                         Bun.serve()                                  │   │
│  │  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐ │   │
│  │  │ Static Assets   │    │ Prerendered     │    │ SvelteKit SSR   │ │   │
│  │  │ (embedded)      │    │ HTML (embedded) │    │ (dynamic)       │ │   │
│  │  └─────────────────┘    └─────────────────┘    └─────────────────┘ │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Project Structure

```
.
├── adapter/
│   └── index.js          # Custom SvelteKit adapter
│                         # - Discovers & embeds static assets
│                         # - Generates manifest
│                         # - Compiles binary with Bun
│
├── cli/
│   ├── index.ts          # CLI entry point
│   ├── args.ts           # Argument parsing, help, banner
│   └── server.ts         # Bun HTTP server + SvelteKit integration
│
├── src/
│   ├── routes/           # SvelteKit routes (the actual app)
│   ├── lib/              # Shared components
│   └── app.html          # HTML template
│
├── static/               # Static assets (favicon, etc.)
├── dist/                 # Build output (gitignored)
│   └── evd               # The compiled binary
│
├── svelte.config.js      # SvelteKit config (uses ./adapter)
├── vite.config.ts        # Vite config
└── package.json
```

## How It Works

### 1. Asset Embedding

The magic that makes a single binary possible. During build:

```javascript
// adapter/index.js generates imports like:
import favicon_SVG_a1b2 from '../client/favicon.svg' with { type: 'file' };

export const assetMap = new Map([
	['/favicon.svg', favicon_SVG_a1b2]
	// ... all static files
]);
```

Bun's `{ type: "file" }` import attribute embeds the file contents into the binary.

### 2. The Adapter

`adapter/index.js` is a custom SvelteKit adapter that:

1. **Writes SvelteKit output** - client assets, prerendered HTML, server code
2. **Generates asset imports** - creates `assets.generated.ts` with embedded file references
3. **Generates manifest** - SvelteKit's routing manifest
4. **Compiles** - runs `bun build --compile` to create the binary

### 3. The CLI

`cli/` contains the runtime code that gets compiled:

- `args.ts` - Parses `--port`, `--help`, `--version`, etc.
- `server.ts` - Starts Bun.serve(), handles static assets & SSR
- `index.ts` - Wires it together, handles commands

### 4. Request Flow

```
Request → Bun.serve()
            │
            ├─→ Static asset? → Serve from embedded assetMap
            │
            ├─→ Prerendered route? → Serve embedded HTML
            │
            └─→ Otherwise → SvelteKit SSR
```

## Development

### Prerequisites

- [Node.js](https://nodejs.org) 24+ (for the build scripts)
- [Bun](https://bun.com) 1.5 (for package management, local development, and binary compilation)

### Day-to-day workflow

| What you're working on              | Run                 | Build needed? |
| ----------------------------------- | ------------------- | ------------- |
| `evidence dev` flow / Svelte routes | `bun run evd dev`   | no            |
| Other CLI commands                  | `bun run evd <cmd>` | no            |
| Final binary smoke test             | `bun run cli:build` | yes           |

Both scripts default to the `cli/test-environment` playground regardless of where you invoke them from. Pass `--project <path>` to override the target directory.

### Quick Install: Add `evidence` to Your PATH

After building the CLI binary, you can add it to your PATH for convenient global access:

```bash
# Symlink the binary to a directory in your PATH (requires sudo)
sudo ln -sf "$(pwd)/cli/dist/evidence" /usr/local/bin/evidence

# Verify it works
which evidence
evidence --version
```

**Benefits of this approach:**

- Always reflects the latest `dist/evidence` after rebuilds (no re-install needed)
- Works everywhere (scripts, subshells, GUI tools)
- Easy to revert (see below)

**Undo the symlink:**

```bash
# Remove the symlink
sudo rm /usr/local/bin/evidence

# If you want to restore the previous binary (backup created during install)
sudo mv /usr/local/bin/evidence.old /usr/local/bin/evidence
```

**Note:** If you built the CLI elsewhere, replace the path accordingly. You can also prepend a user bin directory to your PATH instead of using `/usr/local/bin` if you prefer not to use `sudo`.

#### Examples — all run from the monorepo root

```bash
bun run evd help
bun run evd query "select 1"                  # against cli/test-environment (NDJSON)
bun run evd --project ./some/dir validate     # override to an arbitrary project
bun run evd dev --port 5173                   # extra flags forward to the dev server
```

### Output formats

Data commands are **machine-readable by default; the human view is opt-in** via
`--verbose`. Output is identical whether or not stdout is a terminal (there is
no TTY detection). All formatting is centralized in `cli/output.ts`
(`printResult` / `renderResult` / `fail`) — commands never call `JSON.stringify`
or render tables directly.

Defaults (no flags):

- Result sets (`query`, `describe`, `schema`) → **NDJSON**, one JSON object per line.
- Name lists (`tables`) → **plain `schema.table`, one per line**.
- Structured/list results (`connectors`, `models`, `lineage`, `docs`) → **compact JSON**.
- No ANSI color and no box-drawing characters, ever, by default.

Shared flags on every data command:

| Flag                | Effect                                                                      |
| ------------------- | --------------------------------------------------------------------------- |
| `--verbose`         | Human view: pretty aligned table + full/extra columns                       |
| `--format <fmt>`    | `json`, `ndjson`, `csv`, `table` (`table` = pretty). Wins over `--verbose`. |
| `--columns <a,b,c>` | Select and order columns                                                    |
| `--limit <n>`, `-l` | Limit rows (`query` defaults to 1000; a stderr note flags truncation)       |
| `--all`             | Remove the row limit                                                        |
| `--no-color`        | Disable color (the `NO_COLOR` env var is also honored)                      |

Errors go to stderr; under `--format json`/`ndjson` they are emitted as
`{"error":<msg>,"code":<str>}`. Status/progress chatter also goes to stderr.

> **Breaking changes** (vs. the previous human-first defaults):
>
> - Default output is now NDJSON/plain/compact-JSON instead of pretty tables.
>   Use `--verbose` for the old human view.
> - `-v` now means `--verbose`. Use `--version` (or the `version` subcommand)
>   for the version.
> - `--columns` now takes a value (column selection) instead of being a boolean
>   "columns-only" toggle — that role is now `describe`'s default.
> - `--format` is long-form only; `-o`/`--output <path>` keeps its "write to
>   file" meaning. `--json` still works as an alias for `--format json`.
> - `query` no longer pretty-prints by default and caps output at 1000 rows
>   unless `--all` is passed.

`evd dev` detects that it's running from source (via `process.execPath`) and routes through `vite dev` automatically — same auth + Studio health check as the binary, then spawns `vite dev`. Browser auto-open defaults to off in source mode (pass `--open` to opt back in); the binary still auto-opens by default.

#### What works under `evd` (no build)

The commands that are pure TypeScript and don't need the SvelteKit bundle: `help`, `version`, `login`, `logout`, `whoami`, `orgs`, `switch`, `token`, `query`, `tables`, `describe`, `schema`, `connectors`, `models`, `lineage`, `upgrade`.

#### What still needs `cli:build` (or the dev server)

`validate` and `docs` go through SvelteKit's HTTP layer, which uses `import.meta.glob` — a vite-only construct. Two options:

- Run `bun run cli:build` once, then `./cli/dist/evidence validate` reflects the latest source. (You only need to rebuild when SvelteKit-side code changes.)
- Or run `bun run evd dev` and hit the same endpoints directly: `curl -H 'X-Evidence-CLI: 1' http://localhost:3000/api/validate`.

### Other commands

```bash
bun run cli:build       # Build production binary
bun run cli:check       # Type check
bun run cli:lint        # Lint & format check
bun --filter @evidence/cli format
```

### Dev vs Production

| Aspect    | `bun run evd dev`            | `./dist/evidence`  |
| --------- | ------------------------- | ------------------ |
| Server    | Vite dev server (spawned) | Bun.serve()        |
| Assets    | Served from disk          | Embedded in binary |
| HMR       | Yes                       | No                 |
| Auto-open | No (pass `--open`)        | Yes                |
| SSR       | Yes                       | Yes                |
| Size      | N/A                       | ~50MB single file  |

### Adding CLI Commands

Edit `cli/args.ts` to add new commands:

```typescript
// In parseArgs():
if (firstArg === 'mycommand') command = 'mycommand';

// In cli/index.ts:
case 'mycommand':
  // do something
  break;
```

Data-producing commands should route their results through `printResult` (from
`cli/output.ts`) using the shared `args.output` options, rather than calling
`JSON.stringify` or rendering tables themselves — this keeps the machine-first
defaults, `--format`, `--columns`, `--limit`, and color handling consistent
across every command.

### Modifying the Adapter

The adapter in `adapter/index.js` controls the build process. Key functions:

- `discoverAssets()` - Finds all files to embed
- `generateAssetImports()` - Creates the import statements
- `adapt()` - Main build orchestration

## Docker Image

The CLI is published as a Docker image, `evidencedev/serve` ([Docker Hub](https://hub.docker.com/r/evidencedev/serve)), so that self-hosting a project is a two-line `Dockerfile`:

```docker
FROM evidencedev/serve:latest
COPY --chown=evidence:evidence . /project
```

That's the whole point of the image — a user self-hosting a project should never have to figure out how to install the CLI inside a container. `cli/Dockerfile` handles fetching the right binary for the architecture, CA certificates (without them, TLS to the warehouse fails at runtime), a non-root `evidence` user, `/project` as the working directory, honouring a platform-provided `$PORT`, and starting `evidence serve --host 0.0.0.0`. The user's layer is just "copy my project in".

### It ships with each CLI release

The image does not build the CLI. Its first stage downloads an already-published binary from Vercel Blob:

```
https://.../cli/v${EVIDENCE_VERSION}/evidence-${target}
```

So a new image only appears when a new CLI version is released. In `.github/workflows/cli-release.yml`, the `docker` job runs after the `publish` job has uploaded binaries for that version. There is no way to rebuild the image against unreleased CLI code.

`EVIDENCE_VERSION` has no default: building by hand needs `--build-arg EVIDENCE_VERSION=<released version>`.

### Tags and platforms

- `evidencedev/serve:<version>` on every release.
- `evidencedev/serve:latest` only for stable versions — a version containing `-` (`0.9.2-alpha.1`) never moves `latest`.
- Built for `linux/amd64` and `linux/arm64` via QEMU + Buildx. Pushed with the `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` secrets.

The `docker` job lives in the release workflow rather than its own file because the `cli-v*` tag is pushed with `GITHUB_TOKEN`, which cannot trigger another workflow.

## Telemetry

The CLI reports anonymous usage — to opt out run `evidence telemetry disable`, or set `EVIDENCE_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1`. The full payload is documented at https://docs.evidence.studio/cli#telemetry.

Events go to `POST /api/cli/event` in studio (`studio/src/routes/api/cli/event/`), which allow-lists fields and forwards to PostHog. Three rules keep the "unique users" number honest: `serve` runs and the daily `serve_heartbeat` never create a PostHog person (count deployments by `project_id` instead), a machine id that cannot be persisted is sent as `null` rather than a fresh UUID per run, and the first run inside an agent sandbox or container is flagged `sandbox` and recorded personless. Authenticated CLI usage of Studio is captured server-side as `cli_studio_request` in `authenticateCliRequest`, keyed to the user's email and `organization` group, so it is not subject to client opt-out.

## License

MIT
