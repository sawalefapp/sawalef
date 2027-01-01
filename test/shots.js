'use strict';
// Dev helper: quick screenshots of each screen for design review.
// node test/shots.js  (server must run on BASE_URL)
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3300';
const OUT = process.env.OUT || '/tmp/shots3';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fill(page, sel, v) {
  await page.$eval(sel, (e, val) => { e.value = val; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
}
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name) }); console.log('shot', name); }

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });

  const ctx = await browser.createBrowserContext();
  const desk = await ctx.newPage();
  await desk.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await desk.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await sleep(500);
  await shot(desk, 'entry-1440.png');

  const ctxM = await browser.createBrowserContext();
  const mob = await ctxM.newPage();
  await mob.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mob.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await sleep(500);
  await shot(mob, 'entry-390.png');

  for (const [page, nick] of [[desk, 'سلمى'], [mob, 'مريم']]) {
    await page.evaluate(() => document.querySelector('[data-open=guest]').click());
    await sleep(200);
    await fill(page, '#guestForm [name=nickname]', nick);
    await page.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
    await page.waitForSelector('#lobbyView:not(.hidden)', { timeout: 10000 });
  }
  await sleep(500);
  await shot(desk, 'lobby-1440.png');
  await shot(mob, 'lobby-390.png');

  await desk.evaluate(() => document.querySelector('.room-card .enter-btn').click());
  await mob.evaluate(() => document.querySelector('.room-card .enter-btn').click());
  await desk.waitForSelector('#chatView:not(.hidden)');
  await mob.waitForSelector('#chatView:not(.hidden)');
  await sleep(700);

  for (const t of ['أهلاً بيكم في الغرفة العامة', 'الواجهة بقت كريمي وبرتقالي زي ما طلبت', 'أي حد عنده اقتراح يكتبه هنا']) {
    await fill(desk, '#msgInput', t);
    await desk.focus('#msgInput');
    await desk.keyboard.press('Enter');
    await sleep(250);
  }
  await fill(mob, '#msgInput', 'الرسايل وصلت على الموبايل، ومفيش سكرول أفقي');
  await mob.focus('#msgInput');
  await mob.keyboard.press('Enter');
  await sleep(600);
  await shot(desk, 'chat-1440.png');
  await shot(mob, 'chat-390.png');

  // لوحة الغرف + القائمة على الديسكتوب
  await desk.evaluate(() => document.querySelector('.ptab[data-ptab=rooms]').click());
  await sleep(350);
  await shot(desk, 'panel-rooms-1440.png');
  await desk.evaluate(() => document.querySelector('.ptab[data-ptab=members]').click());
  await desk.evaluate(() => document.querySelector('#tbMenu').click());
  await sleep(400);
  await shot(desk, 'menu-1440.png');
  await desk.evaluate(() => document.querySelector('#menuBack').click());
  await sleep(200);

  // الموبايل: اللوحة والقائمة
  await mob.evaluate(() => document.querySelector('[data-bn=rooms]').click());
  await sleep(400);
  await shot(mob, 'panel-390.png');
  await mob.evaluate(() => document.querySelector('#scrim').click());
  await sleep(250);
  await mob.evaluate(() => document.querySelector('[data-bn=menu]').click());
  await sleep(400);
  await shot(mob, 'menu-390.png');
  await mob.evaluate(() => document.querySelector('#menuBack').click());
  await sleep(200);

  // الإعدادات + الثيم الداكن
  await desk.evaluate(() => document.querySelector('#tbMenu').click());
  await sleep(200);
  await desk.evaluate(() => [...document.querySelectorAll('.menu-item')].find((b) => b.textContent.includes('الإعدادات')).click());
  await sleep(400);
  await shot(desk, 'settings-1440.png');
  await desk.evaluate(() => document.querySelector('#setTheme button[data-theme=dark]').click());
  await sleep(300);
  await desk.evaluate(() => document.querySelector('#settingsClose').click());
  await sleep(300);
  await shot(desk, 'chat-dark-1440.png');
  await desk.evaluate(() => document.querySelector('#tbMenu').click());
  await sleep(200);
  await desk.evaluate(() => [...document.querySelectorAll('.menu-item')].find((b) => b.textContent.includes('الإعدادات')).click());
  await sleep(300);
  await desk.evaluate(() => document.querySelector('#setTheme button[data-theme=light]').click());
  await desk.evaluate(() => document.querySelector('#setMsgs button[data-msgs=bubbles]').click());
  await desk.evaluate(() => document.querySelector('#settingsClose').click());
  await sleep(300);
  await shot(desk, 'chat-bubbles-1440.png');

  const metrics = await mob.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: innerWidth,
    bodyW: document.body.scrollWidth,
    composer: Math.round(document.querySelector('.composer').getBoundingClientRect().height),
    bottom: Math.round(document.querySelector('.bottom-nav').getBoundingClientRect().height),
    rowH: document.querySelector('.msg-row') ? Math.round(document.querySelector('.msg-row').getBoundingClientRect().height) : null,
    fontOk: document.fonts.check('15px Tajawal'),
  }));
  console.log('mobile metrics', JSON.stringify(metrics));
  const metricsD = await desk.evaluate(() => {
    const r = (s) => { const n = document.querySelector(s); return n ? Math.round(n.getBoundingClientRect().width) : null; };
    const h = (s) => { const n = document.querySelector(s); return n ? Math.round(n.getBoundingClientRect().height) : null; };
    return {
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
      header: h('.topbar'), panel: r('.panel'), composer: h('.composer'),
      rowH: h('.msg-row'), avatar: r('.msg-row .avatar'),
      nameLine: document.querySelector('.msg-name').getBoundingClientRect().bottom <= document.querySelector('.msg-text').getBoundingClientRect().top + 1,
      fonts: document.fonts.check('15px Tajawal'),
    };
  });
  console.log('desktop metrics', JSON.stringify(metricsD));

  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
