#!/usr/bin/env bash
# Creates a fixed 500-file, 60-folder tree on a connected Android device for the
# folder-scan benchmark: 10 folders x 5 subfolders x 10 files, mixed book types.
# Usage: bash scripts/bench/push-scan-folder.sh [adb-serial]
set -euo pipefail

ADB="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}/platform-tools/adb"
SERIAL_ARGS=()
if [ $# -ge 1 ]; then SERIAL_ARGS=(-s "$1"); fi
ROOT=/sdcard/Download/ReadMaxScanTest

"$ADB" "${SERIAL_ARGS[@]}" shell "
  rm -rf '$ROOT'
  for a in 1 2 3 4 5 6 7 8 9 10; do
    for b in 1 2 3 4 5; do
      dir='$ROOT'/series-\$a/volume-\$b
      mkdir -p \"\$dir\"
      for f in 1 2 3 4 5 6 7 8 9 10; do
        case \$((f % 4)) in
          0) ext=epub ;; 1) ext=pdf ;; 2) ext=cbz ;; *) ext=txt ;;
        esac
        echo readmax > \"\$dir/book-\$f.\$ext\"
      done
    done
  done
  echo files: \$(find '$ROOT' -type f | wc -l), folders: \$(find '$ROOT' -mindepth 1 -type d | wc -l)
"
