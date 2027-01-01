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
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'دومب' + String(Date.now() % 9999), gender: 1 }) });
    await r.json();
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_diamond' }) });
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(2500);
  // اقفل مودال الإصدار: اختار «متابعة»
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'متابعة'); if (b) b.click(); });
  await sleep(1200);
  for (let k = 0; k < 4; k++) {
    const closed = await p.evaluate(() => {
      const o = [...document.querySelectorAll('.overlay')].filter((x) => x.offsetParent);
      if (!o.length) return false;
      for (const s of o) { const c = [...s.querySelectorAll('button')].find((b) => /^(إلغاء|إغلاق)$/.test((b.textContent || '').trim())); if (c) { c.click(); return true; } }
      return false;
    });
    if (!closed) break;
    await sleep(600);
  }
  const dump = await p.evaluate(() => {
    const short = (el, n = 600) => (el ? el.outerHTML.replace(/\s+/g, ' ').slice(0, n) : null);
    // ابحث عن حاوية قائمة الأعضاء: العنصر اللي فيه زر فيه كلمة «مستخدمين»
    const tab = [...document.querySelectorAll('button')].find((b) => /مستخدمين/.test(b.textContent || ''));
    const panel = tab ? tab.closest('aside') || tab.closest('div[class]').parentElement : null;
    const rows = [...document.querySelectorAll('.zl6q, .z1wq, [class*=rk-]')].slice(0, 3);
    return {
      tab: tab ? String(tab.className) : null,
      panelCls: panel ? String(panel.className) : null,
      panelHtml: short(panel, 1200),
      rowSample: rows.map((r) => short(r, 260)),
      composer: short(document.querySelector('.z4kq'), 300),
      accountBtn: short(document.querySelector('.z1lq'), 300),
      headerBtns: [...document.querySelectorAll('header button')].map((b) => String(b.className).slice(0, 30)),
    };
  });
  console.log(JSON.stringify(dump, null, 1));
  await p.screenshot({ path: '/downloads/v2/FR-diag2-1440.png' });
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
