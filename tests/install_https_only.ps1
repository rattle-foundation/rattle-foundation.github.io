# install_https_only.ps1 SCRIPT [SHELL]: from an https:// address, install.ps1 follows redirects to https only, also where
# it downloads without curl.exe. A server on this machine serves the site and the release; one of its answers at a
# time points at http. Needs Windows, Python 3.11 or newer and openssl (that of Git for Windows will do), or with
# -Cert and -Key a certificate for 127.0.0.1 as PEM files. Nothing leaves this machine. The run trusts the server's own certificate for itself only.
param([Parameter(Mandatory = $true)][string]$Script, [string]$Shell = 'powershell', [string]$Cert = '', [string]$Key = '')
$ErrorActionPreference = 'Stop'
$Script = (Resolve-Path -LiteralPath $Script).ProviderPath
$w = Join-Path ([IO.Path]::GetTempPath()) "rattle-https-test-$PID"
New-Item -ItemType Directory -Force -Path "$w\root\dl\v0.0.1", "$w\x\top" | Out-Null
$server = $null
$failed = 0
try {
    $python = (Get-Command python.exe).Source
    $ascii = [Text.Encoding]::ASCII
    [IO.File]::WriteAllText("$w\x\top\junk", 'hello', $ascii)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = "$w\root\dl\v0.0.1\rattle-x86_64-windows.zip"
    [IO.Compression.ZipFile]::CreateFromDirectory("$w\x", $zip)
    $sum = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
    [IO.File]::WriteAllText("$w\root\dl\v0.0.1\SHA256SUMS", "$sum  rattle-x86_64-windows.zip`n", $ascii)
    $json = @{ tag = 'v0.0.1'; name = '0.0.1'; windows_file = 'rattle-x86_64-windows.zip'; windows_sha256 = $sum; windows_bytes = 100 } | ConvertTo-Json
    [IO.File]::WriteAllText("$w\root\release.json", $json, $ascii)
    if ($Cert) {
        Copy-Item -LiteralPath $Cert -Destination "$w\cert.pem"
        Copy-Item -LiteralPath $Key -Destination "$w\key.pem"
    } else {
        $openssl = (Get-Command openssl.exe -ErrorAction SilentlyContinue).Source
        if (-not $openssl) { $openssl = Join-Path $env:ProgramFiles 'Git\usr\bin\openssl.exe' }
        if (-not (Test-Path -LiteralPath $openssl)) { throw 'no openssl.exe: put it on PATH, or give -Cert and -Key' }
        $keep = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        & $openssl req -x509 -newkey rsa:2048 -nodes -keyout "$w\key.pem" -out "$w\cert.pem" -days 1 -subj /CN=127.0.0.1 -addext subjectAltName=IP:127.0.0.1 2>&1 | Out-Null
        $ErrorActionPreference = $keep
    }
    [IO.File]::WriteAllText("$w\server.py", @'
import http.server, os, ssl, sys, threading
W = sys.argv[1]
class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        secure = self.server.server_port == 8443
        with open(W + "/log", "a") as log:
            log.write("%s %s\n" % ("https" if secure else "http", self.path))
        name = self.path.rsplit("/", 1)[-1]
        if secure and not self.path.startswith("/real/"):
            with open(W + "/down") as f:
                down = f.read().strip()
            to = "http://127.0.0.1:8080/real" + self.path if name == down else "/real" + self.path
            self.send_response(302); self.send_header("Location", to); self.send_header("Content-Length", "0")
            self.end_headers(); return
        try:
            with open(W + "/root" + self.path.removeprefix("/real"), "rb") as f:
                data = f.read()
        except OSError:
            self.send_error(404); return
        self.send_response(200); self.send_header("Content-Length", str(len(data))); self.end_headers()
        self.wfile.write(data)
    def log_message(self, *args): pass
secure = http.server.ThreadingHTTPServer(("127.0.0.1", 8443), Handler)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); context.load_cert_chain(W + "/cert.pem", W + "/key.pem")
secure.socket = context.wrap_socket(secure.socket, server_side=True)
threading.Thread(target=secure.serve_forever, daemon=True).start()
http.server.ThreadingHTTPServer(("127.0.0.1", 8080), Handler).serve_forever()
'@, $ascii)
    [IO.File]::WriteAllText("$w\down", 'none', $ascii)
    $server = Start-Process -FilePath $python -ArgumentList "`"$w\server.py`"", "`"$w`"" -PassThru -NoNewWindow
    for ($i = 0; $i -lt 50; $i++) {
        try { (New-Object Net.Sockets.TcpClient('127.0.0.1', 8080)).Close(); break } catch { Start-Sleep -Milliseconds 200 }
    }
    # In the child: trust that certificate, and have no curl.exe, so that the script downloads by itself.
    $before = @'
Add-Type -TypeDefinition 'public static class TrustAll { public static System.Net.Security.RemoteCertificateValidationCallback Callback = delegate { return true; }; }'
[Net.ServicePointManager]::ServerCertificateValidationCallback = [TrustAll]::Callback
function Get-Command { if ($args[0] -eq 'curl.exe') { return }; Microsoft.PowerShell.Core\Get-Command @args }
'@
    $q = $Script.Replace("'", "''")
    [IO.File]::WriteAllText("$w\run.ps1", "$before`n& '$q' -NoModifyPath`nexit `$LASTEXITCODE`n", $ascii)
    $env:RATTLE_SITE = 'https://127.0.0.1:8443'
    $env:RATTLE_DOWNLOAD_BASE = 'https://127.0.0.1:8443/dl'
    foreach ($down in 'none', 'release.json', 'SHA256SUMS', 'rattle-x86_64-windows.zip') {
        [IO.File]::WriteAllText("$w\down", $down, $ascii)
        Remove-Item -LiteralPath "$w\log", "$w\home" -Recurse -Force -ErrorAction SilentlyContinue
        $env:RATTLE_HOME = "$w\home"
        $keep = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        $out = & (Microsoft.PowerShell.Core\Get-Command $Shell).Source -NoProfile -ExecutionPolicy Bypass -File "$w\run.ps1" 2>&1 | Out-String
        $ErrorActionPreference = $keep
        $log = if (Test-Path -LiteralPath "$w\log") { Get-Content -LiteralPath "$w\log" -Raw } else { '' }
        $unpacked = $out.Contains('does not hold cargo-rattle.exe')
        if ($down -eq 'none') {
            $what = 'redirects that stay on https are followed, to the unpacking of the archive'
            $good = $unpacked
        } else {
            $what = "a redirect of $down to http is not followed"
            $good = $log.Contains("/$down") -and $log -notmatch '(?m)^http ' -and -not $unpacked
        }
        if ($good) { Write-Host "  ok       $what" } else { Write-Host "  FAILED   $what"; Write-Host $out; Write-Host $log; $failed = 1 }
    }
} finally {
    if ($server) { Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue; $server.WaitForExit() }
    Remove-Item -LiteralPath $w -Recurse -Force -ErrorAction SilentlyContinue
}
if ($failed) { Write-Host 'FAILED'; exit 1 }
Write-Host 'all ok'
