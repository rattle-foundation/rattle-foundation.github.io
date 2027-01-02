# Installs Rattle for the current user. No administrator rights, no telemetry.
#
#   irm https://rattlefoundation.org/install.ps1 | iex
#
# With options (Windows PowerShell 5.1 and PowerShell 7):
#
#   & ([scriptblock]::Create((irm https://rattlefoundation.org/install.ps1))) -Version v0.1.0
#   & ([scriptblock]::Create((irm https://rattlefoundation.org/install.ps1))) -Prove
#   & ([scriptblock]::Create((irm https://rattlefoundation.org/install.ps1))) -Uninstall
#
# What it does: it reads which release is current from SITE/release.json, downloads that
# archive from the project's GitHub release, compares its sha256 with release.json and with
# the release's SHA256SUMS, and only then unpacks it into ~\.rattle\versions\TAG (through a
# temporary folder and a rename). ~\.rattle\current points at the active version.
#
# Variables for tests and mirrors: RATTLE_HOME (default ~\.rattle), RATTLE_SITE (the site
# that holds release.json), RATTLE_DOWNLOAD_BASE (the folder that holds one folder per tag).
#
# The whole script is one function that is called in the last line, so a download that is cut
# short runs nothing. Read from the site (irm | iex) it never calls exit, so it cannot close your window; a failure
# sets $LASTEXITCODE to 1. Run as a file (powershell -File install.ps1) a failure ends it with status 1.

function Install-Rattle {
    [CmdletBinding()]
    param(
        [string]$Version = '',
        [switch]$Uninstall,
        [switch]$NoModifyPath,
        [switch]$Prove,
        [switch]$Help
    )

    $ErrorActionPreference = 'Stop'
    $siteDefault = 'https://rattlefoundation.org'
    $repoDefault = 'https://github.com/rattle-foundation/rattle'

    function Say([string]$m) { Write-Host $m }

    function Stop-Install([string]$m) { throw [System.InvalidOperationException]$m }

    # $PSCommandPath is the file that holds this function: none where the text was piped to iex.
    function Set-Failed { $global:LASTEXITCODE = 1; if ($PSCommandPath) { exit 1 } }

    # For an https address the redirects are followed here, one at a time, the same way in Windows PowerShell 5.1
    # and in PowerShell 7. RATTLE_SITE and RATTLE_DOWNLOAD_BASE, which you set yourself, can name other places.
    #
    function Open-Https([string]$url) {
        $at = [Uri]$url
        for ($hops = 0; $hops -le 5; $hops++) {
            $request = [Net.WebRequest]::Create($at)
            $request.AllowAutoRedirect = $false
            try { $answer = $request.GetResponse() }
            catch {
                # PowerShell 7 throws for a redirect that it was told not to follow; the answer is inside.
                $answer = $_.Exception.GetBaseException().Response
                if (-not $answer) { throw }
            }
            $status = [int]$answer.StatusCode
            if ($status -ge 200 -and $status -lt 300) { return $answer }
            $next = if ($answer -is [Net.HttpWebResponse]) { $answer.Headers['Location'] } else { $null }
            $answer.Close()
            if ($status -lt 300 -or $status -ge 400 -or -not $next) { throw "$at answered $status" }
            $at = New-Object System.Uri($at, $next)
            if ($at.Scheme -ne 'https') { throw "a redirect leaves https: $at" }
        }
        throw "too many redirects: $url"
    }

    function Save-File([string]$url, [string]$path) {
        if ($url -notlike 'https://*') {
            $c = New-Object System.Net.WebClient
            try { $c.DownloadFile($url, $path) } finally { $c.Dispose() }
            return
        }
        $answer = Open-Https $url
        try {
            $from = $answer.GetResponseStream()
            $to = [IO.File]::Create($path)
            try { $from.CopyTo($to) } finally { $to.Dispose() }
            if ($answer.ContentLength -ge 0 -and (Get-Item -LiteralPath $path).Length -ne $answer.ContentLength) {
                throw 'the download stopped early'
            }
        } finally { $answer.Close() }
    }

    function Get-Text([string]$url) {
        if ($url -notlike 'https://*') {
            $c = New-Object System.Net.WebClient
            try { return $c.DownloadString($url) } finally { $c.Dispose() }
        }
        $answer = Open-Https $url
        try { return (New-Object IO.StreamReader($answer.GetResponseStream(), [Text.Encoding]::UTF8)).ReadToEnd() }
        finally { $answer.Close() }
    }

    function Get-Json([string]$text) {
        # Reads the flat release.json. Works the same in Windows PowerShell 5.1 and 7.
        return ($text | ConvertFrom-Json)
    }

    function Get-Human([double]$b) {
        if ($b -ge 1e9) { return ('{0:N1} GB' -f ($b / 1e9)) }
        return ('{0:N0} MB' -f [math]::Ceiling($b / 1e6))
    }

    # For the message when an archive does not unpack, which a full disk is the likeliest cause of.
    function Get-Room([string]$dir) {
        try {
            $root = [System.IO.Path]::GetPathRoot((Resolve-Path -LiteralPath $dir).ProviderPath)
            return (' {0} are free on {1}' -f (Get-Human (New-Object System.IO.DriveInfo($root)).AvailableFreeSpace), $root)
        } catch { return '' }
    }

    function Get-Sum([string]$sums, [string]$file) {
        foreach ($line in ($sums -split "`n")) {
            $p = $line.Trim() -split '\s+', 2
            if ($p.Count -eq 2 -and $p[1].TrimStart('*') -eq $file) { return $p[0].ToLower() }
        }
        return ''
    }

    function Get-Archive([string]$url, [string]$zip, [string]$want, [string]$sumsHash, [string]$undone) {
        $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
        if ($curl) {
            # curl writes its progress to stderr. Where the caller redirects stderr (2>&1 in Windows PowerShell 5.1),
            # each of those lines becomes an error record, and 'Stop' would end the install on the first one.
            # So the native call runs under 'Continue', and only its exit status counts.
            $flags = @('-fL', '--retry', '3', '-o', $zip)
            if ("$url" -like 'https://*') { $flags = @('--proto', '=https', '--proto-redir', '=https') + $flags }
            $quiet = [Console]::IsErrorRedirected -or [Console]::IsOutputRedirected
            $keep = $ErrorActionPreference
            $ErrorActionPreference = 'Continue'
            try {
                if ($quiet) { $said = & $curl.Source @flags -sS $url 2>&1 }
                else { & $curl.Source @flags -# $url }
                $code = $LASTEXITCODE
            } finally { $ErrorActionPreference = $keep }
            if ($code -ne 0) {
                $why = if ($said) { (($said | ForEach-Object { "$_" }) -join ' ').Trim() } else { "curl exit $code" }
                Stop-Install "the download failed ($why). $undone"
            }
        } else {
            try { Save-File $url $zip } catch { Stop-Install "the download failed. $undone" }
        }

        $got = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
        if ($got -ne $want -or $got -ne $sumsHash) {
            Write-Host 'error: the checksum of the download is wrong, so nothing was unpacked.'
            Write-Host "error:   downloaded: $got"
            Write-Host "error:   expected:   $want"
            Stop-Install $undone
        }
    }

    # The proof kit: the separate archive beside the package, unpacked as the folder prove of the installed version.
    function Add-ProofKit([string]$dest, [string]$tag, $rel, [string]$dl, [string]$versions) {
        $file = 'rattle-x86_64-windows-prove.zip'
        $undone = 'Rattle is installed, without the proof kit.'
        if (Test-Path -LiteralPath (Join-Path $dest 'prove\KIT.json')) { Say 'The proof kit is already there.'; return }
        try { $sums = Get-Text "$dl/$tag/SHA256SUMS" } catch { Stop-Install "could not read $dl/$tag/SHA256SUMS. $undone" }
        $sumsHash = Get-Sum $sums $file
        if ($sumsHash -cnotmatch '^[0-9a-f]{64}$') { Stop-Install "SHA256SUMS of $tag does not list $file, so this release has no proof kit for Windows. $undone" }
        $want = if ($rel -and $rel.windows_prove_sha256) { ([string]$rel.windows_prove_sha256).ToLower() } else { $sumsHash }
        if ($want -ne $sumsHash) { Stop-Install "the checksum of $file differs between the site and the release. $undone" }
        $bytes = if ($rel -and $rel.windows_prove_bytes) { [double]$rel.windows_prove_bytes } else { 6.04e8 }
        $unpacked = if ($rel -and $rel.windows_prove_unpacked_bytes) { [double]$rel.windows_prove_unpacked_bytes } else { 3.3e9 }
        Say ("The proof kit: {0} to download, {1} unpacked." -f (Get-Human $bytes), (Get-Human $unpacked))
        try {
            $root = [System.IO.Path]::GetPathRoot((Resolve-Path -LiteralPath $versions).ProviderPath)
            $free = (New-Object System.IO.DriveInfo($root)).AvailableFreeSpace
            if ($free -lt $bytes + $unpacked) {
                Stop-Install ("not enough free disk on {0} for the proof kit: {1} are needed, {2} are free. {3}" -f $root, (Get-Human ($bytes + $unpacked)), (Get-Human $free), $undone)
            }
        } catch [System.InvalidOperationException] { throw } catch { }
        $tmp = Join-Path $versions ".tmp-$PID"
        try {
            if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
            New-Item -ItemType Directory -Path $tmp | Out-Null
            $zip = Join-Path $tmp $file
            Get-Archive "$dl/$tag/$file" $zip $want $sumsHash $undone
            Say 'Checksum ok. Unpacking (about 11,000 files)'
            Add-Type -AssemblyName System.IO.Compression.FileSystem
            $x = Join-Path $tmp 'x'
            try { [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $x) } catch { Stop-Install "the archive could not be unpacked (is the disk full?$(Get-Room $tmp)). $undone" }
            Remove-Item -LiteralPath $zip -Force
            if (-not (Test-Path -LiteralPath (Join-Path $x 'prove\KIT.json'))) { Stop-Install "the archive does not hold prove\KIT.json. $undone" }
            $of = Join-Path $x 'VERSION-prove'
            $have = Join-Path $dest 'VERSION'
            if ((Test-Path -LiteralPath $of) -and (Test-Path -LiteralPath $have)) {
                if (((Get-Content -LiteralPath $of) -join "`n") -ne ((Get-Content -LiteralPath $have) -join "`n")) {
                    Stop-Install "the proof kit is of another build than the installed compiler. $undone"
                }
                Move-Item -LiteralPath $of -Destination (Join-Path $dest 'VERSION-prove') -Force
            }
            Remove-Item -LiteralPath (Join-Path $dest 'prove') -Recurse -Force -ErrorAction SilentlyContinue
            Move-Item -LiteralPath (Join-Path $x 'prove') -Destination (Join-Path $dest 'prove')
        } finally {
            if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
        }
        Say "The proof kit is in $(Join-Path $dest 'prove')"
    }

    function Get-UserPath {
        $k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment')
        try { return [string]$k.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) } finally { $k.Close() }
    }

    function Set-UserPath([string]$value) {
        $k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
        try { $k.SetValue('Path', $value, [Microsoft.Win32.RegistryValueKind]::ExpandString) } finally { $k.Close() }
        # Tell running programs that the environment changed.
        try {
            if (-not ('Rattle.Native' -as [type])) {
                Add-Type -Namespace Rattle -Name Native -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true, CharSet = System.Runtime.InteropServices.CharSet.Auto)] public static extern System.IntPtr SendMessageTimeout(System.IntPtr h, uint m, System.UIntPtr w, string l, uint f, uint t, out System.UIntPtr r);'
            }
            $r = [UIntPtr]::Zero
            [void][Rattle.Native]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [UIntPtr]::Zero, 'Environment', 2, 3000, [ref]$r)
        } catch { }
    }

    function Test-OnPath([string]$list, [string]$dir) {
        foreach ($e in ($list -split ';')) {
            if ($e.TrimEnd('\') -ieq $dir.TrimEnd('\')) { return $true }
        }
        return $false
    }

    function Remove-Junction([string]$path) {
        if (Test-Path -LiteralPath $path) {
            # Delete removes the link and never what it points at.
            [System.IO.Directory]::Delete($path, $false)
        }
    }

    try {
        if ($Help) {
            Say 'Installs Rattle for your user, without administrator rights. It keeps every version it installed.'
            Say ''
            Say '  irm https://rattlefoundation.org/install.ps1 | iex'
            Say ''
            Say 'With options, in the same window:'
            Say '  & ([scriptblock]::Create((irm https://rattlefoundation.org/install.ps1))) -Version v0.1.0'
            Say ''
            Say 'Options:'
            Say '  -Version TAG     Install this release (for example v0.1.0). A version that'
            Say '                   is already installed is switched to, without a download.'
            Say '  -Prove           Also install the proof kit, for cargo rattle prove: another 604 MB to'
            Say '                   download and 3.3 GB on disk. It proves the program for x86-64 Linux.'
            Say '  -NoModifyPath    Leave your PATH alone and print the line to add.'
            Say '  -Uninstall       Remove what this installer put in ~\.rattle, and its PATH entry.'
            Say '  -Help            This text.'
            Say ''
            Say 'Without options it installs the current release. Run it again later to update: the old'
            Say 'version stays, and the last line says how to go back.'
            Say ''
            Say 'Needs Windows on x86-64 and Python 3.11 or newer. Files go to ~\.rattle (set RATTLE_HOME to use another folder).'
            return
        }

        $site = if ($env:RATTLE_SITE) { $env:RATTLE_SITE } else { $siteDefault }
        $isWin = ($PSVersionTable.PSEdition -ne 'Core') -or ($IsWindows -eq $true)
        if (-not $isWin) {
            Say 'This is not Windows. For Linux, run:'
            Say "  curl -fsSL $site/install.sh | sh"
            Say 'This script does not install Rattle on a Mac, so nothing was installed.'
            Say "A preview of the compiler, without proofs, is on the install page: $site/install/#mac"
            Set-Failed
            return
        }
        $arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
        if ($arch -ne 'AMD64') {
            Say "Rattle for Windows needs an x86-64 processor. This one is $arch, so nothing was installed."
            Say 'What works there today: the proof checker AnTT, built from source.'
            Set-Failed
            return
        }

        if ($Uninstall) { Say 'Removing the Rattle versions and the PATH entry that this installer added.' }
        elseif ($NoModifyPath) { Say 'Installing Rattle: downloading from github.com/rattle-foundation/rattle and unpacking into your .rattle folder. Your PATH stays as it is. No administrator.' }
        else { Say 'Installing Rattle: downloading from github.com/rattle-foundation/rattle, unpacking into your .rattle folder, and adding it to your user PATH. No administrator.' }
        $userHome = if ($env:USERPROFILE) { $env:USERPROFILE } else { [Environment]::GetFolderPath('UserProfile') }
        $rh = if ($env:RATTLE_HOME) { $env:RATTLE_HOME } else { Join-Path $userHome '.rattle' }
        if ($rh -cnotmatch '^([A-Za-z]:\\|\\\\)[^\r\n]*$') { Stop-Install 'RATTLE_HOME must be an absolute path' }
        $ours = Join-Path $rh '.rattle-installer'
        $current = Join-Path $rh 'current'
        $versions = Join-Path $rh 'versions'

        if ($Uninstall) {
            if (-not (Test-Path -LiteralPath $ours)) {
                if (Test-Path -LiteralPath $rh) {
                    Say "$rh has no .rattle-installer file, so it was not made by this installer, and nothing was removed."
                    Say "If Rattle is in there and you want it gone, delete by hand: $rh\versions and $rh\current,"
                    Say "and the folder $current from your user PATH."
                } else { Say "Nothing to remove: $rh does not exist." }
                return
            }
            # Only what is ours: a version folder holds cargo-rattle.exe, and a leftover of a cut run is .tmp-*.
            if (Test-Path -LiteralPath $versions) {
                Remove-Junction $current
                foreach ($d in (Get-ChildItem -LiteralPath $versions -Force -Directory)) {
                    if ($d.Name -like '.tmp-*' -or (Test-Path -LiteralPath (Join-Path $d.FullName 'cargo-rattle.exe'))) { Remove-Item -LiteralPath $d.FullName -Recurse -Force }
                }
                if ((Get-ChildItem -LiteralPath $versions -Force | Measure-Object).Count -eq 0) { Remove-Item -LiteralPath $versions -Force }
            } else { Remove-Junction $current }
            Remove-Item -LiteralPath $ours -Force
            Say "Removed the Rattle versions in $rh."
            if ((Get-ChildItem -LiteralPath $rh -Force | Measure-Object).Count -eq 0) { Remove-Item -LiteralPath $rh -Force }
            else { Say ("Left in {0}, because this installer did not make it: {1}" -f $rh, ((Get-ChildItem -LiteralPath $rh -Force | ForEach-Object { $_.Name }) -join ' ')) }
            $p = Get-UserPath
            if (Test-OnPath $p $current) {
                $kept = ($p -split ';' | Where-Object { $_ -and ($_.TrimEnd('\') -ine $current.TrimEnd('\')) }) -join ';'
                Set-UserPath $kept
                Say 'Removed it from your PATH.'
            }
            Say 'Open a new terminal so that PATH forgets it.'
            return
        }

        if ($Version) {
            if ($Version -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*$') { Stop-Install "'$Version' is not a release name" }
            if (-not $Version.StartsWith('v')) { $Version = "v$Version" }
        }

        # cargo-rattle is a Python program. cargo-rattle.exe finds Python as python.exe on PATH or through the py
        # launcher, which is all that python.org's installer sets up by default, so either one is enough here.
        # The Store's stand-in python.exe fails this test, as it should.
        $pythonOk = $false
        foreach ($try in @(@('python.exe'), @('py.exe', '-3'))) {
            $py = Get-Command $try[0] -ErrorAction SilentlyContinue
            if (-not $py) { continue }
            $more = @($try | Select-Object -Skip 1)
            try {
                & $py.Source @more -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' 2>$null | Out-Null
                if ($LASTEXITCODE -eq 0) { $pythonOk = $true; break }
            } catch { }
        }
        if (-not $pythonOk) {
            Stop-Install 'Rattle needs Python 3.11 or newer, as python.exe on your PATH or through the py launcher, and there is none. Install it from https://www.python.org/downloads/, then run this again. Nothing was installed.'
        }

        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

        # Which release.
        $rel = $null
        if ($Version) {
            try { $rel = Get-Json (Get-Text "$site/releases/$Version.json") } catch { $rel = $null }
            if ($rel -and $rel.tag -ne $Version) { $rel = $null }
        } else {
            try { $rel = Get-Json (Get-Text "$site/release.json") } catch { Stop-Install "could not read $site/release.json. Are you online?" }
        }
        if ($rel) {
            foreach ($key in 'tag', 'windows_file', 'windows_sha256', 'windows_bytes') {
                if (-not $rel.$key) { Stop-Install 'release.json on the site is not complete' }
            }
            $tag = [string]$rel.tag; $name = [string]$rel.name; $file = [string]$rel.windows_file
            $want = ([string]$rel.windows_sha256).ToLower(); $bytes = [double]$rel.windows_bytes
            $unpacked = if ($rel.windows_unpacked_bytes) { [double]$rel.windows_unpacked_bytes } else { 0 }
            $sumsName = if ($rel.sums_file) { [string]$rel.sums_file } else { 'SHA256SUMS' }
            # Nothing from the network is used before it fits a strict pattern, and none of it is ever run as code.
            if ($tag -cnotmatch '^v?[A-Za-z0-9][A-Za-z0-9._-]{0,63}$') { Stop-Install 'release.json: the tag is not a release name' }
            if ($name -cnotmatch '^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$') { Stop-Install 'release.json: the name has odd characters' }
            if ($file -cne 'rattle-x86_64-windows.zip') { Stop-Install 'release.json: the archive name is not one that Rattle publishes' }
            if ($want -cnotmatch '^[0-9a-f]{64}$') { Stop-Install 'release.json: the checksum is not 64 hex digits' }
            if ($bytes -le 0 -or $bytes -gt 1e12 -or $unpacked -lt 0 -or $unpacked -gt 1e13) { Stop-Install 'release.json: a size is not plausible' }
            if ($sumsName -cne 'SHA256SUMS') { Stop-Install 'release.json: the checksum file is not SHA256SUMS' }
        } else {
            $tag = $Version; $name = $Version; $file = ''; $want = ''; $bytes = 0; $unpacked = 0
            $sumsName = 'SHA256SUMS'
        }
        # Always this project's repository, whatever release.json says: the site and GitHub have to agree.
        $dl = if ($env:RATTLE_DOWNLOAD_BASE) { $env:RATTLE_DOWNLOAD_BASE } else { "$repoDefault/releases/download" }

        $old = ''
        if (Test-Path -LiteralPath $current) {
            $item = Get-Item -LiteralPath $current -Force
            if ($item.Target) { $old = Split-Path -Leaf ([string]($item.Target | Select-Object -First 1)) }
        }

        New-Item -ItemType Directory -Force -Path $versions | Out-Null
        if (-not (Test-Path -LiteralPath $ours)) {
            Set-Content -LiteralPath $ours -Value "Made by the Rattle installer ($siteDefault/install.ps1). Uninstall removes only the versions in here."
        }
        $dest = Join-Path $versions $tag

        if (Test-Path -LiteralPath $dest) {
            Say "Rattle $name ($tag) is already installed."
        } else {
            # Leftovers of a run that was killed.
            Get-ChildItem -LiteralPath $versions -Force -Filter '.tmp-*' -ErrorAction SilentlyContinue | ForEach-Object {
                $id = $_.Name.Substring(5) -as [int]
                if (-not $id -or -not (Get-Process -Id $id -ErrorAction SilentlyContinue)) { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue }
            }

            # The checksums of the release.
            try { $sums = Get-Text "$dl/$tag/$sumsName" } catch { Stop-Install "could not read $dl/$tag/$sumsName. Is $tag a release of this project?" }
            if (-not $file) {
                $file = 'rattle-x86_64-windows.zip'
                if (-not (Get-Sum $sums $file)) { Stop-Install "$tag has no Windows archive" }
                Say "The site has no record of $tag, so only its SHA256SUMS can check the download."
            }
            $sumsHash = Get-Sum $sums $file
            if (-not $sumsHash) { Stop-Install "$sumsName of $tag does not list $file" }
            if ($sumsHash -cnotmatch '^[0-9a-f]{64}$') { Stop-Install "$sumsName of $tag holds no checksum for $file" }
            if ($want -and $want -ne $sumsHash) {
                Write-Host "error: the checksum of $file differs between the site and the release:"
                Write-Host "error:   site:    $want"
                Write-Host "error:   release: $sumsHash"
                Stop-Install 'Nothing was downloaded.'
            }
            if (-not $want) { $want = $sumsHash }

            # Disk: the archive and what it unpacks to are on disk together for a moment.
            if ($bytes -gt 0) {
                $need = $bytes + $unpacked
                try {
                    $root = [System.IO.Path]::GetPathRoot((Resolve-Path -LiteralPath $versions).ProviderPath)
                    $free = (New-Object System.IO.DriveInfo($root)).AvailableFreeSpace
                    if ($free -lt $need) {
                        Stop-Install ("not enough free disk on {0}: {1} are needed (download and unpacked), {2} are free. Nothing was installed." -f $root, (Get-Human $need), (Get-Human $free))
                    }
                } catch [System.InvalidOperationException] { throw } catch { }
            }

            $tmp = Join-Path $versions ".tmp-$PID"
            try {
                if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
                New-Item -ItemType Directory -Path $tmp | Out-Null
                $zip = Join-Path $tmp $file

                $size = if ($bytes -gt 0) { Get-Human $bytes } else { 'size unknown' }
                Say "Downloading Rattle $name ($tag), $size"
                Get-Archive "$dl/$tag/$file" $zip $want $sumsHash 'Nothing was installed.'
                Say 'Checksum ok.'

                Say 'Unpacking'
                Add-Type -AssemblyName System.IO.Compression.FileSystem
                $x = Join-Path $tmp 'x'
                try { [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $x) } catch { Stop-Install "the archive could not be unpacked (is the disk full?$(Get-Room $tmp)). Nothing was installed." }
                Remove-Item -LiteralPath $zip -Force
                $top = $x
                $kids = @(Get-ChildItem -LiteralPath $x -Force)
                if ($kids.Count -eq 1 -and $kids[0].PSIsContainer) { $top = $kids[0].FullName }
                if (-not (Test-Path -LiteralPath (Join-Path $top 'cargo-rattle.exe'))) { Stop-Install 'the archive does not hold cargo-rattle.exe. Nothing was installed.' }
                Move-Item -LiteralPath $top -Destination $dest
            } finally {
                if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
            }
            Say "Installed in $dest"
        }

        Remove-Junction $current
        # Windows PowerShell 5.1 reads [ and ] in a junction's target as a pattern; PowerShell 7 takes them as they are.
        $target = if ($PSVersionTable.PSEdition -eq 'Core') { $dest } else { [WildcardPattern]::Escape($dest) }
        New-Item -ItemType Junction -Path $current -Target $target | Out-Null

        $addedPath = $false
        $onPath = Test-OnPath (Get-UserPath) $current
        if (-not $NoModifyPath -and -not $onPath) {
            $p = Get-UserPath
            if ($p -and -not $p.EndsWith(';')) { $p += ';' }
            Set-UserPath ($p + $current)
            $addedPath = $true
        }
        if (-not $NoModifyPath -and -not (Test-OnPath $env:Path $current)) { $env:Path = "$current;$env:Path" }

        Say ''
        if ($NoModifyPath) {
            Say 'To put Rattle on your PATH, add this folder to it:'
            Say "  $current"
        } elseif ($addedPath) {
            Say "Added $current to your user PATH. New terminals find Rattle."
            Say 'This window finds it already.'
        } else {
            Say 'Your PATH already holds Rattle.'
        }
        Say 'Then try:  cargo-rattle new hello; cd hello; cargo-rattle run'
        if ($old -and $old -ne $tag) {
            Say ''
            Say "Kept $old. To go back:  & ([scriptblock]::Create((irm $site/install.ps1))) -Version $old"
        }
        Say "To remove everything:  & ([scriptblock]::Create((irm $site/install.ps1))) -Uninstall"

        # Last: Rattle is installed and on the PATH by now, whatever becomes of the kit.
        if ($Prove) { Add-ProofKit $dest $tag $rel $dl $versions }
    } catch {
        $m = $_.Exception.Message
        if (-not $m) { $m = "$_" }
        if (-not $m) { $m = 'something went wrong that has no message (' + $_.FullyQualifiedErrorId + ')' }
        # A run that stopped before it installed anything leaves no folders behind.
        try {
            if ($versions -and (Test-Path -LiteralPath $versions) -and -not (Get-ChildItem -LiteralPath $versions -Force)) { Remove-Item -LiteralPath $versions -Force }
            if ($ours -and (Test-Path -LiteralPath $ours) -and @(Get-ChildItem -LiteralPath $rh -Force).Count -eq 1) { Remove-Item -LiteralPath $ours -Force; Remove-Item -LiteralPath $rh -Force }
        } catch { }
        Write-Host "error: $m"
        Set-Failed
    }
}

Install-Rattle @args
