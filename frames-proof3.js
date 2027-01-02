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
  await p.goto(B + '/', { waitUntil: 'networkidle2', timeout: 90000 });
  const me = await p.evaluate(async () => {
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'مني' + String(Date.now() % 999), gender: 1 }) });
    const j = await r.json();
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_diamond' }) });
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(2500);
  // ابعت رسالة مني عبر السوكيت مباشرة عشان الصف يظهر باسمي
  await call(adm, 'msg:send', { roomId: 1, text: 'صف رسالة ' + me.name });
  await sleep(800);
  try {
    await p.evaluate(async (nm) => {
      const ta = document.querySelector('textarea, input[placeholder*="رسالة"]');
      if (!ta) return;
      const proto = ta.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(ta, 'أنا ' + nm);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }, me.name);
    await sleep(400);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /arrow_up_circle_fill/.test(x.textContent || '')); if (b) b.click(); });
  } catch { /* */ }
  await sleep(2200);
  const info = await p.evaluate((nm) => {
    const aside = document.querySelector('aside.zgmq') || document.querySelector('aside');
    const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm));
    const mine = [...document.querySelectorAll('.msg')].filter((x) => { const a = x.querySelector('.mava'); return a && (a.getAttribute('aria-label') || '') === nm; }).pop();
    const rr = row ? row.getBoundingClientRect() : null;
    const mr = mine ? mine.getBoundingClientRect() : null;
    const ar = aside ? aside.getBoundingClientRect() : null;
    return {
      hasRow: !!row, hasMsg: !!mine,
      rowCls: row ? String(row.querySelector('.uava') ? row.querySelector('.uava').className : '') : null,
      msgCls: mine ? String(mine.querySelector('.mava').className) : null,
      memberClip: rr ? { x: Math.max(0, rr.x - 8), y: Math.max(0, rr.y - 24), width: Math.min(400, rr.width + 40), height: rr.height + 36 } : null,
      listClip: ar ? { x: Math.max(0, ar.x), y: Math.max(0, ar.y), width: Math.min(400, ar.width), height: Math.min(560, ar.height) } : null,
      msgClip: mr ? { x: Math.max(0, mr.x - 8), y: Math.max(0, mr.y - 8), width: Math.min(700, mr.width + 30), height: mr.height + 16 } : null,
    };
  }, me.name);
  // جرّب تفتح البروفايل: اضغط صف العضو نفسه ثم «عرض الملف الشخصي»
  const avaPt = await p.evaluate((nm) => { const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm)); if (!row) return null; const a = row.querySelector('.uava') || row; const r = a.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, me.name);
  let profState = 'NOROW';
  if (avaPt) {
    await p.mouse.click(avaPt.x, avaPt.y);
    await sleep(1500);
    const vPt = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /عرض الملف الشخصي/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (vPt) {
      await p.mouse.click(vPt.x, vPt.y);
      await sleep(2600);
      profState = await p.evaluate(() => { const el = document.querySelector('.zd7q'); if (!el) return 'MISSING'; const a = getComputedStyle(el, '::after'); return { cls: String(el.className), paint: !!(a.backgroundImage && a.backgroundImage !== 'none') }; });
      const pb = await p.evaluate(() => { const el = document.querySelector('.zd2q') || document.querySelector('.zd7q'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 18), y: Math.max(0, r.y - 18), width: Math.min(540, r.width + 60), height: Math.min(430, r.height + 60) }; });
      if (pb) await p.screenshot({ path: '/downloads/v2/PRF-profile-1440.png', clip: pb });
      await p.screenshot({ path: '/downloads/v2/PRF-profile-full-1440.png' });
      await p.setViewport({ width: 390, height: 844 });
      await sleep(1800);
      await p.screenshot({ path: '/downloads/v2/PRF-profile-390.png' });
      await p.setViewport({ width: 1440, height: 900 });
      await sleep(1000);
    } else profState = 'NOSHEET';
  }
  info.profile = profState;
  if (info.memberClip) await p.screenshot({ path: '/downloads/v2/PRF-member-1440.png', clip: info.memberClip });
  if (info.listClip) await p.screenshot({ path: '/downloads/v2/PRF-list-1440.png', clip: info.listClip });
  if (info.msgClip) await p.screenshot({ path: '/downloads/v2/PRF-msg-1440.png', clip: info.msgClip });
  await p.screenshot({ path: '/downloads/v2/PRF-room-1440.png' });
  await p.setViewport({ width: 390, height: 844 });
  await sleep(2000);
  await p.screenshot({ path: '/downloads/v2/PRF-room-390.png' });
  console.log(JSON.stringify(info, null, 1));
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
