<div id="top" align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/evidence-dev/media-kit/main/svg/wordmark-white.svg">
  <img alt="Evidence Logo" src="https://raw.githubusercontent.com/evidence-dev/media-kit/main/svg/wordmark-black.svg">
</picture>

Evidence is an agent-ready tool for creating reports using your data

### [Docs](https://docs.evidence.studio) | [Slack](https://slack.evidence.dev)

![GitHub Repo stars](https://img.shields.io/github/stars/evidence-dev/evidence?style=social)
[![Join Slack](https://img.shields.io/badge/slack-join-blue?logo=slack&amp)](https://slack.evidence.dev)

</div>

# This Repo

This fork adds direct local SQLite and DuckDB reporting, upgrades local DuckDB to 2.0.1 LTS, and supports Windows authentication for local SQL Server connections.

## Local SQLite and DuckDB reports

Query an existing SQLite or DuckDB database file directly during local development. Scaffold a project and its connection configuration with `evidence init my-project --warehouse sqlite` or `evidence init my-project --warehouse duckdb`.

Place the database file in your project, then set `connection.yaml` in the project root to its path. For SQLite:

```yaml
type: sqlite
file: ./data/report.sqlite
```

For DuckDB, use `type: duckdb` and a path such as `./data/report.duckdb`. Paths are relative to the project root. The database file must already exist; Evidence opens it read only.

DuckDB 2.0.1 reads existing 1.x database files. Files newly created with DuckDB 2.0 cannot be opened by DuckDB 1.x. SQL written for 1.x may need updates: use `lambda x: ...` instead of `x -> ...`, and note that `~` and `!~` now perform partial regular-expression matches. See the [CLI compatibility notes](cli/README.md#duckdb-20-sql-and-file-compatibility) for other changes. Packaged CLI builds install the matching DuckDB shared library alongside the executable (`duckdb.dll` on Windows, `libduckdb.so` on Linux, or `libduckdb.dylib` on macOS).

Run `evidence dev` to use the file in SQL queries and report components. For example:

````markdown
```sql orders
SELECT * FROM orders LIMIT 100
```

{% table data="orders" /%}
````

Local database files are not uploaded by `evidence launch`. To publish a report, configure a data source available to Evidence Studio. See the [CLI documentation](cli/README.md#local-sqlite-and-duckdb-reports) for more details.

## Local SQL Server connections with Windows authentication

On Windows, the Evidence CLI can connect to SQL Server as the signed-in user. Install [Microsoft ODBC Driver 18 for SQL Server](https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server), then put this in your project's `connection.yaml`:

```yaml
type: sqlserver
authentication: windows
server: sql.example.com
port: 1433
database: analytics
encrypt: true
trust_cert: false
```

Run `evidence dev` to query the database. Leave out `user` and `password`; Windows authentication uses the CLI process's Windows identity. For a self-signed server certificate, set `trust_cert: true` to keep encryption while skipping certificate validation. Windows authentication cannot use the PEM `ssl_ca` or `ssl_ca_path` settings. If the ODBC driver is missing, Evidence shows installation instructions.

This option is for local CLI connections. SQL logins remain the default when `authentication` is omitted, and Evidence Studio continues to use SQL logins. See the [SQL Server connector documentation](docs/direct-connectors/sqlserver.mdx#local-cli-windows-authentication) for more details.

# Original Evidence README

## How It Works

Evidence is an open-source, code-based alternative to drag-and-drop business intelligence tools.

- Create reports in code using SQL and markdown
- Develop using Evidence's Agent, or on your local machine with Claude Code / Cursor etc
- Self-host or publish on Evidence Studio

## Install

### macOS / Linux

```bash
curl -fsSL https://evidence.studio/install.sh | sh
evidence help
```

### Windows

```powershell
irm https://evidence.studio/install.ps1 | iex
evidence help
```

## Create a Project

```bash
evidence init my-project
cd my-project
evidence dev
```

## Publish

Publish your project on [Evidence Studio](https://evidence.studio) for hosted reports, or self-host the generated static site on your own infrastructure. See the [publishing docs](https://docs.evidence.studio/publishing) for options.

## Join the Evidence Community

Join our [Slack channel](https://slack.evidence.dev) to get involved in the community's discussion, share what you're working on, or ask for help.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for how pull requests are reviewed and merged.

## License

Evidence is licensed under the MIT license. See [LICENSE](LICENSE) for details.
