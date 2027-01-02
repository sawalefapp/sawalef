/* إدارة الحالات للمالك/الإدارة: حذف حالة أي عضو + تحديث عدّاد المشاهدات لحظياً */
(function () {
  if (/^\/admin/.test(location.pathname || '')) return;
  var me = null, sock = null, groups = [], tries = 0;
  function boot() {
    fetch('/api/me', { credentials: 'include', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        me = j && j.user;
        if (!me || Number(me.rank || 0) < 70) { if (tries++ < 100) setTimeout(boot, 3000); return; }
        if (sock) return;
        if (window.__nxScriptOk) { init(); return; }
        var s = document.createElement('script');
        s.src = '/socket.io/socket.io.js?v=4';
        s.onload = function () { window.__nxScriptOk = true; init(); };
        s.onerror = function () { setTimeout(boot, 3000); };
        document.head.appendChild(s);
      })
      .catch(function () { if (tries++ < 100) setTimeout(boot, 3000); });
  }
  function init() {
    try { sock = window.io({ withCredentials: true }); window.__nxStatusInit = true; } catch (e) { window.__nxStatusErr = String(e && e.message); return; }
    sock.on('connect', function () { window.__nxConnected = true; refresh(); });
    sock.on('connect_error', function (e) { window.__nxCE = String(e && e.message); });
    sock.on('disconnect', function (r) { window.__nxDisc = String(r); });
    sock.on('status:new', refresh);
    sock.on('status:removed', refresh);
    setInterval(function () { if (document.querySelector('.zcgq.zheq')) refresh(); liveCount(); }, 4000);
    refresh();
  }
  function refresh() {
    if (!sock || !sock.connected) return;
    sock.emit('status:list', {}, function (res) {
      var d = res && (res.data || res);
      if (d && d.others) { groups = d.others; window.__nxGroups = groups.length; paint(); }
    });
  }
  function paint() {
    var ov = document.querySelector('.zcgq.zheq');
    window.__nxPaintCall = (window.__nxPaintCall || 0) + 1;
    if (!ov) return;
    var rows = ov.querySelectorAll('button.zhjq');
    for (var i = 1; i < rows.length; i++) {
      var row = rows[i];
      if (row.querySelector('.nx-mod')) continue;
      var b = row.querySelector('b');
      var name = b ? (b.textContent || '').trim() : '';
      var g = null;
      for (var k = 0; k < groups.length; k++) if (groups[k].user && groups[k].user.name === name) { g = groups[k]; break; }
      if (!g) continue;
      var btn = document.createElement('button');
      btn.className = 'nx-mod';
      btn.type = 'button';
      btn.textContent = 'إدارة';
      btn.style.cssText = 'margin-inline-start:8px;background:#ef4444;color:#fff;border:0;border-radius:8px;padding:4px 10px;font:600 12px system-ui;cursor:pointer';
      btn.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); panel(this._g); });
      btn._g = g;
      row.appendChild(btn);
      window.__nxMods = (window.__nxMods || 0) + 1;
    }
  }
  function panel(g) {
    var old = document.getElementById('nx-mod-panel');
    if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'nx-mod-panel';
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px';
    var box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-radius:14px;max-width:420px;width:100%;max-height:80vh;overflow:auto;padding:14px;font:14px system-ui;direction:rtl';
    var h = document.createElement('div');
    h.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px';
    h.innerHTML = '<b>حالات ' + (g.user ? g.user.name : '') + '</b>';
    var x = document.createElement('button');
    x.textContent = '×'; x.style.cssText = 'border:0;background:#f1f5f9;border-radius:8px;width:30px;height:30px;font-size:18px;cursor:pointer';
    x.onclick = function () { wrap.remove(); };
    h.appendChild(x); box.appendChild(h);
    g.items.forEach(function (it) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;align-items:center;border:1px solid #e2e8f0;border-radius:10px;padding:8px;margin-bottom:8px';
      var info = document.createElement('div');
      info.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      info.textContent = (it.type === 'image' ? '[صورة] ' : '') + (it.text || '') + ' · ' + (it.views || 0) + ' مشاهدة';
      var del = document.createElement('button');
      del.textContent = 'حذف';
      del.style.cssText = 'background:#ef4444;color:#fff;border:0;border-radius:8px;padding:6px 12px;font:600 13px system-ui;cursor:pointer';
      del.onclick = function () {
        del.disabled = true; del.textContent = '…';
        sock.emit('status:delete', { id: it.id }, function (res) {
          if (res && res.ok) { row.remove(); refresh(); } else { del.disabled = false; del.textContent = 'حذف'; }
        });
      };
      row.appendChild(info); row.appendChild(del); box.appendChild(row);
    });
    wrap.appendChild(box);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) wrap.remove(); });
    document.body.appendChild(wrap);
  }
  function liveCount() {
    var ov = document.querySelector('.zi3q');
    if (!ov) return;
    var ownerEl = ov.querySelector('.zi5q b');
    var txtEl = ov.querySelector('.zhsq');
    var name = ownerEl ? (ownerEl.textContent || '').trim() : '';
    var text = txtEl ? (txtEl.textContent || '').trim() : '';
    var g = null;
    for (var k = 0; k < groups.length; k++) if (groups[k].user && groups[k].user.name === name) { g = groups[k]; break; }
    if (!g || !g.items) return;
    var it = null;
    for (var j = 0; j < g.items.length; j++) if ((g.items[j].text || '') === text) { it = g.items[j]; break; }
    if (!it) return;
    sock.emit('status:viewers', { id: it.id }, function (r) {
      var list = r && (r.data || r);
      if (!Array.isArray(list)) return;
      var num = ov.querySelector('.zhfq button span');
      if (num && String(list.length) !== num.textContent) num.textContent = String(list.length);
    });
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(boot, 800);
  else window.addEventListener('load', function () { setTimeout(boot, 800); });
})();
