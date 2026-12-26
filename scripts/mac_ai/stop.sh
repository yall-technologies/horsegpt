#!/bin/bash
# Stops only what start.sh started.
home="$HOME/.horsegpt-mac-ai"
for name in door model; do
  [ -s "$home/$name.pid" ] && kill "$(cat "$home/$name.pid")" 2>/dev/null && echo "$name stopped"
  rm -f "$home/$name.pid"
done
docker stop horsegpt-search >/dev/null 2>&1 && echo "search stopped"
exit 0
