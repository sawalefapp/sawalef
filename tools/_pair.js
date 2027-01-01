const p = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2];
const S = {
  mail:'#tbMail .f7-icons', bell:'#tbBell .f7-icons', pin:'#tbProfile .f7-icons',
  gift:'#tbStore .f7-icons', gear:'#tbSettings .f7-icons',
  bubble:'.rtab .rt-dot', people:'.p-tabs .p-tab .tab-people',
  mcperson:'#meCard .mc-av-sm', mccoin:'#meCard .mc-cur',
  mcgear:'#meCard .mc-gear .f7-icons', mcdollar:'#meCard .mc-gold .f7-icons',
  search:'.p-search .sb-ico', mic:'#micTool .ct-mic', smiley:'#emojiBtn .ct-smiley',
  doc:'#camTool .ct-doc', memberact:'#userList .user-row .act .f7-icons',
};
(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  const out = {};
  for (const [w, h] of [[1440, 900]]) {
    const pg = await b.newPage();
    await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await pg.goto(base + '/?edition=dev', { waitUntil: 'networkidle0' });
    await pg.evaluate(() => document.querySelector('[data-open=guest]').click());
    await pg.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'ضيف1'; });
    await pg.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
    await sleep(1000);
    await pg.evaluate(() => { const b = document.querySelector('.room-card .enter-btn'); if (b) b.click(); });
    await sleep(2000);
    out.rects = await pg.evaluate((S) => {
      const o = {};
      for (const k in S) {
        const e = document.querySelector(S[k]);
        if (!e) { o[k] = null; continue; }
        const r = e.getBoundingClientRect(); const c = getComputedStyle(e);
        o[k] = { r: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
          fs: c.fontSize, bg: c.backgroundImage.slice(0, 30), bgs: c.backgroundSize, txt: (e.textContent || '').trim().slice(0, 14) };
      }
      return o;
    }, S);
    await pg.screenshot({ path: '/tmp/ours-1440.png' });
    await pg.close();
  }
  console.log(JSON.stringify(out));
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
