const puppeteer = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2];
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  const out = {};
  for (const ed of ['dev', 'classic']) {
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    const links = [];
    p.on('response', (r) => { if (/\.css|woff2?/.test(r.url())) links.push(r.status() + ' ' + r.url().replace(base, '')); });
    await p.goto(base + '/?edition=' + ed, { waitUntil: 'networkidle0' });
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
    const client = await p.target().createCDPSession();
    await client.send('DOM.enable'); await client.send('CSS.enable');
    const { root } = await client.send('DOM.getDocument', { depth: -1 });
    const roles = {
      'body': 'body',
      'msg-row-text': '.msg-row .msg-text, .msg-row .text, .msg-row .body',
      'member-name': '.user-row .who strong, .user-row strong',
      'search-input': '#searchInput, .search-box input',
      'composer-input': '#msgInput',
      'me-card-name': '.mc-name, .me-card .name',
      'topbar-title': '.topbar .topbar-brand, .topbar .brand',
      'room-title': '#roomTitle, .chat-head .title',
      'welcome-text': '.welcome, .sys-welcome',
      'tab-label': '.panel .tab, .tabs .tab',
    };
    const rows = [];
    for (const [role, sel] of Object.entries(roles)) {
      const r = await p.evaluate((s) => {
        const e = document.querySelector(s);
        if (!e) return null;
        const cs = getComputedStyle(e);
        return { sel: s, tag: e.tagName.toLowerCase(), text: (e.textContent || '').trim().slice(0, 24),
          ff: cs.fontFamily, fw: cs.fontWeight, fs: cs.fontSize };
      }, sel);
      if (!r) { rows.push({ role, missing: sel }); continue; }
      let painted = null;
      try {
        const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel.split(',')[0].trim() });
        if (nodeId) {
          const pf = await client.send('CSS.getPlatformFontsForNode', { nodeId });
          painted = (pf.fonts || []).map((f) => `${f.familyName}${f.isCustomFont ? ' (webfont)' : ' (system)'} x${f.glyphCount}`);
        }
      } catch (e) { painted = ['ERR ' + e.message]; }
      rows.push({ role, ...r, painted });
    }
    const fonts = await p.evaluate(async () => {
      const all = [];
      document.fonts.forEach((f) => all.push(`${f.family} ${f.weight} ${f.status}`));
      return { status: document.fonts.status, faces: all };
    });
    const uiFont = await p.evaluate(() => {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--ui-font').trim();
      return { uiFont: v, edition: document.documentElement.dataset.edition,
        bodyFF: getComputedStyle(document.body).fontFamily };
    });
    out[ed] = { uiFont, rows, fonts, requests: links };
    await p.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch((e) => { console.error('ERR', e.stack); process.exit(1); });
