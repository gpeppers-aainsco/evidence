# Agents.md

Evidence is an agent-ready tool for creating reports from your data — markdown with inline SQL, rendered as interactive reports.

## Contributing

Open issues and PRs as normal. See [CONTRIBUTING.md](CONTRIBUTING.md) for details.

Coordinate additions or renames at the repository root with a maintainer.

## Layout

- `core/` — library containing user components, query engine, rendering primitives.
- `cli/` — the `evidence` CLI which renders interactive reports. Built with Bun.
- `docs/`
- `patches/`

## Scripts

Requires [Node](https://nodejs.org) 24+ and [Bun](https://bun.com) 1.5.

| Task | Command |
| --- | --- |
| Install | `bun install` |
| Build the CLI (to `cli/dist/evidence`) | `bun run cli:build` |
| Unit tests | `bun run test` |
| Type check | `bun run check` |
| Run the CLI locally (against the fixture project) | `bun run evd` |
| Docs site | `bun run docs:dev` |

The full test suite requires `chdb`, whose installer does not support Windows. Run it on Linux after `bun pm trust chdb`; CI performs that step.
