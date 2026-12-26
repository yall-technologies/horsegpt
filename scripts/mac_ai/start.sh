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
  nohup "$@" >>"$home/$name.log" 2>&1 & echo $! >"$home/$name.pid"; echo "$name starting"
}
ready() { # name, address: waits until it answers. Any answer counts, a refused one too. Stops with its log if it can't.
  for _ in $(seq 300); do
    curl -s -o /dev/null -m 2 "$2" && { echo "$1 is ready"; return; }
    if [ -s "$home/$1.pid" ] && ! kill -0 "$(cat "$home/$1.pid")" 2>/dev/null; then break; fi
    sleep 1
  done
  echo "$1 did NOT start:"; tail -5 "$home/$1.log" 2>/dev/null; exit 1
}
# Copied to the home folder, the part of the disk the container program can see.
cp "$here/searxng.yaml" "$home/searxng.yaml"
# It leaves about two files open per search, so it gets room for many and a fresh worker each day.
docker start horsegpt-search >/dev/null 2>&1 || docker run -d --name horsegpt-search --restart unless-stopped \
  --ulimit nofile=65536:65536 -e GRANIAN_WORKERS_LIFETIME=86400 \
  -p 127.0.0.1:8022:8080 --env-file "$home/search-secret" -v "$home/searxng.yaml:/etc/searxng/settings.yml:ro" \
  searxng/searxng:2026.12.25-9d6818d9a@sha256:a49d5072fcdf5a5b3e907815e65103e44a155be986a8d92d617a5f6f38b39cf2 >/dev/null
# One question is read at a time: several at once made the first word come too late.
run model "${MAC_AI_PYTHON:-python3}" -m mlx_lm server --model "$MAC_AI_MODEL_PATH" --host 127.0.0.1 --port 8023 \
  --prompt-concurrency 1 --prompt-cache-size 200 --prompt-cache-bytes 60GB # what it has read, kept so the next answer starts sooner
run door "$home/venv/bin/python" "$here/door.py"
ready search http://127.0.0.1:8022/
ready model http://127.0.0.1:8023/v1/models
ready door http://127.0.0.1:8020/v1/models
