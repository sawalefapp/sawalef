const puppeteer = require('puppeteer-core');
const { io } = require('socket.io-client');
const B = 'https://sawalef-v2.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ONLY = process.env.FRAMES ? process.env.FRAMES.split(',') : null;
const ALL = ['look_sunset', 'look_gold', 'look_neon', 'look_flame', 'look_ice', 'look_royal', 'look_hearts', 'look_leaves', 'look_rainbow', 'look_energy', 'look_aurora', 'look_emerald', 'look_platinum', 'look_stars', 'look_galaxy', 'look_diamond'];
const FRAMES = ONLY || ALL;
const W = Number(process.env.W || 1440), H = Number(process.env.H || 900);
const FULL = process.env.FULL === '1';

(async () => {
  const DT = 'n1Ul2CcDs0NgLwFwPZvdTOexyeLunJ3S';
  const adm = io(B, { transports: ['websocket'], auth: { dt: DT } });
  const call = (sk, ev, p) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout ' + ev)), 15000); sk.emit(ev, p, (a) => { clearTimeout(t); res(a); }); });
  await new Promise((r) => adm.on('connect', r));
  await call(adm, 'room:join', { roomId: 1 });
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await br.newPage();
  await p.setViewport({ width: W, height: H });
  await p.goto(B + '/', { waitUntil: 'networkidle2', timeout: 90000 });
  const me = await p.evaluate(async () => {
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'فحص' + String(Date.now() % 9999), gender: 1 }) });
    const j = await r.json();
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  const rows = [];
  for (const code of FRAMES) {
    await p.evaluate(async (c) => { await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: c }) }); }, code);
    await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
    await sleep(1200);
    await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
    await sleep(2200);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'متابعة'); if (b) b.click(); });
    await sleep(900);
    await call(adm, 'msg:send', { roomId: 1, text: 'فحص ' + code });
    await sleep(600);
    // ابعت رسالة أنا كمان عشان صف الرسالة بتاعي
    try {
      await p.evaluate(async (nm) => {
        const ta = document.querySelector('textarea, input[placeholder*="رسالة"]');
        if (ta) {
          const set = Object.getOwnPropertyDescriptor(ta.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set;
          set.call(ta, 'أنا ' + nm);
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        }
      }, me.name);
      await sleep(300);
      const btn = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /arrow_up_circle_fill/.test(x.textContent || '')); if (b) { b.click(); return true; } return false; });
    } catch { /* */ }
    await sleep(1800);
    const r = await p.evaluate((args) => {
      const { c, myName } = args;
      const state = (el) => {
        if (!el) return 'MISSING';
        const cls = String(el.className);
        const has = new RegExp('(^|\\s)' + c + '(\\s|$)').test(cls);
        const after = getComputedStyle(el, '::after');
        const painted = (after.backgroundImage && after.backgroundImage !== 'none') || (after.boxShadow && after.boxShadow !== 'none');
        return (has ? 'cls' : 'noclass') + (painted ? '+paint' : '+nopaint');
      };
      const q = (s) => document.querySelector(s);
      const mine = [...document.querySelectorAll('.msg')].filter((x) => { const a = x.querySelector('.mava'); return a && a.getAttribute('aria-label') === myName; }).pop();
      const memRow = [...document.querySelectorAll('.zinq')].find((x) => /فحص/.test(x.textContent || ''));
      return {
        msg: state(mine && mine.querySelector('.mava')),
        member: state(memRow && memRow.querySelector('.uava')),
        composer: state(q('.z4kq')),
        composerRing: (() => { const b = q('.z4kq'); if (!b) return 'MISSING'; const inner = b.querySelector('span.fr') || b; const s = getComputedStyle(inner, '::after'); return s.backgroundImage && s.backgroundImage !== 'none' ? 'ring' : 'noring'; })(),
        account: state(q('.z5pq') || q('.z1lq')),
      };
    }, { c: code, myName: me.name });
    rows.push({ code, ...r });
    console.log(code, JSON.stringify(r));
  }
  await br.close(); adm.close();
  require('node:fs').writeFileSync('/tmp/frames3-' + W + '.json', JSON.stringify(rows, null, 1));
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
