#!/usr/bin/env bash
# يدفع الفرع rebuild ويشغّل نشر Render بالـ Deploy Hook، وبعدها يتأكد إن اللايف على نفس الكوميت.
set -euo pipefail
cd "$(dirname "$0")"
HOOK_FILE=/workspace/.secrets/render-deploy-hook
[ -f "$HOOK_FILE" ] || { echo "مفيش deploy hook في $HOOK_FILE"; exit 1; }
HOOK=$(cat "$HOOK_FILE")
SHA=$(git rev-parse --short HEAD)
echo "== push $SHA"
GIT_SSH_COMMAND="ssh -i /tmp/ghkey -o StrictHostKeyChecking=no -o IdentitiesOnly=yes" git push ssh://git@github.com/sawalefapp/sawalef.git HEAD:refs/heads/rebuild
echo "== deploy hook"
curl -sS -m 30 -X POST "$HOOK" -o /dev/null -w "hook %{http_code}\n" || true
echo "== waiting for live to report $SHA"
for i in $(seq 1 40); do
  LIVE=$(curl -sS -m 30 https://sawalef-v2.onrender.com/api/health 2>/dev/null | python3 -c "import json,sys;print(json.load(sys.stdin).get('commit',''))" 2>/dev/null || echo "")
  echo "  [$i] live=$LIVE want=$SHA"
  [ "$LIVE" = "$SHA" ] && { echo "== live على $SHA"; exit 0; }
  sleep 10
done
echo "== اللايف ما وصلش للكوميت $SHA في الوقت المتوقع"; exit 2
