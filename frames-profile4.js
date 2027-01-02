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
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(2500);

  const tryClick = async (label, selectorFn) => {
    const pt = await p.evaluate(selectorFn, me.name);
    if (!pt) return { label, found: false };
    await p.mouse.click(pt.x, pt.y);
    await sleep(1600);
    const ov = await p.evaluate(() => [...document.querySelectorAll('.overlay')].filter((o) => o.offsetParent).map((o) => (o.innerText || '').replace(/\s+/g, ' ').slice(0, 160)));
    const prof = await p.evaluate(() => { const el = document.querySelector('.zd7q'); if (!el) return 'MISSING'; const a = getComputedStyle(el, '::after'); return { cls: String(el.className), paint: !!(a.backgroundImage && a.backgroundImage !== 'none') }; });
    return { label, found: true, ov, prof };
  };

  const out = [];
  out.push(await tryClick('row-uname', (nm) => {
    const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm));
    const t = row ? (row.querySelector('.uname') || row) : null;
    if (!t) return null; const r = t.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }));
  // اقفل أي شيت
  await p.evaluate(() => { const b = [...document.querySelectorAll('.overlay button')].find((x) => /إغلاق|إلغاء|رجوع/.test(x.textContent || '')); if (b) b.click(); });
  await sleep(700);
  out.push(await tryClick('row-rightclick', async (nm) => {
    const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm));
    if (!row) return null; const r = row.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }));
  const rc = await p.evaluate((nm) => { const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm)); if (!row) return null; const r = row.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, me.name);
  if (rc) { await p.mouse.click(rc.x, rc.y, { button: 'right' }); await sleep(1400); }
  out.push({ label: 'after-rightclick', ov: await p.evaluate(() => [...document.querySelectorAll('.overlay')].filter((o) => o.offsetParent).map((o) => (o.innerText || '').replace(/\s+/g, ' ').slice(0, 160))) });

  // جرّب كارت المستخدم الطائر (hover) ثم اضغط الأفاتار جواه
  const rowPt = await p.evaluate((nm) => { const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm)); if (!row) return null; const r = row.getBoundingClientRect(); return { x: r.x + 24, y: r.y + r.height / 2 }; }, me.name);
  if (rowPt) {
    await p.mouse.move(rowPt.x, rowPt.y);
    await sleep(1500);
    const card = await p.evaluate(() => { const el = document.querySelector('.um-body') || document.querySelector('.um-ava'); if (!el) return null; const a = el.querySelector ? (el.querySelector('img') || el) : el; const r = a.getBoundingClientRect(); return { cls: String((el.closest('.um-head') || el).className), x: r.x + r.width / 2, y: r.y + r.height / 2, hasAva: !!document.querySelector('.um-ava') }; });
    out.push({ label: 'hover-card', card });
    if (card && card.hasAva) {
      const avaPt = await p.evaluate(() => { const el = document.querySelector('.um-ava'); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await p.mouse.click(avaPt.x, avaPt.y);
      await sleep(2200);
      out.push({ label: 'after-card-click', ov: await p.evaluate(() => [...document.querySelectorAll('.overlay')].filter((o) => o.offsetParent).map((o) => (o.innerText || '').replace(/\s+/g, ' ').slice(0, 160))), prof: await p.evaluate(() => { const el = document.querySelector('.zd7q'); if (!el) return 'MISSING'; const a = getComputedStyle(el, '::after'); return { cls: String(el.className), paint: !!(a.backgroundImage && a.backgroundImage !== 'none') }; }) });
      const box = await p.evaluate(() => { const el = document.querySelector('.zd2q') || document.querySelector('.zd7q'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 18), y: Math.max(0, r.y - 18), width: Math.min(540, r.width + 60), height: Math.min(440, r.height + 60) }; });
      if (box) await p.screenshot({ path: '/downloads/v2/PF2-profile-1440.png', clip: box });
      await p.screenshot({ path: '/downloads/v2/PF2-profile-full-1440.png' });
      await p.setViewport({ width: 390, height: 844 });
      await sleep(1800);
      await p.screenshot({ path: '/downloads/v2/PF2-profile-390.png' });
    }
  }
  console.log(JSON.stringify(out, null, 1));
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
