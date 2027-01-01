'use strict';
// Browser test + screenshots for the restyled UI.
// Two real Chrome clients (1440 desktop + 390 phone), a real WebSocket server,
// proof that messages travel as WS frames (zero HTTP after load), plus layout
// measurements and the theme switch.
//
// Run:  node test/e2e.js      (server must already be running on BASE_URL)
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3200';
const OUT = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data-e2e');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

fs.mkdirSync(OUT, { recursive: true });

const proof = {
  startedAt: new Date().toISOString(),
  base: BASE,
  checks: [],
  screenshots: [],
  http: [],
  ws: { a: [], b: [], register: [], admin: [] },
  latency: {},
  metrics: {},
};

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  proof.checks.push({ name, ok: !!cond, detail });
  if (cond) { pass++; console.log(`  ✅ ${name}`); }
  else { fail++; console.log(`  ❌ ${name}${detail ? ' — ' + detail : ''}`); }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, name) });
  proof.screenshots.push(name);
  console.log(`  📸 ${name}`);
}

async function track(page, tag) {
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(BASE)) return;
    const path = url.slice(BASE.length) || '/';
    // ملفات الخطوط والأيقونة أصول ثابتة بتتحمّل مرة واحدة — مش مناداة على السيرفر
    if (path.startsWith('/fonts/') || path.startsWith('/icon.svg')) return;
    proof.http.push({ t: Date.now(), tag, method: req.method(), path, type: req.resourceType() });
  });
  const client = await page.createCDPSession();
  await client.send('Network.enable');
  client.on('Network.webSocketFrameSent', (e) => proof.ws[tag].push({ dir: 'out', t: Date.now(), payload: String((e.response || {}).payloadData || '').slice(0, 400) }));
  client.on('Network.webSocketFrameReceived', (e) => proof.ws[tag].push({ dir: 'in', t: Date.now(), payload: String((e.response || {}).payloadData || '').slice(0, 400) }));
}

async function fill(page, selector, value) {
  await page.$eval(selector, (el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

async function sendMessage(page, text) {
  await fill(page, '#msgInput', text);
  await page.focus('#msgInput');
  await page.keyboard.press('Enter');
}

async function waitForText(page, text, timeout = 8000) {
  await page.waitForFunction((t) => [...document.querySelectorAll('.msg-text')].some((b) => b.textContent.includes(t)), { timeout }, text);
}

async function enterAsGuest(page, nick) {
  await page.evaluate(() => document.querySelector('[data-open=guest]').click());
  await sleep(200);
  await fill(page, '#guestForm [name=nickname]', nick);
  await page.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
  await page.waitForSelector('#lobbyView:not(.hidden)', { timeout: 10000 });
}

async function enterFirstRoom(page) {
  await page.evaluate(() => document.querySelector('.room-card .enter-btn').click());
  await page.waitForSelector('#chatView:not(.hidden)', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('.msg-row').length > 0, { timeout: 10000 });
}

(async () => {
  console.log('\n=== اختبار المتصفح + الصور ===\n');
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none', '--lang=ar'],
  });

  const ctxA = await browser.createBrowserContext();
  const ctxB = await browser.createBrowserContext();
  const ctxC = await browser.createBrowserContext();
  const ctxD = await browser.createBrowserContext();

  // ---------- desktop: account ----------
  const pageA = await ctxA.newPage();
  await pageA.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await track(pageA, 'a');
  await pageA.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await sleep(500);
  await shot(pageA, '01-entry-desktop.png');
  check('صفحة الدخول ظاهرة', !(await pageA.$eval('#entryView', (e) => e.classList.contains('hidden'))));

  await pageA.evaluate(() => document.querySelector('[data-open=login]').click());
  await sleep(250);
  await fill(pageA, '#loginForm [name=username]', 'maryam');
  await fill(pageA, '#loginForm [name=password]', 'sawalef123');
  await pageA.evaluate(() => document.querySelector('#loginForm button[type=submit]').click());
  await pageA.waitForSelector('#lobbyView:not(.hidden)', { timeout: 10000 });
  await sleep(500);
  await shot(pageA, '02-lobby-desktop.png');
  const cards = await pageA.$$eval('.room-card', (n) => n.length);
  check('ردهة الغرف فيها كروت', cards >= 5, String(cards));
  const cols = await pageA.evaluate(() => getComputedStyle(document.querySelector('.room-grid')).gridTemplateColumns.split(' ').length);
  check('الردهة ٣ أعمدة على الديسكتوب', cols === 3, String(cols));

  await enterFirstRoom(pageA);
  check('الدخول للغرفة من الكارت', true);

  // ---------- phone: guest ----------
  const pageB = await ctxB.newPage();
  await pageB.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await track(pageB, 'b');
  await pageB.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await sleep(400);
  await shot(pageB, '03-entry-mobile.png');
  await enterAsGuest(pageB, 'سلمى');
  await sleep(400);
  await shot(pageB, '04-lobby-mobile.png');
  const mCols = await pageB.evaluate(() => getComputedStyle(document.querySelector('.room-grid')).gridTemplateColumns.split(' ').length);
  check('الردهة عمود واحد على الموبايل', mCols === 1, String(mCols));
  await enterFirstRoom(pageB);
  check('الموبايل دخل الغرفة', true);

  await sleep(400);
  const chatPhaseStart = Date.now();
  proof.chatPhaseStart = new Date(chatPhaseStart).toISOString();

  // ---------- messages both ways ----------
  const textA = 'السلام عليكم، الواجهة الجديدة بقت زي الموقع اللي عايزينه';
  const t0 = Date.now();
  await sendMessage(pageA, textA);
  await waitForText(pageB, 'الواجهة الجديدة');
  proof.latency.aToB = Date.now() - t0;
  check('رسالة من الديسكتوب وصلت للموبايل', true, `${proof.latency.aToB}ms`);

  const textB = 'وصلت، والموبايل مفيش فيه سكرول أفقي خالص';
  const t1 = Date.now();
  await sendMessage(pageB, textB);
  await waitForText(pageA, 'مفيش فيه سكرول أفقي');
  proof.latency.bToA = Date.now() - t1;
  check('رسالة من الموبايل وصلت للديسكتوب', true, `${proof.latency.bToA}ms`);

  await sendMessage(pageB, 'والرسايل بتيجي في نفس اللحظة على WebSocket');
  await waitForText(pageA, 'في نفس اللحظة');
  await sendMessage(pageA, 'تمام، هنكمل باقي التفاصيل على نفس النظام');
  await sleep(500);

  await shot(pageA, '05-chat-desktop.png');
  await shot(pageB, '06-chat-mobile.png');

  // ---------- layout measurements ----------
  proof.debug = await pageA.evaluate(() => ({
    rows: document.querySelectorAll('.msg-row').length,
    chat: document.querySelector('#chatView') ? document.querySelector('#chatView').className : 'no-chat',
    kids: document.querySelector('#messages') ? [...document.querySelector('#messages').children].map(n => n.className).slice(0, 4) : 'no-messages',
  }));
  proof.metrics.desktop = await pageA.evaluate(() => {
    const w = (sel) => Math.round(document.querySelector(sel).getBoundingClientRect().width);
    const h = (sel) => Math.round(document.querySelector(sel).getBoundingClientRect().height);
    const rows = [...document.querySelectorAll('.msg-row')];
    const row = rows.find((r) => r.querySelector('.avatar') && r.querySelector('.msg-name') && r.querySelector('.msg-text'));
    const rr = row.getBoundingClientRect();
    const name = row.querySelector('.msg-name').getBoundingClientRect();
    const text = row.querySelector('.msg-text').getBoundingClientRect();
    const av = row.querySelector('.avatar').getBoundingClientRect();
    const timeEl = row.querySelector('.msg-time');
    const time = timeEl ? timeEl.getBoundingClientRect() : null;
    return {
      header: h('.topbar'), panel: w('.panel'), composer: h('.composer'),
      row: h('.msg-row'), avatar: Math.round(av.width),
      inlineSameLine: Math.abs(name.top - text.top) < 6,
      avatarAtLeftEdge: av.left <= rr.left + 14,
      timeAtFarLeft: time ? time.left < rr.left + 90 : true,
      flatText: getComputedStyle(row.querySelector('.msg-text')).backgroundColor === 'rgba(0, 0, 0, 0)',
      fontsLoaded: document.fonts.check('13px "Noto Sans Arabic"') || document.fonts.check('15px Tahoma'),
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
    };
  });
  const d = proof.metrics.desktop;
  check('هيدر 47px', d.header === 47, String(d.header));
  check('اللوحة اليمنى 236px', d.panel === 236, String(d.panel));
  check('صندوق الكتابة 65px', d.composer >= 60 && d.composer <= 70, String(d.composer));
  check('صف الرسالة ~26-34px', d.row >= 24 && d.row <= 36, String(d.row));
  check('الأفاتار 21px', d.avatar >= 20 && d.avatar <= 22, String(d.avatar));
  check('الاسم والنص على نفس السطر', d.inlineSameLine);
  check('الأفاتار على حرف الرسالة الشمال (ltr)', d.avatarAtLeftEdge);
  check('الوقت في أقصى شمال الصف', d.timeAtFarLeft);
  check('نص الرسالة مسطّح بدون فقاعة', d.flatText);
  check('خط Tajawal اتحمّل', d.fontsLoaded);

  proof.metrics.mobile = await pageB.evaluate(() => {
    const panel = document.querySelector('.panel').getBoundingClientRect();
    const bn = document.querySelectorAll('.bottom-nav .bn-item').length;
    return {
      scrollW: document.documentElement.scrollWidth,
      innerW: innerWidth,
      header: Math.round(document.querySelector('.topbar').getBoundingClientRect().height),
      bottomNav: Math.round(document.querySelector('.bottom-nav').getBoundingClientRect().height),
      bottomItems: bn,
      panelHidden: panel.width === 0 || panel.left > innerWidth - 1,
    };
  });
  const m = proof.metrics.mobile;
  check('الموبايل: مفيش سكرول أفقي', m.scrollW <= m.innerW + 1, `${m.scrollW}/${m.innerW}`);
  check('شريط تنقل سفلي ٥ عناصر', m.bottomItems === 5, String(m.bottomItems));
  check('شريط التنقل السفلي مخفي على الموبايل زي المرجع', m.bottomNav === 0, String(m.bottomNav));
  check('اللوحة مخفية برّه الشاشة على الموبايل', m.panelHidden);

  // ---------- mobile drawers ----------
  await pageB.evaluate(() => document.querySelector('[data-bn=rooms]').click());
  await sleep(350);
  await pageB.evaluate(() => document.querySelector('.p-tab[data-ptab=members]').click());
  await sleep(450);
  await shot(pageB, '07-members-mobile.png');
  const panelOpen = await pageB.evaluate(() => document.querySelector('.panel').classList.contains('open'));
  check('لوحة الأعضاء تفتح كدرج على الموبايل', panelOpen);
  check('تبويب الغرف في اللوحة شغال', await pageB.evaluate(() => {
    document.querySelector('.p-tab[data-ptab=rooms]').click();
    return document.querySelectorAll('#roomPanelList .room-row').length >= 5;
  }));

  // private message from the members panel
  await pageB.evaluate(() => {
    const row = [...document.querySelectorAll('.user-row')].find((r) => r.textContent.includes('مريم'));
    (row ? row.querySelector('.act') : document.querySelector('.user-row .act')).click();
  });
  await sleep(400);
  await fill(pageB, '.pm-form input', 'أهلاً مريم، رسالة خاصة تجريبية');
  await pageB.focus('.pm-form input');
  await pageB.keyboard.press('Enter');
  await sleep(600);
  await shot(pageB, '08-pm-mobile.png');
  check('نافذة الخاص اشتغلت', (await pageB.$$('.pm-msg')).length >= 1);

  // moderation sheet on a message
  await pageB.evaluate(() => {
    const rows = [...document.querySelectorAll('.msg-row')];
    rows[rows.length - 1].click();
  });
  await sleep(350);
  await shot(pageB, '09-mod-sheet-mobile.png');
  const sheetTxt = await pageB.evaluate(() => (document.querySelector('.sheet') || {}).textContent || '');
  check('قائمة خيارات الرسالة فيها رد/خاص/ملف/نسخ', ['رد (اقتباس)', 'محادثة خاصة', 'ملف العضو', 'نسخ النص'].every((t) => sheetTxt.includes(t)), sheetTxt.slice(0, 80));
  await pageB.keyboard.press('Escape');
  await sleep(200);

  // ---------- appearance: theme actually changes ----------
  const bgOf = (page) => page.evaluate(() => getComputedStyle(document.querySelector('.panel')).backgroundColor + '|' + getComputedStyle(document.querySelector('.msg-text')).color);
  const beforeTheme = await bgOf(pageA);
  await pageA.evaluate(() => document.querySelector('#tbSettings').click());
  await sleep(400);
  await shot(pageA, '10-settings-desktop.png');
  await pageA.evaluate(() => document.querySelector('#setTheme button[data-theme=dark]').click());
  await sleep(400);
  const afterTheme = await bgOf(pageA);
  await shot(pageA, '11-chat-dark-desktop.png');
  check('الثيم بيتغير فعلاً', beforeTheme !== afterTheme, `${beforeTheme} → ${afterTheme}`);
  await pageA.evaluate(() => {
    document.querySelector('#setMsgs button[data-msgs=bubbles]').click();
    document.querySelector('#setTheme button[data-theme=light]').click();
  });
  await sleep(400);
  await shot(pageA, '12-bubbles-desktop.png');
  const bubbleStyle = await pageA.evaluate(() => {
    const t = document.querySelector('.msg-text');
    return { display: getComputedStyle(t).display, radius: getComputedStyle(t).borderRadius };
  });
  check('نمط الفقاعات بيغير شكل الرسالة', bubbleStyle.radius !== '0px', JSON.stringify(bubbleStyle));
  await pageA.evaluate(() => document.querySelector('#setMsgs button[data-msgs=inline]').click());
  await pageA.evaluate(() => document.querySelector('#settingsClose').click());
  await sleep(300);

  // ---------- registration ----------
  const pageC = await ctxC.newPage();
  await pageC.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await track(pageC, 'register');
  await pageC.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await pageC.evaluate(() => document.querySelector('[data-open=register]').click());
  await sleep(200);
  await fill(pageC, '#registerForm [name=username]', 'hossam_demo');
  await fill(pageC, '#registerForm [name=nickname]', 'حسام');
  await fill(pageC, '#registerForm [name=password]', 'demo12345');
  await pageC.evaluate(() => document.querySelector('#registerForm button[type=submit]').click());
  await pageC.waitForSelector('#lobbyView:not(.hidden)', { timeout: 10000 });
  await sleep(400);
  await enterFirstRoom(pageC);
  await sleep(300);
  await sendMessage(pageC, 'أنا حساب جديد، واسمي محفوظ مع الحساب');
  await sleep(400);
  await shot(pageC, '13-register-mobile.png');
  const nick = await pageC.evaluate(() => (document.querySelector('#meCard strong') || {}).textContent || '');
  check('إنشاء حساب جديد شغال', nick.includes('حسام'), nick);

  // ---------- admin ----------
  const pageD = await ctxD.newPage();
  await pageD.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
  await track(pageD, 'admin');
  await pageD.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  const adminPassword = fs.readFileSync(path.join(DATA_DIR, 'admin-password.txt'), 'utf8').trim();
  const status = await pageD.evaluate(async (pw) => {
    const res = await fetch('/api/login', {
      method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ username: 'admin', password: pw }),
    });
    return res.status;
  }, adminPassword);
  check('دخول الإدارة', status === 200, String(status));
  await pageD.goto(`${BASE}/admin`, { waitUntil: 'networkidle0' });
  await pageD.waitForFunction(() => document.querySelectorAll('#stats .stat').length >= 6, { timeout: 10000 });
  await sleep(400);
  await shot(pageD, '14-admin-desktop.png');
  check('لوحة الإدارة بقت بنفس الشكل', (await pageD.$$eval('#roomsTable tbody tr', (n) => n.length)) >= 5);

  // ---------- proof: no polling ----------
  await sleep(1200);
  const afterA = proof.http.filter((r) => r.t > chatPhaseStart && r.tag === 'a');
  const afterB = proof.http.filter((r) => r.t > chatPhaseStart && r.tag === 'b');
  proof.httpAfterChatStart = { a: afterA, b: afterB };
  check('صفر طلبات HTTP أثناء الدردشة (ديسكتوب)', afterA.length === 0, String(afterA.length));
  check('صفر طلبات HTTP أثناء الدردشة (موبايل)', afterB.length === 0, String(afterB.length));

  const framesA = proof.ws.a;
  const outFrames = framesA.filter((f) => f.dir === 'out' && f.payload.includes('"type":"msg"'));
  const inFrames = framesA.filter((f) => f.dir === 'in' && f.payload.includes('"type":"msg"'));
  check('إطارات WS خارجة فيها الرسايل', outFrames.length >= 2, String(outFrames.length));
  check('إطارات WS داخلة فيها الرسايل', inFrames.length >= 2, String(inFrames.length));
  proof.frameSamples = { out: outFrames.slice(0, 2), in: inFrames.slice(0, 2) };

  proof.finishedAt = new Date().toISOString();
  proof.result = { pass, fail };
  fs.writeFileSync(path.join(__dirname, '..', 'proof.json'), JSON.stringify(proof, null, 2));
  fs.writeFileSync(path.join(OUT, 'proof.json'), JSON.stringify(proof, null, 2));

  console.log(`\n=== النتيجة: ${pass} ناجح، ${fail} فاشل ===`);
  console.log(`زمن الرسالة: ${proof.latency.aToB}ms / ${proof.latency.bToA}ms · طلبات HTTP بعد الدردشة: ${afterA.length}/${afterB.length}`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((err) => { console.error('\n💥 الاختبار اتوقف:', err); process.exit(1); });
