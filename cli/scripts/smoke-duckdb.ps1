param(
    [Parameter(Mandatory = $true)][string]$BinaryPath,
    [Parameter(Mandatory = $true)][string]$DllPath
)

$ErrorActionPreference = 'Stop'
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$work = Join-Path $tempRoot "evidence-duckdb-smoke-$([guid]::NewGuid().ToString('N'))"
$work = [System.IO.Path]::GetFullPath($work)
if (-not $work.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Unsafe temporary path: $work"
}

$bin = Join-Path $work 'bin'
$project = Join-Path $work 'project'
New-Item -ItemType Directory -Path $bin, $project -Force | Out-Null
try {
    Copy-Item -LiteralPath $BinaryPath -Destination (Join-Path $bin 'evidence.exe')
    Copy-Item -LiteralPath $DllPath -Destination (Join-Path $bin 'duckdb.dll')
    $env:SMOKE_DUCKDB_FILE = Join-Path $project 'report.duckdb'
    Push-Location (Join-Path $PSScriptRoot '..')
    try {
        & bun -e "import { DuckDBInstance } from '@duckdb/node-api'; const db = await DuckDBInstance.create(process.env.SMOKE_DUCKDB_FILE); const conn = await db.connect(); await conn.run('CREATE TABLE orders AS SELECT 1 AS id, 12.5 AS amount'); conn.closeSync(); db.closeSync();"
        if ($LASTEXITCODE -ne 0) { throw 'Could not create the DuckDB smoke fixture' }
    } finally {
        Pop-Location
    }

    Set-Content -LiteralPath (Join-Path $project 'connection.yaml') -Value "type: duckdb`nfile: ./report.duckdb`n"
    $env:DO_NOT_TRACK = '1'
    $output = & (Join-Path $bin 'evidence.exe') query --project $project --format json 'SELECT version() AS engine_version, amount FROM orders'
    if ($LASTEXITCODE -ne 0) { throw "Compiled DuckDB query failed: $output" }
    $json = $output -join "`n"
    if ($json -notmatch 'v2\.0\.1' -or $json -notmatch '12\.5') {
        throw "Unexpected DuckDB result: $json"
    }
    Write-Host 'Compiled Windows CLI queried DuckDB 2.0.1 from a clean directory.'
} finally {
    Remove-Item Env:SMOKE_DUCKDB_FILE -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
