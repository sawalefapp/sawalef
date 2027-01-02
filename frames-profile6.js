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
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'بروف' + String(Date.now() % 999), gender: 1 }) });
    const j = await r.json();
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_galaxy' }) });
    try { localStorage.setItem('codely-ver', 'adv'); } catch (e) {}
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(2000);
  const out = {};
  // اقفل أي شيت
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
    await sleep(800);
  }
  // ابعت رسالة
  await p.evaluate(async (nm) => {
    const ta = document.querySelector('textarea, input[placeholder*="رسالة"]');
    if (!ta) return;
    const proto = ta.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(ta, 'أنا ' + nm);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }, me.name);
  await sleep(500);
  const sendPt = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /arrow_up_circle_fill/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (sendPt) await p.mouse.click(sendPt.x, sendPt.y);
  await sleep(2200);
  // كليك يمين على صف رسالتي
  const msgPt = await p.evaluate((nm) => {
    const mine = [...document.querySelectorAll('.msg')].filter((x) => { const a = x.querySelector('.mava'); return a && (a.getAttribute('aria-label') || '') === nm; }).pop();
    if (!mine) return null; const r = mine.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, me.name);
  out.msgPt = !!msgPt;
  if (msgPt) {
    await p.mouse.click(msgPt.x, msgPt.y, { button: 'right' });
    await sleep(1500);
    out.menu = await p.evaluate(() => [...document.querySelectorAll('.overlay')].filter((o) => o.offsetParent).map((o) => (o.innerText || '').replace(/\s+/g, ' ').slice(0, 160)));
    const profPt = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /عرض الملف الشخصي/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    out.profItem = !!profPt;
    if (profPt) {
      await p.mouse.click(profPt.x, profPt.y);
      await sleep(3000);
      out.profile = await p.evaluate(() => { const el = document.querySelector('.zd7q'); if (!el) return 'MISSING'; const a = getComputedStyle(el, '::after'); return { cls: String(el.className), paint: !!(a.backgroundImage && a.backgroundImage !== 'none') }; });
      const box = await p.evaluate(() => { const el = document.querySelector('.zd2q') || document.querySelector('.zd7q'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 18), y: Math.max(0, r.y - 18), width: Math.min(560, r.width + 70), height: Math.min(460, r.height + 70) }; });
      if (box) await p.screenshot({ path: '/downloads/v2/PFX-profile-1440.png', clip: box });
      await p.screenshot({ path: '/downloads/v2/PFX-profile-full-1440.png' });
      await p.setViewport({ width: 390, height: 844 });
      await sleep(2000);
      await p.screenshot({ path: '/downloads/v2/PFX-profile-390.png' });
    }
  }
  console.log(JSON.stringify(out, null, 1));
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
