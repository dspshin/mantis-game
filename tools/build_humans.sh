#!/bin/bash
# 다섯 변형을 세 개씩 동시에 굽는다
cd "$(dirname "$0")/.."; PV="${1:-/tmp}"
printf '%s\n' 0 1 2 3 4 | xargs -P3 -I{} sh -c '/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/make_humans.py -- "$1" {} 2>&1 | grep "^\[\|Error\|Trace\|line" > "$1/log{}.txt"' _ "$PV"
tail -n 2 "$PV"/log*.txt
