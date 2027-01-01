const puppeteer = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2];
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.goto(base + '/?edition=dev', { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.querySelector('[data-open=guest]').click());
  await p.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'ضيف1'; });
  await p.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
  await sleep(900);
  await p.evaluate(() => document.querySelector('.room-card .enter-btn').click());
  await sleep(1200);
  await p.evaluate(() => {
    const i = document.querySelector('#msgInput');
    i.value = 'مساء الخير على الجميع';
    i.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await sleep(1200);
  const groups = await p.evaluate(() => {
    const g = {};
    const path = (e) => { const parts = []; let n = e; let d = 0;
      while (n && n.tagName && d < 3) { let s = n.tagName.toLowerCase(); if (n.id) s += '#' + n.id; else if (n.className && typeof n.className === 'string') s += '.' + n.className.trim().split(/\s+/).slice(0,2).join('.'); parts.unshift(s); n = n.parentElement; d++; }
      return parts.join(' > '); };
    for (const e of document.querySelectorAll('*')) {
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const own = Array.from(e.childNodes).some((c) => c.nodeType === 3 && c.textContent.trim());
      const ff = getComputedStyle(e).fontFamily;
      if (!g[ff]) g[ff] = { count: 0, sample: null, sampleWithText: null };
      g[ff].count++;
      if (!g[ff].sample) g[ff].sample = path(e);
      if (own && !g[ff].sampleWithText) g[ff].sampleWithText = path(e);
    }
    return g;
  });
  const client = await p.target().createCDPSession();
  await client.send('DOM.enable'); await client.send('CSS.enable');
  const { root } = await client.send('DOM.getDocument', { depth: -1 });
  const res = [];
  for (const [ff, info] of Object.entries(groups)) {
    const sel = info.sampleWithText || info.sample;
    let painted = null;
    try {
      const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
      if (nodeId) { const pf = await client.send('CSS.getPlatformFontsForNode', { nodeId });
        painted = (pf.fonts || []).map((f) => `${f.familyName}${f.isCustomFont ? ' (webfont)' : ' (system)'} x${f.glyphCount}`); }
    } catch (e) { painted = ['ERR ' + e.message]; }
    res.push({ ff, count: info.count, sample: sel, painted });
  }
  res.sort((a, b) => b.count - a.count);
  const faces = await p.evaluate(() => { const a = []; document.fonts.forEach((f) => a.push(`${f.family} ${f.weight} ${f.style} ${f.status}`)); return a; });
  console.log(JSON.stringify({ groups: res, faces }, null, 1));
  await b.close();
})().catch((e) => { console.error('ERR', e.stack); process.exit(1); });
