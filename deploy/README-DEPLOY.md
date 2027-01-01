# سوالف — دليل النشر (جاهز، مش منفّذ)

كل اللي في المجلد ده مكتوب وجاهز، ومحدش نشره ولا اشترى حاجة. التنفيذ محتاج موافقة صاحب المشروع.

## 1) الحقائق اللي التشغيل بيعتمد عليها

| حاجة | القيمة |
|---|---|
| Node | **22.24.0** هو اللي اتجرّب عليه. الحد الأدنى **22.5.0** (عشان `node:sqlite`). مثبّت على 22.x LTS. |
| اعتماديات وقت التشغيل | **صفر**. `framework7-icons` متنسّخ في `public/vendor/f7`، ومفيش `npm install` مطلوب على السيرفر. |
| المنفذ | `PORT` (افتراضي **3000**). |
| واجهة الاستماع | `HOST` (افتراضي **127.0.0.1**). خليه كده مع nginx/Tunnel. في Docker جوّه الحاوية `0.0.0.0` والمنفذ منشور على `127.0.0.1` بس. |
| مجلد البيانات | `DATA_DIR` (افتراضي `./data`). في systemd: `/var/lib/sawalef`. في Docker: `/data`. |
| ملف اللوج | `LOG_FILE` (افتراضي `$DATA_DIR/server.log`). |
| المسارات | الصفحة `/`، الـWebSocket `/ws`، الصحة `/api/health`، الإحصائيات `/api/stats`، الأفاتارات `/avatars/<file>`. |
| قاعدة البيانات | `$DATA_DIR/chat.db` + `chat.db-wal` + `chat.db-shm` (WAL). |

## 2) اللي لازم يتنسخ احتياطي

1. **قاعدة البيانات** — بس ماتنسخش بالـ`cp` وهي شغالة (WAL ممكن يدّي نسخة مقطوعة). استخدم:
   `node tools/backup.js /var/lib/sawalef /var/lib/sawalef/backups`
   (بيسوي `VACUUM INTO` — نسخة متسقة والسيرفر شغال، ويطبع حجمها).
2. **`$DATA_DIR/avatars/`** — صور الأعضاء المرفوعة.
3. **`$DATA_DIR/admin-password.txt`** — باسورد الأدمن الأول (بيتولّد مرة واحدة). سيبها في مكان آمن برّه السيرفر.
4. **ملف البيئة** `/etc/sawalef/env` — فيه إعدادات التشغيل.

مثال كرون يومي 3:15 صباحًا، ويحتفظ بآخر 14 يوم:

```cron
15 3 * * * cd /opt/sawalef && /usr/bin/node tools/backup.js /var/lib/sawalef /var/lib/sawalef/backups && find /var/lib/sawalef/backups -name 'chat-*.db' -mtime +14 -delete
```

الاسترجاع: وقف الخدمة، حط النسخة مكان `chat.db`، امسح `chat.db-wal` و`chat.db-shm`، شغّل الخدمة، وبعدها `node tools/smoke.js http://127.0.0.1:3000`.

## 3) طريقة أ — systemd (سيرفر عادي)

```bash
# 1) مستخدم ومجلدات
sudo useradd --system --home /opt/sawalef --shell /usr/sbin/nologin sawalef
sudo mkdir -p /opt/sawalef /var/lib/sawalef /etc/sawalef
sudo chown -R sawalef:sawalef /opt/sawalef /var/lib/sawalef

# 2) الكود (نسخ من الريبو/الأرشيف، مش git pull على السيرفر)
sudo rsync -a --exclude node_modules --exclude data ./ /opt/sawalef/

# 3) البيئة
sudo cp /opt/sawalef/deploy/env.example /etc/sawalef/env
sudo chown root:sawalef /etc/sawalef/env && sudo chmod 640 /etc/sawalef/env
# عدّل DATA_DIR=/var/lib/sawalef

# 4) الخدمة
sudo cp /opt/sawalef/deploy/swalef.service /etc/systemd/system/swalef.service
sudo systemctl daemon-reload
sudo systemctl enable --now swalef
sudo systemctl status swalef --no-pager
```

ملاحظة: `ExecStart=/usr/bin/node`. لو `which node` عندك بيرجّع مسار تاني (مثلاً `/usr/local/bin/node` من nvm)، عدّل السطر في `swalef.service` قبل النسخ — الخدمة مش هتلاقي node غير كده.

بعد كده nginx (أو Cloudflare Tunnel) هو اللي بياخد 443 ويحوّل لـ`127.0.0.1:3000` مع دعم الـUpgrade:

```nginx
location /ws {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_read_timeout 3600s;
}
location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

## 4) طريقة ب — Docker

```bash
cp deploy/env.example deploy/env      # عدّل DATA_DIR=/data و HOST=0.0.0.0
docker compose -f deploy/docker-compose.yml up -d --build
docker compose -f deploy/docker-compose.yml logs --tail=50
```

الصورة `node:22.24.0-bookworm-slim`، بتشتغل بمستخدم `node` (مش root)، والملفات للقراءة فقط مع فوليوم `/data`، والمنفذ منشور على `127.0.0.1:3000` بس، وفيه `HEALTHCHECK` على `/api/health`.

## 5) الفحص بعد أي نشر — أمر واحد

```bash
node tools/smoke.js https://<الهوست>
```

بيعمل: `GET /api/health` → فتح WebSocket على `/ws` → دخول كضيف → دخول الغرفة → إرسال رسالة → استنى ترجع من السيرفر → يتأكد إن عدّاد الجلسات على السيرفر شايف الجلسة. بيخرج **0** لو كله تمام و**1** لو أي خطوة فشلت، وبيقول أنهي خطوة.

فحوص تانية:

```bash
curl -sS https://<الهوست>/api/health            # {"ok":true,...}
node test/protocol-test.js                       # 40 فحص على سيرفر محلي
node test/e2e.js                                 # متصفح + صور
node test/containers.test.js                     # 97 قفل قياسات على 1440 و390
```

## 6) الترقية والرجوع

- الترقية: انسخ الكود الجديد جانب القديم، `systemctl restart swalef` (أو `compose up -d --build`)، وبعدها شغّل الـsmoke. قاعدة البيانات بتتحدّث نفسها عند التشغيل.
- الرجوع: رجّع نسخة الكود السابقة + آخر نسخة قاعدة بيانات من `backups/`، وشغّل الـsmoke تاني.
- قبل أي ترقية: خد نسخة بـ`tools/backup.js` الأول.

## 7) اللي لسه ناقص للنشر الحقيقي

- **HTTPS**: شهادة على الأصل (Cloudflare Origin Certificate أو Let's Encrypt). السيرفر نفسه بيتكلم HTTP.
- **مفاتيح/أسرار**: مفيش في الكود أسرار مدفونة؛ باسورد الأدمن الأول بيتولّد في `admin-password.txt`. غيّره بعد أول دخول.
- **الحظر بالـIP** متعطّل افتراضيًا (خلف بروكسي بيحظر الكل) — لو هتفعّله لازم تعرف إن كل الزوار هيبانوا بنفس IP إلا لو ظبّطت `X-Forwarded-For` في السيرفر.
