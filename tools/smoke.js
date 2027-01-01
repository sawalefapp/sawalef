#!/usr/bin/env node
'use strict';
// فحص دخان لأي هوست، أمر واحد:
//   node tools/smoke.js https://chat.example.com [room]
//   node tools/smoke.js http://127.0.0.1:3000
// بيدخل كضيف، يبعت رسالة، يستنى ترجعله، يتأكد من عدّاد الغرفة، ويخرج بكود غير صفر لو أي خطوة فشلت.
// مفيش أي اعتماديات: بيستخدم fetch و WebSocket الموجودين في Node 22.

const target = (process.argv[2] || '').trim();
const roomSlug = (process.argv[3] || 'general').trim();
if (!target) {
  console.error('الاستخدام: node tools/smoke.js <url> [room]');
  process.exit(2);
}

let base;
try {
  base = new URL(target.includes('://') ? target : 'http://' + target);
} catch (err) {
  console.error('❌ الرابط مش مفهوم: ' + target);
  process.exit(2);
}
const wsUrl = (base.protocol === 'https:' ? 'wss://' : 'ws://') + base.host + '/ws';
const healthUrl = base.origin + '/api/health';

const STEP_TIMEOUT = Number(process.env.SMOKE_TIMEOUT || 8000);
const nick = 'فحص-' + Math.random().toString(36).slice(2, 7);
const body = 'فحص آلي ' + new Date().toISOString() + ' ' + Math.random().toString(36).slice(2, 7);
let passed = 0;

function ok(label, extra = '') { passed++; console.log('  ✅ ' + label + (extra ? ' — ' + extra : '')); }
function fail(label, why) {
  console.log('  ❌ ' + label + (why ? ' — ' + why : ''));
  console.log('\nفشل الفحص بعد ' + passed + ' خطوة ناجحة.');
  process.exit(1);
}

async function health() {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), STEP_TIMEOUT);
  try {
    const res = await fetch(healthUrl, { signal: ctrl.signal, headers: { 'cache-control': 'no-cache' } });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (err) { /* جسم مش JSON */ }
    return { status: res.status, json, text: text.slice(0, 200) };
  } finally { clearTimeout(t); }
}

function waitForEvent(ws, types, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('مفيش رد من السيرفر خلال ' + STEP_TIMEOUT + 'ms (' + label + ')')); }, STEP_TIMEOUT);
    const onMsg = (ev) => {
      let msg;
      try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ''); } catch (err) { return; }
      const want = Array.isArray(types) ? types : [types];
      if (!want.includes(msg.type)) return;
      cleanup();
      resolve(msg);
    };
    const onErr = () => { cleanup(); reject(new Error('خطأ في WebSocket (' + label + ')')); };
    const onClose = (ev) => { cleanup(); reject(new Error('الاتصال اتقفل قبل الرد (code ' + ev.code + ') (' + label + ')')); };
    function cleanup() {
      clearTimeout(timer);
      ws.removeEventListener('message', onMsg);
      ws.removeEventListener('error', onErr);
      ws.removeEventListener('close', onClose);
    }
    ws.addEventListener('message', onMsg);
    ws.addEventListener('error', onErr);
    ws.addEventListener('close', onClose);
  });
}

(async () => {
  console.log('فحص الدخان: ' + base.origin + '  (غرفة: ' + roomSlug + ')');

  // 1) الصحة
  let h;
  try { h = await health(); } catch (err) { fail('GET /api/health', String(err.message || err)); }
  if (h.status !== 200) fail('GET /api/health', 'كود ' + h.status + ' — ' + h.text);
  if (!h.json || h.json.ok !== true) fail('GET /api/health', 'مفيش {"ok":true} في الرد: ' + h.text);
  ok('GET /api/health', 'sessions=' + h.json.sessions + ' online=' + h.json.online + ' accounts=' + h.json.accounts);

  // 2) WebSocket
  const ws = new WebSocket(wsUrl);
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('التوصيل على ' + wsUrl + ' ماردش خلال ' + STEP_TIMEOUT + 'ms')), STEP_TIMEOUT);
      ws.addEventListener('open', () => { clearTimeout(t); resolve(); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('مقدرتش أفتح WebSocket على ' + wsUrl)); }, { once: true });
    });
  } catch (err) { fail('WebSocket /ws', String(err.message || err)); }
  ok('WebSocket اتفتح', wsUrl);

  try {
    await waitForEvent(ws, 'hello', 'hello');
    ok('السيرفر رحّب (hello)');

    ws.send(JSON.stringify({ type: 'hello', mode: 'guest', nickname: nick, gender: 'x', color: '#6c8cff' }));
    await waitForEvent(ws, ['welcome', 'error'], 'welcome');
    ok('الاسم اتقبل (welcome)', nick);

    ws.send(JSON.stringify({ type: 'join', room: roomSlug }));
    const state = await waitForEvent(ws, ['room_state', 'error'], 'room_state');
    if (state.type === 'error') fail('دخول الغرفة', state.message || state.code || 'خطأ من السيرفر');
    const users = Array.isArray(state.users) ? state.users.length : 0;
    if (users < 1) fail('عدّاد المتصلين', 'القائمة رجعت فاضية');
    ok('دخلت الغرفة', (state.room && state.room.name ? state.room.name : roomSlug) + ' — المتصلون: ' + users);

    ws.send(JSON.stringify({ type: 'msg', room: roomSlug, body }));
    let echoed = null;
    const deadline = Date.now() + STEP_TIMEOUT;
    while (Date.now() < deadline) {
      const evt = await waitForEvent(ws, ['msg', 'error'], 'msg');
      if (evt.type === 'error') fail('إرسال رسالة', evt.message || evt.code || 'خطأ من السيرفر');
      if (evt.message && evt.message.body === body) { echoed = evt; break; }
    }
    if (!echoed) fail('إرسال رسالة', 'الرسالة مبعتتش رجعت في ' + STEP_TIMEOUT + 'ms');
    ok('الرسالة رجعت من السيرفر', 'id=' + (echoed.message.id || '—'));

    // 3) العدّاد على السيرفر نفسه
    const h2 = await health();
    if (!h2.json || h2.json.ok !== true) fail('GET /api/health بعد الرسالة', 'رد غير متوقع: ' + h2.text);
    if (!(h2.json.sessions >= 1)) fail('عدّاد الجلسات على السيرفر', 'sessions=' + h2.json.sessions);
    ok('عدّاد السيرفر شايف الجلسة', 'sessions=' + h2.json.sessions + ' online=' + h2.json.online);
  } catch (err) {
    fail('مسار الرسالة', String(err.message || err));
  } finally {
    try { ws.close(); } catch (err) { /* خلاص */ }
  }

  console.log('\nالنتيجة: PASS — ' + passed + ' خطوة على ' + base.origin);
  process.exit(0);
})().catch((err) => { fail('فحص غير متوقع', String(err && err.message ? err.message : err)); });
