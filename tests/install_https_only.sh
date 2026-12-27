#!/bin/bash
# install_https_only.sh SCRIPT [SHELL]: from an https:// address, install.sh follows redirects to https only, with curl
# and with GNU Wget (1.x or Wget2, whichever `wget` is). A server on this machine serves the site and the release; one of its answers at a time points at
# http. Needs Linux on x86-64 with AVX2, bash, openssl, python3 (3.11 or newer), curl, GNU Wget, tar and coreutils.
# Nothing leaves this machine.
S=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); SH=${2:-sh}
fail=0
check() { if eval "$2"; then echo "  ok       $1"; else echo "  FAILED   $1"; fail=1; sed 's/^/    /' "$W/out" "$W/log"; fi; }
W=$(mktemp -d); trap 'kill $server 2>/dev/null; rm -rf "$W"' EXIT
mkdir -p "$W/root/dl/v0.0.1" "$W/x/top" "$W/bin"
echo hello >"$W/x/top/junk"
(cd "$W/x" && tar -czf "$W/root/dl/v0.0.1/rattle-x86_64-linux.tar.gz" top)
sum=$(sha256sum "$W/root/dl/v0.0.1/rattle-x86_64-linux.tar.gz" | cut -d' ' -f1)
echo "$sum  rattle-x86_64-linux.tar.gz" >"$W/root/dl/v0.0.1/SHA256SUMS"
cat >"$W/root/release.json" <<J
{
  "tag": "v0.0.1",
  "name": "0.0.1",
  "linux_file": "rattle-x86_64-linux.tar.gz",
  "linux_bytes": 100,
  "linux_sha256": "$sum"
}
J
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$W/key.pem" -out "$W/cert.pem" -days 1 -subj /CN=127.0.0.1 \
    -addext subjectAltName=IP:127.0.0.1 2>/dev/null
# Each file is behind one redirect that stays on https (as GitHub's downloads are); the file named in $W/down is
# behind one that goes to http instead.
cat >"$W/server.py" <<'P'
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
P
python3 "$W/server.py" "$W" & server=$!
for _ in 1 2 3 4 5 6 7 8 9 10; do (exec 3<>/dev/tcp/127.0.0.1/8080) 2>/dev/null && break; sleep 0.3; done
# For the run with wget, a PATH with every program of this one except curl.
IFS=:; for d in $PATH; do for f in "$d"/*; do [ -x "$f" ] && [ ! -e "$W/bin/${f##*/}" ] && ln -s "$f" "$W/bin/${f##*/}"; done; done; unset IFS
rm -f "$W/bin/curl"
echo "ca_certificate = $W/cert.pem" >"$W/wgetrc"   # read from WGETRC by Wget 1, from WGET2RC by Wget2
run() { # PATH DOWN
    echo "$2" >"$W/down"; : >"$W/log"; rm -rf "$W/home"; mkdir "$W/home"
    env -u RATTLE_HOME -u https_proxy -u HTTPS_PROXY -u http_proxy PATH="$1" HOME="$W/home" CURL_CA_BUNDLE="$W/cert.pem" \
        WGETRC="$W/wgetrc" WGET2RC="$W/wgetrc" RATTLE_SITE=https://127.0.0.1:8443 RATTLE_DOWNLOAD_BASE=https://127.0.0.1:8443/dl \
        "$SH" "$S" --no-modify-path >"$W/out" 2>&1
}
for with in curl wget; do
    path=$PATH; [ $with = wget ] && path=$W/bin
    run "$path" none
    check "$with: redirects that stay on https are followed, to the unpacking of the archive" \
        'grep -q "does not hold cargo-rattle" "$W/out"'
    for down in release.json SHA256SUMS rattle-x86_64-linux.tar.gz; do
        run "$path" "$down"
        check "$with: a redirect of $down to http is not followed" \
            'grep -q "/$down\$" "$W/log" && ! grep -q "^http " "$W/log" && ! grep -q "does not hold cargo-rattle" "$W/out"'
    done
done
[ $fail = 0 ] && echo "all ok" || { echo "FAILED"; exit 1; }
