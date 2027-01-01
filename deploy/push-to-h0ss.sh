#!/bin/bash
# نشر سوالف على سيرفر h0ss.net — مجلد وبورت مستقلين، من غير لمس أي حاجة تانية.
# الاستخدام: bash deploy/push-to-h0ss.sh <user>@92.5.170.60
set -euo pipefail
TARGET="${1:?user@host}"
KEY=/tmp/deploy_key
cp /workspace/keys/h0ss_deploy "$KEY"; chmod 600 "$KEY"
SSH="ssh -i $KEY -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10"
SCP="scp -i $KEY -o BatchMode=yes -o StrictHostKeyChecking=accept-new"

echo "== 1) حزم التطبيق"
tar czf /tmp/sawalef-app.tgz -C /workspace/chat-v1 \
  --exclude='./data-*' --exclude='./.git' --exclude='./node_modules' \
  --exclude='./screenshots' --exclude='./proof*.json' --exclude='./proof-frames.log' .
ls -lh /tmp/sawalef-app.tgz

echo "== 2) رفع الملفات"
$SSH "$TARGET" 'mkdir -p /opt/sawalef'
$SCP /tmp/sawalef-app.tgz "$TARGET:/tmp/sawalef-app.tgz"
$SSH "$TARGET" 'tar xzf /tmp/sawalef-app.tgz -C /opt/sawalef && rm -f /tmp/sawalef-app.tgz && ls /opt/sawalef | head'

echo "== 3) Node 22 محلي في /opt/sawalef/node (من غير أي باكدج على النظام)"
$SSH "$TARGET" 'set -e
if ! /opt/sawalef/node/bin/node -v 2>/dev/null | grep -q "^v22"; then
  mkdir -p /opt/sawalef/node-dl
  curl -fsSL -o /opt/sawalef/node-dl/node.tar.xz https://nodejs.org/dist/v22.24.0/node-v22.24.0-linux-x64.tar.xz
  tar xJf /opt/sawalef/node-dl/node.tar.xz -C /opt/sawalef/node-dl
  rm -rf /opt/sawalef/node && mv /opt/sawalef/node-dl/node-v22.24.0-linux-x64 /opt/sawalef/node
  rm -rf /opt/sawalef/node-dl
fi
/opt/sawalef/node/bin/node -v'

echo "== 4) خدمة systemd على بورت 3300، بياناتها في /var/lib/sawalef"
$SSH "$TARGET" 'sudo tee /etc/systemd/system/sawalef.service >/dev/null <<UNIT
[Unit]
Description=Sawalef chat
After=network.target

[Service]
Type=simple
DynamicUser=yes
StateDirectory=sawalef
WorkingDirectory=/opt/sawalef
Environment=PORT=3300
Environment=HOST=127.0.0.1
Environment=DATA_DIR=/var/lib/sawalef
Environment=LOG_FILE=/var/lib/sawalef/server.log
Environment=ADMIN_USERNAME=admin
ExecStart=/opt/sawalef/node/bin/node /opt/sawalef/server.js
Restart=always
RestartSec=3
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=/var/lib/sawalef

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload && sudo systemctl enable --now sawalef && sleep 4 && sudo systemctl is-active sawalef && curl -sS -m 5 http://127.0.0.1:3300/api/health'

echo "== 5) كلمة سر الإدارة (بتتولد على السيرفر، مش بتتطبع هنا)"
$SSH "$TARGET" 'sudo cat /var/lib/sawalef/admin-password.txt' > /tmp/h0ss-admin-pw.txt
chmod 600 /tmp/h0ss-admin-pw.txt
wc -c < /tmp/h0ss-admin-pw.txt

echo "== 6) cloudflared كخدمة (نفق دائم، من غير بورت مفتوح ولا شهادة)"
echo "   (بيتعمل بعد ما نتأكد إن التطبيق شغال محليًا)"
