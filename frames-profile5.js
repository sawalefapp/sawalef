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
  const out = {};
  const me = await p.evaluate(async () => {
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'بروف' + String(Date.now() % 999), gender: 1 }) });
    const j = await r.json();
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_galaxy' }) });
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  await p.evaluate(() => { try { localStorage.setItem('codely-ver', 'adv'); } catch (e) {} });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  const cardPt = await p.evaluate(() => { const c = document.querySelector('.rcard'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (cardPt) await p.mouse.click(cardPt.x, cardPt.y);
  await sleep(2800);
  // اقفل نافذة اختيار الإصدار لو ظهرت (بتظهر بعد ~2.5 ثانية)
  await sleep(4000);
  for (let k = 0; k < 4; k++) {
    const b = await p.evaluate(() => { const x = [...document.querySelectorAll('.zjuq')].find((y) => /الإصدار 2/.test(y.textContent || '')); if (!x) return null; const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (!b) break;
    await p.mouse.click(b.x, b.y);
    await sleep(900);
  }
  await sleep(600);
  // اقفل شيت الصورة اللي بيفتح لوحده للزائر الجديد
  for (let k = 0; k < 5; k++) {
    const closed = await p.evaluate(() => {
      const o = [...document.querySelectorAll('.overlay')].filter((x) => x.offsetParent);
      if (!o.length) return false;
      for (const s of o) { const c = [...s.querySelectorAll('button')].find((b) => /^(إغلاق|إلغاء)$/.test((b.textContent || '').trim())); if (c) { const r = c.getBoundingClientRect(); window.__cl = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; return true; } }
      return false;
    });
    if (!closed) break;
    const pt = await p.evaluate(() => window.__cl);
    if (pt) await p.mouse.click(pt.x, pt.y);
    await sleep(900);
  }
  await p.screenshot({ path: '/downloads/v2/DBG-state.png' });
  out.debug = await p.evaluate(() => ({ cards: document.querySelectorAll('.rcard').length, overlays: [...document.querySelectorAll('.overlay')].filter((o) => o.offsetParent).map((o) => (o.innerText || '').slice(0, 60)), body: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 160) }));
  // افتح لوحة المستخدمين لو مقفولة
  const usersBtn = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /مستخدمين/.test(x.textContent || '') || /person_3_fill/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (usersBtn) { await p.mouse.click(usersBtn.x, usersBtn.y); await sleep(1500); }
  // تأكد إننا في الغرفة والقائمة موجودة
  for (let k = 0; k < 6; k++) {
    const ready = await p.evaluate(() => document.querySelectorAll('.zinq').length > 0);
    if (ready) break;
    const cp = await p.evaluate(() => { const c = document.querySelector('.rcard'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (cp) await p.mouse.click(cp.x, cp.y);
    await sleep(1800);
  }
  let rowPt = null;
  for (let k = 0; k < 8 && !rowPt; k++) {
    rowPt = await p.evaluate((nm) => { const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm)); if (!row) return null; const r = row.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, me.name);
    if (!rowPt) await sleep(1000);
  }
  out.rowPt = !!rowPt;
  if (rowPt) {
    let itemPt = null;
    for (let k = 0; k < 4 && !itemPt; k++) {
      await p.mouse.click(rowPt.x, rowPt.y);
      await sleep(1600);
      itemPt = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /عرض الملف الشخصي/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    }
    out.sheetItem = !!itemPt;
    if (itemPt) {
      await p.mouse.click(itemPt.x, itemPt.y);
      await sleep(3000);
      out.profile = await p.evaluate(() => { const el = document.querySelector('.zd7q'); if (!el) return 'MISSING'; const a = getComputedStyle(el, '::after'); return { cls: String(el.className), paint: !!(a.backgroundImage && a.backgroundImage !== 'none') }; });
      // اقفل نافذة الإصدار لو ظهرت فوق البروفايل
      for (let k = 0; k < 3; k++) {
        const pt = await p.evaluate(() => { const b = [...document.querySelectorAll('.zjuq')].find((x) => /الإصدار 2/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
        if (!pt) break;
        await p.mouse.click(pt.x, pt.y);
        await sleep(1000);
      }
      const box = await p.evaluate(() => { const el = document.querySelector('.zd2q') || document.querySelector('.zd7q'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 18), y: Math.max(0, r.y - 18), width: Math.min(560, r.width + 70), height: Math.min(450, r.height + 70) }; });
      if (box) await p.screenshot({ path: '/downloads/v2/PFP-profile-1440.png', clip: box });
      await p.screenshot({ path: '/downloads/v2/PFP-profile-full-1440.png' });
      await p.setViewport({ width: 390, height: 844 });
      await sleep(2000);
      await p.screenshot({ path: '/downloads/v2/PFP-profile-390.png' });
    }
  }
  out.rows = await p.evaluate(() => document.querySelectorAll('.zinq').length);
  out.url = await p.evaluate(() => location.href);
  console.log(JSON.stringify(out, null, 1));
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
