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
} finally { Remove-Item -LiteralPath $w -Recurse -Force -ErrorAction SilentlyContinue }
