const p = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2];
(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await pg.goto(base + '/?edition=dev', { waitUntil: 'networkidle0' });
  await pg.evaluate(() => document.querySelector('[data-open=guest]').click());
  await pg.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'ضيف1'; });
  await pg.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
  await sleep(900);
  await pg.evaluate(() => { const b = document.querySelector('.room-card .enter-btn'); if (b) b.click(); });
  await sleep(1500);
  const o = await pg.evaluate(() => {
    const g = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect();
      return [ +r.x.toFixed(2), +r.y.toFixed(2), +r.width.toFixed(2), +r.height.toFixed(2) ]; };
    return { card: g('#meCard'), name: g('#meCard .mc-name'), sub: g('#meCard .mc-sub'), person: g('#meCard .mc-av-sm'),
      coin: g('#meCard .mc-cur'), dollar: g('#meCard .mc-gold'), gear: g('#meCard .mc-gear') };
  });
  console.log(JSON.stringify(o));
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
