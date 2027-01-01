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
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_royal' }) });
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(2500);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'متابعة'); if (b) b.click(); });
  await sleep(1000);
  // افتح ملفي من قائمة الحساب
  const opened = await p.evaluate(() => {
    const acc = document.querySelector('.z5pq');
    if (acc) acc.click();
    return !!acc;
  });
  await sleep(1200);
  const menu = await p.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 14));
  const clicked = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /ملفي الشخصي/.test(x.textContent || ''));
    if (b) { b.click(); return true; } return false;
  });
  await sleep(2500);
  const dump = await p.evaluate(() => {
    const short = (el, n = 700) => (el ? el.outerHTML.replace(/\s+/g, ' ').slice(0, n) : null);
    const ov = [...document.querySelectorAll('.overlay')].filter((o) => o.offsetParent).pop();
    const imgs = ov ? [...ov.querySelectorAll('img')].slice(0, 4).map((i) => ({ cls: String(i.className), parent: String(i.parentElement.className).slice(0, 50), src: i.getAttribute('src').slice(0, 40) })) : [];
    return { panel: short(ov, 900), imgs };
  });
  console.log(JSON.stringify({ opened, menu, clicked, dump }, null, 1));
  await p.screenshot({ path: '/downloads/v2/FR-diag3-1440.png' });
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
