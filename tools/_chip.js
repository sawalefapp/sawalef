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
  await sleep(1800);
  const o = await pg.evaluate(() => {
    const e = document.querySelector('#composerAvatar'); const r = e.getBoundingClientRect(); const c = getComputedStyle(e);
    return { rect:[r.x,r.y,r.width,r.height], pad:c.padding, bor:c.borderTopWidth, box:c.boxSizing, bgc:c.backgroundColor,
      bgi:c.backgroundImage.slice(0,40), clip:c.backgroundClip, origin:c.backgroundOrigin, size:c.backgroundSize, kids:e.children.length };
  });
  console.log(JSON.stringify(o));
  await pg.screenshot({ path: '/tmp/chip.png', clip: { x: 20, y: 822, width: 70, height: 70 } });
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
