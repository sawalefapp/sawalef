/* ترتيب أيقونة الرتبة: أفاتار ← أيقونة الرتبة ← الاسم — في الوضعين (basic و adv)
   في صف الرسالة وفي قائمة الأعضاء. بنعتمد على صورة الرتبة نفسها (/media/default_images/rank/)
   عشان ما نعلّقش على أسماء كلاسات متولّدة. */
(function () {
  const RANK_IMG = 'img[src*="/media/default_images/rank/"]';
  const isRankImg = (img) => img && /\/media\/default_images\/rank\//.test(img.getAttribute('src') || '');

  function rankHolder(root) {
    const imgs = [...root.querySelectorAll('img')].filter(isRankImg);
    if (!imgs.length) return null;
    const img = imgs[0];
    return img.closest('.mtip, .utip, .z1uq, .z4uq > button') || img.closest('span') || img.parentElement;
  }
  function avatarEl(root) {
    return root.querySelector('.mava, .uava, img.z1sq') ||
      [...root.querySelectorAll('img')].find((i) => /avatar/i.test(i.getAttribute('src') || '')) || null;
  }
  function nameEl(root) {
    return root.querySelector('.mname, .uname, bdi');
  }

  // صف الرسالة: الأيقونة تيجي بعد الأفاتار على طول
  function fixRow(row) {
    if (!row) return;
    const ava = avatarEl(row);
    const holder = rankHolder(row);
    if (!ava || !holder || holder.contains(ava)) return;
    if (ava.nextElementSibling === holder) { row.dataset.swRank = '1'; return; }
    holder.classList.add('sw-rank');
    ava.insertAdjacentElement('afterend', holder);
    const line2 = row.querySelector('.mline2');
    if (line2 && !line2.textContent.trim() && !line2.querySelector('img,button,audio,video')) line2.remove();
    row.dataset.swRank = '1';
  }

  // صف قائمة الأعضاء: نفس الترتيب
  function fixMember(row) {
    if (!row) return;
    const ava = avatarEl(row);
    const holder = rankHolder(row);
    if (!ava || !holder || holder.contains(ava) || ava.contains(holder)) return;
    const kids = [...row.children];
    if (kids.indexOf(holder) > -1 && kids.indexOf(ava) > -1 && kids.indexOf(holder) > kids.indexOf(ava)) { row.dataset.swMrank = '1'; return; }
    ava.insertAdjacentElement('afterend', holder);
    row.dataset.swMrank = '1';
  }

  // ضبط السنتر رأسياً: مركز أيقونة الرتبة = مركز سطر الاسم بالظبط
  function alignRow(row) {
    if (!row || !row.querySelector) return;
    const holder = row.querySelector('.sw-rank');
    if (!holder) return;
    const img = holder.querySelector('img');
    const name = row.querySelector('.mname bdi, .mname, .uname bdi, .uname, bdi');
    if (!img || !name) return;
    holder.style.transform = '';
    const nb = name.getBoundingClientRect();
    const ib = img.getBoundingClientRect();
    if (!nb.height || !ib.height) return;
    const delta = (nb.top + nb.height / 2) - (ib.top + ib.height / 2);
    holder.dataset.swDelta = delta.toFixed(2);
    if (Math.abs(delta) > 0.25) holder.style.transform = 'translateY(' + delta.toFixed(2) + 'px)';
  }
  function alignAll() {
    document.querySelectorAll('.mbody, .msg, .mline1, [class*="rk-"]').forEach(alignRow);
  }
  let alignTimer = null;
  const scheduleAlign = () => { clearTimeout(alignTimer); alignTimer = setTimeout(alignAll, 60); };
  window.addEventListener('resize', scheduleAlign);
  window.addEventListener('load', () => setTimeout(alignAll, 300));


  // ---------- إطارات الأعضاء (look_*) في كل مكان ----------
  // الواجهة الأصلية بتحط الإطار على صف الرسالة بس. هنا بنطبّقه كمان على
  // قائمة الأعضاء/المتصلين، ومربع الكتابة، وقائمة الحساب، وأي صورة عضو.
  const framesByName = new Map(); // اسم العضو -> كود الإطار
  let myFrame = '';
  let myName = '';
  const roomId = () => {
    const m = /\/room\/(\d+)/.exec(location.pathname || '');
    if (m) return Number(m[1]);
    const h = /room\/(\d+)/.exec(location.hash || '');
    if (h) return Number(h[1]);
    try {
      const j = JSON.parse(sessionStorage.getItem('nx_room') || '{}');
      if (j && j.r) return Number(j.r);
    } catch { /* */ }
    return 0;
  };

  function frameOf(name) {
    const n = (name || '').trim();
    if (!n) return '';
    return framesByName.get(n) || '';
  }

  // إطار الصورة: دايمًا حوالين الصورة نفسها وبمقاسها وبشكلها.
  // المشكلة اللي كانت: في قائمة الأعضاء غلاف الصورة (.fr) فيه الصورة + أيقونة الرتبة،
  // فالإطار كان بيترسم على الغلاف (39×20) ويطلع بيضاوي بدل ما يبقى مربع حوالين الصورة.
  function stripFrame(el) {
    if (!el || !el.classList) return;
    [...el.classList].filter((c) => /^(look_|frame_)/.test(c)).forEach((c) => el.classList.remove(c));
  }

  function squareFrame(img, code) {
    if (!img || !code) return;
    // مايتضافش الغلاف مرتين: لو الصورة متغلفة خلاص بنفس الإطار، خلاص
    const cur = img.parentElement;
    if (cur && cur.classList && cur.classList.contains('sw-fr')) {
      if (img.dataset.swFrame === code) return;
      cur.classList.remove(...[...cur.classList].filter((c) => /^(look_|frame_)/.test(c)));
      cur.classList.add('fr', code);
      img.dataset.swFrame = code;
      return;
    }
    const cs = getComputedStyle(img);
    const rect = img.getBoundingClientRect();
    const w = Math.round(rect.width) || 20;
    const h = Math.round(rect.height) || w;
    // الإطار دايمًا مربع: لو الصورة مدوّرة (نسبة %) أو استدارتها كبيرة، الحلقة تبقى مربعة ٢px
    let radius = cs.borderRadius && cs.borderRadius !== '0px' ? cs.borderRadius : '3px';
    if (String(radius).indexOf('%') >= 0 || parseFloat(radius) > Math.min(w, h) * 0.3) radius = '2px';
    let wrap = img.parentElement;
    if (!wrap) return;
    const mine = wrap.classList.contains('sw-fr');
    const single = wrap.classList.contains('fr') && wrap.children.length === 1;
    if (!mine && !single) {
      const nw = document.createElement('span');
      nw.className = 'fr sw-fr';
      wrap.insertBefore(nw, img);
      nw.appendChild(img);
      if (wrap.classList.contains('fr')) stripFrame(wrap);
      wrap = nw;
    }
    if (!wrap.classList.contains('sw-fr')) wrap.classList.add('sw-fr');
    stripFrame(wrap);
    wrap.classList.add('fr', code);
    wrap.style.setProperty('--fr-r', radius);
    wrap.style.setProperty('--fr-w', '2px');
    wrap.style.borderRadius = radius;
    wrap.style.display = 'inline-flex';
    wrap.style.alignItems = 'center';
    wrap.style.justifyContent = 'center';
    wrap.style.flex = 'none';
    // مابنحددش مقاس ثابت: الغلاف بياخد مقاس الصورة نفسها زي ما هي (ماينفعش الصورة تصغر)
    wrap.style.width = '';
    wrap.style.height = '';
    wrap.style.minWidth = '0';
    wrap.style.minHeight = '0';
    img.dataset.swFrame = code;
  }

  function dressAvatar(img, code) {
    squareFrame(img, code);
  }
  window.__swFrame = squareFrame;

  function memberName(row) {
    const el = row.querySelector('.z1oq bdi, .z1oq, .uname, .mname bdi, .mname');
    return el ? (el.textContent || '').trim() : '';
  }

  // ضع الإطار على عنصر: يشيل أي إطار قديم ويحط الجديد
  function setFrame(el, code) {
    if (!el || !code) return;
    [...el.classList].filter((c) => c.indexOf('look_') === 0 || c.indexOf('frame_') === 0).forEach((c) => el.classList.remove(c));
    el.classList.add('fr', code);
  }

  function applyFrames() {
    // صف الرسالة
    document.querySelectorAll('.msg').forEach((row) => {
      const name = memberName(row);
      const code = frameOf(name);
      const ava = row.querySelector('.mava');
      if (code && ava && !ava.classList.contains('fr')) { ava.classList.add('fr', code); }
    });
    // قائمة الأعضاء / المتصلين
    document.querySelectorAll('.z1wq').forEach((row) => {
      const code = frameOf(memberName(row));
      const img = row.querySelector('img.z1sq');
      if (code && img) dressAvatar(img, code);
    });
    // صف الخاص (قائمة المحادثات)
    document.querySelectorAll('.zdlq').forEach((row) => {
      const name = memberName(row);
      const code = frameOf(name);
      const ava = row.querySelector('.uava');
      if (code && ava) setFrame(ava, code);
    });
    // مسح شامل: أي إطار في أي مكان في الموقع (الكارت فوق القائمة، الكومبوزر، الهيدر، المودالات، البروفايل…)
    document.querySelectorAll('[class*="look_"], [class*="frame_"]').forEach((el) => {
      // البروفايل ليه مساره الخاص تحت — عشان مايتضافش غلافين على نفس الصورة
      if (el.closest && (el.closest('.zd7q') || el.closest('section[aria-label]'))) return;
      const cls = String(el.className || '');
      const m = /(?:^|\s)((?:look|frame)_[a-z0-9_]+)/i.exec(cls);
      if (!m) return;
      const img = el.tagName === 'IMG' ? el : el.querySelector('img');
      if (!img || el.classList.contains('sw-fr')) return;
      squareFrame(img, m[1]);
    });
    if (myFrame) {
      // مربع الكتابة (صورتي) — الإطار على الغلاف الداخلي بس عشان مايبقاش حلقتين
      document.querySelectorAll('.z4kq').forEach((box) => {
        const img = box.querySelector('img');
        if (!img) return;
        const inner = box.querySelector('span.fr');
        if (inner) {
          setFrame(inner, myFrame);
          [...box.classList].filter((c) => c === 'fr' || c.indexOf('look_') === 0 || c.indexOf('frame_') === 0).forEach((c) => box.classList.remove(c));
        } else {
          setFrame(box, myFrame);
        }
      });
      // أزرار الحساب: هيدر الرئيسية + الشريط الجانبي في الغرفة
      document.querySelectorAll('.z1lq, .z5pq').forEach((btn) => {
        if (!btn.querySelector('img')) return;
        setFrame(btn, myFrame);
      });
      // البروفايل: صاحب البروفايل نفسه (اسم السكشن aria-label) وإلا أنا
      document.querySelectorAll('.zd7q').forEach((el) => {
        const sec = el.closest('section[aria-label]');
        const owner = sec ? (sec.getAttribute('aria-label') || '').trim() : '';
        const code = (owner && frameOf(owner)) || (owner && myName && owner === myName ? myFrame : '') || myFrame;
        if (code) setFrame(el, code);
      });
    }
  }

  async function loadFrames() {
    const id = roomId();
    try {
      const me = await fetch('/api/me', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null));
      myFrame = (me && me.user && me.user.frame) || '';
      myName = (me && me.user && me.user.name) || '';
    } catch { /* */ }
    if (!id) { applyFrames(); return; }
    try {
      const r = await fetch('/api/rooms/' + id + '/users', { credentials: 'include' });
      if (r.ok) {
        const j = await r.json();
        framesByName.clear();
        (j.users || []).forEach((u) => { if (u && u.name) framesByName.set(String(u.name).trim(), u.frame || ''); });
      }
    } catch { /* */ }
    applyFrames();
  }
  let frameTimer = null;
  const scheduleFrames = () => { clearTimeout(frameTimer); frameTimer = setTimeout(applyFrames, 80); };
  window.addEventListener('load', () => { loadFrames(); setTimeout(loadFrames, 2500); });
  setInterval(loadFrames, 20000);



  // خريطة أكواد خلفيات الأسماء -> تنسيق الـbackground من ورقة ستايل الواجهة
  let bgStyleMap = null;
  function bgStyleFor(code) {
    if (!bgStyleMap) {
      bgStyleMap = new Map();
      try {
        for (const sheet of document.styleSheets) {
          let rules = null;
          try { rules = sheet.cssRules; } catch { continue; }
          if (!rules) continue;
          for (const r of rules) {
            const sel = r.selectorText || '';
            const m = /\.rowbg\.(bg_[a-z_]+)/.exec(sel);
            if (m && r.style && r.style.background) bgStyleMap.set(m[1], r.style.background);
          }
        }
      } catch { /* */ }
    }
    return bgStyleMap.get(code) || '';
  }

  // ---------- معاينة ألوان خلفيات الأسماء داخل المتجر ----------
  // الواجهة بتعرض اسم الخلفية بس؛ هنا بنحط شريحة اللون نفسها من كلاس الكود
  // (الكلاسات bg_* موجودة في CSS بتاعهم).
  let bgMap = null;
  async function loadBgMap() {
    try {
      const j = await fetch('/api/shop', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null));
      bgMap = new Map();
      ((j && j.items) || []).forEach((it) => { if (it.kind === 'bg') bgMap.set(String(it.name || '').trim(), it.code); });
    } catch { /* */ }
  }
  function paintBgSwatches() {
    if (!bgMap || !bgMap.size) return;
    document.querySelectorAll('.overlay .zgeq, .overlay .z44q, .overlay .zfsq').forEach((card) => {
      if (card.dataset.swBg) return;
      const txt = (card.textContent || '').trim();
      let code = '';
      for (const [name, c] of bgMap) { if (txt.indexOf(name) > -1) { code = c; break; } }
      if (!code) return;
      if (card.querySelector('[class*="bg_"]')) { card.dataset.swBg = '1'; return; }
      const holder = card.querySelector('.zfqq') || card.querySelector('.zg3q');
      if (holder) {
        holder.classList.add('rowbg', code);
        holder.style.borderRadius = '8px';
        holder.style.padding = '6px 8px';
        // اقرأ التدرّج/الصورة من ورقة ستايلهم نفسها وطبّقها inline
        const bgCss = bgStyleFor(code);
        if (bgCss) holder.style.cssText += ';' + bgCss;
        card.dataset.swBg = '1';
        return;
      }
      const chip = document.createElement('span');
      chip.className = code;
      chip.style.cssText = 'display:block;height:26px;border-radius:8px;margin:2px 0 4px';
      card.insertBefore(chip, card.firstChild);
      card.dataset.swBg = '1';
    });
  }
  setInterval(() => { if (bgMap) paintBgSwatches(); }, 1200);
  document.addEventListener('click', (e) => {
    const card = e.target && e.target.closest ? e.target.closest('.shx-card') : null;
    if (card) { if (!bgMap) loadBgMap().then(() => setTimeout(paintBgSwatches, 300)); setTimeout(paintBgSwatches, 700); setTimeout(paintBgSwatches, 1600); }
  }, true);
  window.addEventListener('load', () => { loadBgMap().then(() => setTimeout(paintBgSwatches, 800)); });

  // اختيار إصدار الشات: نخزنه مع العضو على السيرفر مش في المتصفح بس
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('.zjuq') : null;
    if (!btn) return;
    const ver = btn.getAttribute('aria-pressed') === 'true' || /الإصدار 2/.test(btn.textContent || '') ? 'adv' : 'basic';
    try { localStorage.setItem('codely-ver', ver); } catch { /* */ }
    fetch('/api/me/ver', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ver }) }).catch(() => {});
  }, true);

  function sweep(root) {
    const doc = root || document;
    doc.querySelectorAll('.msg').forEach(fixRow);
    doc.querySelectorAll('.zinq, [class*="rk-"], .uitem').forEach(fixMember);
    if (doc.matches && doc.matches('.msg')) fixRow(doc);
    if (doc.matches && doc.matches('[class*="rk-"]')) fixMember(doc);
  }
  const start = () => {
    sweep(document);
    setTimeout(alignAll, 400);
    loadFrames();
    const obs = new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        sweep(n);
      }
      scheduleAlign();
      scheduleFrames();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
