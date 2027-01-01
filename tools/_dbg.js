const p = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2];
const S = {tb:'#tbMail .f7-icons', tbBtn:'#tbMail', icons:'.tb-icons', mcperson:'#meCard .mc-av-sm',
  mccoin:'#meCard .mc-cur', mcdollar:'#meCard .mc-gold .f7-icons', mic:'#micTool .ct-mic', toolbar:'#composer .c-toolbar'};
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
  const o = await pg.evaluate((S) => {
    const out = {};
    for (const k in S) { const e = document.querySelector(S[k]); if (!e) { out[k] = null; continue; }
      const r = e.getBoundingClientRect(); const c = getComputedStyle(e);
      out[k] = { r: [r.x, r.y, r.width, r.height], w: c.width, h: c.height, disp: c.display, flex: c.flex,
        pad: c.padding, box: c.boxSizing, minw: c.minWidth, maxw: c.maxWidth, ov: c.overflow }; }
    return out;
  }, S);
  console.log(JSON.stringify(o, null, 1));
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
