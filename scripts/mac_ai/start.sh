#!/bin/bash
# Starts the AI on this Mac: the model, the free search and the locked door. All three listen on this Mac only.
# Usage: MAC_AI_MODEL_PATH=<model folder> MAC_AI_PYTHON=<python with mlx_lm> bash scripts/mac_ai/start.sh
# Stop with: bash scripts/mac_ai/stop.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; home="$HOME/.horsegpt-mac-ai"
mkdir -p "$home" && chmod 700 "$home"
# The key is made here once and never shown. Only this account can read the file.
[ -s "$home/key" ] || (umask 077; openssl rand -hex 32 >"$home/key")
[ -s "$home/search-secret" ] || (umask 077; echo "SEARXNG_SECRET=$(openssl rand -hex 32)" >"$home/search-secret")
[ -x "$home/venv/bin/python" ] || python3 -m venv "$home/venv"
"$home/venv/bin/pip" install -q -r "$here/requirements.txt"

run() { # name, command...: starts it once and remembers its number so stop.sh stops only this
  local name=$1; shift
  if [ -s "$home/$name.pid" ] && kill -0 "$(cat "$home/$name.pid")" 2>/dev/null; then echo "$name is already on"; return; fi
  nohup "$@" >>"$home/$name.log" 2>&1 & echo $! >"$home/$name.pid"; echo "$name started"
}
# Copied to the home folder, the part of the disk the container program can see.
cp "$here/searxng.yaml" "$home/searxng.yaml"
docker start horsegpt-search >/dev/null 2>&1 || docker run -d --name horsegpt-search --restart unless-stopped \
  -p 127.0.0.1:8022:8080 --env-file "$home/search-secret" -v "$home/searxng.yaml:/etc/searxng/settings.yml:ro" \
  searxng/searxng:latest >/dev/null
run model "${MAC_AI_PYTHON:-python3}" -m mlx_lm server --model "$MAC_AI_MODEL_PATH" --host 127.0.0.1 --port 8021
run door "$home/venv/bin/python" "$here/door.py"
