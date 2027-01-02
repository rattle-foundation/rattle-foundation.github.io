# install_fixed_repository.ps1 SCRIPT [SHELL]: install.ps1 reads SHA256SUMS from this project's repository, whatever
# release.json says. Needs Windows and Python 3.11 or newer. The site is a folder read through a file:// URL, and
# every web request goes to a proxy that does not exist, so nothing leaves this machine: the message of the
# failed read names the address.
param([Parameter(Mandatory = $true)][string]$Script, [string]$Shell = 'powershell')
$ErrorActionPreference = 'Stop'
$Script = (Resolve-Path -LiteralPath $Script).ProviderPath
$w = Join-Path ([IO.Path]::GetTempPath()) "rattle-repo-test-$PID"
New-Item -ItemType Directory -Force -Path (Join-Path $w 'site') | Out-Null
try {
    @{ tag = 'v0.0.1'; name = '0.0.1'; repo = 'https://github.com/someone/else'; windows_file = 'rattle-x86_64-windows.zip'
       windows_sha256 = '0' * 64; windows_bytes = 100 } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $w 'site\release.json') -Encoding Ascii
    $env:RATTLE_HOME = Join-Path $w 'home'
    $env:RATTLE_SITE = ([Uri](Join-Path $w 'site')).AbsoluteUri
    Remove-Item Env:RATTLE_DOWNLOAD_BASE -ErrorAction SilentlyContinue
    $q = $Script.Replace("'", "''")
    $out = & (Get-Command $Shell).Source -NoProfile -ExecutionPolicy Bypass -Command "[Net.WebRequest]::DefaultWebProxy = New-Object Net.WebProxy('http://127.0.0.1:9'); & '$q' -NoModifyPath; exit `$LASTEXITCODE" | Out-String
    $ours = 'could not read https://github.com/rattle-foundation/rattle/releases/download/v0.0.1/SHA256SUMS'
    if ($out.Contains($ours) -and -not $out.Contains('someone')) { Write-Host '  ok       the checksums are read from this project' }
    else { Write-Host '  FAILED   the checksums are read from this project'; Write-Host $out; exit 1 }

    # A folder whose name PowerShell could take for a pattern: the whole install ends with a working current.
    New-Item -ItemType Directory -Force -Path "$w\dl\v0.0.1", "$w\x\top" | Out-Null
    Set-Content -LiteralPath "$w\x\top\cargo-rattle.exe" -Value 'stand-in'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory("$w\x", "$w\dl\v0.0.1\rattle-x86_64-windows.zip")
    $sum = (Get-FileHash -LiteralPath "$w\dl\v0.0.1\rattle-x86_64-windows.zip" -Algorithm SHA256).Hash.ToLower()
    Set-Content -LiteralPath "$w\dl\v0.0.1\SHA256SUMS" -Value "$sum  rattle-x86_64-windows.zip" -Encoding Ascii
    @{ tag = 'v0.0.1'; name = '0.0.1'; windows_file = 'rattle-x86_64-windows.zip'; windows_sha256 = $sum; windows_bytes = 100 } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $w 'site\release.json') -Encoding Ascii
    $env:RATTLE_HOME = Join-Path $w 'home [1]'
    $env:RATTLE_DOWNLOAD_BASE = ([Uri](Join-Path $w 'dl')).AbsoluteUri
    $out = & (Get-Command $Shell).Source -NoProfile -ExecutionPolicy Bypass -File $Script -NoModifyPath | Out-String
    if ([IO.File]::Exists("$($env:RATTLE_HOME)\current\cargo-rattle.exe")) { Write-Host '  ok       installs into a folder with [ ] in its name' }
    else { Write-Host '  FAILED   installs into a folder with [ ] in its name'; Write-Host $out; exit 1 }
    # Remove the link first, so that the removal of the folder does not follow it.
    [IO.Directory]::Delete("$($env:RATTLE_HOME)\current", $false)
} finally { Remove-Item -LiteralPath $w -Recurse -Force -ErrorAction SilentlyContinue }
