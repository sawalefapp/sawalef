# Cloudflare — دليل التشغيل لسوالف

الهدف: إن أول نشر يبان فيه أي مشكلة في الـWebSocket من أمر واحد، مش من ليلة كاملة.

## 1) سجل DNS

| النوع | الاسم | القيمة | Proxy |
|---|---|---|---|
| `A` | `chat` (أو `@`) | IP الأصل (IPv4) | **Proxied** (السحابة البرتقالية) |
| `AAAA` | نفس الاسم | IP الأصل (IPv6) إن وُجد | Proxied |

- **لازم Proxied**، مش DNS only: الـWebSocket بيمشي عبر Cloudflare على نفس المنفذ 443.
- الأصل بيسمع على `127.0.0.1:3000`؛ اللي بيوصل له Cloudflare هو nginx/Tunnel على 443.
- لو الأصل IP بيت (خلف راوتر): استخدم **Cloudflare Tunnel** بدل سجل A — نفس النتيجة من غير فتح منافذ.

## 2) SSL/TLS

- الوضع: **Full (strict)** مع **Cloudflare Origin Certificate** مركّب على الأصل (صالح 15 سنة، مجاني).
- **ممنوع Flexible**: بيخلّي Cloudflare يتكلم HTTP مع الأصل، وبيعمل لوب تحويلات، والـWSS بيتهدّد.
- فعّل **Always Use HTTPS** و**Automatic HTTPS Rewrites**.

## 3) WebSocket

- WebSocket مدعوم على كل الخطط ومفعّل افتراضيًا: **Network → WebSockets = On**. تأكد إنه On.
- مسارنا `/ws` على نفس الهوست والمنفذ، فمفيش إعداد إضافي في Cloudflare.
- السيرفر بيبعت **ping كل 25 ثانية** ويقفل أي اتصال ميّت (في `server.js` + `src/hub.js`)، فالاتصالات مش هتتقفل بسبب الخمول.
- حد الـ100 ثانية في Cloudflare بيخص طلبات HTTP، مش الاتصال بعد ما يترقّى لـWebSocket.
- لو حاطط nginx على الأصل: لازم `proxy_set_header Upgrade/Connection` و`proxy_read_timeout` كبير (شوف `README-DEPLOY.md`).

## 4) الكاش والقواعد

- أنشئ قاعدة: **Bypass cache** لـ`/api/*` و`/ws`.
- **ماتفعّلش "Cache Everything"** على الموقع كله — بيكسر `/api` والـWebSocket.
- الملفات الثابتة (`/style.css`, `/app.js`, `/fonts/*`, `/vendor/*`, `/icon.svg`) ينفع تتكاش عادي.
- اقفل **Rocket Loader** (بيعيد كتابة السكربتات) و**Email Obfuscation** (بيعيد كتابة النص) — الاتنين بيغيّروا الصفحة من غير داعي.
- Brotli: On. HSTS: بعد ما تتأكد إن HTTPS شغال تمام، مش قبل كده.

## 5) بعد أول نشر — أوامر الفحص

```bash
# 1) الصحة + إن الرد جاي من Cloudflare
curl -sS -D- https://chat.example.com/api/health -o /tmp/h.json && cat /tmp/h.json
#    لازم: 200 + {"ok":true,...} + هيدر cf-ray

# 2) الفحص الكامل (دخول + رسالة + عدّاد)
node tools/smoke.js https://chat.example.com
#    لازم: النتيجة: PASS

# 3) الـUpgrade نفسه (لازم 101)
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
  https://chat.example.com/ws

# 4) الأصل من جوه السيرفر (يفصل مشكلة Cloudflare عن مشكلة السيرفر)
node tools/smoke.js http://127.0.0.1:3000

# 5) لوج الخدمة
sudo journalctl -u swalef -n 80 --no-pager      # أو: docker compose logs --tail=80
```

**تفسير النتيجة:**
- 3 بيرجع 101 و2 PASS → كله تمام.
- 1 تمام و2 فشل عند "WebSocket اتفتح" → المشكلة في الـUpgrade: الـProxy مش Proxied، أو SSL على Flexible، أو nginx ناسي هيدرات الـUpgrade، أو قاعدة كاش على `/ws`.
- 4 فشل كمان → المشكلة في السيرفر نفسه (الخدمة واقفة أو المنفذ غلط)، مش في Cloudflare.
- 2 تمام و5 فيه أخطاء متكررة → بص على اللوج؛ غالبًا معدّل الرسائل (rate limit) أو الـticker.

## 6) بعد النشر مباشرةً

1. غيّر باسورد الأدمن من `/admin` (الباسورد الأول في `$DATA_DIR/admin-password.txt`).
2. خد نسخة احتياطية أولى: `node tools/backup.js /var/lib/sawalef /var/lib/sawalef/backups`.
3. ظبّط الكرون اليومي (في `README-DEPLOY.md`).
4. سجّل نتيجة `node tools/smoke.js` و`curl /api/health` في سجل النشر.
