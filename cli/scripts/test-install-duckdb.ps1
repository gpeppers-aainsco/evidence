param(
    [Parameter(Mandatory = $true)][string]$BinaryPath,
    [Parameter(Mandatory = $true)][string]$DllPath
)

$ErrorActionPreference = 'Stop'
$binary = (Resolve-Path -LiteralPath $BinaryPath).Path
$dll = (Resolve-Path -LiteralPath $DllPath).Path
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$work = [System.IO.Path]::GetFullPath((Join-Path $tempRoot "evidence-install-test-$([guid]::NewGuid().ToString('N'))"))
if (-not $work.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Unsafe temporary path: $work"
}
New-Item -ItemType Directory -Path $work | Out-Null

$env:EVIDENCE_INSTALLER_TEST = '1'
. (Join-Path $PSScriptRoot 'install.ps1')
Remove-Item Env:EVIDENCE_INSTALLER_TEST
$env:DO_NOT_TRACK = '1'

$script:manifest = [pscustomobject]@{
    latest = '0.0.1'
    binaries = [pscustomobject]@{ 'windows-x64' = 'https://example.test/evidence.exe' }
    checksums = [pscustomobject]@{ 'windows-x64' = (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash.ToLower() }
    duckdbDll = [pscustomobject]@{ url = 'https://example.test/duckdb.dll'; sha256 = (Get-FileHash -LiteralPath $dll -Algorithm SHA256).Hash.ToLower() }
}

function Invoke-RestMethod {
    param([string]$Uri)
    if ($Uri -notlike '*/version.json') { throw "Unexpected request: $Uri" }
    return $script:manifest
}

function Invoke-WebRequest {
    param([string]$Uri, [string]$OutFile, [switch]$UseBasicParsing)
    $source = switch ($Uri) {
        'https://example.test/evidence.exe' { $binary }
        'https://example.test/duckdb.dll' { $dll }
        default { throw "Unexpected download: $Uri" }
    }
    Copy-Item -LiteralPath $source -Destination $OutFile
}

try {
    $installDir = Join-Path $work 'bin'
    Install-EvidenceCli -InstallDirectory $installDir -SkipPathUpdate
    foreach ($name in @('evidence.exe', 'evd.exe')) {
        if ((Get-FileHash -LiteralPath (Join-Path $installDir $name) -Algorithm SHA256).Hash.ToLower() -ne $script:manifest.checksums.'windows-x64') {
            throw "$name did not match the release binary"
        }
    }
    if ((Get-FileHash -LiteralPath (Join-Path $installDir 'duckdb.dll') -Algorithm SHA256).Hash.ToLower() -ne $script:manifest.duckdbDll.sha256) {
        throw 'Installed duckdb.dll did not match the release DLL'
    }

    $goodDllChecksum = $script:manifest.duckdbDll.sha256
    $script:manifest.duckdbDll.sha256 = '0' * 64
    $rejected = $false
    try { Install-EvidenceCli -InstallDirectory $installDir -SkipPathUpdate } catch { $rejected = $_.Exception.Message -match 'checksum mismatch' }
    if (-not $rejected) { throw 'Installer accepted a corrupt DuckDB DLL' }
    if ((Get-FileHash -LiteralPath (Join-Path $installDir 'duckdb.dll') -Algorithm SHA256).Hash.ToLower() -ne $goodDllChecksum) {
        throw 'The rejected DLL changed the installed copy'
    }
    Write-Host 'Windows installer installed both files and rejected a corrupt DLL.'
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
