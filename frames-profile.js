const puppeteer = require('puppeteer-core');
const { io } = require('socket.io-client');
const B = 'https://sawalef-v2.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FRAMES = (process.env.FRAMES || 'look_hearts,look_diamond').split(',');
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
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'برو' + String(Date.now() % 9999), gender: 1 }) });
    const j = await r.json();
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  for (const code of FRAMES) {
    await p.evaluate(async (c) => { await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: c }) }); }, code);
    await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
    await sleep(1200);
    await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
    await sleep(2200);
    // اقفل مودال الإصدار
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'متابعة'); if (b) b.click(); });
    await sleep(1000);
    await call(adm, 'pm:send', { peerId: me.id, text: 'خاص ' + code });
    await sleep(800);
    // الخاص
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /الخاص/.test(x.textContent || '')); if (b) b.click(); });
    await sleep(1600);
    const pm = await p.evaluate((args) => {
      const { c, nm } = args;
      const row = [...document.querySelectorAll('.zdlq')].find((x) => (x.textContent || '').includes(nm));
      if (!row) return 'NOROW';
      const el = row.querySelector('.uava');
      if (!el) return 'NOAVA';
      const has = new RegExp('(^|\\s)' + c + '(\\s|$)').test(String(el.className));
      const a = getComputedStyle(el, '::after');
      return (has ? 'cls' : 'noclass') + ((a.backgroundImage && a.backgroundImage !== 'none') ? '+paint' : '+nopaint');
    }, { c: code, nm: me.name });
    await p.evaluate(() => { const b = [...document.querySelectorAll('.overlay button')].find((x) => /إغلاق|رجوع/.test(x.textContent || '')); if (b) b.click(); });
    await sleep(800);
    // البروفايل
    await p.evaluate(() => { const a = document.querySelector('.z5pq'); if (a) a.click(); });
    await sleep(1000);
    const clicked = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').replace(/\s+/g, ' ').trim() === 'ملفي الشخصي'); if (b) { b.click(); return true; } return false; });
    await sleep(2500);
    const prof = await p.evaluate((c) => {
      const el = document.querySelector('.zd7q');
      if (!el) return 'MISSING';
      const has = new RegExp('(^|\\s)' + c + '(\\s|$)').test(String(el.className));
      const a = getComputedStyle(el, '::after');
      return (has ? 'cls' : 'noclass') + ((a.backgroundImage && a.backgroundImage !== 'none') ? '+paint' : '+nopaint');
    }, code);
    const box = await p.evaluate(() => { const el = document.querySelector('.zd2q') || document.querySelector('.zd7q'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 20), y: Math.max(0, r.y - 20), width: Math.min(500, r.width + 60), height: Math.min(400, r.height + 60) }; });
    if (box) await p.screenshot({ path: '/downloads/v2/FRP-' + code + '-1440-profile.png', clip: box });
    await p.screenshot({ path: '/downloads/v2/FRP-' + code + '-1440-full.png' });
    console.log(code, JSON.stringify({ pm, prof, clicked }));
    await p.evaluate(() => { const b = [...document.querySelectorAll('.overlay button')].find((x) => /إغلاق/.test(x.textContent || '')); if (b) b.click(); });
    await sleep(600);
  }
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
