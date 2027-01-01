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
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'دومب' + String(Date.now() % 9999), gender: 1 }) });
    const j = await r.json();
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_ice' }) });
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
  await sleep(2500);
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
  await call(adm, 'msg:send', { roomId: 1, text: 'دومب ' + me.name });
  await call(adm, 'pm:send', { peerId: me.id, text: 'خاص دومب' });
  await sleep(2500);
  const dump = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('.msg')].slice(-8).map((r) => {
      const a = r.querySelector('.mava');
      const n = r.querySelector('.mname');
      return { who: a ? a.getAttribute('aria-label') : null, cls: a ? String(a.className) : null, name: n ? n.textContent.trim().slice(0, 14) : null };
    });
    const allAva = [...document.querySelectorAll('[class*=ava], .uava, img')].slice(0, 0);
    const sideRows = [...document.querySelectorAll('button')].filter((b) => b.querySelector('img') && b.className).map((b) => ({ cls: String(b.className).slice(0, 40), img: b.querySelector('img').className, txt: (b.textContent || '').trim().slice(0, 14) })).slice(0, 10);
    return {
      rows,
      composer: (document.querySelector('.z4kq') || {}).outerHTML,
      account: (document.querySelector('.z1lq') || {}).outerHTML,
      sideRows,
      frAll: [...document.querySelectorAll('.fr')].map((e) => e.tagName + '.' + String(e.className).slice(0, 40)),
    };
  });
  console.log(JSON.stringify(dump, null, 1));
  await p.screenshot({ path: '/downloads/v2/FR-diag-1440.png' });
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
