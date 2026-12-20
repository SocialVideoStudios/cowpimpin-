#!/usr/bin/env bash
# Sends this repo's site to HerdYard. Run by .github/workflows/deploy-herdyard.yml.
# The access code comes only from the HERDYARD_CODE repository secret. It is sent
# only as an Authorization: Bearer header and is never printed or written to a file.
set -euo pipefail

SITE_ID="cmxngykof01mmfivjm07lox4e"
BASE="https://herdyard.com/api/sites/cc/$SITE_ID"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
OUT="${RUNNER_TEMP:-/tmp}/herdyard"
mkdir -p "$OUT/site"

AUTH="Authorization: Bearer $HERDYARD_CODE"
field() { python3 -c "import sys,json; d=json.load(sys.stdin); v=d.get('$1'); print(v if isinstance(v,str) else (json.dumps(v) if v is not None else ''))"; }

echo "1) Checking the site on HerdYard"
STATUS=$(curl -sS -f "$BASE/status" -H "$AUTH") || { echo "::error::Couldn't read the HerdYard status. Check that the HERDYARD_CODE secret is current."; exit 1; }
SITE_URL=$(echo "$STATUS" | field siteUrl); SITE_URL="${SITE_URL%/}"
BRIEF=$(echo "$STATUS" | field brief)
[ -n "$SITE_URL" ] || { echo "::error::HerdYard didn't return a siteUrl."; exit 1; }
echo "   Site address: $SITE_URL"
{ echo "## HerdYard upload"; echo; echo "**Site address:** $SITE_URL"; echo; echo "**Brief from HerdYard:**"; echo; echo '```'; echo "$BRIEF"; echo '```'; } >> "$SUMMARY"

echo "2) Saving a backup of the files currently on HerdYard"
if curl -sS -f "$BASE/files" -H "$AUTH" -o "$OUT/herdyard-backup.zip" 2>/dev/null && [ -s "$OUT/herdyard-backup.zip" ]; then
  echo "   Backup saved (attached to this run as 'herdyard-backup')."
else rm -f "$OUT/herdyard-backup.zip"; echo "   Nothing to back up yet."; fi

echo "3) Preparing the site"
tar --exclude=node_modules --exclude=.next --exclude=.git --exclude=.github --exclude='.DS_Store' -cf - . | (cd "$OUT/site" && tar -xf -)
find "$OUT/site/public" -name '*.html' -print0 | while IFS= read -r -d '' f; do sed -i "s#__SITE_URL__#$SITE_URL#g" "$f"; done
(cd "$OUT/site" && zip -q -r ../upload.zip . -x '.*' -x '*/.*')

echo "4) Uploading"
RESP=$(curl -sS -w '\n%{http_code}' -X POST "$BASE/files" -H "$AUTH" -F "file=@$OUT/upload.zip;type=application/zip")
CODE=$(echo "$RESP" | tail -n1); BODY=$(echo "$RESP" | sed '$d')
echo "   HTTP $CODE: $BODY"
case "$CODE" in
  200) ;;
  202) echo "::notice::Held for the site owner to approve in HerdYard."; echo "Held for the owner to approve in HerdYard." >> "$SUMMARY"; exit 0 ;;
  429) echo "::error::Too many uploads in a minute. Re-run this in a minute."; exit 1 ;;
  *)   echo "::error::HerdYard didn't accept the upload (HTTP $CODE)."; exit 1 ;;
esac

echo "5) Waiting for HerdYard to build the site"
S=""
for i in $(seq 1 120); do
  sleep 5
  S=$(curl -sS "$BASE/status" -H "$AUTH"); STATE=$(echo "$S" | field state); DB=$(echo "$S" | field database)
  echo "   state: ${STATE:-unknown}   database: ${DB:-none yet}"
  case "$STATE" in
    ready)
      PREVIEW=$(echo "$S" | field previewUrl); PREVIEW="${PREVIEW%/}"
      echo "Preview: $PREVIEW"
      { echo; echo "### Ready"; echo; echo "- Website: $PREVIEW"; echo "- Admin: $PREVIEW/admin"; echo "- Database check: $PREVIEW/api/health"; } >> "$SUMMARY"
      exit 0 ;;
    needs_fix)
      echo "::error::HerdYard found problems with the build."; echo "$S"
      { echo; echo "### Needs a fix"; echo; echo '```'; echo "$S"; echo '```'; } >> "$SUMMARY"; exit 1 ;;
    held)
      echo "::notice::Held for the owner in HerdYard."; echo "Held for the owner in HerdYard." >> "$SUMMARY"; exit 0 ;;
  esac
done
echo "::error::Still building after 10 minutes."; echo "$S"; exit 1
