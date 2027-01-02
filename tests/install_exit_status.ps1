# install_exit_status.ps1 SCRIPT [SHELL]: a failed install says so to who started it. Run as a file, install.ps1 ends
# with status 1; piped to iex, or run as a script block, it never ends the shell and sets $LASTEXITCODE to 1. Needs
# Windows and Python 3.11 or newer. Nothing leaves this machine: the site and the release are folders read through
# file:// URLs, and nothing outside a temporary folder is written (-NoModifyPath, RATTLE_HOME).
param([Parameter(Mandatory = $true)][string]$Script, [string]$Shell = 'powershell')
$ErrorActionPreference = 'Stop'
$failed = $false
$Script = (Resolve-Path -LiteralPath $Script).ProviderPath
$sh = (Get-Command $Shell).Source
$w = Join-Path ([IO.Path]::GetTempPath()) "rattle-status-test-$PID"
New-Item -ItemType Directory -Force -Path "$w\site", "$w\dl\v0.0.1" | Out-Null
try {
    # The release has its checksums and no archive: "the download failed".
    $sum = '0' * 64
    Set-Content -LiteralPath "$w\dl\v0.0.1\SHA256SUMS" -Value "$sum  rattle-x86_64-windows.zip" -Encoding Ascii
    @{ tag = 'v0.0.1'; name = '0.0.1'; windows_file = 'rattle-x86_64-windows.zip'; windows_sha256 = $sum; windows_bytes = 100 } |
        ConvertTo-Json | Set-Content -LiteralPath "$w\site\release.json" -Encoding Ascii
    $env:RATTLE_HOME = "$w\home"
    $env:RATTLE_SITE = ([Uri]"$w\site").AbsoluteUri
    $env:RATTLE_DOWNLOAD_BASE = ([Uri]"$w\dl").AbsoluteUri
    $q = $Script.Replace("'", "''")
    $after = "; Write-Host ('still here ' + `$LASTEXITCODE); exit 0"
    Set-Content -LiteralPath "$w\outer.ps1" -Value "Get-Content -Raw -LiteralPath '$q' | Invoke-Expression$after" -Encoding Ascii

    function Check([string]$what, [string[]]$with, [int]$status, [bool]$stays) {
        $keep = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        $out = & $sh -NoProfile -ExecutionPolicy Bypass @with 2>&1 | Out-String
        $got = $LASTEXITCODE
        $ErrorActionPreference = $keep
        $good = $out.Contains('the download failed') -and $got -eq $status -and ((-not $stays) -or $out.Contains('still here 1'))
        if ($good) { Write-Host "  ok       $what" } else { Write-Host "  FAILED   $what (status $got)"; Write-Host $out; $script:failed = $true }
    }
    Check 'powershell -File ends with status 1' @('-File', $Script, '-NoModifyPath') 1 $false
    Check 'a call of the file sets the status, and the caller goes on' @('-Command', "& '$q' -NoModifyPath$after") 0 $true
    Check 'irm | iex leaves the shell open' @('-Command', "Get-Content -Raw -LiteralPath '$q' | Invoke-Expression$after") 0 $true
    Check 'irm | iex in a script leaves the script running' @('-File', "$w\outer.ps1") 0 $true
    Check 'a script block leaves the shell open' @('-Command', "& ([scriptblock]::Create((Get-Content -Raw -LiteralPath '$q'))) -NoModifyPath$after") 0 $true
} finally {
    Remove-Item -LiteralPath $w -Recurse -Force -ErrorAction SilentlyContinue
}
if ($failed) { Write-Host 'FAILED'; exit 1 }
Write-Host 'all ok'
