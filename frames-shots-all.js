const puppeteer = require('puppeteer-core');
const { io } = require('socket.io-client');
const B = 'https://sawalef-v2.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FRAMES = (process.env.FRAMES || 'look_sunset,look_hearts,look_platinum,look_diamond').split(',');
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
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'شكل' + String(Date.now() % 9999), gender: 1 }) });
    const j = await r.json();
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  const out = {};
  for (const code of FRAMES) {
    await p.evaluate(async (c) => { await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: c }) }); }, code);
    await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
    await sleep(1200);
    await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
    await sleep(2200);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'متابعة'); if (b) b.click(); });
    await sleep(800);
    await call(adm, 'pm:send', { peerId: me.id, text: 'خاص ' + code });
    await sleep(600);
    try {
      await p.evaluate(async (nm) => {
        const ta = document.querySelector('textarea, input[placeholder*="رسالة"]');
        if (!ta) return;
        const proto = ta.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(ta, 'أنا ' + nm);
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }, me.name);
      await sleep(400);
      await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /arrow_up_circle_fill/.test(x.textContent || '')); if (b) b.click(); });
    } catch { /* */ }
    await sleep(1800);

    // قائمة الخاص
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /الخاص/.test(x.textContent || '')); if (b) b.click(); });
    await sleep(1800);
    const pm = await p.evaluate((c) => {
      const el = document.querySelector('.zdlq .uava');
      if (!el) return 'MISSING';
      const has = new RegExp('(^|\\s)' + c + '(\\s|$)').test(String(el.className));
      const a = getComputedStyle(el, '::after');
      return (has ? 'cls' : 'noclass') + ((a.backgroundImage && a.backgroundImage !== 'none') ? '+paint' : '+nopaint');
    }, code);
    const pmBox = await p.evaluate(() => { const el = document.querySelector('.zdlq'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 40), width: Math.min(420, r.width + 30), height: Math.min(300, r.height + 70) }; });
    if (pmBox) await p.screenshot({ path: '/downloads/v2/FRV-' + code + '-1440-pm.png', clip: pmBox });
    await p.evaluate(() => { const b = [...document.querySelectorAll('.overlay button')].find((x) => /إغلاق|رجوع/.test(x.textContent || '')); if (b) b.click(); });
    await sleep(700);

    // البروفايل
    await p.evaluate(() => { const a = document.querySelector('.z5pq'); if (a) a.click(); });
    await sleep(900);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').replace(/\s+/g, ' ').trim() === 'ملفي الشخصي'); if (b) b.click(); });
    await sleep(2200);
    const prof = await p.evaluate((c) => {
      const el = document.querySelector('.zd7q');
      if (!el) return 'MISSING';
      const has = new RegExp('(^|\\s)' + c + '(\\s|$)').test(String(el.className));
      const a = getComputedStyle(el, '::after');
      return (has ? 'cls' : 'noclass') + ((a.backgroundImage && a.backgroundImage !== 'none') ? '+paint' : '+nopaint');
    }, code);
    await p.screenshot({ path: '/downloads/v2/FRV-' + code + '-1440-profile.png' });
    await p.evaluate(() => { const b = [...document.querySelectorAll('.overlay button')].find((x) => /إغلاق/.test(x.textContent || '')); if (b) b.click(); });
    await sleep(600);

    // صور الأماكن الأربعة على 1440
    const boxes = await p.evaluate(() => {
      const grab = (sel, pad) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.width + pad * 2, height: r.height + pad * 2 }; };
      const mem = [...document.querySelectorAll('.zinq')].find((x) => /شكل/.test(x.textContent || ''));
      const memR = mem ? mem.getBoundingClientRect() : null;
      const mine = [...document.querySelectorAll('.msg')].filter((x) => { const a = x.querySelector('.mava'); return a && a.getAttribute('aria-label') && /شكل/.test(a.getAttribute('aria-label')); }).pop();
      const msgR = mine ? mine.getBoundingClientRect() : null;
      return {
        member: memR ? { x: Math.max(0, memR.x - 6), y: Math.max(0, memR.y - 30), width: Math.min(380, memR.width + 20), height: memR.height + 40 } : null,
        msg: msgR ? { x: Math.max(0, msgR.x - 6), y: Math.max(0, msgR.y - 6), width: Math.min(620, msgR.width + 20), height: msgR.height + 12 } : null,
        bottom: (() => { const el = document.querySelector('.z5oq'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: 0, y: Math.max(0, r.y - 10), width: 1440, height: Math.min(900 - Math.max(0, r.y - 10), 120) }; })(),
      };
    });
    for (const [k, box] of Object.entries(boxes)) {
      if (box) await p.screenshot({ path: '/downloads/v2/FRV-' + code + '-1440-' + k + '.png', clip: box });
    }
    await p.screenshot({ path: '/downloads/v2/FRV-' + code + '-1440-room.png' });

    // 390
    await p.setViewport({ width: 390, height: 844 });
    await sleep(1800);
    await p.screenshot({ path: '/downloads/v2/FRV-' + code + '-390-room.png' });
    out[code] = { pm, prof };
    await p.setViewport({ width: 1440, height: 900 });
    await sleep(800);
    console.log(code, JSON.stringify({ pm, prof }));
  }
  await br.close(); adm.close();
  console.log(JSON.stringify(out));
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
