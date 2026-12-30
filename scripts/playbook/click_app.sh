#!/usr/bin/env bash
# Starts the built app and its test stand-ins for one click test part (web-ci.yml), from the folder web/.
# It runs while the database is still starting, so it only opens a page that asks the database for nothing.
# Usage: click_app.sh <folder with the packed app> <the test database's settings>
set -euo pipefail
unpack=()
for f in packages app; do
  (zstd -dc "$1/$f.tar.zst" | tar -xf -) &
  unpack+=("$!")
done
for pid in "${unpack[@]}"; do wait "$pid"; done
npm run -s apps  # the lists made from the apps' own files, which git leaves out and the click tests read
echo "$SECONDS s: unpacked"

setting() { grep "^$1=" "$settings" | cut -d= -f2- | tr -d '"'; }
settings="$2"
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$(setting ANON_KEY)"
SUPABASE_SECRET_KEY="$(setting SERVICE_ROLE_KEY)" # server-only doors (business directory pages and claims)
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY
grep -rl filled-in-when-the-app-starts .next |
  xargs sed -i "s|filled-in-when-the-app-starts|$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY|g"

# Test-only fake AI account: a throwaway certificate, never a real one.
mkdir -p /tmp/mock-tls
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=127.0.0.1" -addext "subjectAltName=IP:127.0.0.1" \
  -keyout /tmp/mock-tls/key.pem -out /tmp/mock-tls/cert.pem

node scripts/mock-services.mjs &
npm run start -- -p 3000 &
curl -sSf -o /dev/null --retry 60 --retry-delay 1 --retry-all-errors http://127.0.0.1:3000/manifest.webmanifest
echo "$SECONDS s: the app answers"
