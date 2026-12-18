#!/bin/bash
# Runs the three test suites AT THE SAME TIME on a copy of the working tree (about 17 minutes in place of 41).
# usage: tools/test-all.sh <out-folder> [port] [look]
#   look = only the phone audit, for changes that touch pictures, colours or layout only.
# Each log ends with "EXIT <code>"; <out-folder>/done appears when all have finished.
# If a failure looks odd, run that suite again on its own before believing it.
out=${1:?out folder}; port=${2:-3777}; mode=$3
root=$(cd "$(dirname "$0")/.." && pwd); T=$out/tree
rm -rf "$T" "$out/audit-data" "$out/audit" "$out/done"; mkdir -p "$T" "$out/audit-data" "$out/audit"
(cd "$root" && tar cf - --exclude=./.git --exclude=./node_modules --exclude=./data --exclude=./docs .) | (cd "$T" && tar xf -)
ln -s "$root/node_modules" "$T/node_modules"
cd "$T" || exit 1
if [ "$mode" != look ]; then
  (timeout 1500 node --disable-warning=ExperimentalWarning server/smoke-test.js > "$out/smoke.log" 2>&1; echo "EXIT $?" >> "$out/smoke.log") &
  (timeout 1200 npm run story > "$out/story.log" 2>&1; echo "EXIT $?" >> "$out/story.log") &
fi
(TIMED_EVENTS=0 PORT=$port DATA_DIR=$out/audit-data GM_NAMES=uase,uai13,uaand,ualand,uasel DATABASE_URL= node --disable-warning=ExperimentalWarning server/server.js > "$out/audit-server.log" 2>&1 &
 sp=$!; sleep 4
 timeout 2400 node tools/ui-audit.cjs "$out/audit" "$port" > "$out/audit.log" 2>&1; echo "EXIT $?" >> "$out/audit.log"; kill $sp) &
wait
touch "$out/done"
