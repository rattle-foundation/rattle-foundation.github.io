#!/bin/bash
# install_python.sh SCRIPT [SHELL]: install.sh where `python3` is older than 3.11, or missing, and a newer Python
# is there under its own name (Ubuntu 22.04, RHEL 9). Needs Linux or Git Bash with bash, curl, tar, gzip,
# sha256sum and python3 (3.11 or newer). Nothing leaves this machine: the site and the release are folders
# read through file:// URLs.
S=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); SH=${2:-sh}
fail=0
ok()  { echo "  ok       $1"; }
bad() { echo "  FAILED   $1"; fail=1; }
check() { if eval "$2"; then ok "$1"; else bad "$1"; fi; }

W=$(mktemp -d); [ -z "$KEEP" ] && trap 'rm -rf "$W"' EXIT; echo "work: $W" >&2
mkdir -p "$W/bin" "$W/tools" "$W/site" "$W/dl/v0.0.1" "$W/pkg/rattle-x86_64-linux" "$W/home"
REAL=$(python3 -c 'import sys; print(sys.executable)')
# Only these tools are on PATH, so that no Python of this system is found by chance.
for t in "$SH" sh bash cat cp mv rm rmdir mkdir ls ln readlink sed tr head cut awk grep df curl tar gzip xz sha256sum mktemp chmod env; do
    p=$(command -v "$t") && printf '#!/bin/sh\nexec "%s" "$@"\n' "$p" >"$W/tools/$t" && /bin/chmod +x "$W/tools/$t"
done
printf '#!/bin/sh\ncase $1 in -s) echo Linux ;; -m) echo x86_64 ;; esac\n' >"$W/tools/uname"; chmod +x "$W/tools/uname"
old()   { printf '#!/bin/sh\n[ "$1" = -V ] && { echo "Python 3.10.12"; exit 0; }\nexit 1\n' >"$W/bin/python3"; chmod +x "$W/bin/python3"; }
newer() { printf '#!/bin/sh\nexec "%s" "$@"\n' "$REAL" >"$W/bin/$1"; chmod +x "$W/bin/$1"; }

printf '#!/usr/bin/env python3\nimport sys\nprint("cargo-rattle fake", *sys.argv[1:])\n' >"$W/pkg/rattle-x86_64-linux/cargo-rattle"
chmod +x "$W/pkg/rattle-x86_64-linux/cargo-rattle"
FILE=rattle-x86_64-linux.tar.gz
(cd "$W/pkg" && tar czf "$W/dl/v0.0.1/$FILE" rattle-x86_64-linux)
SUM=$(sha256sum "$W/dl/v0.0.1/$FILE" | cut -d' ' -f1); SIZE=$(wc -c <"$W/dl/v0.0.1/$FILE" | tr -d ' ')
echo "$SUM  $FILE" >"$W/dl/v0.0.1/SHA256SUMS"
cat >"$W/site/release.json" <<J
{
  "schema": 1,
  "tag": "v0.0.1",
  "name": "0.0.1",
  "repo": "https://github.com/rattle-foundation/rattle",
  "sums_file": "SHA256SUMS",
  "linux_file": "$FILE",
  "linux_bytes": $SIZE,
  "linux_sha256": "$SUM",
  "linux_unpacked_bytes": 4000
}
J
WU=$(cd "$W" && { pwd -W 2>/dev/null || pwd; })
site=file:///${WU#/}/site; dl=file:///${WU#/}/dl
P="$W/bin:$W/tools"
run() { env PATH="$P" HOME="$W/home" SHELL=/bin/sh RATTLE_SITE=$site RATTLE_DOWNLOAD_BASE=$dl "$W/tools/$SH" "$S" "$@"; }
# what a new terminal does: the env file, then `cargo-rattle`
start() { env PATH="$P" HOME="$W/home" "$W/tools/sh" -c '. "$HOME/.rattle/env" && cargo-rattle a "b c"' 2>&1; }

echo "== install.sh with $SH: python3 is 3.10 and there is nothing newer"
old
run --no-modify-path >"$W/o1" 2>&1; code=$?
check "is refused, and says what to install (exit $code)" '[ $code != 0 ] && grep -q "this python3 is 3.10.12" "$W/o1" && grep -q "apt install python3.11" "$W/o1"'
check "and nothing is made" '[ ! -e "$W/home/.rattle" ]'

echo "== python3 is 3.10 and python3.11 is there"
newer python3.11
run --no-modify-path >"$W/o2" 2>&1; code=$?
check "installs (exit $code)" '[ $code = 0 ] && grep -q "cargo-rattle is started with $W/bin/python3.11" "$W/o2"'
check "cargo-rattle runs in a new terminal, with its arguments" '[ "$(start)" = "cargo-rattle fake a b c" ]'
check "the release's file is unchanged" 'cmp -s "$W/pkg/rattle-x86_64-linux/cargo-rattle" "$W/home/.rattle/current/cargo-rattle"'

echo "== python3 has become new enough"
newer python3
run --no-modify-path >"$W/o3" 2>&1; code=$?
check "a second run drops the starter (exit $code)" '[ $code = 0 ] && [ ! -e "$W/home/.rattle/bin" ]'
check "and cargo-rattle still runs" '[ "$(start)" = "cargo-rattle fake a b c" ]'

echo "== no python3 at all, only python3.12"
rm -rf "$W/home/.rattle" "$W/bin/python3" "$W/bin/python3.11"; newer python3.12
run --no-modify-path >"$W/o4" 2>&1; code=$?
check "installs (exit $code)" '[ $code = 0 ]'

echo "== uninstall takes the starter away"
run --uninstall >"$W/o5" 2>&1; code=$?
check "nothing is left (exit $code)" '[ $code = 0 ] && [ ! -e "$W/home/.rattle" ]'

[ $fail = 0 ] && echo "all ok" || { echo "FAILED"; exit 1; }
