const p = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2];
(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const pg = await b.newPage();
    await pg.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
    await pg.goto(base + '/?edition=dev', { waitUntil: 'networkidle0' });
    await pg.evaluate(() => document.querySelector('[data-open=guest]').click());
    await pg.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'ضيف1'; });
    await pg.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
    await sleep(1100);
    await pg.evaluate(() => { const b = document.querySelector('.room-card .enter-btn'); if (b) b.click(); });
    await sleep(2200);
    await pg.screenshot({ path: `/downloads/theme-${w}.png` });
    await pg.close();
  }
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
