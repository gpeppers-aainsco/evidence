#!/usr/bin/env bash
set -euo pipefail

BIN="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin" "$WORK/project"
cp "$BIN" "$WORK/bin/evidence"
chmod +x "$WORK/bin/evidence"
case "$(uname -s)" in
  Darwin) LIBRARY=libduckdb.dylib ;;
  Linux) LIBRARY=libduckdb.so ;;
  *) echo 'Unsupported smoke test platform' >&2; exit 1 ;;
esac
cp "$(dirname "$BIN")/$LIBRARY" "$WORK/bin/$LIBRARY"

export SMOKE_DUCKDB_FILE="$WORK/project/report.duckdb"
cd "$(dirname "$0")/.."
node --input-type=module -e "import { DuckDBInstance } from '@duckdb/node-api'; const db = await DuckDBInstance.create(process.env.SMOKE_DUCKDB_FILE); const conn = await db.connect(); await conn.run('CREATE TABLE orders AS SELECT 1 AS id, 12.5 AS amount'); conn.closeSync(); db.closeSync();"
printf 'type: duckdb\nfile: ./report.duckdb\n' > "$WORK/project/connection.yaml"

export DO_NOT_TRACK=1
"$WORK/bin/evidence" query --project "$WORK/project" --format json \
  'SELECT version() AS engine_version, amount FROM orders' > "$WORK/result.json"
grep -q 'v2.0.1' "$WORK/result.json"
grep -q '12.5' "$WORK/result.json"
echo 'Compiled CLI queried DuckDB 2.0.1 from a clean directory.'
