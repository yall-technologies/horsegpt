#!/usr/bin/env bash
# Lists every click test and deals them out to the parts (web-ci.yml), from the folder web/. The pictures of changed
# screens are tests too, so it first works out which screens this branch changes.
# Usage: PHONE_PARTS=19 LAPTOP_PARTS=20 click_plan.sh <folder to write to> <the branch to compare with>
set -euo pipefail
tools="$(dirname "$0")"
python3 -c 'import yaml' || (sudo apt-get update -qq && sudo apt-get install -y -qq python3-yaml)
CHANGED_SCREENS="$(python3 "$tools/changed_screens.py" --base "$2")"
export CHANGED_SCREENS
mkdir -p "$1"
echo "$CHANGED_SCREENS" | tee "$1/screens.json"
echo "${ImageOS:+${ImageVersion:+$ImageOS-$ImageVersion}}" > "$1/made-on.machine"  # for click_reuse.py
for size in phone laptop; do
  parts="${size^^}_PARTS"
  mkdir -p "$1/$size"
  PLAYWRIGHT_JSON_OUTPUT_NAME="$1/$size/all.json" npx playwright test --project="$size" --list --reporter=json
  python3 "$tools/click_parts.py" plan --of "${!parts}" --size "$size" "$1/$size/all.json" "$1/$size"
done
