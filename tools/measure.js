#!/usr/bin/env node
// Measure our build: node tools/measure.js <baseUrl> <width> <height> <outPrefix>
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('/workspace/chat-v1/node_modules/puppeteer-core');
const body = fs.readFileSync(path.join(__dirname, 'collect-body.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [base, w, h, outPrefix, edition] = process.argv.slice(2);
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  const p = await b.newPage();
  await p.setViewport({ width: +w, height: +h, deviceScaleFactor: 1, isMobile: +w < 500, hasTouch: +w < 500 });
  await p.goto(base + '/' + (edition ? '?edition=' + edition : ''), { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.querySelector('[data-open=guest]').click());
  await p.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'ضيف1'; });
  await p.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
  await sleep(900);
  await p.evaluate(() => document.querySelector('.room-card .enter-btn').click());
  await sleep(1200);
  for (const t of ['صباح الخير يا جماعة', 'إيه الأخبار النهاردة؟', 'خلينا نتفق على حاجة خفيفة']) {
    await p.evaluate((v) => {
      const i = document.querySelector('#msgInput');
      i.value = v;
      i.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }, t);
    await sleep(900);
  }
  await sleep(800);
  // بوابة: ممنوع ناخد صورة غير والشات نفسه مش موجود
  const gate = await p.evaluate(() => {
    const has = (sel) => !!document.querySelector(sel);
    const vis = (sel) => { const e = document.querySelector(sel); return !!e && e.getBoundingClientRect().width > 0; };
    return {
      roomList: vis('#messages') || vis('.messages'),
      panel: has('#panel') || has('.panel'),
      composer: vis('#composer') || vis('.composer'),
      chatView: !document.querySelector('#chatView') || !document.querySelector('#chatView').classList.contains('hidden'),
    };
  });
  if (!gate.chatView || !gate.roomList || !gate.panel || !gate.composer) {
    throw new Error('NOT IN ROOM: ' + JSON.stringify(gate));
  }
  const data = await p.evaluate(`(() => { ${body} })()`);
  fs.writeFileSync(`${outPrefix}-${w}.json`, JSON.stringify(data, null, 1));
  await p.screenshot({ path: `${outPrefix}-${w}.png` });
  console.log('measured', w, 'elements', data.count, '->', `${outPrefix}-${w}.json`);
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
