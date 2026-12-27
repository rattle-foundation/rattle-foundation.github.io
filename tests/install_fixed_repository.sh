#!/bin/bash
# install_fixed_repository.sh SCRIPT [SHELL]: install.sh reads SHA256SUMS and the archive from this project's repository,
# whatever release.json says, and curl may follow nothing but https. curl is a stand-in that writes down what it is
# asked for, so nothing leaves this machine. Needs bash, sed, grep, awk and coreutils.
S=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); SH=${2:-sh}
fail=0
check() { if eval "$2"; then echo "  ok       $1"; else echo "  FAILED   $1"; fail=1; fi; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
mkdir -p "$W/bin" "$W/home"
SUM=$(printf '%064d' 0)
cat >"$W/release.json" <<J
{
  "tag": "v0.0.1",
  "name": "0.0.1",
  "repo": "https://github.com/someone/else",
  "sums_file": "SHA256SUMS",
  "linux_file": "rattle-x86_64-linux.tar.gz",
  "linux_bytes": 100,
  "linux_sha256": "$SUM"
}
J
# The stand-in serves release.json and the SHA256SUMS; the download of the archive fails, which ends the run.
cat >"$W/bin/curl" <<C
#!/bin/sh
echo "\$*" >>"$W/asked"
for a; do url=\$a; case \$a in https://*) u=\$a ;; esac; done
case \$u in
    */release.json) cat "$W/release.json" ;;
    */SHA256SUMS) echo "$SUM  rattle-x86_64-linux.tar.gz" ;;
    *) exit 22 ;;
esac
C
printf '#!/bin/sh\ncase $1 in -s) echo Linux ;; -m) echo x86_64 ;; esac\n' >"$W/bin/uname"
printf '#!/bin/sh\nexit 0\n' >"$W/bin/python3"
chmod +x "$W/bin/curl" "$W/bin/uname" "$W/bin/python3"
env -u RATTLE_DOWNLOAD_BASE -u RATTLE_HOME PATH="$W/bin:$PATH" HOME="$W/home" RATTLE_SITE=https://site.invalid \
    "$SH" "$S" --no-modify-path >"$W/out" 2>&1
ours=https://github.com/rattle-foundation/rattle/releases/download/v0.0.1
check "the checksums come from this project" 'grep -q " $ours/SHA256SUMS\$" "$W/asked"'
check "and so does the archive" 'grep -q " $ours/rattle-x86_64-linux.tar.gz\$" "$W/asked"'
check "nothing is asked of the repository that release.json names" '! grep -q someone "$W/asked"'
check "curl was asked three times, each time for https only, also after a redirect" \
    '[ "$(wc -l <"$W/asked")" -eq 3 ] && [ "$(grep -c -- "^--proto =https --proto-redir =https " "$W/asked")" -eq 3 ]'
[ $fail = 0 ] && echo "all ok" || { sed 's/^/    /' "$W/out" "$W/asked"; echo "FAILED"; exit 1; }
