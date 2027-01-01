'use strict';
/* لوحة الإدارة — كل حاجة عبر WebSocket، بدون أي polling. */
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const S = { ws: null, state: null, me: null };

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return node;
  }

  function send(obj) {
    if (S.ws && S.ws.readyState === WebSocket.OPEN) S.ws.send(JSON.stringify(obj));
  }
  function fmt(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleString('ar-EG', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function btn(label, onClick, cls = '') {
    return el('button', { class: `mini ${cls}`.trim(), text: label, onclick: onClick });
  }
  function note(text) {
    const n = $('#adminNote');
    n.textContent = text;
    n.hidden = !text;
  }

  function table(node, headers, rows) {
    node.replaceChildren();
    node.append(el('thead', {}, el('tr', {}, headers.map((h) => el('th', { text: h })))));
    const body = el('tbody');
    rows.forEach((cells) => body.append(el('tr', {}, cells.map((c) => el('td', {}, c)))));
    if (!rows.length) body.append(el('tr', {}, el('td', { colspan: String(headers.length), class: 'muted', text: 'مفيش بيانات' })));
    node.append(body);
  }

  function render() {
    const st = S.state;
    if (!st) return;
    $('#stats').replaceChildren(
      stat('متصل الآن', st.stats.online),
      stat('اتصالات', st.stats.sessions),
      stat('حسابات', st.stats.accounts),
      stat('غرف', st.stats.rooms),
      stat('رسايل', st.stats.messages),
      stat('خاص', st.stats.pms));

    table($('#roomsTable'), ['الغرفة', 'أونلاين', 'قفل', 'هادي', 'أدوات'], st.rooms.map((r) => [
      el('div', {}, el('strong', { text: r.name }), el('div', { class: 'muted', style: 'font-size:11px', text: '#' + r.slug })),
      String(r.online),
      r.locked ? 'مقفولة' : '—',
      r.slowmode ? `${r.slowmode}ث` : '—',
      el('div', { class: 'row-btns' },
        btn('حذف', () => { if (confirm(`حذف الغرفة "${r.name}"؟`)) send({ type: 'admin', action: 'delete_room', roomId: r.id }); }, 'danger'),
        btn(r.archived ? 'إرجاع' : 'أرشفة', () => send({ type: 'admin', action: 'room_update', roomId: r.id, archived: !r.archived }))),
    ]));

    table($('#onlineTable'), ['الاسم', 'نوع', 'غرف', 'IP', 'أدوات'], st.online.map((u) => [
      el('div', {}, el('strong', { text: u.nick }), u.admin ? el('span', { class: 'badge admin', text: 'إدارة' }) : null),
      u.account ? 'حساب' : 'ضيف',
      String(u.rooms),
      u.ip || '—',
      el('div', { class: 'row-btns' },
        btn('فصل', () => send({ type: 'admin', action: 'kick', uid: u.uid })),
        btn('حظر', () => {
          const m = prompt('مدة الحظر بالدقايق (فاضي = دائم):', '');
          if (m === null) return;
          send({ type: 'admin', action: 'ban', uid: u.uid, minutes: m === '' ? 0 : Number(m), reason: 'قرار إداري' });
        }, 'danger')),
    ]));

    table($('#accountsTable'), ['الاسم', 'حساب', 'انضم', 'أدوات'], st.accounts.map((a) => [
      el('div', {}, el('strong', { text: a.nick }), el('div', { class: 'muted', style: 'font-size:11px', text: a.username ? '@' + a.username : 'ضيف' })),
      a.admin ? 'إدارة' : (a.guest ? 'ضيف' : 'عضو'),
      fmt(a.created),
      el('div', { class: 'row-btns' },
        btn(a.admin ? 'سحب إدارة' : 'منح إدارة', () => send({ type: 'admin', action: 'set_admin', uid: a.uid, on: !a.admin })),
        btn('حظر', () => {
          const m = prompt('مدة الحظر بالدقايق (فاضي = دائم):', '');
          if (m === null) return;
          send({ type: 'admin', action: 'ban', uid: a.uid, minutes: m === '' ? 0 : Number(m), reason: 'قرار إداري' });
        }, 'danger')),
    ]));

    table($('#bansTable'), ['الاسم', 'السبب', 'ينتهي', 'أدوات'], st.bans.map((b) => [
      b.nick || b.uid || '—',
      b.reason || '—',
      b.expires ? fmt(b.expires) : 'دائم',
      btn('رفع الحظر', () => send({ type: 'admin', action: 'unban', banId: b.id })),
    ]));

    table($('#auditTable'), ['الوقت', 'الإجراء', 'بواسطة', 'على'], st.audit.map((a) => [
      fmt(a.ts), a.action, a.actor || '—', a.target || '—',
    ]));

    renderSettings(st.settings);
  }

  function stat(label, value) {
    return el('div', { class: 'stat' }, el('b', { text: String(value) }), el('span', { text: label }));
  }

  const SETTING_FIELDS = [
    ['site_name', 'اسم الموقع'],
    ['site_tagline', 'الوصف'],
    ['welcome_text', 'نص الترحيب'],
    ['default_room', 'الغرفة الافتراضية (slug)'],
    ['max_message_length', 'أقصى طول رسالة'],
    ['max_nickname_length', 'أقصى طول اسم'],
    ['slowmode_default', 'الوضع الهادي الافتراضي (ث)'],
    ['allow_room_create', 'إنشاء الغرف (1/0)'],
    ['allow_pm', 'الرسايل الخاصة (1/0)'],
    ['allow_register', 'التسجيل (1/0)'],
  ];

  function renderSettings(settings) {
    const form = $('#settingsForm');
    if (form.dataset.built) {
      SETTING_FIELDS.forEach(([key]) => {
        const input = form.elements[key];
        if (input && document.activeElement !== input) input.value = settings[key] ?? '';
      });
      return;
    }
    SETTING_FIELDS.forEach(([key, label]) => {
      form.append(el('label', { class: 'field' }, el('span', { text: label }),
        el('input', { name: key, value: settings[key] ?? '' })));
    });
    form.append(el('button', { class: 'btn accent', type: 'submit', text: 'حفظ الإعدادات' }));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const patch = {};
      SETTING_FIELDS.forEach(([key]) => { patch[key] = form.elements[key].value; });
      send({ type: 'admin', action: 'settings', settings: patch });
    });
    form.dataset.built = '1';
  }

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    S.ws = ws;
    ws.addEventListener('open', () => { $('#connState').textContent = 'متصل'; });
    ws.addEventListener('close', () => {
      $('#connState').textContent = 'انقطع — بحاول أرجع';
      setTimeout(connect, 1500);
    });
    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.type === 'hello') {
        send({ type: 'hello', mode: 'account' });
      } else if (msg.type === 'welcome') {
        S.me = msg.me;
        if (!msg.me.admin) {
          note('الحساب الحالي مش حساب إدارة. سجّل دخول بحساب إداري من صفحة الدردشة.');
          return;
        }
        send({ type: 'admin_state' });
      } else if (msg.type === 'admin_state') {
        S.state = msg.state;
        render();
      } else if (msg.type === 'admin_ok') {
        send({ type: 'admin_state' });
      } else if (msg.type === 'error') {
        note(msg.message || 'حصل خطأ');
        setTimeout(() => note(''), 4000);
      } else if (msg.type === 'banned' || msg.type === 'session_replaced') {
        note('الجلسة اتقفلت.');
      }
    });
  }

  connect();
})();
