# install_python.ps1 SCRIPT [SHELL]: install.ps1 where python.exe is on PATH, where only the py launcher is,
# where neither is, and where what is there is too old. Needs Windows; SCRIPT is static/install.ps1, SHELL is
# powershell (5.1, the default) or pwsh. Run it with Windows PowerShell 5.1, which compiles the stand-ins:
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests\install_python.ps1 static\install.ps1
# Nothing leaves this machine: the site and the release are folders read through file:// URLs, PATH holds
# only the stand-ins, and nothing outside a temporary folder is written (-NoModifyPath, RATTLE_HOME).
param([Parameter(Mandatory = $true)][string]$Script, [string]$Shell = 'powershell')
$ErrorActionPreference = 'Stop'
$script:failed = $false
function Check([string]$what, [bool]$good) {
    if ($good) { Write-Host "  ok       $what" } else { Write-Host "  FAILED   $what"; $script:failed = $true }
}

$Script = (Resolve-Path -LiteralPath $Script).ProviderPath
$sh = (Get-Command $Shell).Source
$w = Join-Path ([IO.Path]::GetTempPath()) "rattle-install-test-$PID"
$bin = Join-Path $w 'bin'; $site = Join-Path $w 'site'; $dl = Join-Path $w 'dl\v0.0.1'; $pkg = Join-Path $w 'pkg\rattle-x86_64-windows'
New-Item -ItemType Directory -Force -Path $bin, $site, $dl, $pkg | Out-Null
try {
    # A stand-in for python.exe and py.exe: it succeeds if the version beside it is 3.11 or newer, and as
    # py.exe only when its first argument is -3, as the real launcher is asked.
    $stub = Join-Path $w 'stub.exe'
    Add-Type -OutputType ConsoleApplication -OutputAssembly $stub -TypeDefinition @'
using System; using System.IO;
public static class Stub {
    public static int Main(string[] a) {
        string me = System.Reflection.Assembly.GetExecutingAssembly().Location;
        if (Path.GetFileNameWithoutExtension(me).ToLower() == "py" && (a.Length == 0 || a[0] != "-3")) return 2;
        return new Version(File.ReadAllText(me + ".version").Trim()) >= new Version(3, 11) ? 0 : 1;
    }
}
'@

    Set-Content -LiteralPath (Join-Path $pkg 'cargo-rattle.exe') -Value 'a stand-in'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $file = 'rattle-x86_64-windows.zip'
    $zip = Join-Path $dl $file
    [IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $w 'pkg'), $zip)
    $sum = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
    Set-Content -LiteralPath (Join-Path $dl 'SHA256SUMS') -Value "$sum  $file" -Encoding Ascii
    @{ tag = 'v0.0.1'; name = '0.0.1'; windows_file = $file; windows_sha256 = $sum; windows_bytes = (Get-Item -LiteralPath $zip).Length } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $site 'release.json') -Encoding Ascii

    function Run([string]$python, [string]$py) {
        Get-ChildItem -LiteralPath $bin | Remove-Item -Force
        foreach ($p in @(@('python', $python), @('py', $py))) {
            if ($p[1]) {
                Copy-Item -LiteralPath $stub -Destination (Join-Path $bin "$($p[0]).exe")
                Set-Content -LiteralPath (Join-Path $bin "$($p[0]).exe.version") -Value $p[1]
            }
        }
        $script:home_ = Join-Path $w ('home-' + [guid]::NewGuid().ToString('N'))
        $keep = $env:Path
        $env:Path = $bin
        $env:RATTLE_HOME = $script:home_
        $env:RATTLE_SITE = ([Uri]$site).AbsoluteUri
        $env:RATTLE_DOWNLOAD_BASE = ([Uri](Join-Path $w 'dl')).AbsoluteUri
        try {
            $q = $Script.Replace("'", "''")
            return (& $sh -NoProfile -ExecutionPolicy Bypass -Command "& '$q' -NoModifyPath; exit `$LASTEXITCODE" | Out-String)
        } finally { $env:Path = $keep }
    }
    function Installed { Test-Path -LiteralPath (Join-Path $script:home_ 'current\cargo-rattle.exe') }

    foreach ($case in @(
            @{ what = 'only the py launcher, 3.12'; python = ''; py = '3.12'; good = $true },
            @{ what = 'only python.exe, 3.12'; python = '3.12'; py = ''; good = $true },
            @{ what = 'python.exe 3.10, and the launcher has 3.11'; python = '3.10'; py = '3.11'; good = $true },
            @{ what = 'neither'; python = ''; py = ''; good = $false },
            @{ what = 'both too old'; python = '3.10'; py = '3.9'; good = $false })) {
        Write-Host "== $($case.what)"
        $out = Run $case.python $case.py
        if ($case.good) {
            Check 'installs' (($LASTEXITCODE -eq 0) -and (Installed))
        } else {
            Check 'is refused, and says what to install' (($LASTEXITCODE -ne 0) -and ($out -match 'needs Python 3\.11 or newer') -and ($out -match 'py launcher'))
            Check 'and nothing is made' (-not (Test-Path -LiteralPath $script:home_))
        }
        if ($script:failed) { Write-Host $out }
    }
} finally {
    # The junctions first: Delete takes the link and not what it points at.
    Get-ChildItem -LiteralPath $w -Directory -Filter 'home-*' -ErrorAction SilentlyContinue | ForEach-Object {
        $c = Join-Path $_.FullName 'current'
        if (Test-Path -LiteralPath $c) { [IO.Directory]::Delete($c, $false) }
    }
    Remove-Item -LiteralPath $w -Recurse -Force -ErrorAction SilentlyContinue
}
if ($script:failed) { Write-Host 'FAILED'; exit 1 }
Write-Host 'all ok'
