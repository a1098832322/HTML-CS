#!/bin/bash
cd "$(dirname "$0")"
PORT="${PORT:-8080}"
echo "正在启动 雨夜听雨园 · 局域网联机服务 (端口 $PORT)..."
(sleep 1 && open "http://127.0.0.1:$PORT/game.html") &
exec node lan_server.mjs --port "$PORT"
