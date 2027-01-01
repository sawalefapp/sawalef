const p = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2];
(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox','--disable-dev-shm-usage','--font-render-hinting=none'] });
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const pg = await b.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(String(e.message).slice(0,160)));
    await pg.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
    await pg.goto(base + '/?edition=dev', { waitUntil: 'networkidle0' });
    await pg.evaluate(() => { const e = document.querySelector('[data-open=guest]'); if (e) e.click(); });
    await sleep(150);
    await pg.evaluate(() => { const i = document.querySelector('#guestForm [name=nickname]'); if (i) i.value = 'ضيف1'; });
    await pg.evaluate(() => { const f = document.querySelector('#guestForm button[type=submit]'); if (f) f.click(); });
    await sleep(1600);
    await pg.evaluate(() => { const e = document.querySelector('.room-card .enter-btn'); if (e) e.click(); });
    await sleep(2000);
    await pg.evaluate(() => { document.querySelectorAll('.scrim.on').forEach(s => s.classList.remove('on')); });
    await pg.screenshot({ path: `/downloads/o-${w}.png`, fullPage: true });
    const box = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      rows: document.querySelectorAll('#messages .msg').length, users: document.querySelectorAll('#userList .z2eq').length }));
    console.log(w, JSON.stringify(box), errs.length ? 'ERRS ' + errs.join(' | ') : 'no js errors');
    await pg.close();
  }
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
