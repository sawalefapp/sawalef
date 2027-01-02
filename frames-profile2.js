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
  await p.evaluate(async () => {
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'بروف' + String(Date.now() % 9999), gender: 1 }) });
    await r.json();
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_diamond' }) });
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(2500);
  const out = {};
  out.menuBtn = await p.evaluate(() => {
    const b = document.querySelector('.zgwq') || [...document.querySelectorAll('button')].find((x) => /line_horizontal_3/.test(x.textContent || ''));
    if (!b) return false;
    const r = b.getBoundingClientRect();
    window.__mb = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    return true;
  });
  if (out.menuBtn) { const pt = await p.evaluate(() => window.__mb); await p.mouse.click(pt.x, pt.y); }
  await sleep(1500);
  out.menuItems = await p.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim()).filter((t) => /ملفي|أصدقاء|المتجر/.test(t)).slice(0, 6));
  const profPt = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /ملفي الشخصي/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (profPt) await p.mouse.click(profPt.x, profPt.y);
  await sleep(2800);
  out.profile = await p.evaluate(() => { const el = document.querySelector('.zd7q'); if (!el) return 'MISSING'; const a = getComputedStyle(el, '::after'); return { cls: String(el.className), paint: !!(a.backgroundImage && a.backgroundImage !== 'none') }; });
  const box = await p.evaluate(() => { const el = document.querySelector('.zd2q') || document.querySelector('.zd7q'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 20), y: Math.max(0, r.y - 20), width: Math.min(540, r.width + 60), height: Math.min(440, r.height + 60) }; });
  if (box) await p.screenshot({ path: '/downloads/v2/PROOF6-profile-1440.png', clip: box });
  await p.screenshot({ path: '/downloads/v2/PROOF6-profile-full-1440.png' });
  await p.setViewport({ width: 390, height: 844 });
  await sleep(2000);
  await p.screenshot({ path: '/downloads/v2/PROOF6-profile-390.png' });
  console.log(JSON.stringify(out, null, 1));
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
