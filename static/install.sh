#!/bin/sh
# Installs Rattle for the current user. No root, no sudo, no telemetry.
#
#   curl -fsSL https://rattlefoundation.org/install.sh | sh
#   curl -fsSL https://rattlefoundation.org/install.sh | sh -s -- --help
#
# What it does: it reads which release is current from SITE/release.json, downloads that
# archive from the project's GitHub release, compares its sha256 with release.json and with
# the release's SHA256SUMS, and only then unpacks it into ~/.rattle/versions/TAG (through a
# temporary folder and a rename). ~/.rattle/current points at the active version.
#
# Variables for tests and mirrors: RATTLE_HOME (default ~/.rattle), RATTLE_SITE (the site
# that holds release.json), RATTLE_DOWNLOAD_BASE (the folder that holds one folder per tag).
#
# The whole script is one function that is called in the last line, so a download that is cut
# short runs nothing.

SITE_DEFAULT="https://rattlefoundation.org"
REPO_DEFAULT="https://github.com/rattle-foundation/rattle"
MARKER="# added by the Rattle installer"
OURS=".rattle-installer"

say() { printf '%s\n' "$*"; }
err() { printf 'error: %s\n' "$*" >&2; }
die() { err "$*"; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

# The command that installs a package here, for a message. The names are apt's, dnf's and pacman's.
install_cmd() { # APT [DNF [PACMAN]]
    s="sudo "
    [ "$(id -u 2>/dev/null)" != 0 ] || s=""
    if have apt-get; then printf '%sapt-get install %s' "$s" "$1"
    elif have dnf; then printf '%sdnf install %s' "$s" "${2:-$1}"
    elif have pacman; then printf '%spacman -S %s' "$s" "${3:-$1}"
    elif have zypper; then printf '%szypper install %s' "$s" "${2:-$1}"
    elif have apk; then printf 'apk add %s%s' "$1" "${s:+ (as root)}"
    else printf 'install %s with your package manager (on Ubuntu: apt install %s)' "$1" "$1"; fi
}

# The same for a Python that is new enough. OLD is set where there is a python3 and it is too old.
python_cmd() { # [OLD]
    # Ubuntu 22.04's python3 is 3.10: ask for the newer one at once.
    ! grep -qs '^VERSION_ID="22.04"' /etc/os-release || set -- old
    dnf_name=python3.12
    ! grep -qs '^ID=fedora' /etc/os-release || dnf_name=python3
    if have zypper; then install_cmd "" "${1:+python313}${1:-python3}"
    elif [ -n "${1:-}" ]; then install_cmd python3.11 "$dnf_name" python
    else install_cmd python3 "$dnf_name" python; fi
}

# curl says 60 or 77 and GNU Wget 5 where it cannot check the server's certificate.
check_certificates() { # STATUS of the download
    case $FETCHER:$1 in
        curl:60|curl:77|wget:5)
            die "the certificate of $SITE could not be checked, often because no CA certificates are installed: $(install_cmd ca-certificates), then run this again. Nothing was installed." ;;
    esac
}

# A carriage return, which release.json and SHA256SUMS may carry at the end of a line.
CR=$(printf '\r')

# need WHAT-DID-NOT-HAPPEN PROGRAM...: the programs that the shell can't replace are asked for here, before anything
# is downloaded or removed, so that a missing one is named.
need() {
    n_done=$1 n_missing=""
    shift
    for n_prog in "$@"; do
        have "$n_prog" || n_missing="$n_missing${n_missing:+, }$n_prog"
    done
    [ -z "$n_missing" ] || die "not found on this system: $n_missing. Install what is missing and run this again. $n_done"
}

usage() {
    cat <<'EOF'
Installs Rattle for your user, with no root. It keeps every version it installed.

  curl -fsSL https://rattlefoundation.org/install.sh | sh -s -- [OPTIONS]

Options:
  --version TAG      Install this release (for example v0.1.0). A version
                     that is already installed is switched to, without a download.
  --no-modify-path   Leave your shell's startup files alone and print the line to add.
  --uninstall        Remove what this installer put in ~/.rattle, and its lines in
                     your startup files.
  -h, --help         This text.

Without options it installs the current release. Run it again later to update: the old
version stays, and the last line says how to go back.

Needs Linux on x86-64 with AVX2, or macOS 15 or newer on Apple silicon (once a release has a Mac
download), Python 3.11 or newer, curl or GNU Wget, sha256sum (or shasum or openssl), tar, xz (or a
Python with lzma; not for the Mac), grep, uname, cat, chmod, ln, ls, mkdir, mv, readlink, rm and rmdir.
Files go to ~/.rattle (set RATTLE_HOME to use another folder).
EOF
}

# Which program downloads. curl checks certificates by default. wget only if it is GNU Wget, which does too:
# some builds of BusyBox's wget do not, nothing tells them apart, and then the checksum that comes over
# the same connection would prove nothing. Nothing is downloaded before this has answered.
pick_fetcher() {
    if have curl; then FETCHER=curl; return 0; fi
    if have wget; then
        case $(wget --version 2>&1) in
            "GNU Wget2"*) FETCHER=wget WGET2=1; return 0 ;;
            "GNU Wget"*) FETCHER=wget WGET2=""; return 0 ;;
        esac
        die "this system has no curl, and its wget may not check certificates, so nothing was downloaded: $(install_cmd curl), then run this again."
    fi
    die "this needs curl or GNU Wget, and neither is installed, so nothing was downloaded: $(install_cmd curl), then run this again."
}

# For an https:// address, curl and wget may use nothing else, also after a redirect. Only RATTLE_SITE and
# RATTLE_DOWNLOAD_BASE, which you set yourself, can name anything else.
only_https() { # URL
    case $1 in https://*) printf '%s' '--proto =https --proto-redir =https' ;; esac
}

# With GNU Wget 1, the redirects of an https:// address are followed here, one at a time. GNU Wget2 (Fedora) has
# an option that keeps it on https, and it prints the headers in another form.
wget_to() { # URL DESTINATION, - for standard output
    case $1 in https://*) ;; *) wget -q --tries=3 -O "$2" "$1"; return ;; esac
    if [ -n "$WGET2" ]; then wget -q --tries=3 --https-enforce=hard -O "$2" "$1"; return; fi
    w_url=$1 w_hops=0
    while :; do
        # -S writes the answer's head to standard error, which is caught; the file goes where it should.
        w_status=0
        { w_head=$(LC_ALL=C wget -nv --tries=3 -S --max-redirect=0 -O "$2" "$w_url" 2>&1 >&3) || w_status=$?; } 3>&1
        [ "$w_status" -ne 0 ] || return 0
        w_next=""
        while IFS= read -r w_line; do
            case $w_line in
                "  "[Ll][Oo][Cc][Aa][Tt][Ii][Oo][Nn]:*)
                    w_next=${w_line#*:}
                    w_next=${w_next#"${w_next%%[! ]*}"}
                    w_next=${w_next%"$CR"}
                    break ;;
            esac
        done <<EOF
$w_head
EOF
        case $w_next in
            https://*) w_url=$w_next ;;
            //*) w_url=https:$w_next ;;
            /*) w_host=${w_url#https://}; w_url=https://${w_host%%[/?#]*}$w_next ;;
            *) return "$w_status" ;;
        esac
        w_hops=$((w_hops + 1))
        [ "$w_hops" -le 5 ] || return 1
    done
}

fetch_text() { # URL
    # shellcheck disable=SC2046 # the words of only_https are two options with their values
    if [ "$FETCHER" = curl ]; then curl $(only_https "$1") -fsSL --retry 2 "$1" 2>/dev/null
    else wget_to "$1" - 2>/dev/null; fi
}

fetch_file() { # URL DESTINATION
    if [ "$FETCHER" = curl ]; then
        # shellcheck disable=SC2046
        if [ -t 2 ]; then curl $(only_https "$1") -fL --retry 3 -# -o "$2" "$1"
        else curl $(only_https "$1") -fsSL --retry 3 -o "$2" "$1"; fi
    else
        wget_to "$1" "$2"
    fi
}

sha256_of() { # FILE, read from standard input, so that no file name is printed (a backslash in one changes the line)
    if have sha256sum; then h_out=$(sha256sum <"$1") || return 1; printf '%s\n' "${h_out%% *}"
    elif have shasum; then h_out=$(shasum -a 256 <"$1") || return 1; printf '%s\n' "${h_out%% *}"
    elif have openssl; then h_out=$(openssl dgst -sha256 <"$1") || return 1; printf '%s\n' "${h_out##*= }"
    else return 1; fi
}

json_get() { # KEY, reads $RELEASE_JSON (one "key": value per line)
    while IFS= read -r j_line; do
        j_line=${j_line%"$CR"}
        j_line=${j_line#"${j_line%%[![:space:]]*}"}
        case $j_line in "\"$1\":"*) ;; *) continue ;; esac
        j_val=${j_line#"\"$1\":"}
        j_val=${j_val#"${j_val%%[![:space:]]*}"}
        j_val=${j_val%"${j_val##*[![:space:]]}"}
        j_val=${j_val%,}
        j_val=${j_val#\"}
        j_val=${j_val%\"}
        case $j_val in *[\",]*) continue ;; esac
        printf '%s\n' "$j_val"
        break
    done <<EOF
$RELEASE_JSON
EOF
}

sums_get() { # FILE, reads $SUMS (the text of SHA256SUMS)
    while read -r u_sum u_name u_rest; do
        u_name=${u_name%"$CR"}
        if [ "${u_name#\*}" = "$1" ]; then printf '%s\n' "$u_sum"; break; fi
    done <<EOF
$SUMS
EOF
}

human() { # BYTES -> "643 MB"
    if [ "$1" -ge 1000000000 ]; then
        m_tenths=$((($1 + 50000000) / 100000000))
        printf '%d.%d GB' $((m_tenths / 10)) $((m_tenths % 10))
    else
        printf '%d MB' $((($1 + 999999) / 1000000))
    fi
}

# matches REGEX VALUE: the whole value, on one line, fits the extended regex. Everything that comes from
# the network or the environment passes this before it is used, and none of it is ever run as code.
matches() {
    case $2 in *'
'*|"") return 1 ;; esac
    printf '%s\n' "$2" | grep -Eq "^($1)\$"
}

# The Python that runs cargo-rattle: python3 if it is new enough, or else a newer one that is installed under its
# own name, as python3.11 on Ubuntu 22.04. Sets PY to its path and PY_NAME to the name that was found.
find_python() {
    for p in python3 python3.15 python3.14 python3.13 python3.12 python3.11; do
        path=$(command -v "$p" 2>/dev/null) || continue
        case $path in /*) ;; *) continue ;; esac
        if "$path" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; then
            PY=$path PY_NAME=$p
            return 0
        fi
    done
    return 1
}

shell_quoted() { # TEXT, for the inside of double quotes
    q_rest=$1 q_out=""
    while [ -n "$q_rest" ]; do
        q_char=${q_rest%"${q_rest#?}"}
        q_rest=${q_rest#?}
        case $q_char in [\\\"\$\`]) q_out=$q_out\\$q_char ;; *) q_out=$q_out$q_char ;; esac
    done
    printf '%s' "$q_out"
}

# cargo-rattle starts with `#!/usr/bin/env python3`. Where that is too old, $RH/bin/cargo-rattle starts the same
# file with the newer Python and stands before it on PATH. The release's files stay as they are.
remove_wrapper() {
    if [ -f "$RH/bin/cargo-rattle" ] && grep -F -q "$MARKER" "$RH/bin/cargo-rattle"; then
        rm -f "$RH/bin/cargo-rattle"
        rmdir "$RH/bin" 2>/dev/null
    fi
    return 0
}

write_wrapper() {
    if [ "$PY_NAME" = python3 ]; then remove_wrapper; return 0; fi
    w=$RH/bin/cargo-rattle
    if [ -e "$w" ] && ! grep -F -q "$MARKER" "$w"; then
        die "$w exists and this installer did not make it. Move it away and run this again."
    fi
    mkdir -p "$RH/bin" || die "cannot create $RH/bin"
    {
        printf '#!/bin/sh\n%s\n' "$MARKER"
        printf 'exec "%s" "%s/current/cargo-rattle" "$@"\n' "$(shell_quoted "$PY")" "$(shell_quoted "$RH")"
    } >"$w" && chmod 755 "$w" || die "cannot write $w"
}

cleanup() {
    # Only the folder that this very run made, by its whole name. main empties both variables first, so neither can
    # come from the environment. (Until 23 December 2026 this was TMP, which many people have set to a folder of theirs.)
    if [ -n "${BASE:-}" ] && [ "${STAGE:-}" = "$BASE/.tmp-$$" ]; then rm -rf "$STAGE"; fi
    # A run that stopped before it installed anything leaves no folders behind.
    if [ -n "${BASE:-}" ]; then rmdir "$BASE" 2>/dev/null; fi
    # shellcheck disable=SC2012 # only the names are counted
    if [ -n "${RH:-}" ] && [ -f "$RH/$OURS" ] && [ "$(ls -A "$RH" 2>/dev/null)" = "$OURS" ]; then
        rm -f "$RH/$OURS"
        rmdir "$RH" 2>/dev/null
    fi
    return 0
}

# shellcheck disable=SC2016 # the $HOME is meant to reach the startup file as it is
env_line() { # prints the line that goes into the startup files
    if [ "$RH" = "$HOME/.rattle" ]; then
        printf '. "$HOME/.rattle/env"  %s\n' "$MARKER"
    else
        printf '. "%s/env"  %s\n' "$(shell_quoted "$RH")" "$MARKER"
    fi
}

profile_files() { # the startup files to change, one per line
    printf '%s\n' "$HOME/.profile"
    [ -f "$HOME/.bashrc" ] && printf '%s\n' "$HOME/.bashrc"
    [ -f "$HOME/.bash_profile" ] && printf '%s\n' "$HOME/.bash_profile"
    if [ -f "$HOME/.zshenv" ] || case ${SHELL:-} in */zsh) true ;; *) false ;; esac; then
        printf '%s\n' "$HOME/.zshenv"
    fi
    return 0
}

# shellcheck disable=SC2016 # the $PATH is meant to reach the env file as it is
write_env_file() {
    esc=$(shell_quoted "$RH")
    {
        printf '# The folder of the active Rattle, put on PATH once.\n'
        printf 'case ":${PATH}:" in\n'
        printf '    *":%s/current:"*) ;;\n' "$esc"
        printf '    *) export PATH="%s/current:$PATH" ;;\n' "$esc"
        printf 'esac\n'
        if [ -f "$RH/bin/cargo-rattle" ]; then
            printf 'case ":${PATH}:" in\n'
            printf '    *":%s/bin:"*) ;;\n' "$esc"
            printf '    *) export PATH="%s/bin:$PATH" ;;\n' "$esc"
            printf 'esac\n'
        fi
    } >"$RH/env"
}

add_to_profiles() {
    line=$(env_line)
    changed="" UNWRITTEN=""
    list=$(profile_files)
    oldifs=$IFS
    IFS='
'
    for f in $list; do
        if [ -f "$f" ] && grep -F -q "$MARKER" "$f"; then continue; fi
        if printf '\n%s\n' "$line" >>"$f" 2>/dev/null; then
            changed="$changed
  $f"
        else
            err "could not write to $f"
            UNWRITTEN=1
        fi
    done
    IFS=$oldifs
    CHANGED_FILES=$changed
}

remove_from_profiles() {
    profile_files | while IFS= read -r f; do
        [ -f "$f" ] || continue
        grep -F -q "$MARKER" "$f" || continue
        t=$(mktemp "${TMPDIR:-/tmp}/rattle-profile.XXXXXX") || continue
        grep -F -v "$MARKER" "$f" >"$t"
        cat "$t" >"$f"
        rm -f "$t"
        say "  removed its line from $f"
    done
}

do_uninstall() {
    case $RH in ""|/) die "refusing to remove from '$RH'" ;; esac
    if [ ! -f "$RH/$OURS" ]; then
        if [ -e "$RH" ]; then
            say "$RH has no $OURS file, so it was not made by this installer, and nothing was removed."
            say "If Rattle is in there and you want it gone, delete by hand: $RH/versions, $RH/current and $RH/env,"
            say "and the lines that end in '$MARKER' in your startup files."
        else
            say "Nothing to remove: $RH does not exist."
        fi
        return 0
    fi
    # Only what is ours: a version folder holds cargo-rattle, and a leftover of a run that was cut short is .tmp-*.
    if [ -d "$RH/versions" ]; then
        for d in "$RH/versions"/* "$RH/versions"/.tmp-*; do
            [ -d "$d" ] || continue
            case $d in */.tmp-*) rm -rf "$d" ;; *) if [ -e "$d/cargo-rattle" ]; then rm -rf "$d"; fi ;; esac
        done
        rmdir "$RH/versions" 2>/dev/null
    fi
    [ -L "$RH/current" ] && rm -f "$RH/current"
    remove_wrapper
    rm -f "$RH/env" "$RH/$OURS"
    rmdir "$RH" 2>/dev/null
    say "Removed the Rattle versions in $RH."
    remove_from_profiles
    if [ -d "$RH" ]; then
        # shellcheck disable=SC2012 # only shown to the reader
        left=""
        for d in "$RH"/* "$RH"/.[!.]* "$RH"/..?*; do
            if [ -e "$d" ] || [ -L "$d" ]; then left="$left${d##*/} "; fi
        done
        say "Left in $RH, because this installer did not make it: $left"
    fi
    say "Open a new terminal so that PATH forgets it."
}

# Sets SYS to linux or macos, or ends the run.
check_system() {
    os=$(uname -s 2>/dev/null)
    arch=$(uname -m 2>/dev/null)
    case $os in
        Linux) SYS=linux ;;
        Darwin) SYS=macos ;;
        MINGW*|MSYS*|CYGWIN*)
            say "This is a Windows shell. Open PowerShell and run:"
            say "  irm $SITE/install.ps1 | iex"
            exit 1 ;;
        *)
            say "Rattle runs on Linux (x86-64), Windows (x86-64) and macOS (Apple silicon). This system is $os $arch, so nothing was installed."
            exit 1 ;;
    esac
    if [ "$SYS" = macos ]; then
        # In a shell under Rosetta `uname -m` says x86_64 on a Mac with Apple silicon, which runs the arm64 compiler all the same.
        if [ "$arch" != arm64 ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" != 1 ]; then
            say "Rattle for the Mac needs Apple silicon. This Mac has an Intel processor, so nothing was installed."
            exit 1
        fi
        mac=$(sw_vers -productVersion 2>/dev/null)
        case ${mac%%.*} in
            ""|*[!0-9]*) die "could not read the version of macOS (sw_vers). Nothing was installed." ;;
        esac
        [ "${mac%%.*}" -ge 15 ] || die "Rattle for the Mac needs macOS 15 or newer, and this is $mac. Nothing was installed."
        return 0
    fi
    case $arch in
        x86_64|amd64) ;;
        *)
            say "Rattle for Linux needs an x86-64 processor. This one is $arch, so nothing was installed."
            say "What works there today: the proof checker AnTT, built from source."
            exit 1 ;;
    esac
    if [ -r /proc/cpuinfo ] && ! grep -qw avx2 /proc/cpuinfo; then
        say "This processor has no AVX2, which Rattle needs, so nothing was installed."
        exit 1
    fi
}

# What is said while no release has a download for the Mac.
no_mac_yet() {
    say "Rattle has no download for the Mac yet, so nothing was installed."
    say "What works there today: the proof checker AnTT, on Apple silicon: $SITE/install/"
    say "The Mac port is issue 787: $REPO_DEFAULT/issues/787"
    exit 1
}

main() {
    set -u
    STAGE="" BASE="" PY="" PY_NAME="" RELEASE_JSON="" SUMS="" CHANGED_FILES="" SYS=""
    SITE=${RATTLE_SITE:-$SITE_DEFAULT}
    version="" uninstall=0 modify_path=1
    while [ $# -gt 0 ]; do
        case $1 in
            --version) [ $# -ge 2 ] || die "--version needs a name, for example --version v0.1.0"
                       version=$2; shift 2 ;;
            --version=*) version=${1#--version=}; shift ;;
            --uninstall) uninstall=1; shift ;;
            --no-modify-path) modify_path=0; shift ;;
            -h|--help) usage; return 0 ;;
            *) die "unknown option $1 (try --help)" ;;
        esac
    done

    [ -n "${HOME:-}" ] || [ -n "${RATTLE_HOME:-}" ] || die "HOME is not set"
    RH=${RATTLE_HOME:-$HOME/.rattle}
    case $RH in /*) ;; *) die "RATTLE_HOME must be an absolute path" ;; esac
    case $RH in *'
'*) die "RATTLE_HOME must not hold a line break" ;; esac

    if [ "$uninstall" = 1 ]; then
        say "Removing the Rattle versions in $RH and the lines this installer added to your startup files."
        need "Nothing was removed." cat grep ls mktemp rm rmdir
        do_uninstall; return 0
    fi
    if [ "$modify_path" = 1 ]; then
        say "Installing Rattle: downloading from github.com/rattle-foundation/rattle, unpacking into $RH, and adding one line to your shell's startup files. No root."
    else
        say "Installing Rattle: downloading from github.com/rattle-foundation/rattle and unpacking into $RH. Your startup files stay as they are. No root."
    fi

    need "Nothing was installed." uname grep cat chmod ln ls mkdir mv readlink rm rmdir
    check_system

    case $version in
        "") ;;
        *[!A-Za-z0-9._-]*|.*|-*) die "'$version' is not a release name" ;;
        v*) ;;
        *) version=v$version ;;
    esac

    pick_fetcher
    have tar || die "this needs tar, and it is not installed: $(install_cmd tar), then run this again. Nothing was installed."
    sha256_of /dev/null >/dev/null 2>&1 || die "this needs sha256sum, shasum or openssl, and none is installed"
    if ! find_python; then
        if [ "$SYS" = macos ]; then
            die "Rattle needs Python 3.11 or newer: install it from python.org or with Homebrew, then run this again. Nothing was installed."
        elif have python3; then
            py_old=$(python3 -V 2>&1)
            die "Rattle needs Python 3.11 or newer, and this python3 is ${py_old#Python }, and no python3.11 or newer was found beside it: $(python_cmd old), then run this again. Nothing was installed."
        else
            die "Rattle needs Python 3.11 or newer, and python3 is not installed: $(python_cmd), then run this again. Nothing was installed."
        fi
    fi

    # Which release.
    if [ -n "$version" ]; then
        RELEASE_JSON=$(fetch_text "$SITE/releases/$version.json") || RELEASE_JSON=""
        [ -n "$RELEASE_JSON" ] || RELEASE_JSON=$(fetch_text "$SITE/release.json") || { check_certificates $?; RELEASE_JSON=""; }
        [ "$(json_get tag)" = "$version" ] || RELEASE_JSON=""
    else
        RELEASE_JSON=$(fetch_text "$SITE/release.json") || { check_certificates $?; RELEASE_JSON=""; }
        [ -n "$RELEASE_JSON" ] || die "could not read $SITE/release.json. Are you online?"
    fi
    if [ -n "$RELEASE_JSON" ]; then
        tag=$(json_get tag); name=$(json_get name)
        file=$(json_get ${SYS}_file); want=$(json_get ${SYS}_sha256)
        bytes=$(json_get ${SYS}_bytes); unpacked=$(json_get ${SYS}_unpacked_bytes)
        if [ "$SYS" = macos ] && [ -n "$tag" ] && [ -z "$file" ]; then no_mac_yet; fi
        sums_name=$(json_get sums_file)
        [ -n "$tag" ] && [ -n "$file" ] && [ -n "$want" ] && [ -n "$bytes" ] || die "release.json on the site is not complete"
        matches 'v?[A-Za-z0-9][A-Za-z0-9._-]{0,63}' "$tag" || die "release.json: the tag is not a release name"
        matches '[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}' "$name" || die "release.json: the name has odd characters"
        archives='rattle-x86_64-linux\.tar\.(gz|xz)'
        if [ "$SYS" = macos ]; then archives='rattle-aarch64-macos\.tar\.gz'; fi
        matches "$archives" "$file" || die "release.json: the archive name is not one that Rattle publishes"
        matches '[0-9a-f]{64}' "$want" || die "release.json: the checksum is not 64 hex digits"
        matches '[0-9]{1,12}' "$bytes" || die "release.json: the size is not a number"
        [ -z "$unpacked" ] || matches '[0-9]{1,13}' "$unpacked" || die "release.json: the unpacked size is not a number"
        [ -z "$sums_name" ] || [ "$sums_name" = SHA256SUMS ] || die "release.json: the checksum file is not SHA256SUMS"
    else
        tag=$version name=$version file="" want="" bytes="" unpacked=""
        sums_name=SHA256SUMS
    fi

    : "${sums_name:=SHA256SUMS}"
    # Always this project's repository, whatever release.json says: the site and GitHub have to agree.
    dl=${RATTLE_DOWNLOAD_BASE:-$REPO_DEFAULT/releases/download}

    base=$RH/versions
    old=""
    if [ -L "$RH/current" ]; then old=$(readlink "$RH/current" 2>/dev/null); old=${old##*/}; fi

    trap cleanup EXIT
    trap 'exit 1' HUP INT TERM
    BASE=$base
    mkdir -p "$base" 2>/dev/null || die "cannot create $base"
    if [ ! -f "$RH/$OURS" ]; then
        printf '%s\n' "Made by the Rattle installer ($SITE_DEFAULT/install.sh). Uninstall removes only the versions in here." >"$RH/$OURS" ||
            die "cannot write in $RH"
    fi

    if [ -d "$base/$tag" ]; then
        say "Rattle $name ($tag) is already installed."
    else
        # Leftovers of a run that was killed.
        for d in "$base"/.tmp-*; do
            [ -d "$d" ] || continue
            p=${d##*.tmp-}
            matches '[0-9]{1,9}' "$p" || continue
            kill -0 "$p" 2>/dev/null || rm -rf "$d"
        done

        # The checksums of the release.
        SUMS=$(fetch_text "$dl/$tag/$sums_name") || SUMS=""
        [ -n "$SUMS" ] || die "could not read $dl/$tag/$sums_name. Is $tag a release of this project?"
        if [ -z "$file" ]; then
            names="rattle-x86_64-linux.tar.xz rattle-x86_64-linux.tar.gz"
            if [ "$SYS" = macos ]; then names=rattle-aarch64-macos.tar.gz; fi
            for f in $names; do
                if [ -n "$(sums_get "$f")" ]; then file=$f; break; fi
            done
            [ -n "$file" ] || die "$tag has no archive for this system"
            say "The site has no record of $tag, so only its SHA256SUMS can check the download."
        fi
        sums_hash=$(sums_get "$file")
        [ -n "$sums_hash" ] || die "SHA256SUMS of $tag does not list $file"
        matches '[0-9a-f]{64}' "$sums_hash" || die "SHA256SUMS of $tag holds no checksum for $file"
        if [ -n "$want" ] && [ "$want" != "$sums_hash" ]; then
            err "the checksum of $file differs between the site and the release:"
            err "  site:    $want"
            err "  release: $sums_hash"
            die "Nothing was downloaded."
        fi
        [ -n "$want" ] || want=$sums_hash

        case $file in
            *.tar.xz)
                if have xz; then
                    unpack=xz
                elif "$PY" -c 'import lzma' 2>/dev/null; then
                    unpack=python
                    say "xz is not installed, so Python will unpack the archive. That takes longer; the package xz (or xz-utils) is quicker."
                else
                    die "this release is a .tar.xz and neither xz nor Python's lzma is available. Install xz (package xz or xz-utils) and run this again."
                fi ;;
            *.tar.gz|*.tgz) unpack=gzip; have gzip || die "not found on this system: gzip. Nothing was installed." ;;
            *) die "do not know how to unpack $file" ;;
        esac

        # Disk: the archive and what it unpacks to are on disk together for a moment.
        if [ -n "$bytes" ]; then
            need=$(( (${unpacked:-0} + bytes) / 1024 + 1 ))
            # Without df, or where it says something else, the check is left out.
            free=""
            { read -r _; read -r _ _ _ free _; } <<EOF
$(df -Pk "$base" 2>/dev/null)
EOF
            case $free in *[!0-9]*) free="" ;; esac
            if [ -n "$free" ] && [ "$free" -lt "$need" ]; then
                die "not enough free disk in $base: $(human $((need * 1024))) are needed (download and unpacked), $(human $((free * 1024))) are free. Nothing was installed."
            fi
        fi

        STAGE=$base/.tmp-$$
        rm -rf "$STAGE"
        mkdir "$STAGE" || die "cannot create $STAGE"

        say "Downloading Rattle $name ($tag), $(human "${bytes:-0}")"
        fetch_file "$dl/$tag/$file" "$STAGE/$file" || die "the download failed. Nothing was installed."

        got=$(sha256_of "$STAGE/$file")
        if [ "$got" != "$want" ] || [ "$got" != "$sums_hash" ]; then
            err "the checksum of the download is wrong, so nothing was unpacked."
            err "  downloaded: $got"
            err "  expected:   $want"
            die "Nothing was installed."
        fi
        say "Checksum ok."

        say "Unpacking"
        mkdir "$STAGE/x"
        if [ "$unpack" = python ]; then
            (cd "$STAGE/x" && "$PY" -c 'import sys, tarfile
t = tarfile.open(sys.argv[1])
t.extractall(".", **({"filter": "data"} if hasattr(tarfile, "data_filter") else {}))' "$STAGE/$file")
        else
            (cd "$STAGE/x" && "$unpack" -dc "$STAGE/$file" | tar xf -)
        fi
        # shellcheck disable=SC2181 # the two branches above end in the status that matters
        if [ $? -ne 0 ]; then
            free=""
            { read -r _; read -r _ _ _ free _; } <<EOF
$(df -Pk "$base" 2>/dev/null)
EOF
            case $free in ""|*[!0-9]*) free="" ;; *) free=" $(human $((free * 1024))) are free in $base" ;; esac
            die "the archive could not be unpacked (is the disk full?$free). Nothing was installed."
        fi
        rm -f "$STAGE/$file"
        top=$STAGE/x
        set -- "$STAGE"/x/*
        if [ $# = 1 ] && [ -d "$1" ]; then top=$1; fi
        [ -e "$top/cargo-rattle" ] || die "the archive does not hold cargo-rattle. Nothing was installed."
        if [ "$SYS" = macos ]; then
            # Every file against the list inside the archive, then the quarantine mark, which `curl` does not set but a
            # proxy or a tool in between may: only on files whose checksum has just been compared. Then: does it start?
            (cd "$top" && shasum -a 256 -c SHA256SUMS >/dev/null 2>&1) ||
                die "a file of the archive does not match its SHA256SUMS. Nothing was installed."
            if have xattr; then xattr -dr com.apple.quarantine "$top" 2>/dev/null; fi
            "$top/rattle" --version >/dev/null 2>&1 ||
                die "macOS does not run the compiler of this download ($top/rattle --version failed). Nothing was installed."
        fi
        # What `cargo rattle toolchain install` compares with the release's sha256, so as not to download it again.
        printf '{"format_version": 1, "sha256": "%s"}\n' "$got" >"$top/.rattle-toolchain.json" ||
            die "cannot write in $top. Nothing was installed."
        mv "$top" "$base/$tag" || die "could not move the new version into place. Nothing was installed."
        say "Installed in $base/$tag"
    fi

    trap - EXIT
    cleanup
    ln -sfn "$base/$tag" "$RH/current" || die "could not point $RH/current at $tag"
    write_wrapper
    write_env_file

    CHANGED_FILES=""
    if [ "$modify_path" = 1 ]; then
        add_to_profiles
    fi

    echo
    if [ "$modify_path" = 1 ]; then
        if [ -n "$CHANGED_FILES" ]; then
            say "Added this line, so that new terminals find Rattle, to:$CHANGED_FILES"
            shown=$(env_line)
            say "  ${shown%"  $MARKER"}"
        elif [ -n "$UNWRITTEN" ]; then
            say "Add this line to your shell's startup file yourself, so that new terminals find Rattle:"
            say "  . \"$RH/env\""
        else
            say "Your startup files already put Rattle on PATH."
        fi
        say "Open a new terminal, or run in this one:  . \"$RH/env\""
    else
        say "To put Rattle on PATH, add this line to your shell's startup file:"
        say "  . \"$RH/env\""
    fi
    fish_path="\"$RH/current\""
    if [ "$PY_NAME" != python3 ]; then
        say "python3 here is older than 3.11 or missing, so cargo-rattle is started with $PY ($RH/bin/cargo-rattle)."
        fish_path="\"$RH/bin\" $fish_path"
    fi
    case ${SHELL:-} in */fish) say "For fish: fish_add_path $fish_path" ;; esac
    say "Then try:  cargo-rattle new hello && cd hello && cargo-rattle run"
    if [ -n "$old" ] && [ "$old" != "$tag" ]; then
        echo
        say "Kept $old. To go back:  curl -fsSL $SITE/install.sh | sh -s -- --version $old"
    fi
    say "To remove everything:  curl -fsSL $SITE/install.sh | sh -s -- --uninstall"
    return 0
}

main "$@"
