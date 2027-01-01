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
    await sleep(1000);
    await pg.evaluate(() => { const b = document.querySelector('.room-card .enter-btn'); if (b) b.click(); });
    await sleep(1800);
    await pg.evaluate(() => { document.documentElement.style.scrollBehavior='auto'; });
    const rows = await pg.evaluate(() => {
      const out = [];
      document.querySelectorAll('i, .rt-dot, .ct-mic, .ct-smiley, .ct-doc, .avatar, .mc-gear, .mc-gold, .search-box i, .p-tab i').forEach(el => {
        const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return;
        if (r.bottom < 0 || r.top > innerHeight) return;
        const cs = getComputedStyle(el);
        out.push({ tag: el.tagName, id: el.id, cls: el.className.toString().slice(0, 36),
          par: el.parentElement ? (el.parentElement.id || el.parentElement.className.toString().slice(0, 22)) : '',
          parpar: el.parentElement && el.parentElement.parentElement ? (el.parentElement.parentElement.id || el.parentElement.parentElement.className.toString().slice(0,18)) : '',
          text: (el.textContent || '').trim().slice(0, 16),
          rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
          fs: cs.fontSize, bgi: cs.backgroundImage === 'none' ? 'none' : cs.backgroundImage.slice(0, 22) });
      });
      return out;
    });
    rows.sort((a, b) => a.rect[1] - b.rect[1] || a.rect[0] - b.rect[0]);
    console.log('=====', w);
    rows.forEach(r => console.log(JSON.stringify(r)));
    await pg.screenshot({ path: `/tmp/ours-${w}.png` });
    await pg.close();
  }
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
