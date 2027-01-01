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
  for (const sz of ['19px 19px','20px 20px','21px 21px','22px 22px']) {
    await pg.evaluate((sz) => { document.querySelectorAll('#tbMail .f7-icons,#tbBell .f7-icons').forEach(e => { e.style.setProperty('background-size', sz, 'important'); }); }, sz);
    await sleep(150);
    await pg.screenshot({ path: '/tmp/try-' + sz.replace(/\s/g,'_') + '.png', clip: { x: 1209, y: 9, width: 32, height: 28 } });
    await pg.screenshot({ path: '/tmp/tryb-' + sz.replace(/\s/g,'_') + '.png', clip: { x: 1247, y: 9, width: 32, height: 28 } });
  }
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
