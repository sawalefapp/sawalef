'use strict';
// Protocol test: drives the real server over real WebSocket connections.
// Covers guests, duplicate nicknames, rooms, messages, private messages,
// moderation (mute/kick/ban), ban-survives-reconnect, rate limiting, length
// limits and admin unban. No browser needed.
//
// Run:  node test/protocol-test.js        (server must be on PORT, default 3100)
const fs = require('node:fs');
const path = require('node:path');
const { TestClient, httpJson } = require('./lib/wsclient');

const PORT = Number(process.env.PORT || 3100);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data-test');
const ROOM = 'general';

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    failures.push(name + (detail ? ` — ${detail}` : ''));
    console.log(`  ❌ ${name}${detail ? ' — ' + detail : ''}`);
  }
}

async function guest(nick, { token = '' } = {}) {
  const c = new TestClient({ port: PORT });
  await c.connect();
  await c.waitFor('hello');
  c.send({ type: 'hello', mode: 'guest', nickname: nick, gender: 'x', color: '#6c8cff', token });
  return c;
}

async function account(cookie) {
  const c = new TestClient({ port: PORT, cookie });
  await c.connect();
  await c.waitFor('hello');
  c.send({ type: 'hello', mode: 'account' });
  return c;
}

async function waitForBody(client, body, timeout = 4000) {
  const start = Date.now();
  for (;;) {
    const left = timeout - (Date.now() - start);
    if (left <= 0) throw new Error('timeout waiting for message body: ' + body);
    const evt = await client.waitFor('msg', left);
    if (evt.message && evt.message.body === body) return evt;
  }
}

async function join(client, room = ROOM, password) {
  client.send({ type: 'join', room, ...(password ? { password } : {}) });
  return client.waitFor('room_state');
}

(async () => {
  console.log(`\n=== اختبار البروتوكول على المنفذ ${PORT} ===\n`);

  // ---------- 1. guests & duplicate nicknames ----------
  console.log('1) دخول الضيوف والأسماء المكررة');
  const a = await guest('سالم');
  const wa = await a.waitFor('welcome');
  check('الضيف دخل ووصله welcome', !!wa.me && !!wa.me.token);
  check('الغرف اتبعتت مع welcome', Array.isArray(wa.rooms) && wa.rooms.length > 0, `${wa.rooms && wa.rooms.length}`);

  const dup = await guest('سالم');
  const dupErr = await dup.waitFor('error');
  check('الاسم المكرر اترفض', dupErr.code === 'nickname_taken', dupErr.code);
  check('فيه اقتراحات للأسماء', Array.isArray(dupErr.suggestions) && dupErr.suggestions.length > 0, JSON.stringify(dupErr.suggestions));
  dup.close();

  const b = await guest('نادر');
  const wb = await b.waitFor('welcome');
  check('الضيف التاني دخل', !!wb.me);

  // ---------- 2. rooms & messages ----------
  console.log('\n2) الغرف والرسايل اللحظية');
  const stateA = await join(a);
  check('دخل الغرفة ووصل تاريخ الرسايل', Array.isArray(stateA.messages), `${stateA.messages && stateA.messages.length} رسالة`);
  check('قائمة المتواجدين موجودة', Array.isArray(stateA.users) && stateA.users.length >= 1);
  const stateB = await join(b);
  check('التاني دخل نفس الغرفة', stateB.room.slug === ROOM);
  await a.waitFor('users');

  const text = 'أهلاً بيكم، رسالة اختبار من الاختبار الآلي';
  a.send({ type: 'msg', room: stateA.room.id, body: text });
  const got = await waitForBody(b, text);
  check('الرسالة وصلت للطرف التاني عبر WebSocket', got.message.body === text, got.message && got.message.body);
  check('الرسالة اتحفظت بمعرّف ووقت', !!got.message.id && !!got.message.ts);

  const historyB = stateB.messages.map((m) => m.body);
  check('التاريخ اتحمّل عند الدخول', historyB.length > 0, `${historyB.length} رسالة`);

  // length + escaping
  b.send({ type: 'msg', room: stateB.room.id, body: 'x'.repeat(5000) });
  const longErr = await b.waitFor('error');
  check('الرسالة الطويلة اترفضت', longErr.code === 'too_long', longErr.code);

  const xss = '<img src=x onerror=alert(1)> <script>alert(2)</script>';
  b.send({ type: 'msg', room: stateB.room.id, body: xss });
  const xssGot = await waitForBody(a, xss);
  check('النص المشبوه اتخزن كنص عادي', xssGot.message.body === xss, xssGot.message.body);

  // ---------- 3. private messages ----------
  console.log('\n3) الرسايل الخاصة');
  b.send({ type: 'pm', to: wa.me.uid, body: 'رسالة خاصة للاختبار' });
  const pmA = await a.waitFor('pm');
  check('الخاص وصل للطرف التاني', pmA.pm.body === 'رسالة خاصة للاختبار');
  check('الخاص متعلّم إنه مش من المرسل', pmA.pm.mine === false);
  const pmB = await b.waitFor('pm');
  check('المرسل شاف نسخته', pmB.pm.mine === true);

  a.send({ type: 'pm', to: 'u-does-not-exist', body: 'test' });
  const pmOff = await a.waitFor('error');
  check('الخاص لمستخدم غير متصل اترفض', pmOff.code === 'pm_offline', pmOff.code);

  // ---------- 4. moderation ----------
  console.log('\n4) الإشراف');
  const login = await httpJson(PORT, 'POST', '/api/login', { username: 'maryam', password: 'sawalef123' });
  check('دخول حساب صاحب الغرفة', login.status === 200 && !!login.cookie, `status ${login.status}`);
  const owner = await account(login.cookie);
  const ownerWelcome = await owner.waitFor('welcome');
  check('الحساب اتعرّف عليه من الكوكي', ownerWelcome.account === true && ownerWelcome.me.username === 'maryam');
  const ownerState = await join(owner);
  check('صاحب الغرفة عنده صلاحيات', ['owner', 'admin'].includes(ownerState.me.role), ownerState.me.role);

  // mute
  owner.send({ type: 'mod', action: 'mute', room: ownerState.room.id, uid: wb.me.uid, minutes: 1 });
  await b.waitFor('you_muted');
  b.send({ type: 'msg', room: stateB.room.id, body: 'أنا مكتوم' });
  const mutedErr = await b.waitFor('error');
  check('الكتم بيمنع الإرسال', mutedErr.code === 'muted', mutedErr.code);

  owner.send({ type: 'mod', action: 'unmute', room: ownerState.room.id, uid: wb.me.uid });
  await b.waitFor('you_unmuted');
  b.send({ type: 'msg', room: stateB.room.id, body: 'رجعت أتكلم تاني' });
  const afterUnmute = await waitForBody(a, 'رجعت أتكلم تاني');
  check('بعد فك الكتم الرسالة عدّت', afterUnmute.message.body === 'رجعت أتكلم تاني');

  // delete message
  owner.send({ type: 'mod', action: 'del', room: ownerState.room.id, id: afterUnmute.message.id });
  const delEvt = await a.waitFor('msg_deleted');
  check('حذف الرسالة وصل للجميع', delEvt.id === afterUnmute.message.id);

  // kick
  owner.send({ type: 'mod', action: 'kick', room: ownerState.room.id, uid: wb.me.uid });
  await b.waitFor('you_kicked');
  check('الطرد بيوصل للمستخدم', true);
  await join(b);
  check('المطرود يقدر يرجع الغرفة', true);

  // ban + survives reconnect
  owner.send({ type: 'mod', action: 'ban', room: ownerState.room.id, uid: wb.me.uid, minutes: 60, reason: 'اختبار' });
  const bannedEvt = await b.waitFor('banned');
  check('الحظر بيوصل للمستخدم', !!bannedEvt.reason, bannedEvt.reason);
  await new Promise((r) => setTimeout(r, 250));

  const bannedAgain = await guest('نادر', { token: wb.me.token });
  const bannedHello = await bannedAgain.waitFor('banned', 3000).catch((e) => ({ type: 'timeout', message: String(e) }));
  check('الحظر بيمنع إعادة الاتصال', bannedHello.type === 'banned', bannedHello.type);
  bannedAgain.close();

  // rate limiting
  console.log('\n5) حدود المعدل');
  for (let i = 0; i < 14; i++) a.send({ type: 'msg', room: stateA.room.id, body: 'سبام ' + i });
  let limited = false;
  for (let i = 0; i < 14; i++) {
    const evt = await a.waitFor('error', 1500).catch(() => null);
    if (evt && evt.code === 'rate_limited') { limited = true; break; }
  }
  check('حد المعدل بيوقف السبام', limited);

  // ---------- 6. admin ----------
  console.log('\n6) لوحة الإدارة');
  const pwFile = path.join(DATA_DIR, 'admin-password.txt');
  const adminPassword = process.env.ADMIN_PASSWORD || (fs.existsSync(pwFile) ? fs.readFileSync(pwFile, 'utf8').trim() : '');
  check('كلمة سر الإدارة متاحة للاختبار', !!adminPassword, pwFile);
  const adminLogin = await httpJson(PORT, 'POST', '/api/login', { username: process.env.ADMIN_USERNAME || 'admin', password: adminPassword });
  check('دخول حساب الإدارة', adminLogin.status === 200, `status ${adminLogin.status}`);
  const admin = await account(adminLogin.cookie);
  const adminWelcome = await admin.waitFor('welcome');
  check('حساب الإدارة معروف', adminWelcome.me.admin === true);
  admin.send({ type: 'admin_state' });
  const snap = await admin.waitFor('admin_state');
  check('لقطة الإدارة وصلت', !!snap.state && snap.state.rooms.length > 0);
  check('الحظرات ظاهرة في الإدارة', snap.state.bans.length >= 1, `${snap.state.bans.length}`);
  check('سجل الإجراءات فيه إجراءات', snap.state.audit.length >= 3, `${snap.state.audit.length}`);

  const activeBan = snap.state.bans.find((x) => x.nick === 'نادر');
  admin.send({ type: 'admin', action: 'unban', banId: activeBan.id });
  await admin.waitFor('admin_ok');
  await new Promise((r) => setTimeout(r, 200));
  const afterUnban = await guest('نادر', { token: wb.me.token });
  const afterUnbanWelcome = await afterUnban.waitFor('welcome', 3000).catch((e) => ({ type: 'timeout', error: String(e) }));
  check('رفع الحظر رجّع المستخدم', afterUnbanWelcome.type === 'welcome', afterUnbanWelcome.type);
  afterUnban.close();

  // settings round-trip
  admin.send({ type: 'admin', action: 'settings', settings: { max_message_length: '500' } });
  await admin.waitFor('admin_ok');
  const settingsEvt = await a.waitFor('settings', 2000).catch(() => null);
  check('تغيير الإعدادات بيوصل للمستخدمين', settingsEvt && settingsEvt.settings.maxLen === 500, settingsEvt && settingsEvt.settings.maxLen);
  admin.send({ type: 'admin', action: 'settings', settings: { max_message_length: '600' } });
  await admin.waitFor('admin_ok');

  // ---------- 7. password room ----------
  console.log('\n7) الغرفة المقفولة');
  const roomsList = await httpJson(PORT, 'GET', '/api/health');
  void roomsList;
  const p = await guest('فاطمة');
  await p.waitFor('welcome');
  p.send({ type: 'join', room: 'vip' });
  const pwErr = await p.waitFor('error', 3000).catch(() => null);
  check('الغرفة المقفولة بتطلب كلمة سر', !!pwErr && pwErr.code === 'bad_password', pwErr && pwErr.code);
  p.send({ type: 'join', room: 'vip', password: 'sawalef123' });
  const vipState = await p.waitFor('room_state', 3000).catch(() => null);
  check('كلمة السر الصح بتفتح الغرفة', !!vipState && !!vipState.room.locked, vipState && vipState.room.slug);

  // ---------- 8. wire evidence ----------
  console.log('\n8) الدليل على إن الرسايل على WebSocket');
  const outFrames = a.frames.out.filter((f) => f.includes('"msg"'));
  const inFrames = b.frames.in.length + a.frames.in.length;
  check('إطارات WebSocket خارجة فيها الرسايل', outFrames.length > 0, `${outFrames.length} إطار`);
  check('إطارات داخلة مستلمة', inFrames > 0, `${inFrames} إطار`);

  [a, b, owner, admin, p].forEach((c) => c.close());

  console.log(`\n=== النتيجة: ${pass} ناجح، ${fail} فاشل ===`);
  if (fail) {
    console.log('\nفشل:');
    failures.forEach((f) => console.log(' - ' + f));
  }
  process.exit(fail ? 1 : 0);
})().catch((err) => {
  console.error('\n💥 الاختبار اتوقف:', err);
  process.exit(1);
});
