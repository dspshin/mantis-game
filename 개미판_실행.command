#!/bin/bash
# 더블클릭하면 게임이 브라우저에서 열립니다. 이 창을 닫으면 게임 서버도 꺼집니다.
cd "$(dirname "$0")" || exit 1
PORT=8790; while nc -z 127.0.0.1 $PORT 2>/dev/null; do PORT=$((PORT+1)); done
NODE="$(command -v node || ls /opt/homebrew/bin/node /usr/local/bin/node 2>/dev/null | head -1)"
if [ -n "$NODE" ]; then "$NODE" tools/serve.mjs $PORT & else python3 tools/serve.py $PORT & fi
SP=$!; trap 'kill $SP 2>/dev/null' EXIT INT TERM HUP
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do nc -z 127.0.0.1 $PORT 2>/dev/null && break; sleep .2; done
if ! kill -0 $SP 2>/dev/null; then echo "서버를 켜지 못했습니다. Node.js 또는 Python 3가 필요합니다."; read -r; exit 1; fi
echo "풀숲의 왕 (개미판) — http://localhost:$PORT/ants/"; echo "게임을 끝내려면 이 창을 닫으세요."
open "http://localhost:$PORT/ants/"; wait $SP
