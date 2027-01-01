// شوت نضيف للصفحة كلها بدون أي تفاعل زيادة
const puppeteer = require('puppeteer-core');
const [base, w, h, out] = process.argv.slice(2);
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: Number(w), height: Number(h) });
  await p.goto(base, { waitUntil: 'networkidle0' });
  await p.evaluate(() => { const o = document.querySelector('[data-open=guest]'); if (o) o.click(); });
  await p.evaluate(() => { const i = document.querySelector('#guestForm [name=nickname]'); if (i) i.value = 'ضيف1'; const f = document.querySelector('#guestForm'); if (f) f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); });
  await new Promise((r) => setTimeout(r, 1200));
  await p.evaluate(() => { const c = document.querySelector('.room-card .enter-btn') || document.querySelector('.room-card'); if (c) c.click(); });
  await new Promise((r) => setTimeout(r, 2200));
  await p.screenshot({ path: out });
  await b.close();
  console.log('shot', out);
})();
