'use strict';
/* واجهة REST — نفس مسارات وأشكال الواجهة. */
const crypto = require('node:crypto');
const { store, publicUser, profilePayload } = require('./store');
const { SITE, PAGES } = require('./config');

const COOKIE = 'nx_sid';

function rtcIceServersApi() {
  const servers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const turn = process.env.TURN_URL;
  if (turn) servers.push({ urls: turn.split(','), username: process.env.TURN_USERNAME || '', credential: process.env.TURN_CREDENTIAL || '' });
  return servers;
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function currentUser(req) {
  const cookies = parseCookies(req);
  let u = store.sessionUser(cookies[COOKIE]);
  if (!u) u = store.sessionByDevice(req.headers['x-nx-dt']);
  if (u && store.isBanned(u)) return null;
  return u || null;
}

function send(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function setCookie(token, ver) {
  const cookies = [`${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 3600}`];
  // إصدار الشات المختار بيتخزن مع العضو، وبنمرره في كوكي عشان الواجهة تفتكره قبل ما تشتغل
  if (ver) cookies.push(`nx_ver=${ver}; Path=/; SameSite=Lax; Max-Age=${365 * 24 * 3600}`);
  return { 'set-cookie': cookies.join('\n') };
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 1024 * 100) throw new Error('too_large');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return {}; }
}


// ---------- فلتر الكلمات وحظر العناوين (بيتحكم فيه من اللوحة) ----------
function filterList(kind) {
  try {
    const v = JSON.parse(store.getSetting('filter_' + kind, '[]'));
    return Array.isArray(v) ? v.map((x) => String(x)).filter(Boolean) : [];
  } catch { return []; }
}
function ipBans() {
  try {
    const v = JSON.parse(store.getSetting('filter_ips', '[]'));
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
// عنوان العميل الحقيقي: Cloudflare بيحط CF-Connecting-IP ومابيتزوّرش،
// ولو مش موجود بناخد أول عنوان في X-Forwarded-For (آخر عنوان في السلسلة بيبقى hop داخلي من الـproxy)
function clientIp(req) {
  const cf = String(req.headers['cf-connecting-ip'] || '').split(',')[0].trim();
  if (cf) return cf.replace(/^::ffff:/, '');
  const xf = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
  const ip = xf.length ? xf[0] : String((req.socket && req.socket.remoteAddress) || '');
  return ip.replace(/^::ffff:/, '');
}
function ipIsBanned(ip) {
  if (!ip) return false;
  return ipBans().some((b) => b && String(b.ip) === ip);
}
// الكلمات الممنوعة بتتحول نجوم في الرسالة (زي ما اللوحة بتقول) مش بتمنع الرسالة
function maskWords(text, kind = 'word') {
  let out = String(text || '');
  const list = filterList(kind).filter((w) => w.length > 1).sort((a, b) => b.length - a.length);
  for (const w of list) {
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, (m) => '*'.repeat(m.length));
  }
  return out;
}
function blockedWord(text, kind = 'word') {
  const t = String(text || '').toLowerCase();
  if (!t) return '';
  const list = filterList(kind).map((w) => w.toLowerCase()).filter((w) => w.length > 1);
  return list.find((w) => t.includes(w)) || '';
}

const NAME_RE = /^[\p{L}\p{N} _.\-]{2,18}$/u;

function cleanName(v) {
  return String(v || '').replace(/\s+/g, ' ').trim();
}

async function handleApi(req, res, url, ctx) {
  const p = url.pathname;
  const method = req.method;

  // حظر العنوان: أي محاولة دخول/تسجيل/بوابة من عنوان محظور بترجع ممنوعة
  if (/^\/api\/(auth|gate|ban)/.test(p) && ipIsBanned(clientIp(req))) {
    return send(res, 403, { error: 'ip_banned' });
  }

  // ---------- عام ----------
  if (p === '/api/site') return send(res, 200, SITE);
  if (p === '/api/gate') return send(res, 200, { company: true, members: ctx.onlineSample() });
  if (p === '/api/fort/status') return send(res, 200, { blocked: false });
  if (p === '/api/rooms') return send(res, 200, { rooms: ctx.roomsWithOnline() });
  if (/^\/api\/rooms\/\d+\/users$/.test(p)) {
    const id = Number(p.split('/')[3]);
    return send(res, 200, { users: (ctx.presence && ctx.presence.roomUsers(id)) || [] });
  }
  if (p === '/api/page/' + p.split('/api/page/')[1]) {
    const key = p.split('/api/page/')[1];
    return send(res, 200, PAGES[key] || { title: key, body: '' });
  }
  if (p === '/api/emoticons') return send(res, 200, ctx.emoticons());
  if (p === '/api/ban/check') {
    const raw = store.sessionUser(parseCookies(req)[COOKIE]) || store.sessionByDevice(req.headers['x-nx-dt']);
    return send(res, 200, { banned: !!(raw && store.isBanned(raw)) });
  }

  // ---------- الجلسة ----------
  if (p === '/api/me') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    return send(res, 200, { user: publicUser(u) });
  }

  if (p === '/api/auth/guest' && method === 'POST') {
    if (!SITE.allowGuest) return send(res, 403, { error: 'guest_disabled' });
    const body = await readJson(req);
    const name = cleanName(body.name);
    if (!NAME_RE.test(name)) return send(res, 400, { error: 'invalid_name' });
    if (blockedWord(name, 'username')) return send(res, 400, { error: 'name_filtered' });
    const existing = store.userByName(name);
    if (existing && !existing.is_guest) return send(res, 409, { error: 'name_taken' });
    // الاسم مش بيتكرر: ممنوع لو فيه حد متصل بنفس الاسم، أو زائر بنفس الاسم دخل في آخر ١٢ ساعة
    if (ctx.isNameOnline(name)) return send(res, 409, { error: 'name_taken_guest' });
    if (existing && existing.is_guest && Date.now() - existing.last_seen < 12 * 3600 * 1000 && existing.id !== store.sessionUser(parseCookies(req).nx_sid)?.id) {
      return send(res, 409, { error: 'name_taken_guest' });
    }
    const u = existing || store.createUser({ name, gender: Number(body.gender) === 2 ? 2 : 1, isGuest: true });
    const t = store.createSession(u.id, req.headers['x-nx-dt']);
    return send(res, 200, { user: publicUser(u) }, setCookie(t, u.chat_ver || ''));
  }

  if (p === '/api/auth/register' && method === 'POST') {
    if (!SITE.allowRegistration) return send(res, 403, { error: 'registration_disabled' });
    const body = await readJson(req);
    const name = cleanName(body.name);
    const pw = String(body.password || '');
    if (!NAME_RE.test(name)) return send(res, 400, { error: 'invalid_name' });
    if (blockedWord(name, 'username')) return send(res, 400, { error: 'name_filtered' });
    if (pw.length < 6 || pw.length > 24) return send(res, 400, { error: 'bad_password' });
    if (store.userByName(name)) return send(res, 409, { error: 'name_taken' });
    const u = store.createUser({ name, password: pw, gender: Number(body.gender) === 2 ? 2 : 1, isGuest: false });
    const t = store.createSession(u.id, req.headers['x-nx-dt']);
    return send(res, 200, { user: publicUser(u) }, setCookie(t, u.chat_ver || ''));
  }

  if (p === '/api/auth/login' && method === 'POST') {
    const body = await readJson(req);
    const u = store.userByName(cleanName(body.username));
    if (!u || u.is_guest || !store.checkPassword(u, String(body.password || ''))) {
      return send(res, 401, { error: 'bad_credentials' });
    }
    if (store.isBanned(u)) return send(res, 403, { error: 'banned' });
    const t = store.createSession(u.id, req.headers['x-nx-dt']);
    return send(res, 200, { user: publicUser(u) }, setCookie(t, u.chat_ver || ''));
  }

  if (p === '/api/debug-log' && method === 'POST') {
    try {
      const body = await readJson(req);
      const prev = JSON.parse(store.getSetting('debug_log', '[]') || '[]');
      prev.unshift({ at: String(body.at || '').slice(0, 120), kind: String(body.kind || ''), msg: String(body.msg || '').slice(0, 300), stack: String(body.stack || '').slice(0, 600), ts: Date.now() });
      store.setSetting('debug_log', JSON.stringify(prev.slice(0, 30)));
    } catch { /* */ }
    return send(res, 200, { ok: true });
  }

  if (p === '/api/debug-log' && method === 'GET') {
    const u = currentUser(req);
    if (!u || Number(u.rank || 0) < 70) return send(res, 403, { error: 'no_permission' });
    return send(res, 200, { logs: JSON.parse(store.getSetting('debug_log', '[]') || '[]') });
  }

  if (p === '/api/me/ver' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    const ver = store.setChatVer(u.id, String(body.ver || ''));
    return send(res, 200, { ver }, { 'set-cookie': `nx_ver=${ver}; Path=/; SameSite=Lax; Max-Age=${365 * 24 * 3600}` });
  }

  if (p === '/api/auth/logout' && method === 'POST') {
    const cookies = parseCookies(req);
    if (cookies[COOKIE]) store.deleteSession(cookies[COOKIE]);
    return send(res, 200, {}, { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0` });
  }

  // ---------- الملف والإعدادات (أشكال مبسطة في المرحلة الأولى) ----------
  if (p === '/api/profile/avatars') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    let data = { groups: [], gallery: [] };
    try { data = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'avatars.json'), 'utf8')); } catch { /* */ }
    const gallery = (data.gallery || []).map((g) => ({ file: g.file, url: g.url, group: g.group }));
    if (method === 'POST') {
      const body = await readJson(req);
      const file = String(body.file || body.avatar || '').split('/').pop();
      const hit = gallery.find((g) => g.file === file);
      if (!hit) return send(res, 400, { error: 'bad_avatar' });
      store.raw().prepare('UPDATE users SET avatar = ? WHERE id = ?').run(hit.url.split('?')[0], u.id);
      return send(res, 200, { ok: true, current: hit.file, user: publicUser(store.userById(u.id)) });
    }
    const cur = (u.avatar || '').split('/').pop() || 'default_avatar.png';
    return send(res, 200, { groups: data.groups || [], gallery, mine: [], current: cur });
  }
  if (p === '/api/profile' || p.startsWith('/api/profile/')) {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
      const body = await readJson(req);
      const db = store.raw();
      const patch = {};
      if (body.name !== undefined) {
        const nm = String(body.name || '').trim().slice(0, 40);
        if (nm && blockedWord(nm, 'username')) return send(res, 400, { error: 'name_filtered' });
        if (nm) { patch.name = nm; patch.name_lower = nm.toLowerCase(); }
      }
      if (body.about !== undefined) patch.about = String(body.about || '').slice(0, 500);
      if (body.age !== undefined) patch.age = Math.max(0, Math.min(120, Math.trunc(Number(body.age) || 0)));
      if (body.gender !== undefined) patch.gender = Math.trunc(Number(body.gender) || 1);
      if (body.country !== undefined) patch.country = String(body.country || '').slice(0, 4);
      if (body.language !== undefined) patch.language = String(body.language || 'ar').slice(0, 8);
      if (body.relation !== undefined) patch.relation = String(body.relation || '').slice(0, 20);
      if (body.file !== undefined && /avatar/i.test(p)) {
        const file = String(body.file || '').split('/').pop();
        let gal = [];
        try { gal = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'avatars.json'), 'utf8')).gallery || []; } catch { /* */ }
        const hit = gal.find((g) => g.file === file);
        if (hit) patch.avatar = hit.url.split('?')[0];
      }
      if (body.avatar !== undefined) patch.avatar = String(body.avatar || '').slice(0, 200);
      if (body.cover !== undefined) patch.cover = String(body.cover || '').slice(0, 200);
      const cols = Object.keys(patch);
      if (cols.length) {
        db.prepare(`UPDATE users SET ${cols.map((c) => c + ' = ?').join(', ')} WHERE id = ?`).run(...cols.map((c) => patch[c]), u.id);
      }
      return send(res, 200, profilePayload(store.userById(u.id), u.id, true));
    }
    return send(res, 200, profilePayload(u, u.id, true));
  }
  if (p === '/api/privacy') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    if (method === 'POST') return send(res, 200, { ok: true });
    return send(res, 200, { settings: {} });
  }
  if (p === '/api/pm-mode') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    if (method === 'POST') {
      const body = await readJson(req);
      const mode = store.setPmMode(u.id, String(body.mode || body.value || 'all'));
      return send(res, 200, { ok: true, mode });
    }
    return send(res, 200, { mode: store.userById(u.id).pm_mode || 'all' });
  }
  if (p === '/api/friends') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    if (method === 'POST') {
      const body = await readJson(req);
      const action = String(body.action || 'add');
      const peerId = Number(body.userId || body.id || 0);
      const peer = store.userById(peerId);
      if (!peer) return send(res, 404, { error: 'user_not_found' });
      if (peer.id === u.id) return send(res, 400, { error: 'friend_self' });
      const emit = (uid, ev, payload) => { for (const sk of (ctx.socketsFor ? ctx.socketsFor(uid) : [])) sk.emit(ev, payload); };
      if (action === 'add' || action === 'request') {
        store.friendRequest(u.id, peer.id);
        emit(peer.id, 'friends:note', { kind: 'request', from: publicUser(u) });
        emit(peer.id, 'friends:changed', {});
        emit(u.id, 'friends:changed', {});
        return send(res, 200, { ok: true, state: 'pending' });
      }
      if (action === 'accept') {
        store.friendAccept(u.id, peer.id);
        emit(peer.id, 'friends:note', { kind: 'accept', from: publicUser(u) });
        emit(peer.id, 'friends:changed', {});
        emit(u.id, 'friends:changed', {});
        return send(res, 200, { ok: true, state: 'accepted' });
      }
      if (action === 'remove' || action === 'reject' || action === 'cancel') {
        store.friendRemove(u.id, peer.id);
        emit(peer.id, 'friends:changed', {});
        emit(u.id, 'friends:changed', {});
        return send(res, 200, { ok: true, state: 'none' });
      }
      return send(res, 400, { error: 'bad_action' });
    }
    return send(res, 200, { friends: store.friendsOf(u.id, 'accepted'), requests: store.friendsOf(u.id, 'incoming') });
  }
  if (p.startsWith('/api/friends/')) {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const id = Number(p.split('/').pop());
    return send(res, 200, { friends: store.friendsOf(u.id, 'accepted'), state: store.friendState(u.id, id) });
  }
  if (p === '/api/ignore') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    if (method === 'POST') {
      const body = await readJson(req);
      const peer = store.userById(Number(body.userId || body.id || 0));
      if (!peer) return send(res, 404, { error: 'user_not_found' });
      const list = store.ignoreToggle(u.id, peer.id);
      for (const sk of (ctx.socketsFor ? ctx.socketsFor(u.id) : [])) sk.emit('ignore:list', list);
      return send(res, 200, { ok: true, list, ignored: list.includes(peer.id) });
    }
    return send(res, 200, { list: store.ignoreList(u.id) });
  }
  if (p === '/api/verify') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    return send(res, 200, { state: u.verified ? 'verified' : 'none' });
  }
  // ---------- المتجر: نفس أقسام المرجع (إطارات، خلفيات أسماء، تأثيرات، قصاصات، فقاعات، لقب، موسيقى، خلفيات ملف، دخول، شارات، هدايا، حزم) ----------
  const shopData = () => {
    try { return JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'shop.json'), 'utf8')); }
    catch { return { sections: [], items: [], titleColors: [], tiers: {} }; }
  };
  const shopPayload = (u) => {
    const d = shopData();
    let wears = {};
    try { wears = JSON.parse((u && u.wears) || '{}'); } catch { wears = {}; }
    let purchases = [];
    try { purchases = store.listPurchases ? store.listPurchases(u ? u.id : 0) : []; } catch { purchases = []; }
    return {
      gold: u ? u.gold : 0,
      ruby: u ? u.ruby : 0,
      level: u ? Number(u.level || 1) : 1,
      title: u && u.title ? { text: u.title, color: u.title_color || '' } : null,
      frame: (u && u.frame) || '',
      bg: (u && u.bg) || '',
      music: (u && u.music) || '',
      wears,
      items: d.items || [],
      sections: d.sections || [],
      titleColors: d.titleColors || [],
      purchases,
      looks: (d.items || []).filter((x) => x.kind === 'frame'),
      packs: (d.items || []).filter((x) => x.kind === 'pack'),
    };
  };
  if (p === '/api/shop') {
    const u = currentUser(req);
    if (method === 'POST') {
      if (!u) return send(res, 401, { error: 'unauthorized' });
      return send(res, 200, shopPayload(u));
    }
    return send(res, 200, shopPayload(u));
  }
  if (p === '/api/shop/buy' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    const code = String(body.code || '');
    const d = shopData();
    const item = (d.items || []).find((x) => x.code === code);
    if (!item) return send(res, 400, { error: 'bad_item' });
    const price = Number(item.price || 0);
    if (price > Number(u.gold || 0)) return send(res, 400, { error: 'no_gold' });
    if (price > 0) store.addGold(u.id, -price);
    store.addPurchase && store.addPurchase(u.id, item);
    if (item.kind === 'frame') store.setUserSlot(u.id, 'frame', item.code);
    else if (item.kind === 'bg') store.setUserSlot(u.id, 'bg', item.code);
    else if (item.kind === 'music') store.setUserSlot(u.id, 'music', item.code);
    else if (item.kind !== 'pack' && item.kind !== 'gifts') store.setUserSlot(u.id, item.kind, item.code);
    return send(res, 200, shopPayload(store.userById(u.id)));
  }
  if (p === '/api/shop/wear' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    const slot = String(body.slot || '');
    const code = String(body.code || '');
    if (!['fx', 'confetti', 'bubble', 'pbg', 'entrance', 'badge'].includes(slot)) return send(res, 400, { error: 'bad_slot' });
    store.setUserSlot(u.id, slot, code);
    return send(res, 200, shopPayload(store.userById(u.id)));
  }
  if (p === '/api/shop/bg' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    store.setUserSlot(u.id, 'bg', String(body.code || ''));
    return send(res, 200, shopPayload(store.userById(u.id)));
  }
  if (p === '/api/shop/title' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    store.setTitle(u.id, String(body.text || '').slice(0, 30), String(body.color || ''));
    return send(res, 200, shopPayload(store.userById(u.id)));
  }
  if (p === '/api/shop/music' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    return send(res, 200, shopPayload(u));
  }
  if (p === '/api/shop/music/remove' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    store.setUserSlot(u.id, 'music', '');
    return send(res, 200, shopPayload(store.userById(u.id)));
  }
  if (p.startsWith('/api/shop/') && !['/api/shop/looks', '/api/shop/frame', '/api/shop/buy', '/api/shop/wear', '/api/shop/bg', '/api/shop/title', '/api/shop/music', '/api/shop/music/remove'].includes(p)) {
    const u = currentUser(req);
    if (method === 'POST') {
      if (!u) return send(res, 401, { error: 'unauthorized' });
      return send(res, 200, { ok: true });
    }
    return send(res, 200, shopPayload(u));
  }
  // اختيار الإطار (المرجع بيحفظه على /api/shop/frame)
  if (p === '/api/shop/frame' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    const code = String(body.code || '');
    let looks = [];
    try { looks = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'looks.json'), 'utf8')).looks || []; } catch { /* */ }
    if (code && !looks.some((l) => l.code === code)) return send(res, 400, { error: 'bad_look' });
    store.setFrame(u.id, code);
    return send(res, 200, { ok: true, current: code });
  }
  // إطارات/لوكس البروفايل — نفس كتالوج المرجع (/api/shop/looks)
  if (p === '/api/shop/looks') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    let looks = [];
    try { looks = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'looks.json'), 'utf8')).looks || []; } catch { /* */ }
    const current = u.frame || '';
    if (method === 'POST') {
      const body = await readJson(req);
      const code = String(body.code || body.look || '');
      if (code && !looks.some((l) => l.code === code)) return send(res, 400, { error: 'bad_look' });
      store.setFrame(u.id, code);
      return send(res, 200, { ok: true, current: code, looks: looks.map((l) => ({ ...l, allowed: true })), owned: [] });
    }
    return send(res, 200, { current, looks: looks.map((l) => ({ ...l, allowed: true })), owned: [] });
  }
  if (p === '/api/wallet/send' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    const toId = Number(body.toId || body.to || body.userId || body.targetId || body.id || 0);
    const amount = Math.trunc(Number(body.amount || body.gold || body.value || 0));
    if (!toId || amount <= 0) return send(res, 400, { error: 'bad_request' });
    const target = store.userById(toId);
    if (!target) return send(res, 404, { error: 'user_not_found' });
    if (target.id === u.id) return send(res, 400, { error: 'self' });
    const from = store.userById(u.id);
    if (Number(from.gold || 0) < amount) return send(res, 400, { error: 'no_gold' });
    store.addGold(u.id, -amount);
    store.addGold(toId, amount);
    store.notify(toId, 'wallet', `وصلك ${amount} رصيد من ${from.name}`);
    return send(res, 200, { ok: true, gold: store.userById(u.id).gold, to: publicUser(store.userById(toId)) });
  }
  if (p === '/api/membership/upgrade' || p === '/api/contact') {
    return send(res, 200, { ok: true });
  }
  // ---------- إشارة WebRTC (محركنا بدل LiveKit): طابور + polling ----------
  if (p === '/api/rtc/poll') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const scope = url.searchParams.get('scope') || 'voice';
    const id = Number(url.searchParams.get('id') || 0);
    const key = scope + ':' + id;
    const members = ctx.rtcMembers || (ctx.rtcMembers = new Map()); // key -> Map(userId -> lastSeen)
    const queues = ctx.rtcQueue || (ctx.rtcQueue = new Map());       // userId -> [msg]
    if (!members.has(key)) members.set(key, new Map());
    const group = members.get(key);
    const fresh = !group.has(u.id);
    group.set(u.id, Date.now());
    const peersOf = (except) => [...group.keys()].filter((x) => x !== except).map((x) => ({ id: x, name: (store.userById(x) || {}).name || '' }));
    if (fresh) {
      for (const uid of group.keys()) {
        if (uid === u.id) continue;
        if (!queues.has(uid)) queues.set(uid, []);
        queues.get(uid).push({ type: 'peers', peers: peersOf(uid) });
      }
    }
    // شيل اللي بطل يسأل
    for (const [uid, seen] of group) if (Date.now() - seen > 25000) group.delete(uid);
    const msgs = (queues.get(u.id) || []).splice(0);
    return send(res, 200, { me: u.id, ice: rtcIceServersApi(), peers: peersOf(u.id), msgs });
  }
  if (p === '/api/rtc/signal' && method === 'POST') {
    const u = currentUser(req);
    if (!u) return send(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    const to = Number(body.to || 0);
    const queues = ctx.rtcQueue || (ctx.rtcQueue = new Map());
    if (!queues.has(to)) queues.set(to, []);
    const q = queues.get(to);
    q.push({ type: String(body.type || 'ice'), from: u.id, data: body.data });
    if (q.length > 200) q.splice(0, q.length - 200);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/radio') return send(res, 200, { streams: [] });
  if (p === '/api/youtube/search') return send(res, 400, { error: 'youtube_off' });

  // ---------- لوحة التحكم ----------
  if (p === '/api/admin/password' && method === 'POST') {
    const u = currentUser(req);
    if (!u || u.rank < 100) return send(res, 403, { error: 'no_permission' });
    const body = await readJson(req);
    const next = String(body.next || '');
    if (next.length < 10 || next.length > 72) return send(res, 400, { error: 'bad_password' });
    store.setPassword(u.id, next);
    return send(res, 200, { ok: true, user: u.name });
  }

  if (p.startsWith('/api/admin')) {
    const u = currentUser(req);
    if (!u || u.rank < 70) return send(res, 403, { error: 'no_permission' });
    return ctx.admin(req, res, url, u);
  }

  // ---------- رفع ----------
  if (p.startsWith('/api/upload/')) return ctx.upload(req, res, url);

  return send(res, 404, { error: 'not_found' });
}

module.exports = { handleApi, blockedWord, maskWords, clientIp, ipIsBanned, filterList, ipBans, currentUser, parseCookies, COOKIE, send, setCookie, crypto };
