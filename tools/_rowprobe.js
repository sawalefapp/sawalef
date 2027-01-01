const p = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await pg.goto(process.argv[2] + '/?edition=dev', { waitUntil: 'networkidle0' });
  await pg.evaluate(() => document.querySelector('[data-open=guest]').click());
  await pg.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'ضيف1'; });
  await pg.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
  await sleep(1000);
  await pg.evaluate(() => { const b = document.querySelector('.room-card .enter-btn'); if (b) b.click(); });
  await sleep(2000);
  const o = await pg.evaluate(() => {
    const rows=[...document.querySelectorAll('.messages > .msg-row')].slice(0,6);
    return rows.map(r=>{const rr=r.getBoundingClientRect(); const av=r.querySelector('.msg-av'); const avr=av?av.getBoundingClientRect():null;
      const n=r.querySelector('.msg-name'), t=r.querySelector('.msg-text'), tm=r.querySelector('.msg-time');
      const cs=(e)=>{if(!e) return null; const c=getComputedStyle(e); return {fs:c.fontSize,fw:c.fontWeight,col:c.color,lh:c.lineHeight,r:[Math.round(e.getBoundingClientRect().x),Math.round(e.getBoundingClientRect().y),Math.round(e.getBoundingClientRect().width),Math.round(e.getBoundingClientRect().height)]}};
      return {cls:r.className, row:[Math.round(rr.x),Math.round(rr.y),Math.round(rr.width),Math.round(rr.height)], av:avr?[Math.round(avr.x),Math.round(avr.y),Math.round(avr.width),Math.round(avr.height)]:null, name:cs(n), text:cs(t), time:cs(tm)};});
  });
  console.log(JSON.stringify(o,null,1));
  await b.close();
})().catch(e=>{console.error('ERR',e.stack);process.exit(1)});
