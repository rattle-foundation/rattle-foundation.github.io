#!/bin/bash
# test.sh SCRIPT SHELL...: does a run of the installer leave the folders of the user alone that TMP, STAGE and BASE name?
S=$1; shift
for sh in "$@"; do
  mk() { rm -rf /home/u; mkdir -p /home/u/mine/deep; echo precious > /home/u/mine/deep/file; }
  look() { if [ -f /home/u/mine/deep/file ]; then echo "  kept     $1"; else echo "  DELETED  $1"; fi; }
  echo "== $(basename $S) with $sh"
  mk; export HOME=/home/u
  TMP=/home/u/mine $sh $S --no-modify-path > /tmp/o1 2>&1; echo "  first install: exit $?"; look "after the first install, TMP set"
  mkdir -p /home/u/mine/deep; echo precious > /home/u/mine/deep/file
  TMP=/home/u/mine $sh $S --no-modify-path > /tmp/o2 2>&1; echo "  second install: exit $? ($(grep -o 'is already installed' /tmp/o2))"; look "after the second install, TMP set"
  mkdir -p /home/u/mine/deep; echo precious > /home/u/mine/deep/file
  STAGE=/home/u/mine BASE=/home/u/mine TMPDIR=/home/u/mine TEMP=/home/u/mine $sh $S --no-modify-path > /tmp/o3 2>&1; echo "  STAGE, BASE, TMPDIR, TEMP set: exit $?"; look "after it"
  /home/u/.rattle/current/cargo-rattle --version 2>&1 | head -1 | sed 's/^/  works: /'
  rm -rf /home/u/.rattle
  TMP=/home/u/mine RATTLE_DOWNLOAD_BASE=https://rattle-foundation.github.io/nowhere $sh $S --no-modify-path > /tmp/o4 2>&1; echo "  a run that breaks off: exit $? ($(tail -1 /tmp/o4 | cut -c1-90))"; look "after a run that broke off, TMP set"
  ls -A /home/u/.rattle 2>/dev/null | sed 's/^/  left behind: /'
  mkdir -p /home/u/mine/deep; echo precious > /home/u/mine/deep/file
  TMP=/home/u/mine timeout -s INT 3 $sh $S --no-modify-path > /tmp/o5 2>&1; echo "  stopped after 3 s: exit $?"; look "after a stop"; ls -A /home/u/.rattle/versions 2>/dev/null | sed 's/^/  left behind: /'
  TMP=/home/u/mine $sh $S --no-modify-path > /tmp/o6 2>&1; TMP=/home/u/mine $sh $S --uninstall > /tmp/o7 2>&1; echo "  uninstall: exit $?"; look "after uninstall"; ls -A /home/u/.rattle 2>/dev/null | sed 's/^/  left behind: /'
done
