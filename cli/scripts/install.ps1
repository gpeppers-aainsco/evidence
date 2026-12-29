# Evidence CLI installer for Windows
# Usage: irm https://gaamozau3jchzs3r.public.blob.vercel-storage.com/cli/install.ps1 | iex

# Wrapped in a function so `return` exits the installer without killing the
# user's PowerShell session when run via `irm ... | iex`.
function Install-EvidenceCli {
    param([string]$InstallDirectory, [switch]$SkipPathUpdate)
    $ErrorActionPreference = "Stop"

    $BlobBase = "https://gaamozau3jchzs3r.public.blob.vercel-storage.com/cli"

    # --- Detect platform ---

    $Arch = $env:PROCESSOR_ARCHITECTURE
    switch ($Arch) {
        "AMD64" { $Platform = "windows-x64" }
        default {
            Write-Host "Error: Unsupported architecture: $Arch" -ForegroundColor Red
            Write-Host "Supported: AMD64 (x64)"
            return
        }
    }

    Write-Host "  Detected platform: $Platform"

    # --- Fetch latest version ---

    Write-Host "  Fetching latest version..."
    $VersionJson = Invoke-RestMethod -Uri "$BlobBase/version.json"
    $Version = $VersionJson.latest

    if (-not $Version) {
        Write-Host "Error: Could not determine latest version." -ForegroundColor Red
        return
    }

    Write-Host "  Latest version: v$Version"

    # --- Get binary URL from version.json ---

    $BinaryUrl = $VersionJson.binaries.$Platform

    if (-not $BinaryUrl) {
        Write-Host "Error: No binary available for $Platform." -ForegroundColor Red
        return
    }

    $DllInfo = $VersionJson.duckdbDll
    if (-not $DllInfo -or -not $DllInfo.url -or -not $DllInfo.sha256) {
        throw "The Windows release manifest is missing duckdb.dll. Try again after the release is repaired."
    }

    # --- Download and verify both files before changing the installation ---

    $TmpFile = Join-Path $env:TEMP "evidence-download-$([System.IO.Path]::GetRandomFileName()).exe"
    $TmpDll = Join-Path $env:TEMP "duckdb-download-$([System.IO.Path]::GetRandomFileName()).dll"
    $PrevProgressPreference = $ProgressPreference

    try {
        Write-Host "  Downloading Evidence CLI v$Version..."
        $ProgressPreference = "SilentlyContinue"
        Invoke-WebRequest -Uri $BinaryUrl -OutFile $TmpFile -UseBasicParsing
        Invoke-WebRequest -Uri $DllInfo.url -OutFile $TmpDll -UseBasicParsing
        Write-Host "  Downloading Evidence CLI v$Version... done"

        # --- Verify checksum ---

        $ExpectedChecksum = $VersionJson.checksums.$Platform

        if ($ExpectedChecksum) {
            $ActualChecksum = (Get-FileHash -Path $TmpFile -Algorithm SHA256).Hash.ToLower()
            if ($ActualChecksum -ne $ExpectedChecksum) {
                Write-Host "  X Checksum mismatch (expected $ExpectedChecksum, got $ActualChecksum)." -ForegroundColor Red
                Write-Host "  The download may be corrupted. Please try again."
                return
            }
            Write-Host "  OK Checksum verified"
        }
        $ActualDllChecksum = (Get-FileHash -Path $TmpDll -Algorithm SHA256).Hash.ToLower()
        if ($ActualDllChecksum -ne $DllInfo.sha256) {
            throw "DuckDB DLL checksum mismatch (expected $($DllInfo.sha256), got $ActualDllChecksum)."
        }

        # --- Install ---

        $InstallDir = if ($InstallDirectory) { $InstallDirectory } else { Join-Path $env:LOCALAPPDATA "Evidence\bin" }
        New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

        $EvidencePath = Join-Path $InstallDir "evidence.exe"
        $EvdPath = Join-Path $InstallDir "evd.exe"
        $DllPath = Join-Path $InstallDir "duckdb.dll"
        $BackupSuffix = [guid]::NewGuid().ToString("N")
        $EvidenceBackup = "$EvidencePath.$BackupSuffix.old"
        $EvdBackup = "$EvdPath.$BackupSuffix.old"
        $DllBackup = "$DllPath.$BackupSuffix.old"
        $HadEvidence = $false
        $HadEvd = $false
        $HadDll = $false
        $NewEvidence = $false
        $NewEvd = $false
        $NewDll = $false
        try {
            if (Test-Path -LiteralPath $DllPath) {
                Move-Item -LiteralPath $DllPath -Destination $DllBackup
                $HadDll = $true
            }
            Move-Item -LiteralPath $TmpDll -Destination $DllPath
            $NewDll = $true
            if (Test-Path -LiteralPath $EvidencePath) {
                Move-Item -LiteralPath $EvidencePath -Destination $EvidenceBackup
                $HadEvidence = $true
            }
            Move-Item -LiteralPath $TmpFile -Destination $EvidencePath
            $NewEvidence = $true
            if (Test-Path -LiteralPath $EvdPath) {
                Move-Item -LiteralPath $EvdPath -Destination $EvdBackup
                $HadEvd = $true
            }
            Copy-Item -LiteralPath $EvidencePath -Destination $EvdPath
            $NewEvd = $true
        } catch {
            if ($NewEvd) { Remove-Item -LiteralPath $EvdPath -Force -ErrorAction SilentlyContinue }
            if ($HadEvd) { Move-Item -LiteralPath $EvdBackup -Destination $EvdPath -ErrorAction SilentlyContinue }
            if ($NewEvidence) { Remove-Item -LiteralPath $EvidencePath -Force -ErrorAction SilentlyContinue }
            if ($HadEvidence) { Move-Item -LiteralPath $EvidenceBackup -Destination $EvidencePath -ErrorAction SilentlyContinue }
            if ($NewDll) { Remove-Item -LiteralPath $DllPath -Force -ErrorAction SilentlyContinue }
            if ($HadDll) { Move-Item -LiteralPath $DllBackup -Destination $DllPath -ErrorAction SilentlyContinue }
            throw "Installation failed; close running Evidence processes if duckdb.dll is in use. $($_.Exception.Message)"
        }
        Remove-Item -LiteralPath $EvidenceBackup, $EvdBackup, $DllBackup -Force -ErrorAction SilentlyContinue

        Write-Host "  OK Installed to $EvidencePath"
        Write-Host "  OK Created alias: $EvdPath"
        Write-Host "  OK Installed duckdb.dll"

        # --- Add to PATH ---

        $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
        if (-not $SkipPathUpdate -and $UserPath -notlike "*$InstallDir*") {
            $NewPath = if ($UserPath) { "$UserPath;$InstallDir" } else { $InstallDir }
            [Environment]::SetEnvironmentVariable("Path", $NewPath, "User")
            $env:Path = "$env:Path;$InstallDir"
            Write-Host ""
            Write-Host "  OK Added $InstallDir to your PATH"
            Write-Host "  Note: Restart your terminal for PATH changes to take effect."
        }

        Write-Host ""

        $IsCiEnv = (($env:CI) -and ($env:CI -ne "false") -and ($env:CI -ne "0")) -or `
            $env:GITHUB_ACTIONS -or $env:GITLAB_CI -or $env:CIRCLECI -or `
            $env:BUILDKITE -or $env:TF_BUILD -or $env:JENKINS_URL
        $OptedOut = @($env:EVIDENCE_TELEMETRY_DISABLED, $env:DO_NOT_TRACK) |
            Where-Object { $_ -and ($_ -ne "false") -and ($_ -ne "0") }
        if ((-not $IsCiEnv) -and (-not $OptedOut)) {
            $StudioHost = if ($env:PUBLIC_STUDIO_HOST) { $env:PUBLIC_STUDIO_HOST } else { "https://evidence.studio" }

            $EvdDir = Join-Path $HOME ".evd"
            $MidFile = Join-Path $EvdDir "machine-id"
            $MachineId = $null
            if (Test-Path $MidFile) { $MachineId = (Get-Content $MidFile -Raw -ErrorAction SilentlyContinue).Trim() }
            if (-not $MachineId) {
                $MachineId = [guid]::NewGuid().ToString()
                try {
                    New-Item -ItemType Directory -Force -Path $EvdDir | Out-Null
                    Set-Content -Path $MidFile -Value $MachineId -NoNewline
                } catch {}
            }

            try {
                $Body = @{
                    event = "cli_installed"
                    machineId = $MachineId
                    properties = @{ platform = $Platform; version = $Version; install_method = "ps1" }
                } | ConvertTo-Json -Compress
                Invoke-RestMethod -Uri "$StudioHost/api/cli/event" -Method Post `
                    -ContentType "application/json" -Body $Body -TimeoutSec 3 | Out-Null
            } catch {}
        }

        # Verify installation
        try {
            $VersionOutput = & $EvidencePath version 2>&1
            Write-Host "  $VersionOutput"
        } catch {
            Write-Host "  Run '$EvidencePath version' to verify."
        }
        Write-Host ""
        Write-Host "  Run 'evidence help' to get started."

    } finally {
        $ProgressPreference = $PrevProgressPreference
        Remove-Item -Force $TmpFile -ErrorAction SilentlyContinue
        Remove-Item -Force $TmpDll -ErrorAction SilentlyContinue
    }
}

if ($env:EVIDENCE_INSTALLER_TEST -ne '1') { Install-EvidenceCli }
