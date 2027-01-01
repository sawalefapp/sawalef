const p = require('/workspace/chat-v1/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PROPS = ['backgroundColor','backgroundImage','borderTopWidth','borderTopStyle','borderTopColor','borderBottomWidth','borderBottomStyle','borderBottomColor','borderLeftWidth','borderLeftColor','borderRightWidth','borderRightColor','borderRadius','boxShadow','fontFamily','fontSize','fontWeight','fontStyle','lineHeight','color','paddingTop','paddingRight','paddingBottom','paddingLeft','marginTop','marginRight','marginBottom','marginLeft','height','width','display','gap','textAlign','direction','letterSpacing','opacity','textShadow','filter','backdropFilter','outlineColor','outlineWidth','outlineStyle','flexDirection','alignItems','justifyContent','overflow','position','zIndex'];
(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const pg = await b.newPage();
    await pg.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
    await pg.goto('https://chat.codely360.com/', { waitUntil: 'networkidle2', timeout: 60000 });
    await sleep(1500);
    try { await pg.evaluate(() => { const c = document.querySelector('.rcard'); if (c) c.click(); }); } catch (e) {}
    await sleep(2500);
    const html = await pg.evaluate(() => document.documentElement.outerHTML);
    fs.writeFileSync(`/workspace/chat-v1/docs/reference/their-files/chat-view-${w}.html`, html);
    const data = await pg.evaluate((PROPS) => {
      const out = [];
      document.querySelectorAll('*').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        if (r.bottom < 0 || r.top > innerHeight) return;
        const c = getComputedStyle(el); const props = {};
        for (const k of PROPS) props[k] = c[k];
        out.push({ tag: el.tagName.toLowerCase(), cls: el.className && el.className.toString ? el.className.toString() : '',
          id: el.id || '', rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
          text: (el.textContent || '').trim().slice(0, 60), props });
      });
      return out;
    }, PROPS);
    fs.writeFileSync(`/tmp/their-computed-${w}.json`, JSON.stringify({ viewport: w, elements: data }));
    console.log('saved', w, 'elements', data.length, 'html', html.length);
    await pg.close();
  }
  await b.close();
})().catch(e => { console.error('ERR', e.stack); process.exit(1); });
