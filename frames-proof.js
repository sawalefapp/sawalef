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
  const res = {};

  const enterRoom = async () => {
    await p.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); });
    await sleep(2500);
  };
  const modalOpen = async () => p.evaluate(() => !!document.querySelector('[aria-label="اختيار إصدار الشات"]'));

  await p.goto(B + '/', { waitUntil: 'networkidle2', timeout: 90000 });
  const me = await p.evaluate(async () => {
    const r = await fetch('/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'اثبات' + String(Date.now() % 9999), gender: 1 }) });
    const j = await r.json();
    await fetch('/api/shop/frame', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'look_hearts' }) });
    return { id: (j.user || j).id, name: (j.user || j).name };
  });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1500);
  await enterRoom();
  await sleep(2500);
  res.firstLoadModal = await modalOpen();
  await p.screenshot({ path: '/downloads/v2/PROOF-modal-first.png' });

  // اختيار «متابعة» (الإصدار المطوّر) بضغطة حقيقية
  const chosen = await p.evaluate(() => {
    const b = [...document.querySelectorAll('.zjuq')].find((x) => /الإصدار 2/.test(x.textContent || ''));
    if (!b) return false;
    const r = b.getBoundingClientRect();
    window.__pick = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    return true;
  });
  if (chosen) { const pt = await p.evaluate(() => window.__pick); await p.mouse.click(pt.x, pt.y); }
  await sleep(1800);
  res.afterPickModal = await modalOpen();
  res.serverVer = await p.evaluate(async () => (await fetch('/api/me', { credentials: 'include' })).json().then((j) => (j.user || j).chatVer));
  res.cookie = await p.evaluate(() => (document.cookie.match(/nx_ver=[a-z]+/) || [''])[0]);

  // ريلود: النافذة ما تظهرش
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(2500);
  await enterRoom();
  await sleep(2500);
  res.secondLoadModal = await modalOpen();

  // نمسح localStorage (زي متصفح تاني) — الكوكي لازم يفتكرها
  await p.evaluate(() => { try { localStorage.removeItem('codely-ver'); } catch (e) {} });
  await p.reload({ waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(2500);
  await enterRoom();
  await sleep(2500);
  res.thirdLoadModal = await modalOpen();
  res.lsAfterCookie = await p.evaluate(() => { try { return localStorage.getItem('codely-ver'); } catch (e) { return 'ERR'; } });

  // صور: قائمة الأعضاء + صف الرسالة + الشريط السفلي
  await call(adm, 'pm:send', { peerId: me.id, text: 'خاص إثبات' });
  await sleep(500);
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
  await sleep(2000);

  const boxes = await p.evaluate((nm) => {
    const row = [...document.querySelectorAll('.zinq')].find((x) => (x.textContent || '').includes(nm));
    const memRow = row ? row.getBoundingClientRect() : null;
    const mine = [...document.querySelectorAll('.msg')].filter((x) => { const a = x.querySelector('.mava'); return a && (a.getAttribute('aria-label') || '') === nm; }).pop();
    const msgRow = mine ? mine.getBoundingClientRect() : null;
    return {
      member: memRow ? { x: Math.max(0, memRow.x - 10), y: Math.max(0, memRow.y - 26), width: Math.min(400, memRow.width + 30), height: memRow.height + 40 } : null,
      msg: msgRow ? { x: Math.max(0, msgRow.x - 8), y: Math.max(0, msgRow.y - 8), width: Math.min(700, msgRow.width + 30), height: msgRow.height + 16 } : null,
      bottom: (() => { const el = document.querySelector('.z5oq'); if (!el) return null; const r = el.getBoundingClientRect(); const y = Math.max(0, r.y - 8); return { x: 0, y, width: 1440, height: Math.min(900 - y, 110) }; })(),
    };
  }, me.name);
  for (const [k, b] of Object.entries(boxes)) if (b) await p.screenshot({ path: '/downloads/v2/PROOF-' + k + '-1440.png', clip: b });

  // البروفايل 1440
  const accBox = await p.evaluate(() => { const a = document.querySelector('.z5pq'); if (!a) return null; const r = a.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (accBox) await p.mouse.click(accBox.x, accBox.y);
  await sleep(1500);
  const profPoint = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /ملفي الشخصي/.test(x.textContent || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (profPoint) await p.mouse.click(profPoint.x, profPoint.y);
  await sleep(2600);
  res.profileState = await p.evaluate(() => {
    const el = document.querySelector('.zd7q');
    if (!el) return 'MISSING';
    const a = getComputedStyle(el, '::after');
    return { cls: String(el.className), paint: !!(a.backgroundImage && a.backgroundImage !== 'none') };
  });
  const pBox = await p.evaluate(() => { const el = document.querySelector('.zd2q') || document.querySelector('.zd7q'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 24), y: Math.max(0, r.y - 24), width: Math.min(520, r.width + 80), height: Math.min(420, r.height + 80) }; });
  if (pBox) await p.screenshot({ path: '/downloads/v2/PROOF-profile-1440.png', clip: pBox });
  await p.screenshot({ path: '/downloads/v2/PROOF-profile-full-1440.png' });
  await p.setViewport({ width: 390, height: 844 });
  await sleep(1800);
  await p.screenshot({ path: '/downloads/v2/PROOF-profile-390.png' });
  await p.screenshot({ path: '/downloads/v2/PROOF-room-390.png' });
  console.log(JSON.stringify(res, null, 1));
  await br.close(); adm.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
