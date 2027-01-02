const puppeteer = require('puppeteer-core');
const { io } = require('socket.io-client');
const B = 'https://sawalef-v2.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const DT = 'n1Ul2CcDs0NgLwFwPZvdTOexyeLunJ3S';
  const adm = io(B, { transports: ['websocket'], auth: { dt: DT } });
  const call = (sk, ev, p) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout ' + ev)), 15000); sk.emit(ev, p, (a) => { clearTimeout(t); res(a); }); });
  await new Promise((r) => adm.on('connect', r));
  await call(adm, 'room:join', { roomId: 1 });
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await br.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const out = {};
  const modal = () => p.evaluate(() => !!document.querySelector('[aria-label="اختيار إصدار الشات"]'));

  await p.goto(B + '/', { waitUntil: 'networkidle2', timeout: 90000 });
  const me = await p.evaluate(async () => {
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'اثبات' + String(Date.now() % 9999), gender: 1 }) });
    const j = await r.json();
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_hearts' }) });
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(2000);
  // اقفل أي شيت مفتوح
  for (let k = 0; k < 3; k++) {
    const closed = await p.evaluate(() => { const b = [...document.querySelectorAll('.overlay button')].find((x) => /^(إلغاء|إغلاق)$/.test((x.textContent || '').trim())); if (b) { b.click(); return true; } return false; });
    if (!closed) break; await sleep(600);
  }
  await sleep(4500);
  out.step1_modalFirstLoad = await modal();
  await p.screenshot({ path: '/downloads/v2/PROOF1-modal.png' });
  if (out.step1_modalFirstLoad) {
    const pt = await p.evaluate(() => { const b = [...document.querySelectorAll('.zjuq')].find((x) => /الإصدار 2/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (pt) await p.mouse.click(pt.x, pt.y);
    await sleep(2000);
  }
  out.step2_modalAfterPick = await modal();
  out.step2_serverVer = await p.evaluate(async () => { const j = await (await fetch('/api/me', { credentials: 'include' })).json(); return (j.user || j).chatVer; });
  out.step2_cookie = await p.evaluate(() => (document.cookie.match(/nx_ver=[a-z]+/) || [''])[0]);

  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(4500);
  out.step3_modalSecondLoad = await modal();

  await p.evaluate(() => { try { localStorage.removeItem('codely-ver'); } catch (e) {} });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(4500);
  out.step4_modalAfterStorageClear = await modal();
  out.step4_localStorage = await p.evaluate(() => { try { return localStorage.getItem('codely-ver'); } catch (e) { return 'ERR'; } });
  await p.screenshot({ path: '/downloads/v2/PROOF2-no-modal.png' });

  // البروفايل من صف العضو
  await call(adm, 'pm:send', { peerId: me.id, text: 'خاص' });
  await sleep(800);
  const rowPt = await p.evaluate((nm) => { const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm)); if (!row) return null; const r = row.getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; }, me.name);
  if (rowPt) {
    await p.mouse.click(rowPt.x, rowPt.y);
    await sleep(1200);
    const viewPt = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /عرض الملف الشخصي/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (viewPt) await p.mouse.click(viewPt.x, viewPt.y);
    await sleep(2600);
  }
  out.profile = await p.evaluate(() => { const el = document.querySelector('.zd7q'); if (!el) return 'MISSING'; const a = getComputedStyle(el, '::after'); return { cls: String(el.className), paint: !!(a.backgroundImage && a.backgroundImage !== 'none') }; });
  const pBox = await p.evaluate(() => { const el = document.querySelector('.zd2q') || document.querySelector('.zd7q'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 20), y: Math.max(0, r.y - 20), width: Math.min(520, r.width + 60), height: Math.min(430, r.height + 60) }; });
  if (pBox) await p.screenshot({ path: '/downloads/v2/PROOF3-profile-1440.png', clip: pBox });
  await p.screenshot({ path: '/downloads/v2/PROOF3-profile-full-1440.png' });
  // قائمة الأعضاء + صف الرسالة
  const boxes = await p.evaluate((nm) => {
    const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm));
    const mine = [...document.querySelectorAll('.msg')].filter((x) => { const a = x.querySelector('.mava'); return a && (a.getAttribute('aria-label') || '') === nm; }).pop();
    const r1 = row ? row.getBoundingClientRect() : null;
    const r2 = mine ? mine.getBoundingClientRect() : null;
    return {
      member: r1 ? { x: Math.max(0, r1.x - 10), y: Math.max(0, r1.y - 26), width: Math.min(400, r1.width + 40), height: r1.height + 40 } : null,
      msg: r2 ? { x: Math.max(0, r2.x - 8), y: Math.max(0, r2.y - 8), width: Math.min(700, r2.width + 30), height: r2.height + 16 } : null,
    };
  }, me.name);
  for (const [k, b] of Object.entries(boxes)) if (b) await p.screenshot({ path: '/downloads/v2/PROOF4-' + k + '.png', clip: b });
  await p.setViewport({ width: 390, height: 844 });
  await sleep(2000);
  await p.screenshot({ path: '/downloads/v2/PROOF5-profile-390.png' });
  console.log(JSON.stringify(out, null, 1));
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
