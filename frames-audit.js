const puppeteer = require('puppeteer-core');
const { io } = require('socket.io-client');
const B = 'https://sawalef-v2.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FRAMES = process.argv[2] ? process.argv[2].split(',') : ['look_gold'];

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
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'افحص' + String(Date.now() % 9999), gender: 1 }) });
    const j = await r.json();
    return { id: (j.user || j).id, name: (j.user || j).name };
  });

  const results = [];
  for (const code of FRAMES) {
    const set = await p.evaluate(async (c) => {
      const r = await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: c }) });
      return { status: r.status, body: await r.text() };
    }, code);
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
    await call(adm, 'msg:send', { roomId: 1, text: 'اختبار الإطار ' + code });
    await call(adm, 'pm:send', { peerId: me.id, text: 'خاص ' + code });
    await sleep(2000);

    const probe = await p.evaluate((c) => {
      const info = (el) => {
        if (!el) return null;
        const after = getComputedStyle(el, '::after');
        const before = getComputedStyle(el, '::before');
        const r = el.getBoundingClientRect();
        return {
          cls: String(el.className).slice(0, 60),
          tag: el.tagName,
          w: Math.round(r.width), h: Math.round(r.height),
          afterBg: (after.backgroundImage || '').slice(0, 40),
          afterContent: (after.content || '').slice(0, 10),
          beforeBg: (before.backgroundImage || '').slice(0, 30),
        };
      };
      const pick = (sel) => info(document.querySelector(sel));
      const findFr = (root) => (root ? root.querySelector('.fr, [class*=look_]') : null);
      const composer = document.querySelector('.z4kq');
      const account = document.querySelector('.z1lq');
      const rows = [...document.querySelectorAll('.msg')];
      const own = rows.filter((r) => /افحص/.test(r.textContent || '')).pop();
      const memRow = [...document.querySelectorAll('.z1wq')].find((r) => /admin|أدمن|المالك/.test(r.textContent || ''));
      return {
        composer: info(composer),
        composerFr: info(findFr(composer)),
        account: info(account),
        msgRow: info(own),
        msgFr: info(own ? findFr(own) : null),
        memRow: info(memRow),
        memFr: info(memRow ? findFr(memRow) : null),
        memImg: info(memRow ? memRow.querySelector('img') : null),
        countFr: document.querySelectorAll('.fr').length,
        codes: [...new Set([...document.querySelectorAll('[class*=look_]')].map((e) => (String(e.className).match(/look_[a-z]+/) || [''])[0]))],
      };
    }, code);
    results.push({ code, set: set.status, probe });
    console.log('=== ' + code, JSON.stringify(probe));
  }
  await br.close();
  adm.close();
  require('node:fs').writeFileSync('/tmp/frames-audit.json', JSON.stringify(results, null, 1));
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
