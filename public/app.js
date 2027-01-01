'use strict';
/* سوالف — واجهة العميل. كل التحديثات عبر WebSocket، بدون أي polling. */
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'style') node.style.cssText = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return node;
  }

  const S = {
    reply: null,
    notifUnread: 0,
    ws: null,
    ready: false,
    me: null,
    account: false,
    settings: {},
    colors: [],
    rooms: [],
    room: null,
    messages: [],
    users: [],
    myRole: 'member',
    myMuted: false,
    hasMore: false,
    loadingHistory: false,
    pms: new Map(),
    unread: new Map(),
    notifs: [],
    guest: null,
    openRooms: [],          // التبويبات المفتوحة
    view: 'entry',
    panelTab: 'members',
    reconnectDelay: 800,
    closedByUs: false,
    banned: false,
    lastRoom: localStorage.getItem('sawalef_room') || '',
    prefs: {
      theme: localStorage.getItem('sawalef_theme') || 'light',
      accent: localStorage.getItem('sawalef_accent') || 'orange',
      msgs: localStorage.getItem('sawalef_msgs') || 'inline',
      size: localStorage.getItem('sawalef_size') || 'm',
    },
  };

  // ---------- أدوات ----------
  const pad = (n) => String(n).padStart(2, '0');
  const fmtTime = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  function fmtDay(ts) {
    const d = new Date(ts);
    const today = new Date();
    const same = (a, b) => a.toDateString() === b.toDateString();
    if (same(d, today)) return 'اليوم';
    const y = new Date(today); y.setDate(y.getDate() - 1);
    if (same(d, y)) return 'أمس';
    return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  const fmtJoin = (ts) => (ts ? new Date(ts).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const initialOf = (nick) => { const s = String(nick || '؟').trim(); return s ? Array.from(s)[0] : '؟'; };

  function avatar(user, size = '', opts = {}) {
    if (opts.brand && !(user && user.avatar)) {
      return el('div', { class: `avatar brand-tile ${size}`.trim(), text: 'س' });
    }
    const node = el('div', { class: `avatar ${size}`.trim(), text: user && user.avatar ? '' : initialOf(user.nick) });
    node.style.background = user.color || '#5b8bd0';
    if (user && user.avatar) {
      node.classList.add('has-img');
      const img = el('img', { alt: '', src: `/avatars/${user.avatar}` });
      img.addEventListener('error', () => {
        img.remove();
        node.classList.remove('has-img');
        node.textContent = initialOf(user.nick);
      });
      node.append(img);
    }
    return node;
  }

  const GENDER_M = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAA8AAAARCAYAAAACCvahAAAABGdBTUEAAK/INwWK6QAAABl0RVh0U29mdHdhcmUAQWRvYmUgSW1hZ2VSZWFkeXHJZTwAAAKXSURBVHjanFNbSBRhFP7mtrO66oquYrpqXhIkMgrrRQqCIiFCevJRCKIiIiiQkETrIaiUHrSCiHwMqwcjakHwRhklxBZaRFrR5mamtteZ2Zn9Z/7+WdcwUYh++ODjnPOdObfhKKX438etNdxpLj/gzpCuCBx2KEkLC7Hk62DYaOsemx9mbpOBriu+ethbn+MUXjAqGQRIMLHCSNywyOR3dd/gx9gE8yVXEoirxSGNtCm6KdncsCgMQqERC2GNiLyAVmZuYYimK1gjVs1Gh8ihs7MV2ZUFABNG33/C8Qu9YKPZz0JcDNqK+K93qK6Ezo30Uar5KQ30L4PxqYFe2lCRbZdalU6Qevxq8fVji1+LavOBXwHWmb4MxrfWF+LmKTKTjufWFetJ3FYm77HchSzEwSCluPJhADPz5v30sKyNVud40yX3qcMtlM4OpKCOHKVjlxwPmK+WodDexIZ7333iWpHv1l7/TK9Mbbztkqcqd+1pYD4vQ+bqsv+Q8vaxbcRyXZRk6ciX9jpmmU53VQVvux+mEnsqkB8dwZ5mf7p0muq57PzQSTVMX3k9GU0ubvmA+h8vYXQ8nuKZhKC8NL+Ry/I+Kz336Izdnv1hoeTsk4pESB3cvrNaiicIx5smtOgcZMkFV44b49OzmAhYEFwyt7kkV1yMaAedxZU+5d3oT179PNntqdmChSRFRCGYD4bR45tC9aYsVBXn4PLQN+g8j6WIjtmIAXdBEThnXoddkCjnuZsSahxKyICp6aCmBpMn8L2cRk2ZB3o0goQgpXxaLANyphMQRPvaskSqqzeMwNvTEgzQZBI8G6FpWbj7PARB4MExg2TabYhQgxoh2R5CloIP7dO2py0z5NqZGIR//JXt247/FmAA0f0tGwjQKCcAAAAASUVORK5CYII=';
  const GENDER_F = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAA8AAAARCAYAAAACCvahAAAABGdBTUEAAK/INwWK6QAAABl0RVh0U29mdHdhcmUAQWRvYmUgSW1hZ2VSZWFkeXHJZTwAAAKnSURBVHjanFNNSFRRFP7ue29+3jiOM5MzGiSKGUmNxJBmiWVBSVGrcBOSBkGLoE0QhOs2BS2rVUGBiFGLalFkKSiF+AOBFEWmjppTM+P8vXl/896829VGsYygLnxwOff7Dud851xCKcX/HvJ7YP5a1zFVUa+n+ZKwpmmQdHMyY9CezjuPB9lzgYH+Ufyhp6MxnVKGpYwiGpwAt8cFanfA5G3q1FKi/XLfyzFGM9YSCBvFUs7sScWSIufxwZlNwZRSkHUDKhHErcHAFUbpXqEVK/hVHE2kWjmBWG0Xj3L2+jqAd6AwOo6RG300Eku3MIqbQfujGLIc8FWZsIVP/OyHuGA73IiyFwNYfpsqZxEHA79G59Yuz9pDYiarsJxEIfIca4pnYO1ZX6EaVJUUwyjyySaxqmjBuGxA/m6oZnyKRSxmi4FCYhKxOUkv8GSTyetieTm7U1I0TC9ovpknz2EtDYPG3yH69BEii1lf0CnYWvzuqo1drovZspxyO2yIZjWutz+Sjb+6i9z4LYwNLOenkyo4WsAOl6216BO3bthQR5MYiee6bDkd5dUVCLft8ojh3XCyZNWh9/btUQlLSRk1Ae8+LKbsRdOsVbGmG6dLK4JxJZIuO9d/BvAfAimYoAUOoQvNaDjbhIfHHyAdkEP1XpfnY1rJrCwLP3iz96prPHb7YPVJ/55ttaDfHKBVJaAcBTV1mLOzoCNJ1IiV2O9o8DY7fJfOd3Ti3ujrN2TiSDet99SBq60GXARWPAqaWAB0tgeEGWuaIJ5KEJ8fcJbC+jyDT+oCGofuV6yWTQ2LBedBdbY8AgHhvKxkk9nCg6yMKC+AJvOsvyi7U5QLHJsjSoXpA3tN++iEkKfF8Zl//4acRfGlqcHAAFYn72LYwiD+43dWfggwAPHFJNAoCpSxAAAAAElFTkSuQmCC';
  const DEFAULT_AV_F = '/media/default_images/avatar/default_logo_female.png?v=4';
  const DEFAULT_AV = '/media/default_images/avatar/default_logo_male.png?v=4';
  function rowAvatar(user, m) {
    const fallback = (user && user.gender === 'f') ? DEFAULT_AV_F : DEFAULT_AV;
    const src = (user && user.avatar) ? `/avatars/${user.avatar}` : fallback;
    const img = el('img', { alt: '', loading: 'lazy', src });
    img.addEventListener('error', () => { img.src = fallback; });
    return img;
  }
  function avImg(user, cls) {
    const src = (user && user.avatar) ? `/avatars/${user.avatar}` : ((user && user.gender === 'f') ? DEFAULT_AV_F : DEFAULT_AV);
    return el('img', { alt: '', loading: 'lazy', src, class: cls || '' });
  }

  let toastTimer = null;
  function toast(msg, isError = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'toast hidden'; }, 3200);
  }

  function send(obj) {
    if (!S.ws || S.ws.readyState !== WebSocket.OPEN) { toast('الاتصال مش جاهز، استنى لحظة.', true); return false; }
    S.ws.send(JSON.stringify(obj));
    return true;
  }

  async function api(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body || {}),
    });
    let data = {};
    try { data = await res.json(); } catch { data = {}; }
    if (!res.ok) throw Object.assign(new Error(data.message || 'حصل خطأ'), { code: data.error, data });
    return data;
  }

  // ---------- المظهر ----------
  const ACCENTS = ['orange', 'blue', 'green', 'purple', 'rose'];
  const ACCENT_HEX = { orange: '#f97316', blue: '#3b82f6', green: '#10b981', purple: '#8b5cf6', rose: '#f43f5e' };

  function applyPrefs() {
    const p = S.prefs;
    document.documentElement.dataset.theme = p.theme;
    document.documentElement.dataset.accent = p.accent;
    document.documentElement.dataset.msgs = p.msgs;
    document.documentElement.dataset.size = p.size;
    localStorage.setItem('sawalef_theme', p.theme);
    localStorage.setItem('sawalef_accent', p.accent);
    localStorage.setItem('sawalef_msgs', p.msgs);
    localStorage.setItem('sawalef_size', p.size);
    $$('#setTheme button').forEach((b) => b.classList.toggle('active', b.dataset.theme === p.theme));
    $$('#setMsgs button').forEach((b) => b.classList.toggle('active', b.dataset.msgs === p.msgs));
    $$('#setSize button').forEach((b) => b.classList.toggle('active', b.dataset.size === p.size));
    $$('#setAccent button').forEach((b) => b.classList.toggle('active', b.dataset.accent === p.accent));
  }

  function wireSettings() {
    const accents = $('#setAccent');
    ACCENTS.forEach((name) => {
      const b = el('button', { 'aria-label': name, dataset: { accent: name } });
      b.style.background = ACCENT_HEX[name];
      b.addEventListener('click', () => { S.prefs.accent = name; applyPrefs(); });
      accents.append(b);
    });
    $('#setTheme').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      S.prefs.theme = b.dataset.theme; applyPrefs();
    });
    $('#setMsgs').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      S.prefs.msgs = b.dataset.msgs; applyPrefs();
    });
    $('#setSize').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      S.prefs.size = b.dataset.size; applyPrefs();
    });
    $('#settingsClose').addEventListener('click', () => closeDrawer());
    if ($('#avatarPick')) {
      $('#avatarPick').addEventListener('click', () => $('#avatarFile').click());
      $('#avatarFile').addEventListener('change', (e) => {
        pickAvatarFile(e.target.files && e.target.files[0]);
        e.target.value = '';
      });
      $('#avatarClear').addEventListener('click', () => send({ type: 'avatar_set', data: '' }));
    }
    applyPrefs();
  }

  function openSettings() { renderAvatarSettings(); $('#settingsDrawer').classList.add('open'); $('#scrim').classList.add('on'); }
  function closeDrawer() { $('#settingsDrawer').classList.remove('open'); closeScrim(); }

  function closeScrim() {
    if (!$('#panel').classList.contains('open') && !$('#settingsDrawer').classList.contains('open')) {
      $('#scrim').classList.remove('on');
    }
  }

  // ---------- التنقل بين الشاشات ----------
  function showView(name) {
    S.view = name;
    const en = $('#entryView'); if (en) en.classList.toggle('hidden', name !== 'entry');
    const lo = $('#lobbyView'); if (lo) lo.classList.toggle('hidden', name !== 'lobby');
    const ch = $('#chatView'); if (ch) ch.classList.toggle('hidden', name !== 'chat');
    document.body.classList.toggle('in-chat', name === 'chat');
    hideMenu();
  }

  function showAuth(tab = 'guest') {
    $('#authModal').classList.add('on');
    switchAuthTab(tab);
  }
  function hideAuth() { $('#authModal').classList.remove('on'); }
  function switchAuthTab(tab) {
    $$('#authModal .tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
    $$('#authModal .pane').forEach((p) => p.classList.toggle('active', p.id === tab + 'Form'));
    $('#authError').classList.add('hidden');
  }

  // ---------- الاتصال ----------
  let pendingHello = null;

  function sendPendingHello() {
    if (!pendingHello) return;
    if (pendingHello.mode === 'guest') helloGuest();
    else if (pendingHello.mode === 'account') helloAccount();
  }

  function connect(hello) {
    if (hello) pendingHello = hello;
    const sock = S.ws;
    const unidentified = sock && !S.ready;
    // الضيف يقدر يستخدم نفس السوكت، لكن الحساب لازم سوكت جديد عشان الكوكي
    // تتبعت في الهاندشيك نفسه.
    if (pendingHello && pendingHello.mode === 'guest' && unidentified &&
        (sock.readyState === WebSocket.CONNECTING || sock.readyState === WebSocket.OPEN)) {
      if (sock.readyState === WebSocket.CONNECTING) sock.addEventListener('open', () => sendPendingHello(), { once: true });
      else sendPendingHello();
      return;
    }
    if (unidentified && (sock.readyState === WebSocket.OPEN || sock.readyState === WebSocket.CONNECTING)) {
      sock.retired = true;
      try { sock.close(); } catch { /* ignore */ }
    }
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    S.ws = ws;
    S.closedByUs = false;
    ws.addEventListener('open', () => { S.reconnectDelay = 800; });
    ws.addEventListener('message', (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch { return; }
      const fn = HANDLERS[msg.type];
      if (fn) fn(msg);
    });
    ws.addEventListener('close', (ev) => {
      if (ws.retired) return;
      S.ready = false;
      if (S.closedByUs || S.banned) return;
      if (ev.code === 1008 || ev.code === 4001) return;
      toast('انقطع الاتصال… بحاول أرجع.', true);
      setTimeout(() => { if (!S.closedByUs) connect(null); }, S.reconnectDelay);
      S.reconnectDelay = Math.min(8000, S.reconnectDelay * 1.7);
    });
  }

  function helloAccount() { send({ type: 'hello', mode: 'account' }); }
  function helloGuest() {
    // زائر جديد من غير اسم: بنولّد اسم مؤقت زي موقع المرجع بدل ما نوقفه على شاشة الاسم
    if (!S.guest) S.guest = { nickname: '', gender: 'x', color: (S.colors && S.colors[0]) || '#6c8cff' };
    if (!String(S.guest.nickname || '').trim()) {
      S.guest.nickname = 'ضيف' + String(1000 + Math.floor(Math.random() * 9000));
    }
    send({ type: 'hello', mode: 'guest', ...S.guest });
  }

  // صفحة المرجع مش بتحمّل style.css بتاعنا، فحاويات النوافذ محتاجة ستايل هنا.
  (function ensureOverlayCss() {
    if (document.getElementById('overlay-css')) return;
    const st = document.createElement('style');
    st.id = 'overlay-css';
    st.textContent = `
      .modal-root{position:fixed;inset:0;z-index:120;display:none;align-items:center;justify-content:center;padding:12px;background:rgba(40,26,16,.45)}
      .modal-root.on{display:flex}
      .modal-root .modal-card{max-height:86dvh;overflow:auto}
      .sheet-root{position:fixed;inset:0;z-index:130;display:none;align-items:flex-end;justify-content:center;background:rgba(40,26,16,.45)}
      .sheet-root.on{display:flex}
      .sheet-root .sheet{width:100%;max-width:420px;background:#fff;border-radius:16px 16px 0 0;padding:14px}
    `;
    document.head.appendChild(st);
  })();

  // ---------- الوسائط (صور/ملفات) ----------
  function downscaleImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }

  function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  async function uploadMedia(file) {
    let dataUrl;
    try {
      dataUrl = /^image\//.test(file.type) ? await downscaleImage(file) : await readAsDataUrl(file);
    } catch {
      toast('مش قادر أقرا الملف ده', true);
      return null;
    }
    const comma = dataUrl.indexOf(',');
    const mime = dataUrl.slice(5, dataUrl.indexOf(';'));
    const data = dataUrl.slice(comma + 1);
    const res = await fetch('/api/upload', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: file.name || 'file', mime, data }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { toast(j.message || 'الرفع فشل', true); return null; }
    return j.media;
  }

  function attachFile() {
    const fi = document.querySelector('.c-input input[type=file]') || document.querySelector('input[type=file]');
    if (!fi) { toast('مفيش زر رفع في الشاشة دي', true); return; }
    fi.click();
  }

  async function handlePickedFile(file) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { toast('الملف كبير أوي (الحد ٨ ميجا قبل الضغط)', true); return; }
    toast('بيرفع…');
    const media = await uploadMedia(file);
    if (!media) return;
    const payload = { type: 'msg', room: S.room.id, body: '', media: media.id };
    if (S.reply) payload.replyTo = S.reply.id;
    if (send(payload)) clearReply();
  }

  // ---------- رسائل السيرفر ----------
  const HANDLERS = {
    hello(msg) {
      S.settings = msg.settings || {};
      S.colors = msg.colors || [];
      applySettings();
      if (pendingHello) {
        if (pendingHello.mode === 'account' && !msg.account) {
          showAuth('login');
          setAuthError('الجلسة انتهت، سجّل الدخول تاني.');
          return;
        }
        sendPendingHello();
        return;
      }
      if (msg.account) {
        S.me = msg.account;
        S.account = true;
        renderTopbar();
        sendPendingHello();
        return;
      }
      showView('entry');
    },

    welcome(msg) {
      S.ready = true;
      if (msg.me && msg.me.uid) send({ type: 'notifs' });
      S.me = msg.me;
      S.account = !!msg.account;
      if (!S.account && msg.me && msg.me.token) localStorage.setItem('sawalef_guest', msg.me.token);
      S.rooms = msg.rooms || [];
      hideAuth();
      renderTopbar();
      renderEntry();
      renderLobby();
      // زي المرجع: أول ما تدخل تكون جوّه الغرفة الافتراضية، مش في ردهة الغرف
      const def = (S.settings && S.settings.default_room) || 'general';
      const first = (S.rooms || []).find((r) => r.slug === def) || (S.rooms || []).find((r) => !r.locked) || (S.rooms || [])[0];
      if (first && !first.locked) {
        joinRoom(first.slug);
        showView('chat');
      } else {
        showView('lobby');
      }
      if (S.lastRoom && S.rooms.some((r) => r.slug === S.lastRoom)) {
        // رجوع سريع للغرفة الأخيرة بعد إعادة الاتصال
        if (S.room) joinRoom(S.lastRoom);
      }
    },

    me(msg) {
      if (msg.me) {
        S.me = { ...(S.me || {}), ...msg.me };
        renderTopbar();
        renderMeCard();
        renderAvatarSettings();
      }
    },

    rooms(msg) {
      S.rooms = msg.rooms || [];
      renderLobby();
      renderTabs();
    },

    room_state(msg) {
      S.room = msg.room;
      S.messages = msg.messages || [];
      S.users = msg.users || [];
      S.hasMore = !!msg.hasMore;
      S.loadingHistory = false;
      S.myRole = msg.me ? msg.me.role : 'member';
      S.myMuted = !!(msg.me && msg.me.muted);
      S.lastRoom = S.room.slug;
      localStorage.setItem('sawalef_room', S.room.slug);
      if (!S.openRooms.some((r) => r.id === S.room.id)) {
        S.openRooms.push({ id: S.room.id, slug: S.room.slug, name: S.room.name });
        if (S.openRooms.length > 5) S.openRooms.shift();
      }
      showView('chat');
      closePanel();
      renderTopbar();
      renderTabs();
      renderMessages();
      renderUsers();
      renderSeats();
      renderManage();
      $('#msgInput').focus();
    },

    msg(msg) {
      if (!S.room || msg.room !== S.room.id) return;
      S.messages.push(msg.message);
      appendMessage(msg.message);
      renderSeats();
    },

    history(msg) {
      if (!S.room || msg.room !== S.room.id) return;
      const box = $('#messages');
      const prevHeight = box.scrollHeight;
      const prevTop = box.scrollTop;
      S.messages = [...(msg.messages || []), ...S.messages];
      S.hasMore = !!msg.hasMore;
      S.loadingHistory = false;
      renderMessages();
      box.scrollTop = box.scrollHeight - prevHeight + prevTop;
    },

    users(msg) {
      if (!S.room || msg.room !== S.room.id) return;
      S.users = msg.users || [];
      renderUsers();
      renderSeats();
      refreshRowAvatars();
    },

    system(msg) {
      if (!S.room || msg.room !== S.room.id) return;
      appendSystem(msg.text, msg.kind);
    },

    msg_deleted(msg) {
      if (!S.room || msg.room !== S.room.id) return;
      const m = S.messages.find((x) => x.id === msg.id);
      if (m) m.deleted = true;
      const node = $(`.msg-row[data-id="${msg.id}"]`, $('#messages'));
      if (node && m) node.replaceWith(messageRow({ ...m, deleted: true }));
    },

    notif(msg) {
      S.notifs.unshift({ id: msg.id, icon: msg.kind === 'pm' ? 'chat' : 'info', text: msg.text, ts: msg.ts, read: false });
      if (S.notifs.length > 60) S.notifs.pop();
      S.notifUnread = Number(msg.unread || 0) || (S.notifUnread + 1);
      renderBellBadge();
      if (msg.kind === 'pm') toast(msg.text);
    },

    notifs(msg) {
      S.notifs = (msg.items || []).map((n) => ({
        id: n.id, icon: n.kind === 'pm' ? 'chat' : (n.kind === 'reply' || n.kind === 'mention' ? 'info' : 'info'),
        text: n.text, ts: n.ts, read: !!n.read,
      }));
      S.notifUnread = Number(msg.unread || 0) || 0;
      renderBellBadge();
    },

    pm(msg) {
      const pm = msg.pm;
      const peer = pm.mine ? pm.to : pm.from;
      const win = S.pms.get(peer);
      if (win) appendPm(win, pm);
      else {
        if (!pm.mine) {
          S.unread.set(peer, (S.unread.get(peer) || 0) + 1);
          pushNotif('chat', `رسالة خاصة من ${pm.fromNick}: ${String(pm.body || '').slice(0, 60)}`);
          renderUsers();
          toast(`رسالة خاصة من ${pm.fromNick}`);
        }
      }
    },

    pm_thread(msg) {
      const win = S.pms.get(msg.with);
      if (!win) return;
      win.nick = msg.nick || win.nick;
      win.color = msg.color || win.color;
      win.online = !!msg.online;
      win.body.replaceChildren();
      (msg.messages || []).forEach((pm) => appendPm(win, pm, true));
      renderPmHead(win);
      win.body.scrollTop = win.body.scrollHeight;
    },

    profile_saved(msg) {
      S.me = { ...S.me, ...msg.me };
      renderTopbar();
      renderMeCard();
      closeModal();
      toast('تم حفظ البروفايل');
    },

    settings(msg) { S.settings = msg.settings || {}; applySettings(); },

    error(msg) {
      if (msg.code === 'nickname_taken' || msg.code === 'nickname_reserved') {
        if (S.guest) {
          showAuth('guest');
          setAuthError(msg.message);
          const box = $('#authError');
          if (msg.suggestions && msg.suggestions.length) {
            box.append(el('div', { class: 'chips', style: 'margin-top:8px' },
              msg.suggestions.map((sug) => el('button', {
                type: 'button', class: 'chip', text: sug,
                onclick: () => {
                  S.guest.nickname = sug;
                  $('#guestForm').nickname.value = sug;
                  hideAuth();
                  connect({ mode: 'guest' });
                },
              }))));
          }
          return;
        }
      }
      if (msg.code === 'bad_password' && msg.needPassword) { openPasswordPrompt(msg.room); return; }
      if (msg.code === 'needLogin' || msg.code === 'no_session') { showAuth('login'); setAuthError(msg.message); return; }
      toast(msg.message || 'حصل خطأ', true);
    },

    banned(msg) {
      S.banned = true; S.closedByUs = true;
      $('#bannedReason').textContent = msg.reason || 'مخالفة القواعد';
      $('#bannedUntil').textContent = msg.until ? `الحظر ينتهي بعد ${msg.duration}` : 'الحظر دائم.';
      $('#bannedScreen').classList.remove('hidden');
      $('#chatView').classList.add('hidden');
      $('#entryView').classList.add('hidden');
      $('#lobbyView').classList.add('hidden');
    },

    you_kicked(msg) {
      toast(msg.text || 'تم طردك من الغرفة', true);
      S.room = null; S.messages = []; S.openRooms = [];
      showView('lobby');
      renderLobby();
    },

    you_muted(msg) { toast(msg.text || 'تم كتمك', true); },
    you_unmuted() { toast('تم فك الكتم'); },
    role_changed(msg) { toast(msg.role === 'mod' ? 'بقيت مشرف في الغرفة' : 'رجعت عضو عادي'); },
    room_deleted(msg) {
      toast(`الغرفة "${msg.name}" اتحذفت`);
      S.openRooms = S.openRooms.filter((r) => r.id !== msg.room);
      if (S.room && S.room.id === msg.room) { S.room = null; showView('lobby'); }
      renderTabs();
    },
    room_created(msg) { closeModal(); if (msg.room) joinRoom(msg.room.slug); },
    room_updated(msg) {
      if (S.room && S.room.id === msg.room.id) { S.room = { ...S.room, ...msg.room }; renderTabs(); renderManage(); }
    },
    session_replaced() {
      S.closedByUs = true;
      toast('الجلسة اتفتحت من جهاز تاني', true);
      setTimeout(() => location.reload(), 1200);
    },
    logged_out() { S.closedByUs = true; location.reload(); },
    admin_ok() { toast('تم'); },
    pong() {},
  };

  function setAuthError(text) {
    const box = $('#authError');
    box.textContent = text;
    box.classList.remove('hidden');
  }

  function applySettings() {
    const s = S.settings;
    if (s.siteName) {
      document.title = `${s.siteName} — دردشة عربية`;
      const siteEl = $('#siteName');
      if (siteEl) siteEl.textContent = s.siteName;
      $('#authSiteName').textContent = s.siteName;
      $('#heroName').textContent = s.siteName;
      const bn = $('#brandName'); if (bn) bn.textContent = s.siteName;
      const fb = $('#footerBrand'); if (fb) fb.textContent = s.siteName;
      const fl = $('#footerLink'); if (fl) fl.textContent = s.siteName + ' — دردشة عربية';
    }
    if (s.tagline) $('#heroText').textContent = 'غرف متعددة، رسائل لحظية بسرعة البرق، رسائل خاصة، وإشراف حقيقي. ادخل باسمك من غير تعقيد، أو اعمل حساب يحفظ اسمك وسجلك.';
    $('#msgInput').maxLength = s.maxLen || 600;
    $('#guestForm').nickname.maxLength = s.maxNick || 20;
    $('#registerForm').nickname.maxLength = s.maxNick || 20;
    renderEntry();
  }

  // ---------- التوجيه ----------
  function wireAuth() {
    $$('#authModal .tab').forEach((tab) => tab.addEventListener('click', () => switchAuthTab(tab.dataset.tab)));
    $('#authClose').addEventListener('click', hideAuth);
    $$('[data-open]').forEach((b) => b.addEventListener('click', () => showAuth(b.dataset.open)));

    $$('#authModal .chips').forEach((group) => {
      group.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip'); if (!chip) return;
        $$('.chip', group).forEach((c) => c.classList.toggle('active', c === chip));
      });
    });

    $('#guestForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const nick = f.nickname.value.trim();
      if (Array.from(nick).length < 2) return setAuthError('الاسم لازم يكون حرفين على الأقل.');
      S.guest = {
        nickname: nick,
        gender: selectedGender($('#guestGenders')),
        color: selectedColor($('#guestColors')),
        token: localStorage.getItem('sawalef_guest') || '',
      };
      hideAuth();
      connect({ mode: 'guest' });
    });

    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        const out = await api('/api/login', { username: f.username.value, password: f.password.value });
        S.me = out.account; S.account = true;
        hideAuth();
        connect({ mode: 'account' });
      } catch (err) { setAuthError(AUTH_ERRORS[err.code] || err.message); }
    });

    $('#registerForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        const out = await api('/api/register', {
          username: f.username.value,
          nickname: f.nickname.value,
          password: f.password.value,
          color: selectedColor($('#regColors')),
          gender: 'x',
        });
        S.me = out.account; S.account = true;
        hideAuth();
        connect({ mode: 'account' });
      } catch (err) { setAuthError(AUTH_ERRORS[err.code] || err.message); }
    });
  }

  const AUTH_ERRORS = {
    bad_credentials: 'اسم المستخدم أو كلمة السر غلط.',
    username_taken: 'اسم المستخدم محجوز، جرّب اسم تاني.',
    bad_username: 'اسم المستخدم 3-24 حرف: حروف وأرقام و _ و . بس.',
    weak_password: 'كلمة السر 8 حروف على الأقل.',
    rate_limited: 'محاولات كتير، استنى شوية.',
    register_closed: 'التسجيل مقفول حاليًا.',
  };

  function buildSwatches(container, selected) {
    container.replaceChildren();
    S.colors.forEach((c) => {
      const b = el('button', { type: 'button', class: 'swatch' + (c === selected ? ' active' : ''), 'aria-label': 'لون' });
      b.style.background = c;
      b.dataset.color = c;
      b.addEventListener('click', () => {
        $$('.swatch', container).forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
      });
      container.append(b);
    });
  }
  const selectedColor = (c) => { const a = $('.swatch.active', c); return a ? a.dataset.color : (S.colors[0] || '#5b8bd0'); };
  const selectedGender = (c) => { const a = $('.chip.active', c); return a ? a.dataset.gender : 'x'; };

  function wireUi() {
    const guard = (sel, fn) => { const n = $(sel); if (n) n.addEventListener('click', fn); };

    $('#scrim').addEventListener('click', () => { closePanel(); closeDrawer(); });
    guard('#panelClose', closePanel);
    guard('#tbMenu', openMenu);
    guard('#tbMail', openPmPicker);
    guard('#tbBell', openNotifications);
    guard('#tbWall', openWall);
    guard('#tbStore', openStore);
    guard('#tbSettings', openMenu);
    guard('#tbCompose', openNewRoom);
    guard('#rocketBtn', () => toast('الرسالة الصاروخية في المرحلة الجاية'));
    guard('#footerX', () => { const f = document.querySelector('.chat-footer'); if (f) f.style.display = 'none'; });
    guard('#noticeX', () => $('#noticeBar').classList.add('hidden'));
    guard('#textTool', () => toast('ألوان النص في المرحلة الجاية'));
    guard('#tbProfile', () => { if (window.matchMedia('(max-width: 900px)').matches) openMenu(); else openProfile(); });
    guard('#menuBack', hideMenu);
    guard('#roomPillX', () => {
      if (!S.room) return;
      send({ type: 'leave', room: S.room.id });
      S.openRooms = S.openRooms.filter((r) => r.id !== S.room.id);
      S.room = null;
      renderTabs();
      renderTopbar();
      showView('lobby');
      renderLobby();
    });

    $$('#bottomNav .bn-item').forEach((b) => b.addEventListener('click', () => navAction(b.dataset.bn)));
    $$('[data-ptab]').forEach((b) => b.addEventListener('click', () => setPanelTab(b.dataset.ptab)));

    const rf = $('#roomFilter'); if (rf) rf.addEventListener('input', renderLobby);
    const pf = $('#panelFilter'); if (pf) pf.addEventListener('input', () => {
      if (S.panelTab === 'rooms') renderRoomsPanel(); else renderUsers();
    });

    $('#composer').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('#msgInput');
      const text = input.value.trim();
      if (!text || !S.room) return;
      const payload = { type: 'msg', room: S.room.id, body: text };
    if (S.reply) payload.replyTo = S.reply.id;
    if (send(payload)) { input.value = ''; clearReply(); }
    });

    guard('#emojiBtn', toggleEmoji);
    guard('#plusBtn', openMenu);
    guard('#micTool', () => toast('الصوت في المرحلة الجاية'));
    guard('#camTool', () => toast('الصورة في المرحلة الجاية'));
    guard('#micBtn', () => toast('الصوت في المرحلة الجاية'));
    guard('#rsMic', () => toast('المايك جاي في مرحلة الصوت'));
    guard('#rsSound', () => toast('الصوت جاي في مرحلة الصوت'));
    guard('#rsInvite', () => toast('دعوة الأصدقاء جاية في مرحلة الأصدقاء'));
    guard('#soundBtn', () => toast('الصوت في المرحلة الجاية'));

    $('#messages').addEventListener('scroll', () => {
      const box = $('#messages');
      if (box.scrollTop < 60 && S.hasMore && !S.loadingHistory && S.room && S.messages.length) {
        S.loadingHistory = true;
        send({ type: 'history', room: S.room.id, before: S.messages[0].id });
      }
      if (box.scrollHeight - box.scrollTop - box.clientHeight < 160) setJumpLatest(false);
    });
    const jlBtn = $('#jumpLatest');
    if (jlBtn) jlBtn.addEventListener('click', () => {
      const box = $('#messages');
      pinBottom($('.c-msgs', box) || box);
      setJumpLatest(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeSheet(); closeModal(); closePanel(); closeDrawer(); hideAuth(); hideMenu(); }
    });
  }

  function setNavActive(name) {
    $$('#bottomNav .bn-item').forEach((b) => b.classList.toggle('active', b.dataset.bn === name));
  }

  function navAction(name) {
    switch (name) {
      case 'rooms': setNavActive('rooms'); openPanel('rooms'); break;
      case 'members': setNavActive('rooms'); openPanel('members'); break;
      case 'pm': openPmPicker(); break;
      case 'notif': setNavActive('notif'); openNotifications(); break;
      case 'wall': setNavActive('wall'); openWall(); break;
      case 'settings': openSettings(); break;
      case 'menu': setNavActive('menu'); openMenu(); break;
      default: break;
    }
  }

  function setPanelTab(tab) {
    S.panelTab = tab;
    $$('[data-ptab]').forEach((b) => b.classList.toggle('active', b.dataset.ptab === tab));
    $('#panelMembers').classList.toggle('hidden', tab !== 'members');
    $('#panelRooms').classList.toggle('hidden', tab !== 'rooms');
    $('#panelManage').classList.toggle('hidden', tab !== 'manage');
    const label = $('#panelSubLabel');
    if (label) label.textContent = tab === 'rooms' ? 'الغرف المتاحة' : tab === 'manage' ? 'إدارة الغرفة' : 'متصل الآن';
    const filter = $('#panelFilter');
    if (filter) filter.placeholder = tab === 'rooms' ? 'بحث عن غرفة' : 'بحث عن مستخدمين';
    if (tab === 'manage') renderManage();
    if (tab === 'rooms') renderRoomsPanel();
    if (tab === 'members') renderUsers();
  }

  function openPanel(tab = 'members') {
    $('#panel').classList.add('open');
    if (window.matchMedia('(max-width: 900px)').matches) $('#scrim').classList.add('on');
    setPanelTab(tab);
  }
  function closePanel() {
    $('#panel').classList.remove('open');
    closeScrim();
  }

  // ---------- الشريط العلوي وصفحة الدخول ----------
  function renderTopbar() {
    const s = S.settings;
    const known = !!S.me;
    ['#tbMail', '#tbBell', '#tbProfile'].forEach((sel) => { const n = $(sel); if (n) n.classList.toggle('hidden', !known); });
    const compose = $('#tbCompose');
    if (compose) compose.classList.toggle('hidden', !s.allowRoomCreate);
    const av = $('#tbAvatar');
    if (av) {
      av.textContent = S.me ? initialOf(S.me.nick) : '؟';
      av.style.background = S.me ? S.me.color : '#2c6fb5';
    }
    const cme = $('#composerAvatar');
    if (cme) cme.innerHTML = '<svg viewBox="0 0 42 42" aria-hidden="true">'
      + '<path d="M9 7h24a5 5 0 0 1 5 5v14a5 5 0 0 1-5 5H19l-7 6v-6h-3a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5Z" fill="#3aa856"/>'
      + '<circle cx="15" cy="19" r="2.1" fill="#fff"/><circle cx="21" cy="19" r="2.1" fill="#fff"/><circle cx="27" cy="19" r="2.1" fill="#fff"/></svg>';
    const pill = $('#roomPillName');
    if (pill) pill.textContent = S.room ? S.room.name : (s.siteName || 'سوالف');
    const px = $('#roomPillX');
    if (px) px.classList.toggle('hidden', !S.room);
  }

  function renderEntry() {
    const total = S.rooms.reduce((sum, r) => sum + (r.online || 0), 0);
    $('#heroOnline').textContent = `متصل الآن: ${total}`;
  }

  // ---------- ردهة الغرف ----------
  function renderLobby() {
    const grid = $('#roomGrid');
    if (!grid) return;
    const filter = ($('#roomFilter').value || '').trim();
    grid.replaceChildren();
    const list = S.rooms.filter((r) => !filter || r.name.includes(filter) || (r.topic || '').includes(filter));
    if (!list.length) {
      grid.append(el('div', { class: 'empty-note', text: 'مفيش غرف مطابقة. جرّب كلمة تانية أو أنشئ غرفة جديدة.' }));
    }
    list.forEach((r, i) => {
      const card = el('div', { class: 'room-card' },
        el('div', { class: 'room-card-top' },
          el('div', { style: 'min-width:0;flex:1' },
            el('h3', {}, r.name, el('span', { class: 'pin', text: 'مثبتة' })),
            el('p', { text: r.topic || 'غرفة عامة للدردشة' })),
          el('div', { class: 'room-icon' + (i % 2 ? ' alt' : ''), html: '<svg viewBox="0 0 24 24" style="width:22px;height:22px"><circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01M8.5 14.5a4.5 4.5 0 0 0 7 0"/></svg>' })),
        el('div', { class: 'room-card-foot' },
          el('span', { class: 'online-badge' }, el('i'), 'متصل', el('b', { text: String(r.online || 0) })),
          r.locked ? el('span', { class: 'locked-badge', text: 'مقفولة' }) : null,
          el('button', { class: 'enter-btn', onclick: () => joinRoom(r.slug) }, 'دخول',
            el('svg', { viewBox: '0 0 24 24', style: 'width:14px;height:14px;transform:scaleX(-1)' }))));
      grid.append(card);
    });

    const head = $('.lobby-search');
    if (head && !$('#newRoomBtn', head)) {
      head.append(el('button', {
        class: 'btn accent small', id: 'newRoomBtn', text: 'غرفة جديدة', onclick: openNewRoom,
      }));
    }
  }

  function joinRoom(slug, password) {
    send({ type: 'join', room: slug, ...(password ? { password } : {}) });
  }

  // ---------- تبويبات الغرف ----------
  function renderTabs() {
    const box = $('#roomTabs');
    if (!box) return;
    let strip = $('#roomTabs .z2hq');
    if (!strip) { strip = el('div', { class: 'z2hq', role: 'tablist', 'aria-label': 'الغرف المفتوحة' }); box.prepend(strip); }
    strip.replaceChildren();
    S.openRooms.forEach((r) => {
      const active = !!(S.room && S.room.id === r.id);
      const btn = el('button', { type: 'button', role: 'tab', 'aria-selected': active ? 'true' : 'false' },
        el('i', { class: 'f7-icons', text: 'bubble_left_fill' }),
        el('span', { dir: 'auto', text: r.name }));
      btn.addEventListener('click', () => { if (!active) joinRoom(r.slug); });
      const chip = el('div', { class: 'z2iq' + (active ? ' on' : '') }, btn);
      if (active) {
        const x = el('button', { type: 'button', class: 'x', 'aria-label': 'إغلاق هذه الغرفة', title: 'إغلاق هذه الغرفة', text: '×' });
        x.addEventListener('click', (e) => {
          e.stopPropagation();
          send({ type: 'leave', room: r.id });
          S.openRooms = S.openRooms.filter((o) => o.id !== r.id);
          S.room = null;
          renderTabs();
          renderTopbar();
          showView('lobby');
          renderLobby();
        });
        chip.append(x);
      }
      strip.append(chip);
    });
  }


  // ---------- شريط المقاعد ----------
  function renderSeats() {
    const row = $('#seatsRow');
    if (!row) return;
    row.replaceChildren();
    const total = 9;
    const list = S.users.slice(0, total);
    list.forEach((u) => {
      row.append(el('div', { class: 'seat filled', title: u.nick }, avatar(u, ''), el('span', { class: 'live-dot' })));
    });
    for (let i = list.length; i < total; i++) row.append(el('div', { class: 'seat', text: '+' }));
  }

  // صورة العضو في الصفوف المرسومة: صف قديم مرسوم قبل رفع الصورة لازم يتحدّث،
  // وإلا يفضل مربّع الحرف جنب الاسم بعد ما العضو يرفع صورته.
  function refreshRowAvatars() {
    for (const row of document.querySelectorAll('#messages .msg-row[data-uid]')) {
      const uid = row.dataset.uid;
      if (!uid) continue;
      const u = S.users.find((x) => x.uid === uid);
      const box = row.querySelector('.msg-av');
      if (!u || !box) continue;
      box.replaceChildren(avatar(u, '', { brand: true }));
    }
  }

  // ---------- الرسائل ----------
  const ROLE_LABEL = { admin: 'إدارة', owner: 'صاحب الغرفة', mod: 'مشرف' };

  function messageRow(m, opts = {}) {
    const found = S.users.find((u) => u.uid === m.uid) || S.users.find((u) => u.nick === m.nick);
    const user = found || { nick: m.nick };
    const role = (found || {}).role;
    const nameNode = el('span', { class: 'mname', title: 'منشن', dir: 'auto' }, el('bdi', { text: m.nick }));
    nameNode.addEventListener('click', (e) => { e.stopPropagation(); openUserSheet({ uid: m.uid, nick: m.nick, color: user.color, role }); });
    const row = el('div', { class: 'msg cl' + (m.deleted ? ' deleted' : ''), dataset: { id: m.id, uid: m.uid || '' } },
      el('div', { class: 'mbody z56q' },
        el('button', { class: 'mava', type: 'button', 'aria-label': m.nick }, rowAvatar(user, m)),
        el('div', { class: 'z5aq' },
          el('div', { class: 'z59q' },
            nameNode,
            el('span', { class: 'z57q', text: ':' }),
            el('span', { class: 'mtext', text: (m.deleted ? 'تم حذف الرسالة' : m.body) })),
          m.media && !m.deleted ? (
            m.media.kind === 'image'
              ? el('a', { class: 'm-media', href: '/media/' + m.media.id, target: '_blank', rel: 'noopener',
                  onclick: (e) => e.stopPropagation() },
                  el('img', { src: '/media/' + m.media.id, alt: m.media.name || 'صورة', loading: 'lazy' }))
              : el('a', { class: 'm-file', href: '/media/' + m.media.id, target: '_blank', rel: 'noopener', download: m.media.name || '',
                  onclick: (e) => e.stopPropagation() },
                  el('span', { class: 'mf-ic', html: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/></svg>' }),
                  el('b', { text: m.media.name || 'ملف' }),
                  el('i', { text: Math.max(1, Math.round((m.media.size || 0) / 1024)) + ' ك.ب' }))
          ) : null,
          m.reply ? el('button', { type: 'button', class: 'mreply', title: 'الرسالة الأصلية',
            onclick: (e) => { e.stopPropagation(); scrollToMessage(m.reply.id); } },
            el('b', { text: m.reply.nick }),
            el('span', { text: ': ' + String(m.reply.body || '').slice(0, 80) })) : null),
        el('span', { class: 'z5cq' },
          el('span', { class: 'z5hq', text: fmtTime(m.ts) }),
          el('button', { type: 'button', class: 'z5dq', 'aria-label': 'خيارات الرسالة', title: 'خيارات الرسالة',
            html: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 3.5 8 8l4.5-4.5M3.5 8.5 8 13l4.5-4.5"></path></svg>' }))));
    row.addEventListener('click', () => openMessageSheet(m));
    return row;
  }

  function welcomeRow() {
    const site = (S.settings && S.settings.siteName) || 'سوالف';
    const reg = el('button', { class: 'cb-reg', type: 'button' },
      el('i', { class: 'f7-icons', text: 'person_badge_plus_fill' }), 'سجّل اسمك مجاناً — اضغط هنا');
    reg.addEventListener('click', () => showAuth('register'));
    return el('div', { class: 'z4vq' },
      el('button', { class: 'z50q', type: 'button', 'aria-label': 'ابدأ بثاً مباشراً' },
        el('i', { class: 'f7-icons', text: 'videocam_fill' })),
      el('div', { class: 'z4yq' }, reg),
      el('button', { type: 'button', class: 'z4zq', 'aria-label': 'بث مباشر' },
        el('i', { class: 'f7-icons', text: 'dot_radiowaves_left_right' }),
        el('span', { text: 'بث مباشر' })));
  }

  function welcomeCard() {
    const site = (S.settings && S.settings.siteName) || 'سوالف';
    return el('div', { class: 'z1yq' },
      el('div', { class: 'z1xq', 'aria-hidden': 'true' },
        el('img', { alt: '', src: '/assets/our-mark.svg' }),
        el('p', {}, 'أهلاً بكم في ', el('bdi', { text: site }), el('br'), 'نتمنى لكم أسعد الأوقات')),
      el('div', { class: 'c-msgs' },
        S.hasMore ? el('button', { class: 'z9fq', type: 'button', text: 'عرض الرسائل الأقدم' }) : null));
  }

  // نزول لآخر الرسائل، وبعدها نلصق أعلى أول صف ظاهر بحدّ منطقة التمرير
  // عشان ما يبقاش فيه صف مقطوع نصّه تحت شريط التسجيل (زي المرجع).
  function pinBottom(sc) {
    if (!sc) return;
    sc.scrollTop = sc.scrollHeight;
    const rows = [...sc.children].filter((el) => el.getBoundingClientRect().height > 0);
    if (!rows.length) return;
    const top = sc.getBoundingClientRect().top;
    const first = rows.find((r) => r.getBoundingClientRect().bottom > top + 1);
    if (!first) return;
    const delta = first.getBoundingClientRect().top - top;
    if (delta < -0.5) sc.scrollTop = Math.max(0, sc.scrollTop + delta);
  }

  function renderMessages() {
    const box = $('#messages');
    if (!box) return;
    box.replaceChildren();
    box.append(welcomeRow());
    const w = welcomeCard();
    box.append(w);
    const list = $('.c-msgs', w);
    S.messages.forEach((m) => {
      if (m.kind === 'system' || m.kind === 'mod') { list.append(systemRowNode(m.body, m.kind)); return; }
      list.append(messageRow(m));
    });
    if (!S.messages.length) list.append(el('div', { class: 'zidq', text: 'الغرفة لسه فاضية — ابدأ الكلام.' }));
    const sc = $('.c-msgs', box) || box;
    const toBottom = () => pinBottom(sc);
    toBottom();
    requestAnimationFrame(toBottom);
    setTimeout(toBottom, 60);
    setTimeout(toBottom, 300);
    window.addEventListener('load', toBottom, { once: true });
    setJumpLatest(false);
  }

  function appendMessage(m) {
    const box = $('#messages');
    if (!box) return;
    const list = $('.c-msgs', box) || box;
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 160;
    if (m.kind === 'system' || m.kind === 'mod') list.append(systemRowNode(m.body, m.kind));
    else list.append(messageRow(m));
    if (atBottom) pinBottom(list);
    else setJumpLatest(true);
  }

  function renderAvatarSettings() {
    const box = $('#avatarPreview');
    if (!box) return;
    box.replaceChildren(S.me ? avatar(S.me, 'lg') : document.createTextNode(''));
  }

  function pickAvatarFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { toast('اختار صورة PNG أو JPG.', true); return; }
    if (file.size > 6 * 1024 * 1024) { toast('الصورة كبيرة. أقصى حجم 6 ميجا.', true); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const SIDE = 128;
      const cv = document.createElement('canvas');
      cv.width = SIDE; cv.height = SIDE;
      const ctx = cv.getContext('2d');
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
      URL.revokeObjectURL(url);
      const data = cv.toDataURL('image/jpeg', 0.86);
      send({ type: 'avatar_set', data });
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('الصورة مش مقروءة.', true); };
    img.src = url;
  }

  function setJumpLatest(on) {
    const b = $('#jumpLatest');
    if (!b) return;
    b.classList.toggle('hidden', !on);
  }

  function systemRowNode(text, kind = 'info') {
    return el('div', { class: 'zi9q' },
      el('div', { class: 'zibq' },
        el('i', { class: 'f7-icons zicq', 'aria-hidden': 'true', text: 'speaker_3_fill' }),
        el('span', { text: 'رسالة النظام' })),
      el('div', { class: 'ziaq' }, el('div', { class: 'zidq', text: text })));
  }

  function appendSystem(text, kind = 'info') {
    pushNotif(kind === 'mod' ? 'shield' : 'info', text);
    const box = $('#messages');
    const list = $('.c-msgs', box) || box;
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 160;
    list.append(systemRowNode(text, kind));
    if (atBottom) pinBottom(list);
  }

  // ---------- اللوحة اليمنى ----------
  function renderMeCard() {
    const card = $('#meCard');
    if (!card) return;
    if (!S.me) { card.replaceChildren(); return; }
    card.replaceChildren(
      el('button', { class: 'z23q', type: 'button', 'aria-label': 'قائمة الحساب', 'aria-expanded': 'false' }, avImg(S.me)),
      el('div', { class: 'z24q' },
        el('b', {}, el('bdi', { text: S.me.nick })),
        el('span', {},
          el('img', { class: 'z2fq', alt: (S.me.gender === 'f') ? 'أنثى' : 'ذكر', src: (S.me.gender === 'f') ? GENDER_F : GENDER_M }),
          el('span', { class: 'coins' }, el('i'), '0'))),
      el('span', { class: 'z22q' },
        el('button', { type: 'button', 'aria-label': 'حسابي', title: 'حسابي',
          onclick: (e) => { e.stopPropagation(); openSettings(); } }, el('i', { class: 'f7-icons', text: 'gear_alt' })),
        el('button', { type: 'button', 'aria-label': 'شراء رصيد', title: 'شراء رصيد',
          onclick: (e) => { e.stopPropagation(); toast('الرصيد بيتفعل مع الهدايا والنجوم — قريبًا'); } },
          el('i', { class: 'f7-icons gold', text: 'money_dollar_circle_fill' }))));
    const fl = $('#footerLink');
    if (fl) fl.textContent = 'سوالف';
  }

  function renderUsers() {
    const list = $('#userList');
    if (!list) return;
    renderMeCard();
    const q = (($('#panelFilter') && $('#panelFilter').value) || '').trim();
    const mc = $('#membersCount'); if (mc) mc.innerHTML = '<b>' + S.users.length + '</b>';
    const liveCount = document.querySelector('.z29q bdi'); if (liveCount) liveCount.textContent = String(S.users.length);
    const sc = $('#stripCount'); if (sc) sc.innerHTML = '<b>' + S.users.length + '</b>';
    list.replaceChildren();
    const shown = S.users.filter((u) => !q || u.nick.includes(q));
    shown.forEach((u) => {
      const rank = u.role === 'owner' ? 'rk-owner' : u.role === 'admin' ? 'rk-admin'
        : u.role === 'mod' ? 'rk-mod' : (u.role === 'super' || u.role === 'chief') ? 'rk-chief' : 'rk-member';
      const rankImg = u.role === 'owner' ? 'owner.svg' : u.role === 'admin' ? 'admin.svg'
        : u.role === 'mod' ? 'mod.svg' : u.role === 'super' ? 'super.svg'
        : u.role === 'chief' ? 'nx_chief.png' : 'nx_row_user.svg';
      const row = el('button', { class: 'z2eq ' + rank, type: 'button', title: ROLE_LABEL[u.role] || 'عضو' },
        el('span', { class: 'z2cq' }, el('img', { alt: '', src: '/media/default_images/rank/' + rankImg })),
        avImg(u, 'z2aq'),
        el('span', { class: 'z26q' }, el('bdi', { text: u.nick })),
        el('img', { class: 'z2fq', alt: u.gender === 'f' ? 'أنثى' : 'ذكر', src: u.gender === 'f' ? GENDER_F : GENDER_M }));
      row.addEventListener('click', () => openUserSheet(u));
      list.append(row);
    });
    if (!shown.length) list.append(el('div', { class: 'z26q', text: q ? 'مفيش نتائج للبحث.' : 'مفيش حد متصل دلوقتي.' }));
  }

  function renderRoomsPanel() {
    const list = $('#roomPanelList');
    if (!list) return;
    const q = (($('#panelFilter') && $('#panelFilter').value) || '').trim();
    list.replaceChildren();
    const shown = S.rooms.filter((r) => !q || r.name.includes(q));
    shown.forEach((r) => {
      const row = el('div', {
        class: 'room-row',
        onclick: () => { joinRoom(r.slug); closePanel(); },
      },
      el('div', { class: 'room-icon', style: 'width:30px;height:30px;border-radius:9px', html: '<svg viewBox="0 0 24 24" style="width:15px;height:15px"><path d="M21 15a4 4 0 0 1-4 4H8l-4 3V6a3 3 0 0 1 3-3h10a4 4 0 0 1 4 4v8Z"/></svg>' }),
      el('div', { class: 'who' },
        el('strong', { text: r.name }),
        el('div', { class: 'sub', text: `${r.online || 0} متصل${r.locked ? ' · مقفولة بكلمة سر' : ''}` })),
      el('span', { class: 'act', html: r.locked
        ? '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>' }));
      list.append(row);
    });
    if (!shown.length) list.append(el('div', { class: 'empty-note', text: 'مفيش غرف مطابقة.' }));
  }

  function renderManage() {
    const box = $('#panelManage');
    if (!box) return;
    box.replaceChildren();
    if (!S.room) { box.append(el('div', { class: 'empty-note', text: 'ادخل غرفة الأول.' })); return; }
    const mod = ['owner', 'mod', 'admin'].includes(S.myRole);
    const owner = ['owner', 'admin'].includes(S.myRole);

    box.append(el('div', { class: 'panel-sub' }, el('span', { text: 'أدوات الغرفة' })));
    const tools = el('div', { style: 'display:flex;flex-direction:column;gap:8px' });
    tools.append(el('button', { class: 'sheet-btn', onclick: () => openUserListForMod() },
      'إدارة الأعضاء', el('span', { class: 'sub muted', text: ' (كتم/طرد/حظر)' })));
    if (owner) {
      tools.append(el('button', { class: 'sheet-btn', onclick: openRoomSettings }, 'إعدادات الغرفة'));
    }
    if (S.me && S.me.admin) {
      tools.append(el('a', { class: 'sheet-btn', href: '/admin', target: '_blank' }, 'لوحة الإدارة'));
    }
    box.append(tools);
    if (!mod) {
      box.append(el('div', { class: 'empty-note', text: 'أدوات الإشراف بتظهر لصاحب الغرفة والمشرفين.' }));
    }
    box.append(el('div', { class: 'panel-sub' }, el('span', { text: 'عن الغرفة' })));
    box.append(el('div', { class: 'hint' },
      `الاسم: ${S.room.name}`, el('br'),
      `الوصف: ${S.room.topic || '—'}`, el('br'),
      `دورك: ${ROLE_LABEL[S.myRole] || 'عضو'}`, el('br'),
      S.room.locked ? 'الغرفة مقفولة بكلمة سر' : 'غرفة مفتوحة',
      S.room.slowmode ? ` · الوضع الهادي: ${S.room.slowmode}ث` : ''));
  }

  function openUserListForMod() { openPanel('members'); }

  function renderSearch() {
    const box = $('#searchResults');
    if (!box) return;
    const q = ($('#msgSearch').value || '').trim();
    box.replaceChildren();
    if (!q) { box.append(el('div', { class: 'empty-note', text: 'اكتب كلمة للبحث في رسائل الغرفة.' })); return; }
    const hits = S.messages.filter((m) => !m.deleted && m.body.includes(q)).slice(-40).reverse();
    if (!hits.length) { box.append(el('div', { class: 'empty-note', text: 'مفيش نتائج.' })); return; }
    hits.forEach((m) => {
      box.append(el('div', { class: 'user-row', onclick: () => scrollToMessage(m.id) },
        el('div', { class: 'who' },
          el('strong', { text: m.nick }),
          el('div', { class: 'sub', text: m.body.slice(0, 90) })),
        el('span', { class: 'sub muted', text: fmtTime(m.ts) })));
    });
  }

  function scrollToMessage(id) {
    const node = $(`.msg-row[data-id="${id}"], .msg[data-id="${id}"]`, $('#messages'));
    if (!node) return;
    node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    node.style.transition = 'background .3s';
    node.style.background = '#fff3e3';
    setTimeout(() => { node.style.background = ''; }, 1200);
  }

  // ---------- الرسائل الخاصة ----------
  function openPm(uid, nick, color) {
    closePanel();
    let win = S.pms.get(uid);
    if (!win) {
      const body = el('div', { class: 'pm-body' });
      const head = el('div', { class: 'pm-head' });
      const input = el('input', { type: 'text', placeholder: 'رسالة خاصة…', maxlength: '600', 'aria-label': 'رسالة خاصة' });
      const form = el('form', { class: 'pm-form' }, input,
        el('button', { type: 'submit', class: 'c-send', style: 'width:36px;height:36px;border-radius:50%' },
          el('span', { html: '<svg viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M12 19V5M6 11l6-6 6 6"/></svg>' })));
      const box = el('div', { class: 'pm-win' }, head, body, form);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        if (!send({ type: 'pm', to: uid, body: text })) return;
        input.value = '';
      });
      $('#pmDock').append(box);
      win = { uid, nick, color, online: true, el: box, head, body, input };
      S.pms.set(uid, win);
      S.unread.delete(uid);
      renderUsers();
      send({ type: 'pm_thread', with: uid });
    }
    win.el.classList.remove('hidden');
    renderPmHead(win);
    win.input.focus();
  }

  function renderPmHead(win) {
    win.head.replaceChildren(
      avatar({ nick: win.nick, color: win.color }, 'xs'),
      el('div', { style: 'flex:1;min-width:0' },
        el('strong', { text: win.nick }),
        el('div', { class: 'status', text: win.online ? 'متصل الآن' : 'غير متصل' })),
      el('button', {
        class: 'x', 'aria-label': 'إغلاق',
        onclick: () => { win.el.remove(); S.pms.delete(win.uid); },
      }, el('span', { html: '<svg viewBox="0 0 24 24" style="width:14px;height:14px"><path d="M6 6l12 12M18 6 6 18"/></svg>' })));
  }

  function appendPm(win, pm, bulk = false) {
    const mine = pm.mine != null ? pm.mine : (S.me && pm.from === S.me.uid);
    win.body.append(el('div', { class: `pm-msg${mine ? ' mine' : ''}`, text: pm.body }));
    if (!bulk) win.body.scrollTop = win.body.scrollHeight;
  }

  function openPmPicker() {
    const others = S.users.filter((u) => (!S.me || u.uid !== S.me.uid) && !u.demo);
    if (!others.length) { toast('مفيش حد تاني متصل بحساب حقيقي دلوقتي — افتح تاب تاني وادخل بحساب تاني.'); return; }
    openSheet('رسالة خاصة', others.slice(0, 12).map((u) => ({
      label: u.nick, onClick: () => openPm(u.uid, u.nick, u.color),
    })));
  }

  // ---------- أوراق الإجراءات ----------
  function openSheet(title, buttons) {
    closeSheet();
    const root = $('#sheetRoot');
    root.classList.add('on');
    const sheet = el('div', { class: 'sheet' },
      el('h3', { text: title }),
      buttons.map((b) => el('button', {
        class: 'sheet-btn' + (b.danger ? ' danger' : ''),
        onclick: () => { closeSheet(); if (b.onClick) b.onClick(); },
      }, b.label)),
      el('button', { class: 'sheet-cancel', text: 'إلغاء', onclick: closeSheet }));
    root.append(sheet);
    root.addEventListener('click', (e) => { if (e.target === root) closeSheet(); }, { once: true });
  }
  function closeSheet() {
    const root = $('#sheetRoot');
    root.replaceChildren();
    root.classList.remove('on');
  }

  const isMod = () => ['owner', 'mod', 'admin'].includes(S.myRole);
  const isOwner = () => ['owner', 'admin'].includes(S.myRole);

  // الرد المرتبط: بنمسك رقم الرسالة الأصلية، والسيرفر بيربط الرد بيها.
  function replyTo(m) {
    S.reply = {
      id: m.id,
      nick: m.nick,
      body: String(m.body || '').replace(/\s+/g, ' ').slice(0, 120),
    };
    renderReplyBar();
    const input = $('#msgInput');
    if (input) input.focus();
    toast('اكتب ردك — هيتبعت مربوط بالرسالة.');
  }

  function replyBarNode() {
    let bar = $('#replyBar');
    if (bar) return bar;
    const input = $('#msgInput');
    const host = input && input.closest('.c-input');
    if (!host || !host.parentElement) return null;
    bar = el('div', { class: 'reply-bar', id: 'replyBar' });
    host.parentElement.insertBefore(bar, host);
    return bar;
  }

  function renderReplyBar() {
    const bar = replyBarNode();
    if (!bar) return;
    if (!S.reply) { bar.replaceChildren(); bar.classList.remove('on'); return; }
    bar.classList.add('on');
    bar.replaceChildren(
      el('span', { class: 'reply-ic', html: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3 2.5 6.5 6 10M2.5 6.5h6a4 4 0 0 1 4 4v2"></path></svg>' }),
      el('span', { class: 'reply-txt' },
        el('b', { text: 'رد على ' + S.reply.nick }),
        el('span', { text: S.reply.body.slice(0, 70) })),
      el('button', { type: 'button', class: 'reply-x', 'aria-label': 'إلغاء الرد', text: '×',
        onclick: () => { S.reply = null; renderReplyBar(); } }));
  }

  function clearReply() { S.reply = null; renderReplyBar(); }

  function openMessageSheet(m) {
    if (!S.room) return;
    const buttons = [
      { label: 'رد (اقتباس)', onClick: () => replyTo(m) },
      { label: 'محادثة خاصة', onClick: () => openPm(m.uid, m.nick, (S.users.find((u) => u.uid === m.uid) || {}).color) },
      { label: 'إرسال هدية — قريبًا', onClick: () => toast('الهدايا في المرحلة الجاية') },
      { label: 'ملف العضو', onClick: () => openUserSheet({ uid: m.uid, nick: m.nick, color: (S.users.find((u) => u.uid === m.uid) || {}).color, role: (S.users.find((u) => u.uid === m.uid) || {}).role }) },
      { label: 'نسخ النص', onClick: () => copyText(m.body) },
    ];
    if (isMod() || (S.me && m.uid === S.me.uid)) {
      buttons.push({ label: 'حذف الرسالة', danger: true, onClick: () => send({ type: 'mod', action: 'del', room: S.room.id, id: m.id }) });
    }
    if (isMod() && S.me && m.uid !== S.me.uid) {
      buttons.push({ label: `كتم ${m.nick}`, onClick: () => durationSheet(`كتم ${m.nick}`, (minutes) => {
        send({ type: 'mod', action: 'mute', room: S.room.id, uid: m.uid, minutes });
      }) });
    }
    openSheet(m.nick, buttons);
  }

  function openUserSheet(u) {
    if (!u || !u.uid) return;
    const buttons = [];
    if (!S.me || u.uid !== S.me.uid) {
      buttons.push({ label: 'رسالة خاصة', onClick: () => openPm(u.uid, u.nick, u.color) });
    }
    if (isMod() && (!S.me || u.uid !== S.me.uid)) {
      buttons.push({ label: u.muted ? 'فك الكتم' : 'كتم في الغرفة', onClick: () => {
        if (u.muted) return send({ type: 'mod', action: 'unmute', room: S.room.id, uid: u.uid });
        durationSheet(`كتم ${u.nick}`, (minutes) => send({ type: 'mod', action: 'mute', room: S.room.id, uid: u.uid, minutes }));
      } });
      buttons.push({ label: 'طرد من الغرفة', onClick: () => send({ type: 'mod', action: 'kick', room: S.room.id, uid: u.uid }) });
      buttons.push({ label: 'حظر من الموقع', danger: true, onClick: () => {
        durationSheet(`حظر ${u.nick}`, (minutes) => send({ type: 'mod', action: 'ban', room: S.room.id, uid: u.uid, minutes, reason: 'مخالفة القواعد' }));
      } });
    }
    if (isOwner() && (!S.me || u.uid !== S.me.uid)) {
      buttons.push({ label: u.role === 'mod' ? 'إلغاء الإشراف' : 'تعيين مشرف', onClick: () => {
        send({ type: 'mod', action: u.role === 'mod' ? 'unappoint' : 'appoint', room: S.room.id, uid: u.uid });
      } });
    }
    if (!buttons.length) buttons.push({ label: 'إغلاق', onClick: () => {} });
    openSheet(u.nick, buttons);
  }

  function durationSheet(title, cb) {
    openSheet(title, [
      { label: '5 دقائق', onClick: () => cb(5) },
      { label: 'ساعة', onClick: () => cb(60) },
      { label: 'يوم', onClick: () => cb(60 * 24) },
      { label: 'أسبوع', onClick: () => cb(60 * 24 * 7) },
      { label: 'دائم', danger: true, onClick: () => cb(0) },
    ]);
  }

  function copyText(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('تم النسخ'), () => toast('مش ممكن النسخ', true));
    else toast('مش ممكن النسخ', true);
  }

  // ---------- النوافذ ----------
  function openModal(node) {
    const root = $('#modalRoot');
    root.replaceChildren(node);
    root.classList.add('on');
    root.addEventListener('click', (e) => { if (e.target === root) closeModal(); }, { once: true });
  }
  function closeModal() {
    const root = $('#modalRoot');
    root.replaceChildren();
    root.classList.remove('on');
  }

  function openProfile() {
    if (!S.me) { showAuth('guest'); return; }
    const isAccount = !!S.account;
    const nickInput = el('input', { type: 'text', value: S.me.nick, maxlength: String(S.settings.maxNick || 20), disabled: !isAccount });
    const colorsBox = el('div', { class: 'swatches' });
    buildSwatches(colorsBox, S.me.color);
    if (!isAccount) $$('.swatch', colorsBox).forEach((b) => { b.disabled = true; });

    openModal(el('div', { class: 'modal-card' },
      el('div', { style: 'display:flex;gap:10px;align-items:center;margin-bottom:12px' },
        avatar(S.me, 'lg'),
        el('div', {},
          el('h2', { style: 'margin:0;font-size:17px', text: S.me.nick }),
          el('div', { class: 'hint', text: isAccount ? `@${S.me.username}` : 'داخل كزائر' }))),
      el('div', { class: 'kv-row', style: 'display:flex;justify-content:space-between;font-size:12px;color:var(--muted);padding:6px 0;border-bottom:1px dashed var(--line)' },
        el('span', { text: 'تاريخ الانضمام' }), el('b', { text: fmtJoin(S.me.joined) })),
      el('div', { style: 'height:12px' }),
      el('label', { class: 'field' }, el('span', { text: 'الاسم الظاهر' }), nickInput),
      el('div', { style: 'height:10px' }),
      el('div', { class: 'field' }, el('span', { text: 'لون الأفاتار' }), colorsBox),
      el('div', { style: 'display:flex;gap:8px;margin-top:14px' },
        isAccount
          ? el('button', { class: 'btn accent', style: 'flex:1', text: 'حفظ', onclick: () => send({ type: 'profile_update', nickname: nickInput.value, color: selectedColor(colorsBox) }) })
          : el('button', { class: 'btn accent', style: 'flex:1', text: 'اعمل حساب', onclick: () => { closeModal(); signOut(); } }),
        el('button', { class: 'btn ghost', text: 'إغلاق', onclick: closeModal })),
      el('div', { style: 'display:flex;gap:8px;margin-top:8px' },
        isAccount ? el('button', { class: 'btn ghost', style: 'flex:1', text: 'تسجيل الخروج', onclick: signOut }) : null,
        S.me.admin ? el('a', { class: 'btn ghost', style: 'flex:1;text-align:center', href: '/admin', target: '_blank', text: 'لوحة الإدارة' }) : null)));
  }

  async function signOut() {
    try { await api('/api/logout', {}); } catch { /* ignore */ }
    localStorage.removeItem('sawalef_guest');
    location.reload();
  }

  const MI = {
    user: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/><path d="M4.5 20v-1a5.5 5.5 0 0 1 5.5-5.5h4a5.5 5.5 0 0 1 5.5 5.5v1"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20v-1.5A4.5 4.5 0 0 1 7.5 14h3A4.5 4.5 0 0 1 15 18.5V20"/><path d="M16 5.5a3 3 0 0 1 0 5.8"/>',
    rooms: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    chat: '<path d="M21 15a4 4 0 0 1-4 4H8l-4 3V6a3 3 0 0 1 3-3h10a4 4 0 0 1 4 4v8Z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9 2 2 0 1 1-2.8 2.8 1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2 2 2 0 1 1-2.8-2.8A1.7 1.7 0 0 0 4.6 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9 2 2 0 1 1 2.8-2.8 1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2 2 2 0 1 1 2.8 2.8 1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    wall: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
    star: '<path d="m12 3 2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8L12 3Z"/>',
    gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M3 12h18M12 8v13"/><path d="M12 8S9.5 3 7 4.5 9 8 12 8Zm0 0s2.5-5 5-3.5S15 8 12 8Z"/>',
    shop: '<path d="M4 8h16l-1 12H5L4 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    bag: '<path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8.5v7M9.8 10.2h3.6a1.4 1.4 0 0 1 0 2.8H9.8"/>',
    sound: '<path d="M4 10v4h3l4 4V6L7 10H4Z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
    story: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/><path d="M12 8v8M8 12h8"/>',
    eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 8h.01"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6l7-3Z"/>',
    out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 8l-4 4 4 4M6 12h9"/>',
  };

  function openMenu() {
    renderMenu();
    $('#menuView').classList.remove('hidden');
  }
  function hideMenu() {
    const m = $('#menuView');
    if (m) m.classList.add('hidden');
  }

  // ---------- الإصدارين ----------
  function currentEdition() {
    const e = document.documentElement.dataset.edition;
    return e === 'classic' ? 'classic' : 'dev';
  }
  function setEdition(e) {
    const ed = e === 'classic' ? 'classic' : 'dev';
    document.documentElement.dataset.edition = ed;
    try { localStorage.setItem('sawalef_edition', ed); } catch (err) { /* التخزين مقفول */ }
    toast(ed === 'classic' ? 'الإصدار الكلاسيكي' : 'الإصدار المطوّر');
    renderMenu();
  }
  function toggleEdition() { setEdition(currentEdition() === 'dev' ? 'classic' : 'dev'); }

  function renderMenu() {
    const prof = $('#menuProfile');
    if (prof) {
      prof.replaceChildren();
      if (S.me) {
        prof.append(avatar(S.me),
          el('div', { class: 'who' },
            el('strong', { text: S.me.nick }),
            el('span', { text: (S.account ? `@${S.me.username || ''}` : 'زائر') + ' · متصل' })),
          el('button', { class: 'edit', text: 'تعديل ملفي', onclick: openProfile }));
      } else {
        prof.append(el('div', { class: 'who' },
          el('strong', { text: 'مش داخل' }),
          el('span', { text: 'ادخل باسمك أو بحسابك' })),
        el('button', { class: 'edit', text: 'دخول', onclick: () => { hideMenu(); showAuth('guest'); } }));
      }
    }
    const groups = $('#menuGroups');
    if (!groups) return;
    groups.replaceChildren();
    const soon = (msg) => () => toast(msg || 'دي حاجة من المرحلة الجاية');
    const sections = [
      { title: 'حسابي', items: [
        { label: 'ملفي الشخصي', ico: 'user', onClick: openProfile },
        { label: 'الغرف', ico: 'rooms', onClick: () => { hideMenu(); openPanel('rooms'); } },
        { label: 'المتواجدون', ico: 'users', onClick: () => { hideMenu(); openPanel('members'); } },
        { label: 'الرسائل الخاصة', ico: 'chat', onClick: () => { hideMenu(); openPmPicker(); } },
        { label: 'المتجر', ico: 'shop', soon: true },
        { label: 'مشترياتي', ico: 'bag', soon: true },
      ] },
      { title: 'الإعدادات', items: [
        { label: 'الإعدادات والمظهر', ico: 'gear', onClick: () => { hideMenu(); openSettings(); } },
        { label: 'بحث في الرسائل', ico: 'search', onClick: openMessageSearch },
        { label: 'الأصوات', ico: 'sound', soon: true },
        { label: currentEdition() === 'dev' ? 'الإصدار: المطوّر — بدّل للكلاسيكي' : 'الإصدار: الكلاسيكي — بدّل للمطوّر', ico: 'info', onClick: toggleEdition },
        ...(S.me && S.me.admin ? [{ label: 'لوحة الإدارة', ico: 'shield', onClick: () => { location.href = '/admin'; } }] : []),
      ] },
      { title: 'المحتوى', items: [
        { label: 'الحالات', ico: 'story', soon: true },
        { label: 'الحائط والأخبار', ico: 'wall', soon: true },
        { label: 'هداياي', ico: 'gift', soon: true },
        { label: 'النجوم', ico: 'star', soon: true },
      ] },
      { title: 'الرصيد والزوار', items: [
        { label: 'شراء رصيد', ico: 'coin', soon: true },
        { label: 'زوار ملفي', ico: 'eye', soon: true },
        S.account
          ? { label: 'تسجيل الخروج', ico: 'out', onClick: signOut }
          : { label: 'اعمل حساب', ico: 'user', onClick: () => { hideMenu(); showAuth('register'); } },
      ] },
    ];

    sections.forEach((sec) => {
      const box = el('div', { class: 'menu-group' }, el('h3', { text: sec.title }));
      sec.items.forEach((it) => {
        const btn = el('button', { class: 'menu-item', type: 'button' },
          el('span', { class: 'mi-ico', html: `<svg viewBox="0 0 24 24">${MI[it.ico] || MI.info}</svg>` }),
          el('span', { class: 'mi-label', text: it.label }),
          it.soon ? el('span', { class: 'soon-tag', text: 'قريبًا' }) : null,
          el('span', { class: 'mi-chev', html: '<svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg>' }));
        btn.addEventListener('click', it.soon ? soon(it.soonMsg) : it.onClick);
        box.append(btn);
      });
      groups.append(box);
    });
  }

  // ---------- التنبيهات والحائط والمتجر ----------
  function bellButton() {
    return document.querySelector('[aria-label="الإشعارات"]') || $('#tbBell');
  }

  function renderBellBadge() {
    const bell = bellButton();
    if (!bell) return;
    let badge = bell.querySelector('.notif-badge');
    if (!S.notifUnread) { if (badge) badge.remove(); return; }
    if (!badge) {
      badge = el('span', { class: 'notif-badge' });
      bell.appendChild(badge);
    }
    badge.textContent = S.notifUnread > 99 ? '99+' : String(S.notifUnread);
  }

  // التنبيهات بقت دائمة على السيرفر، فالدالة دي للتوست بس.
  function pushNotif(icon, text) {
    void icon; void text;
  }

  function openNotifications() {
    const list = el('div', { style: 'max-height:52dvh;overflow:auto' });
    if (!S.notifs.length) {
      list.append(el('div', { class: 'empty-panel', html: '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/></svg><div>مفيش تنبيهات لسه.<br>الردود والمنشن والرسايل الخاصة هتظهر هنا وتفضل محفوظة.</div>' }));
    } else {
      S.notifs.forEach((n) => {
        list.append(el('div', { class: 'notif-row' },
          el('span', { class: 'ni', html: `<svg viewBox="0 0 24 24">${MI[n.icon] || MI.info}</svg>` }),
          el('span', { text: n.text }),
          el('time', { text: fmtTime(n.ts) })));
      });
    }
    if (S.account) send({ type: 'notifs_read' });
    const card = el('div', { class: 'modal-card' },
      el('h2', { text: 'التنبيهات' }),
      el('p', { class: 'sub', text: 'أحدث ما حصل في الغرفة على جهازك' }),
      list,
      el('button', { class: 'sheet-cancel', type: 'button', text: 'إغلاق', onclick: () => { closeModal(); const d = $('#tbBell .dot'); if (d) d.classList.add('hidden'); } }));
    openModal(card);
  }

  function openWall() {
    const card = el('div', { class: 'modal-card' },
      el('h2', { text: 'الحائط والأخبار' }),
      el('p', { class: 'sub', text: 'منشورات الغرفة والأخبار' }),
      el('div', { class: 'empty-panel', html: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg><div>الحائط لسه مش مبني — هيتفتح مع المنشورات والتعليقات.<br><b>قريبًا</b></div>' }),
      el('button', { class: 'sheet-cancel', type: 'button', text: 'إغلاق', onclick: closeModal }));
    openModal(card);
  }

  function openStore() {
    const tabs = ['الأغلفة', 'الهدايا', 'النجوم'];
    const body = el('div');
    const paint = (tab) => {
      body.replaceChildren();
      const items = {
        'الأغلفة': [['غلاف الغرفة الذهبي', 'إطار ذهبي لاسمك في الغرفة'], ['غلاف الليل', 'خلفية داكنة أنيقة'], ['غلاف البحر', 'ألوان هادية']],
        'الهدايا': [['باقة ورد', 'هدية تتبعت لصاحب الغرفة'], ['قهوة', 'هدية صغيرة'], ['تاج', 'يظهر جانب اسمك']],
        'النجوم': [['100 نجمة', 'رصيد نجوم'], ['500 نجمة', 'رصيد نجوم'], ['1000 نجمة', 'رصيد نجوم']],
      }[tab] || [];
      items.forEach(([name, desc]) => {
        body.append(el('div', { class: 'store-item' },
          el('span', { class: 'si-ico', html: '<svg viewBox="0 0 24 24"><path d="m12 3 2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8L12 3Z"/></svg>' }),
          el('div', { class: 'si-body' }, el('strong', { text: name }), el('span', { text: desc })),
          el('span', { class: 'soon-tag', text: 'قريبًا' })));
      });
      body.append(el('div', { class: 'empty-panel', text: 'الشراء بالرصيد لسه مش مبني — كل حاجة هنا للعرض بس.' }));
    };
    const tabRow = el('div', { class: 'store-tabs' });
    tabs.forEach((t, i) => {
      const b = el('button', { class: 'p-tab' + (i === 0 ? ' active' : ''), type: 'button', text: t, 'data-ptab': i === 0 ? 'rooms' : 'members' });
      b.addEventListener('click', () => {
        [...tabRow.children].forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        paint(t);
      });
      tabRow.append(b);
    });
    paint(tabs[0]);
    const card = el('div', { class: 'modal-card' },
      el('h2', { text: 'المتجر' }), el('p', { class: 'sub', text: 'أغلفة وهدايا ونجوم' }),
      tabRow, body,
      el('button', { class: 'sheet-cancel', type: 'button', text: 'إغلاق', onclick: closeModal }));
    openModal(card);
  }

  function openMessageSearch() {
    hideMenu();
    const input = el('input', { id: 'msgSearch', type: 'search', placeholder: 'اكتب كلمة…', 'aria-label': 'بحث في الرسائل' });
    input.addEventListener('input', renderSearch);
    const results = el('div', { id: 'searchResults', style: 'max-height:44dvh;overflow:auto;margin-top:8px' });
    const card = el('div', { class: 'modal-card' },
      el('h2', { text: 'بحث في الرسائل' }),
      el('div', { class: 'search-box', style: 'margin-top:8px' }, input),
      results,
      el('button', { class: 'sheet-cancel', type: 'button', text: 'إغلاق', onclick: closeModal }));
    openModal(card);
    renderSearch();
    setTimeout(() => input.focus(), 60);
  }

  function openMore() { openMenu(); }

  function openNewRoom() {
    const name = el('input', { type: 'text', maxlength: '40', placeholder: 'اسم الغرفة' });
    const topic = el('input', { type: 'text', maxlength: '120', placeholder: 'وصف قصير (اختياري)' });
    const pass = el('input', { type: 'password', maxlength: '64', placeholder: 'كلمة سر (اختياري)' });
    const slow = el('input', { type: 'number', min: '0', max: '600', value: '0' });
    const form = el('form', { style: 'display:flex;flex-direction:column;gap:10px' },
      el('label', { class: 'field' }, el('span', { text: 'الاسم' }), name),
      el('label', { class: 'field' }, el('span', { text: 'الوصف' }), topic),
      el('label', { class: 'field' }, el('span', { text: 'كلمة السر' }), pass),
      el('label', { class: 'field' }, el('span', { text: 'الوضع الهادي (ثانية بين الرسايل)' }), slow),
      el('div', { style: 'display:flex;gap:8px;margin-top:6px' },
        el('button', { class: 'btn accent', type: 'submit', style: 'flex:1', text: 'إنشاء' }),
        el('button', { class: 'btn ghost', type: 'button', text: 'إلغاء', onclick: closeModal })));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      send({ type: 'create_room', name: name.value, topic: topic.value, password: pass.value, slowmode: slow.value });
    });
    openModal(el('div', { class: 'modal-card' }, el('h2', { text: 'غرفة جديدة' }), form));
    setTimeout(() => name.focus(), 50);
  }

  function openRoomSettings() {
    if (!S.room) return;
    const topic = el('input', { type: 'text', maxlength: '120', value: S.room.topic || '' });
    const slow = el('input', { type: 'number', min: '0', max: '600', value: String(S.room.slowmode || 0) });
    const pass = el('input', { type: 'password', maxlength: '64', placeholder: 'كلمة سر جديدة (فاضي = بدون)' });
    const form = el('form', { style: 'display:flex;flex-direction:column;gap:10px' },
      el('label', { class: 'field' }, el('span', { text: 'وصف الغرفة' }), topic),
      el('label', { class: 'field' }, el('span', { text: 'الوضع الهادي (ثانية)' }), slow),
      el('label', { class: 'field' }, el('span', { text: 'كلمة السر' }), pass),
      el('div', { style: 'display:flex;gap:8px;margin-top:6px' },
        el('button', { class: 'btn accent', type: 'submit', style: 'flex:1', text: 'حفظ' }),
        el('button', { class: 'btn ghost', type: 'button', text: 'إلغاء', onclick: closeModal })));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      send({ type: 'room_update', room: S.room.id, topic: topic.value, slowmode: slow.value, password: pass.value });
      closeModal();
    });
    openModal(el('div', { class: 'modal-card' }, el('h2', { text: 'إعدادات الغرفة' }), form));
  }

  function openPasswordPrompt(slug) {
    const input = el('input', { type: 'password', placeholder: 'كلمة سر الغرفة' });
    const form = el('form', { style: 'display:flex;flex-direction:column;gap:12px' },
      el('label', { class: 'field' }, el('span', { text: 'الغرفة مقفولة' }), input),
      el('div', { style: 'display:flex;gap:8px' },
        el('button', { class: 'btn accent', type: 'submit', style: 'flex:1', text: 'دخول' }),
        el('button', { class: 'btn ghost', type: 'button', text: 'إلغاء', onclick: closeModal })));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      closeModal();
      joinRoom(slug, input.value);
    });
    openModal(el('div', { class: 'modal-card' }, el('h2', { text: 'كلمة سر الغرفة' }), form));
    setTimeout(() => input.focus(), 60);
  }

  // ---------- الإيموجي ----------
  const EMOJIS = ['😀', '😄', '😅', '😂', '🙂', '😉', '😊', '😍', '😘', '😎', '🤔', '😐', '😴', '😢', '😡', '👍', '👎', '👏', '🙏', '💪', '🔥', '✨', '❤️', '💔', '🎉', '🌹', '☕', '⚽'];
  function toggleEmoji(anchor) {
    const old = $('.emoji-pop');
    if (old) { old.remove(); return; }
    const pop = el('div', { class: 'emoji-pop' });
    EMOJIS.forEach((e) => pop.append(el('button', { type: 'button', text: e, onclick: () => {
      const input = $('#msgInput');
      input.value += e;
      input.focus();
    } })));
    const host = anchor || $('#emojiBtn') || $('#msgInput');
    (host && host.parentElement ? host.parentElement : document.body).append(pop);
    setTimeout(() => {
      const close = (ev) => {
        if (!pop.contains(ev.target) && ev.target.id !== 'emojiBtn') { pop.remove(); document.removeEventListener('click', close); }
      };
      document.addEventListener('click', close);
    }, 0);
  }

  // ---------- بدء التشغيل ----------
  // ---------- ربط عناصر الواجهة المنقولة (DOM المرجع) ----------
  function sendNow() {
    const input = $('#msgInput');
    if (!input || !S.room) return;
    const text = input.value.trim();
    if (!text) return;
    const payload = { type: 'msg', room: S.room.id, body: text };
    if (S.reply) payload.replyTo = S.reply.id;
    if (send(payload)) {
      input.value = '';
      input.style.height = '';
      clearReply();
      pinBottom($('#messages .c-msgs') || $('#messages'));
    }
  }

  function wireTransplanted() {
    const click = (node, fn) => { if (node) node.addEventListener('click', fn); };
    const onAll = (label, fn) => {
      document.querySelectorAll(`[aria-label="${label}"]`).forEach((n) => n.addEventListener('click', fn));
    };

    click($('#btnSend'), (e) => { e.preventDefault(); sendNow(); });
    const input = $('#msgInput');
    if (input) input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendNow(); }
    });

    click($('#btnEmoji'), (e) => { e.stopPropagation(); toggleEmoji($('#btnEmoji')); });
    click($('#btnPlus'), (e) => { e.preventDefault(); attachFile(); });
    document.querySelectorAll('[aria-label="المزيد"], #camTool').forEach((b) => {
      b.addEventListener('click', (e) => { e.preventDefault(); attachFile(); });
    });
    const fi = document.querySelector('.c-input input[type=file]');
    if (fi) fi.addEventListener('change', () => { const f = fi.files && fi.files[0]; fi.value = ''; handlePickedFile(f); });
    click($('#btnMic'), () => toast('الصوت في المرحلة الجاية'));
    click($('#btnApps'), () => toast('ألوان الكتابة في المرحلة الجاية'));
    click($('#btnRocket'), () => toast('الرسالة الصاروخية في المرحلة الجاية'));

    onAll('الرسائل الخاصة', () => openPmPicker());
    onAll('الإشعارات', () => openNotifications());
    onAll('الحالات', () => toast('الحالات في المرحلة الجاية'));
    onAll('الحائط', () => openWall());
    onAll('المتجر', () => openStore());
    onAll('القائمة', () => openMenu());
    onAll('المتصلون', () => {
      const panel = $('#panel');
      if (panel && panel.classList.contains('open')) closePanel(); else openPanel('members');
    });
  }

  async function boot() {
    wireAuth();
    wireUi();
    wireTransplanted();
    wireSettings();
    let account = null;
    try {
      const res = await fetch('/api/me', { credentials: 'same-origin' });
      const data = await res.json();
      account = data.account;
      if (data.settings) S.settings = data.settings;
      S.colors = data.colors || [];
    } catch { /* offline */ }
    if (!S.colors.length) S.colors = ['#6c8cff', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#38bdf8', '#fb7185', '#4ade80'];
    applySettings();
    buildSwatches($('#guestColors'), S.colors[0]);
    buildSwatches($('#regColors'), S.colors[0]);
    renderTopbar();
    showView('entry');
    if (account) {
      S.me = account; S.account = true;
      renderTopbar();
      connect({ mode: 'account' });
    } else {
      // زائر جديد: يدخل على طول باسم مؤقت، زي موقع المرجع، من غير شاشة انتظار
      if (!S.guest) S.guest = { nickname: '', gender: 'x', color: S.colors[0] };
      connect({ mode: 'guest' });
    }
  }

  boot();
})();

/* أي ضغطة برّه لوحة الإيموجي بتقفلها */
document.addEventListener('click', (e) => {
  const pop = document.querySelector('.emoji-pop');
  if (!pop) return;
  if (pop.contains(e.target)) return;
  if (e.target.closest && e.target.closest('.c-toolbar')) return;
  pop.remove();
}, true);
