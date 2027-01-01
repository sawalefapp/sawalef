#!/usr/bin/env node
// Container lock: asserts the measured geometry of each container against the
// reference numbers, so a later change cannot silently undo a locked container.
// Reference values come from the DOM dump of the reference page (docs/measure).
const puppeteer = require('/workspace/chat-v1/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3100';
// container -> { selector, expect: { width, height } } measured off the reference
const LOCKS = [
  { name: 'root',   selector: '#app',     expect: { viewport: true } },
  { name: 'topbar', selector: '.topbar',  expect: { height: 47, fullWidth: true } },
  { name: 'strip',  selector: '.room-strip', expect: { height: 28, left: 15, top: 54 },
    mobile: { height: 32, left: 8, top: 52 } },
  { name: 'promo',  selector: '.promo-bar', expect: { height: 54, left: 16, top: 83 },
    mobile: { height: 54, left: 9, top: 85 } },
  { name: 'list',   selector: '#messages', expect: { left: 16, top: 137, width: 1164 },
    mobile: { left: 9, top: 139, width: 372 } },
  { name: 'row',    selector: '.msg-row',  expect: { left: 16, width: 1154, height: 28 },
    mobile: { left: 9, width: 372, height: 28 } },
  // المرجع: مجموعة الترحيب 285 عرضًا (نص 217 + فقاعة 56)، وحافتها اليمين 26px جوه القائمة
  { name: 'welcome', selector: '#messages .welcome-row', expect: { width: 285 },
    mobile: { width: 285 } },
  { name: 'tile',   selector: '.msg-av',   expect: { left: 24, width: 20, height: 20 },
    mobile: { left: 17, width: 20, height: 20 } },
  { name: 'panel',  selector: '.panel',    expect: { left: 1187, top: 54, width: 238 },
    mobile: { hidden: true } },
  { name: 'panelTabs', selector: '.p-tabs', expect: { left: 1187, top: 54, width: 238, height: 28 },
    mobile: { hidden: true } },
  // reference: the active tab is the LEFT slot (1187, full 28 tall); the rooms tab is the right slot
  { name: 'activeTab', selector: '.p-tab.active', expect: { left: 1187, top: 54, width: 117, height: 28 },
    mobile: { hidden: true } },
  { name: 'roomsTab', selector: '.p-tabs .p-tab:not(.active)', expect: { left: 1308, width: 117, height: 25 },
    mobile: { hidden: true } },
  { name: 'search',  selector: '.p-search .search-box', expect: { left: 1195, top: 147, width: 222, height: 22 },
    mobile: { hidden: true } },
  { name: 'memberRow', selector: '.user-row', expect: { left: 1196, width: 220, height: 26 },
    mobile: { hidden: true } },
  { name: 'composer', selector: '.composer', expect: { left: 15, top: 791, width: 1166, height: 96 },
    mobile: { left: 8, top: 744, width: 374, height: 92 } },
  { name: 'footer', selector: '.chat-footer', expect: { left: 15, top: 759, width: 1166, height: 32 },
    mobile: { left: 8, top: 716, width: 374, height: 28 } },
  { name: 'mcSub', selector: '.me-card .mc-sub', expect: { height: 18 },
    mobile: { hidden: true } },
  { name: 'meCard', selector: '.me-card', expect: { left: 1195, width: 222 },
    mobile: { hidden: true } },
];
let pass = 0; let fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; console.log(`  ✅ ${name}`); } else { fail++; console.log(`  ❌ ${name} — ${detail}`); } };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const p = await b.newPage();
    await p.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
    await p.goto(BASE + '/', { waitUntil: 'networkidle0' });
    await p.evaluate(() => document.querySelector('[data-open=guest]').click());
    await p.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'قفل'; });
    await p.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
    await sleep(900);
    await p.evaluate(() => document.querySelector('.room-card .enter-btn').click());
    await sleep(1000);
    console.log(`\n=== ${w}x${h} ===`);
    const order = await p.evaluate(() => {
      const i = document.querySelector('#msgInput').getBoundingClientRect();
      const s = document.querySelector('.c-send').getBoundingClientRect();
      const a = document.querySelector('.c-avatar').getBoundingClientRect();
      return { sendRightOfInput: Math.round(s.left - i.left), avatarLeftOfInput: Math.round(i.left - a.left) };
    });
    check('composer runs LTR: send sits right of the input', order.sendRightOfInput > 0, `send-input=${order.sendRightOfInput}`);
    check('composer runs LTR: avatar sits left of the input', order.avatarLeftOfInput > 0, `input-avatar=${order.avatarLeftOfInput}`);
    for (const lock of LOCKS) {
      const r = await p.evaluate((sel) => {
        const e = document.querySelector(sel);
        if (!e) return null;
        const b = e.getBoundingClientRect();
        return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)];
      }, lock.selector);
      if (!r) { check(`${lock.name} exists`, false, 'element not found'); continue; }
      const exp = (w < 500 && lock.mobile) ? lock.mobile : lock.expect;
      if (lock.expect.viewport) {
        check(`${lock.name} covers the viewport`, r[0] === 0 && r[1] === 0 && r[2] === w && r[3] === h, `got ${r.join(',')}`);
      }
      if (exp.hidden) {
        check(`${lock.name} hidden at this viewport`, r[2] === 0 && r[3] === 0, `got ${r.join(',')}`);
        continue;
      }
      const map = { left: 0, top: 1, width: 2, height: 3 };
      for (const [k, idx] of Object.entries(map)) {
        if (exp[k] == null) continue;
        check(`${lock.name} ${k} ${exp[k]}`, r[idx] === exp[k], `got ${r[idx]}`);
      }
      if (exp.fullWidth) check(`${lock.name} full width`, r[0] === 0 && r[2] === w, `got ${r[0]}..${r[0] + r[2]}`);
    }
    await p.close();
  }
  // --- scale locks: every row, not just the first one, plus the type inside them ---
  {
    const p3 = await b.newPage();
    await p3.setViewport({ width: 1440, height: 900 });
    await p3.goto(BASE + '/', { waitUntil: 'networkidle0' });
    await p3.evaluate(() => document.querySelector('[data-open=guest]').click());
    await p3.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'مقياس'; });
    await p3.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
    await sleep(900);
    await p3.evaluate(() => document.querySelector('.room-card .enter-btn').click());
    await sleep(1200);
    // نستنى صور الأفاتارات تخلص تحميل قبل ما نقيس ارتفاع الصفوف
    await p3.waitForFunction(() => [...document.images].every((i) => i.complete), { timeout: 5000 }).catch(() => {});
    await sleep(150);
    const m = await p3.evaluate(() => {
      const h = (e) => e.getBoundingClientRect().height;
      const rows = [...document.querySelectorAll('#messages .msg-row')].map(h);
      const urows = [...document.querySelectorAll('#userList .user-row')].map(h);
      const list = document.querySelector('#userList').getBoundingClientRect();
      const visible = [...document.querySelectorAll('#userList .user-row')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.top >= list.top - 0.5 && r.bottom <= list.bottom + 0.5;
      }).length;
      const cs = (sel) => {
        const e = document.querySelector(sel);
        if (!e) return null;
        const c = getComputedStyle(e);
        return { fs: c.fontSize, fw: c.fontWeight, lh: c.lineHeight, dir: c.direction, h: Math.round(h(e)) };
      };
      return {
        rowCount: rows.length,
        rowHeights: [...new Set(rows.map((x) => Math.round(x)))],
        userCount: urows.length,
        userHeights: [...new Set(urows.map((x) => Math.round(x)))],
        visible,
        text: cs('.msg-row .msg-text'),
        name: cs('.msg-row .msg-name'),
        memberName: cs('#userList .user-row .who strong'),
        search: cs('.p-search .search-box'),
        input: cs('#msgInput'),
      };
    });
    check('system rows 28px, member rows 31px (their two types)', m.rowHeights.filter((h) => h === 28).length > 0 && m.rowHeights.filter((h) => h === 31).length > 0 && m.rowHeights.every((h) => h === 28 || h === 31),
      `${m.rowCount} rows, heights ${m.rowHeights.join(',')}`);
    check('every member row is 26px', m.userHeights.length === 1 && m.userHeights[0] === 26,
      `${m.userCount} rows, heights ${m.userHeights.join(',')}`);
    check('fully visible member rows = reference count (15)', m.visible === 15, `got ${m.visible}`);
    check('member text 17px / 600 / 25px', m.text && m.text.fs === '17px' && m.text.fw === '600' && m.text.lh === '25px',
      m.text ? `${m.text.fs}/${m.text.fw}/${m.text.lh}` : 'missing');
    check('member name 17px / 700', m.name && m.name.fs === '17px' && m.name.fw === '700',
      m.name ? `${m.name.fs}/${m.name.fw}` : 'missing');
    check('member name 12px / 700', m.memberName && m.memberName.fs === '12px' && m.memberName.fw === '700',
      m.memberName ? `${m.memberName.fs}/${m.memberName.fw}` : 'missing');
    check('panel search box 22px and ltr', m.search && m.search.h === 22 && m.search.dir === 'ltr',
      m.search ? `h=${m.search.h} dir=${m.search.dir}` : 'missing');
    check('composer input 15px@1440 / 16px@390, weight 700', m.input && (m.input.fs === '15px' || m.input.fs === '16px') && m.input.fw === '700' && (m.input.lh === '22px' || m.input.lh === '26px'),
      m.input ? `${m.input.fs}/${m.input.fw}/${m.input.lh}` : 'missing');
    await p3.close();
  }

  // row colours and the welcome offset invariant
  {
    const p2 = await b.newPage();
    await p2.setViewport({ width: 1440, height: 900 });
    await p2.goto(BASE + '/', { waitUntil: 'networkidle0' });
    await p2.evaluate(() => document.querySelector('[data-open=guest]').click());
    await p2.evaluate(() => { document.querySelector('#guestForm [name=nickname]').value = 'لون'; });
    await p2.evaluate(() => document.querySelector('#guestForm button[type=submit]').click());
    await sleep(900);
    await p2.evaluate(() => document.querySelector('.room-card .enter-btn').click());
    await sleep(1200);
    console.log('\n=== row colours (1440) ===');
    const c = await p2.evaluate(() => {
      const rows = [...document.querySelectorAll('.msg-row')].slice(0, 4);
      const cs = rows.map((r) => getComputedStyle(r));
      const text = document.querySelector('.msg-row .msg-text');
      const box0 = document.getElementById('messages');
      box0.style.scrollBehavior = 'auto';
      box0.scrollTop = 0;
      void box0.offsetHeight;
      const wel = document.querySelector('#messages .welcome-row');
      const first = document.querySelector('.msg-row');
      return {
        bgs: cs.map((s) => s.backgroundColor),
        border: cs[0].borderBottomWidth + ' ' + cs[0].borderBottomColor,
        textColor: text ? getComputedStyle(text).color : null,
        nameColor: (() => { const n = document.querySelector('.msg-row .msg-name'); return n ? getComputedStyle(n).color : null; })(),
        sysWho: (() => { const n = document.querySelector('.sys-row .sys-who'); return n ? getComputedStyle(n).color : null; })(),
        sysText: (() => { const n = document.querySelector('.sys-row .sys-text'); return n ? getComputedStyle(n).color : null; })(),
        mcName: (() => { const n = document.querySelector('#meCard .mc-name, .me-card .mc-name, #meCard .who strong, .me-card .who strong'); if (!n) return null;
          const cs = getComputedStyle(n); return { fs: cs.fontSize, fw: cs.fontWeight, color: cs.color }; })(),
        tb: (() => { const n = document.querySelector('.topbar .tb-sq'); if (!n) return null; const cs = getComputedStyle(n);
          return { bgi: cs.backgroundImage, border: cs.borderColor, rad: cs.borderRadius, color: cs.color }; })(),
        sysIco: (() => { const n = document.querySelector('.sys-row .sys-ico'); if (!n) return null;
          const r = n.getBoundingClientRect(); const cs = getComputedStyle(n);
          return { w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor, color: cs.color }; })(),
        welcomeLeft: wel ? Math.round(wel.getBoundingClientRect().left) : null,
        welcomeOffset: (wel && first) ? Math.round(wel.getBoundingClientRect().bottom - first.getBoundingClientRect().top) : null,
        textSize: text ? getComputedStyle(text).fontSize : null,
        textWeight: text ? getComputedStyle(text).fontWeight : null,
        welcomeVisible: wel ? (wel.getBoundingClientRect().top >= document.getElementById('messages').getBoundingClientRect().top - 1) : false,
        welcomeGapRight: wel ? Math.round(document.getElementById('messages').getBoundingClientRect().right - wel.getBoundingClientRect().right) : null,
        welcomeW: wel ? Math.round(wel.getBoundingClientRect().width) : null,
      };
    });
    check('row bg alternates 248,252,252 / 254,253,231', /248, 252, 252/.test(c.bgs[0]) && /254, 253, 231/.test(c.bgs[1]), JSON.stringify(c.bgs));
    check('row separator 1px rgb(220,224,227)', c.border === '1px rgb(220, 224, 227)', c.border);
    check('member message text rgb(17,17,17)', c.textColor === 'rgb(17, 17, 17)', String(c.textColor));
    check('member name rgb(37,102,230)', c.nameColor === 'rgb(37, 102, 230)', String(c.nameColor));
    check('system nickname rgb(27,87,201)', c.sysWho === 'rgb(27, 87, 201)', String(c.sysWho));
    check('system text rgb(138,52,19)', c.sysText === 'rgb(138, 52, 19)', String(c.sysText));
    check('me-card name 12px/900 rgb(52,106,160)', c.mcName && c.mcName.fs === '12px' && c.mcName.fw === '900' && c.mcName.color === 'rgb(52, 106, 160)', JSON.stringify(c.mcName));
    check('tb-sq gradient + border rgb(171,193,219) + radius 6 + colour rgb(64,137,208)',
      !!c.tb && /linear-gradient/.test(c.tb.bgi) && c.tb.border === 'rgb(171, 193, 219)' && c.tb.rad === '6px' && c.tb.color === 'rgb(64, 137, 208)',
      JSON.stringify(c.tb));
    check('system tile 20x20 rgb(255,236,205) glyph rgb(197,106,8)',
      !!c.sysIco && c.sysIco.w === 20 && c.sysIco.h === 20 && c.sysIco.bg === 'rgb(255, 236, 205)' && c.sysIco.color === 'rgb(197, 106, 8)',
      JSON.stringify(c.sysIco));
    check('welcome width 285, 26px from the list right edge', c.welcomeW === 285 && c.welcomeGapRight === 26, `w=${c.welcomeW} gap=${c.welcomeGapRight}`);
    check('welcome is visible at the top of the list', c.welcomeVisible === true, String(c.welcomeVisible));
    check('welcome sits directly above the first row', c.welcomeOffset !== null && c.welcomeOffset <= 0, `offset=${c.welcomeOffset}`);
    check('member text 17px weight 600', c.textSize === '17px' && c.textWeight === '600', `${c.textSize}/${c.textWeight}`);
    await p2.close();
  }
  await b.close();
  console.log(`\n=== containers: ${pass} ناجح، ${fail} فاشل ===`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
