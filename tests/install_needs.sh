#!/bin/bash
# install_needs.sh SCRIPT [SHELL]: the programs that install.sh calls. It installs with only those on PATH (no awk,
# sed, tr, cut, head or df), and where one of them is missing it names it and makes nothing. Needs Linux with bash,
# curl, tar, gzip, sha256sum and coreutils. Nothing leaves this machine: the site and the release are folders read
# through file:// URLs.
S=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); SH=${2:-sh}
fail=0
check() { if eval "$2"; then echo "  ok       $1"; else echo "  FAILED   $1"; fail=1; [ -f "$W/out" ] && sed 's/^/    /' "$W/out"; fi; }

W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
mkdir -p "$W/site" "$W/dl/v0.0.1" "$W/pkg/rattle-x86_64-linux" "$W/home"
printf '#!/bin/sh\necho cargo-rattle fake\n' >"$W/pkg/rattle-x86_64-linux/cargo-rattle"
chmod +x "$W/pkg/rattle-x86_64-linux/cargo-rattle"
FILE=rattle-x86_64-linux.tar.gz
(cd "$W/pkg" && tar czf "$W/dl/v0.0.1/$FILE" rattle-x86_64-linux)
SUM=$(sha256sum "$W/dl/v0.0.1/$FILE" | cut -d' ' -f1)
# With CR LF line ends, which the script has to take off itself.
printf '%s  %s\r\n' "$(printf '%064d' 0)" other.zip "$SUM" "$FILE" >"$W/dl/v0.0.1/SHA256SUMS"
printf '%s\r\n' '{' '  "tag": "v0.0.1",' '  "name": "0.0.1",' "  \"linux_file\": \"$FILE\"," \
    '  "linux_bytes": 1250000000,' "  \"linux_sha256\": \"$SUM\"" '}' >"$W/site/release.json"

# A folder with one stand-in for each program, so that nothing else of this system is found.
tools() { # PROGRAM...
    rm -rf "$W/tools"; mkdir "$W/tools"
    for t in "$@"; do
        p=$(command -v "$t") && printf '#!/bin/sh\nexec "%s" "$@"\n' "$p" >"$W/tools/$t" && chmod +x "$W/tools/$t"
    done
}
# Python is asked only for its version here.
python_stand_in() { printf '#!/bin/sh\nexit 0\n' >"$W/tools/python3"; chmod +x "$W/tools/python3"; }
NEEDED="sh uname grep tar cat chmod ln ls mkdir mv readlink rm rmdir"
ALL="$NEEDED bash gzip sha256sum curl mktemp"
SHELL_PATH=$(command -v "$SH")
RH="$W/home/a \$b \`c \"d \\e"
run() { env -i PATH="$W/tools" HOME="$W/home" SHELL=/bin/sh RATTLE_HOME="$RH" RATTLE_SITE="file://$W/site" \
    RATTLE_DOWNLOAD_BASE="file://$W/dl" "$SHELL_PATH" "$S" "$@" >"$W/out" 2>&1; }

echo "== install.sh with $SH: only the programs that it names"
tools $ALL; python_stand_in
run; code=$?
check "installs (exit $code)" '[ $code = 0 ] && [ -x "$RH/current/cargo-rattle" ]'
check "says the size" 'grep -q "Downloading Rattle 0.0.1 (v0.0.1), 1.3 GB" "$W/out"'
check "a new terminal finds cargo-rattle, whatever the folder is called" \
    '[ "$(env -i HOME="$W/home" PATH="$W/tools" "$W/tools/sh" -c ". \"\$HOME/.profile\" && cargo-rattle")" = "cargo-rattle fake" ]'
run; code=$?
check "a second run finds it installed (exit $code)" '[ $code = 0 ] && grep -q "already installed" "$W/out"'
echo mine >"$RH/.notes"
run --uninstall; code=$?
check "uninstall takes it away and names what it leaves (exit $code)" \
    '[ $code = 0 ] && [ ! -e "$RH/versions" ] && grep -q "did not make it: .notes" "$W/out" && ! grep -q rattle "$W/home/.profile"'
rm -rf "$RH" "$W/home/.profile"

echo "== one program is missing"
for missing in $NEEDED; do
    [ "$missing" = sh ] && continue
    tools $ALL; python_stand_in; rm -f "$W/tools/$missing"
    run; code=$?
    check "without $missing: named, and nothing is made (exit $code)" \
        '[ $code != 0 ] && grep -qw "$missing" "$W/out" && ! grep -q "Downloading\|does not list" "$W/out" && [ ! -e "$RH" ]'
done
tools $ALL; python_stand_in; rm -f "$W/tools/uname" "$W/tools/grep"
run; code=$?
check "two missing programs are named at once (exit $code)" '[ $code != 0 ] && grep -q "uname, grep" "$W/out"'

[ $fail = 0 ] && echo "all ok" || { echo "FAILED"; exit 1; }
