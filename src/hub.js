'use strict';
// Core hub: connection lifecycle, identity/session state, presence helpers and
// the dispatch table. Feature modules attach their methods to Hub.prototype:
//   rooms.js    rooms, membership, history
//   messages.js public messages, private messages
//   mod.js      moderation (delete, mute, kick, ban, roles, audit)
//   admin.js    admin surface
//   auth.js     accounts, sessions, profile
// Every change is announced on the internal bus (bus.js) so later phases can
// plug in without touching these files.
const {
  cleanText, cleanNickname, RateLimiter, now, token,
} = require('./util');
const { rank, addTo, removeFrom, normalizeNick } = require('./hub-util');
const path = require('node:path');
const fs = require('node:fs');
const { Bus } = require('./bus');
const Rooms = require('./rooms');
const Messages = require('./messages');
const Moderation = require('./mod');
const Admin = require('./admin');
const Auth = require('./auth');

const GENDERS = new Set(['m', 'f', 'x']);
const PALETTE = ['#6c8cff', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#38bdf8', '#fb7185', '#4ade80'];
const RESERVED_NICKS = new Set(['admin', 'system', 'النظام', 'الادارة', 'الإدارة', 'مشرف', 'ادمن', 'ضيف']);

class Session {
  constructor(hub, conn, sid) {
    this.hub = hub;
    this.conn = conn;
    this.sid = sid;
    this.ident = null;
    this.nick = '';
    this.gender = 'x';
    this.color = PALETTE[0];
    this.avatar = '';
    this.rooms = new Set();
    this.isAdmin = false;
    this.account = false;      // signed-in account vs guest
    this.ready = false;
    this.closed = false;
    this.gone = false;
    this.msgLimiter = new RateLimiter(1.2, 6);
    this.cmdLimiter = new RateLimiter(6, 30);
    this.pwTries = 0;
    this.ip = '';
  }

  get uid() { return this.ident ? this.ident.id : null; }

  send(type, payload) {
    if (this.closed) return;
    this.conn.send(JSON.stringify(payload && typeof payload === 'object' ? { type, ...payload } : { type }));
  }

  error(code, message, extra) {
    this.send('error', { code, message, ...(extra || {}) });
  }

  close(code, reason) {
    this.closed = true;
    this.conn.close(code || 1000, reason || '');
  }
}

class Hub {
  constructor(store, opts = {}) {
    this.store = store;
    this.log = opts.log || (() => {});
    this.bus = new Bus(this.log);
    this.sessions = new Map();
    this.byUid = new Map();
    this.byNick = new Map();
    this.roomMembers = new Map();
    this.connLimiter = new RateLimiter(0.5, 20);
    this.seq = 0;
    this.startedAt = now();
    this.lastPost = new Map();
    this.refreshSettings();
    this.wireCoreListeners();
  }

  refreshSettings() {
    this.settings = this.store.settings();
    this.maxLen = Math.max(20, Math.min(4000, parseInt(this.settings.max_message_length, 10) || 600));
    this.maxNick = Math.max(2, Math.min(40, parseInt(this.settings.max_nickname_length, 10) || 20));
  }

  wireCoreListeners() {
    // Presence and admin screens ride on the bus, not on direct calls.
    this.bus.on('users', (roomId) => this.sendUsers(roomId));
    this.bus.on('message', () => {});
  }

  publicSettings() {
    const s = this.settings;
    return {
      siteName: s.site_name,
      tagline: s.site_tagline,
      welcome: s.welcome_text,
      maxLen: this.maxLen,
      maxNick: this.maxNick,
      allowRoomCreate: s.allow_room_create === '1',
      allowPm: s.allow_pm === '1',
      defaultRoom: s.default_room,
    };
  }

  // ---------- connection lifecycle ----------
  onConnection(conn, req, identity) {
    const ip = clientIp(req);
    if (!this.connLimiter.allow(ip)) {
      conn.send(JSON.stringify({ type: 'error', code: 'rate_limited', message: 'محاولات اتصال كتير، استنى شوية.' }));
      conn.close(1013, 'rate limited');
      return;
    }
    const sid = 's' + (++this.seq) + '-' + token(3);
    const s = new Session(this, conn, sid);
    s.ip = ip;
    s.cookieIdentity = identity || null;
    this.sessions.set(sid, s);
    this.log('connect', { sid, ip, account: !!identity });

    conn.on('message', (raw) => this.onRaw(s, raw));
    conn.on('close', () => this.onDisconnect(s));
    s.send('hello', {
      settings: this.publicSettings(),
      colors: PALETTE,
      genders: ['m', 'f', 'x'],
      account: identity ? publicIdentity(identity) : null,
    });
  }

  onRaw(s, raw) {
    if (s.closed) return;
    if (typeof raw !== 'string' || raw.length > 64 * 1024) {
      s.error('bad_frame', 'رسالة غير مفهومة.');
      return;
    }
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      s.error('bad_json', 'رسالة غير مفهومة.');
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string' || msg.type.length > 40) {
      s.error('bad_frame', 'رسالة غير مفهومة.');
      return;
    }
    if (!s.cmdLimiter.allow(s.sid)) {
      s.error('rate_limited', 'هدّي شوية، محاولات كتير.');
      return;
    }
    try {
      this.dispatch(s, msg);
    } catch (err) {
      this.log('handler_error', { sid: s.sid, type: msg.type, err: String((err && err.stack) || err) });
      s.error('server_error', 'حصل خطأ غير متوقع.');
    }
  }

  dispatch(s, msg) {
    switch (msg.type) {
      case 'hello': return this.handleHello(s, msg);
      case 'ping': return s.send('pong', { ts: now() });
      case 'bye': return s.close(1000, 'bye');
      case 'avatar_set': return this.handleAvatarSet(s, msg);
      default: break;
    }
    const handled =
      this.roomsDispatch(s, msg) ||
      this.messagesDispatch(s, msg) ||
      this.modDispatch(s, msg) ||
      this.authDispatch(s, msg) ||
      this.adminDispatch(s, msg);
    if (!handled) s.error('unknown_type', 'نوع رسالة غير معروف.');
  }

  // ---------- avatar image: stored on disk, served from /avatars/ ----------
  handleAvatarSet(s, msg) {
    if (!s.ready || !s.ident) return s.error('not_ready', 'ابدأ بالاسم الأول.');
    const dir = path.join(this.dataDir || process.env.DATA_DIR || 'data', 'avatars');
    const base = s.ident.id;
    const dropFiles = (keep) => {
      for (const e of ['png', 'jpg', 'webp']) {
        if (e === keep) continue;
        const f = path.join(dir, `${base}.${e}`);
        if (fs.existsSync(f)) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
      }
    };

    if (msg.data === '' || msg.data === null || msg.remove === true) {
      dropFiles('');
      this.store.updateProfile(base, { avatar: '' });
      s.ident.avatar = '';
      s.avatar = '';
      s.send('me', { me: publicIdentity(s.ident, { self: true }) });
      for (const roomId of s.rooms) this.broadcastRoom(roomId, 'users', { room: roomId, users: this.roomUsers(roomId) });
      return;
    }

    const data = typeof msg.data === 'string' ? msg.data : '';
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!m) return s.error('bad_image', 'صيغة الصورة غير مدعومة. استخدم PNG أو JPG أو WebP.');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 200 * 1024) return s.error('too_big', 'الصورة كبيرة. أقصى حجم 200 كيلوبايت.');
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const png = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const jpg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const webp = buf.length > 12 && buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP';
    if ((ext === 'png' && !png) || (ext === 'jpg' && !jpg) || (ext === 'webp' && !webp)) {
      return s.error('bad_image', 'الملف مش صورة صالحة.');
    }
    fs.mkdirSync(dir, { recursive: true });
    const name = `${base}.${ext}`;
    dropFiles(ext);
    fs.writeFileSync(path.join(dir, name), buf);
    this.store.updateProfile(base, { avatar: name });
    s.ident.avatar = name;
    s.avatar = name;
    s.send('me', { me: publicIdentity(s.ident, { self: true }) });
    for (const roomId of s.rooms) this.broadcastRoom(roomId, 'users', { room: roomId, users: this.roomUsers(roomId) });
    this.bus.emit('avatar:set', { uid: base, bytes: buf.length });
  }

  // ---------- hello: account or guest ----------
  handleHello(s, msg) {
    if (s.ready) return s.error('already_ready', 'أنت مسجل بالفعل.');

    const mode = msg.mode === 'guest' ? 'guest' : (s.cookieIdentity ? 'account' : 'guest');
    if (mode === 'account') return this.helloAccount(s, msg);
    return this.helloGuest(s, msg);
  }

  helloAccount(s, msg) {
    const ident = s.cookieIdentity;
    if (!ident) {
      return s.error('no_session', 'الجلسة انتهت، سجّل الدخول تاني.', { needLogin: true });
    }
    const ban = this.store.activeBanFor({ identity_id: ident.id, nickname: ident.nickname, ip: s.ip });
    if (ban) return this.rejectBanned(s, ban);

    this.bindIdentity(s, ident, { account: true });
    s.send('welcome', {
      me: publicIdentity(ident, { self: true }),
      account: true,
      rooms: this.roomList(),
      settings: this.publicSettings(),
      serverTime: now(),
    });
    this.log('hello', { sid: s.sid, uid: ident.id, mode: 'account' });
    this.bus.emit('session:ready', s);
  }

  helloGuest(s, msg) {
    let nick = cleanNickname(msg.nickname, this.maxNick);
    // زائر جديد من غير اسم: بندخله باسم مؤقت زي موقع المرجع، ويقدر يغيّره بعدين
    if (!String(msg.nickname || '').trim() && Array.from(nick).length < 2) {
      let tries = 0;
      do {
        nick = 'ضيف' + String(1000 + Math.floor(Math.random() * 9000));
        tries += 1;
      } while (tries < 12 && (this.byNick.has(normalizeNick(nick)) || this.store.getIdentityByUsername(nick)));
    }
    if (Array.from(nick).length < 2) return s.error('nickname_short', 'الاسم لازم يكون حرفين على الأقل.');
    if (RESERVED_NICKS.has(nick.toLowerCase())) {
      return s.error('nickname_reserved', 'الاسم ده محجوز للنظام. اختار اسم تاني.');
    }
    const reserved = this.store.getIdentityByUsername(nick);
    if (reserved) {
      return s.error('nickname_reserved', 'الاسم ده محجوز لحساب مسجل. اختار اسم تاني أو اعمل حساب.', {
        reservedAccount: true, suggestions: this.suggestNicks(nick),
      });
    }
    const gender = GENDERS.has(msg.gender) ? msg.gender : 'x';
    const color = PALETTE.includes(msg.color) ? msg.color : PALETTE[0];

    let ident = null;
    if (typeof msg.token === 'string' && msg.token.length >= 16) {
      const found = this.store.getIdentityByToken(msg.token);
      if (found && found.is_guest) ident = found;
    }
    const ban = this.store.activeBanFor({ identity_id: ident ? ident.id : null, nickname: nick, ip: s.ip });
    if (ban) return this.rejectBanned(s, ban);

    const taken = this.byNick.get(normalizeNick(nick));
    const heldByOther = taken && [...taken].some((o) => o !== s && o.uid && o.uid !== (ident && ident.id));
    if (heldByOther) {
      return s.error('nickname_taken', 'الاسم ده مستخدم الآن. اختار اسم تاني أو من الاقتراحات.', {
        suggestions: this.suggestNicks(nick),
      });
    }

    if (!ident) ident = this.store.createIdentity({ nickname: nick, gender, color });
    else this.store.updateProfile(ident.id, { nickname: nick, color, gender });

    const fresh = this.store.getIdentity(ident.id);
    this.bindIdentity(s, fresh, { account: false });
    s.send('welcome', {
      me: { ...publicIdentity(fresh, { self: true }), token: fresh.token },
      account: false,
      rooms: this.roomList(),
      settings: this.publicSettings(),
      serverTime: now(),
    });
    this.log('hello', { sid: s.sid, uid: fresh.id, mode: 'guest' });
    this.bus.emit('session:ready', s);
  }

  rejectBanned(s, ban) {
    s.send('banned', {
      reason: ban.reason || 'مخالفة قواعد الموقع',
      until: ban.expires_at,
      duration: require('./hub-util').fmtDuration(ban.expires_at ? ban.expires_at - now() : null),
    });
    s.close(1008, 'banned');
  }

  bindIdentity(s, ident, { account }) {
    // One live connection per identity: a new sign-in retires the old socket.
    const existing = this.byUid.get(ident.id);
    if (existing) {
      for (const old of [...existing]) {
        if (old === s) continue;
        old.send('session_replaced', { message: 'الجلسة اتفتحت من مكان تاني.' });
        this.onDisconnect(old);
        old.close(4001, 'replaced');
      }
    }
    s.ident = ident;
    s.nick = ident.nickname;
    s.gender = ident.gender;
    s.color = ident.color;
    s.avatar = ident.avatar || '';
    s.account = account;
    s.isAdmin = !!ident.is_admin;
    s.ready = true;
    addTo(this.byUid, ident.id, s);
    addTo(this.byNick, normalizeNick(ident.nickname), s);
    this.store.touchIdentity(ident.id, ident.nickname);
    this.refreshSessionFlags(s);
  }

  // Called when a profile change or admin flag changes under a live session.
  refreshSessionFlags(s) {
    if (!s.ident) return;
    const fresh = this.store.getIdentityById(s.ident.id);
    if (!fresh) return;
    s.ident = fresh;
    s.nick = fresh.nickname;
    s.color = fresh.color;
    s.gender = fresh.gender;
    s.isAdmin = !!fresh.is_admin;
    addTo(this.byNick, normalizeNick(fresh.nickname), s);
  }

  suggestNicks(nick) {
    const out = [];
    for (let i = 2; i < 60 && out.length < 3; i++) {
      const cand = `${nick}${i}`;
      const set = this.byNick.get(normalizeNick(cand));
      if ((!set || set.size === 0) && !this.store.getIdentityByUsername(cand)) out.push(cand);
    }
    return out;
  }

  // ---------- broadcast helpers ----------
  broadcastRoom(roomId, type, payload, exceptSid) {
    const set = this.roomMembers.get(roomId);
    if (!set) return;
    for (const s of set) if (s.sid !== exceptSid) s.send(type, payload);
  }

  sysLine(roomId, text, kind = 'info') {
    // system and join/leave lines are part of the room history, not just a live event
    let saved = null;
    try {
      saved = this.store.addMessage({
        room_id: roomId, identity_id: 'system', nickname: 'النظام', body: text, kind: kind === 'mod' ? 'mod' : 'system',
      });
    } catch { /* a logging failure must not break the live line */ }
    this.broadcastRoom(roomId, 'system', { room: roomId, text, kind, ts: now(), id: saved ? saved.id : null });
  }

  sendUsers(roomId) {
    this.broadcastRoom(roomId, 'users', { room: roomId, users: this.roomUsers(roomId) });
  }

  broadcastRooms() {
    const rooms = this.roomList();
    for (const s of this.sessions.values()) if (s.ready) s.send('rooms', { rooms });
  }

  sessionPublic(s) {
    return { uid: s.uid, nick: s.nick, gender: s.gender, color: s.color, admin: !!s.isAdmin, account: !!s.account };
  }

  // ---------- disconnect ----------
  onDisconnect(s) {
    if (s.gone) return;
    s.gone = true;
    s.closed = true;
    this.sessions.delete(s.sid);
    if (s.uid) removeFrom(this.byUid, s.uid, s);
    if (s.nick) removeFrom(this.byNick, normalizeNick(s.nick), s);
    const rooms = [...s.rooms];
    for (const roomId of rooms) {
      const set = this.roomMembers.get(roomId);
      if (set) set.delete(s);
      if (set && set.size === 0) this.roomMembers.delete(roomId);
      s.rooms.delete(roomId);
      this.sysLine(roomId, `${s.nick} خرج من الغرفة`, 'leave');
      this.bus.emit('room:leave', s, roomId);
      this.sendUsers(roomId);
    }
    if (rooms.length) this.broadcastRooms();
    this.bus.emit('session:gone', s);
  }

  // ---------- maintenance ----------
  tick() {
    for (const s of this.sessions.values()) {
      if (!s.conn.isAlive) {
        s.close(4002, 'idle');
        this.onDisconnect(s);
        continue;
      }
      s.conn.isAlive = false;
      s.conn.ping();
    }
    this.connLimiter.prune();
    this.store.pruneAuthSessions();
  }

// Core hub: connection lifecycle, identity/session state, presence helpers and
// the dispatch table. Feature modules attach their methods to Hub.prototype:
//   rooms.js    rooms, membership, history
//   messages.js public messages, private messages
//   mod.js      moderation (delete, mute, kick, ban, roles, audit)
//   admin.js    admin surface
//   auth.js     accounts, sessions, profile
// Every change is announced on the internal bus (bus.js) so later phases can
// plug in without touching these files.
const {
  cleanText, cleanNickname, RateLimiter, now, token,
} = require('./util');
const { rank, addTo, removeFrom, normalizeNick } = require('./hub-util');
const path = require('node:path');
const fs = require('node:fs');
const { Bus } = require('./bus');
const Rooms = require('./rooms');
const Messages = require('./messages');
const Moderation = require('./mod');
const Admin = require('./admin');
const Auth = require('./auth');

const GENDERS = new Set(['m', 'f', 'x']);
const PALETTE = ['#6c8cff', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#38bdf8', '#fb7185', '#4ade80'];
const RESERVED_NICKS = new Set(['admin', 'system', 'النظام', 'الادارة', 'الإدارة', 'مشرف', 'ادمن', 'ضيف']);

class Session {
  constructor(hub, conn, sid) {
    this.hub = hub;
    this.conn = conn;
    this.sid = sid;
    this.ident = null;
    this.nick = '';
    this.gender = 'x';
    this.color = PALETTE[0];
    this.avatar = '';
    this.rooms = new Set();
    this.isAdmin = false;
    this.account = false;      // signed-in account vs guest
    this.ready = false;
    this.closed = false;
    this.gone = false;
    this.msgLimiter = new RateLimiter(1.2, 6);
    this.cmdLimiter = new RateLimiter(6, 30);
    this.pwTries = 0;
    this.ip = '';
  }

  get uid() { return this.ident ? this.ident.id : null; }

  send(type, payload) {
    if (this.closed) return;
    this.conn.send(JSON.stringify(payload && typeof payload === 'object' ? { type, ...payload } : { type }));
  }

  error(code, message, extra) {
    this.send('error', { code, message, ...(extra || {}) });
  }

  close(code, reason) {
    this.closed = true;
    this.conn.close(code || 1000, reason || '');
  }
}

class Hub {
  constructor(store, opts = {}) {
    this.store = store;
    this.log = opts.log || (() => {});
    this.bus = new Bus(this.log);
    this.sessions = new Map();
    this.byUid = new Map();
    this.byNick = new Map();
    this.roomMembers = new Map();
    this.connLimiter = new RateLimiter(0.5, 20);
    this.seq = 0;
    this.startedAt = now();
    this.lastPost = new Map();
    this.refreshSettings();
    this.wireCoreListeners();
  }

  refreshSettings() {
    this.settings = this.store.settings();
    this.maxLen = Math.max(20, Math.min(4000, parseInt(this.settings.max_message_length, 10) || 600));
    this.maxNick = Math.max(2, Math.min(40, parseInt(this.settings.max_nickname_length, 10) || 20));
  }

  wireCoreListeners() {
    // Presence and admin screens ride on the bus, not on direct calls.
    this.bus.on('users', (roomId) => this.sendUsers(roomId));
    this.bus.on('message', () => {});
  }

  publicSettings() {
    const s = this.settings;
    return {
      siteName: s.site_name,
      tagline: s.site_tagline,
      welcome: s.welcome_text,
      maxLen: this.maxLen,
      maxNick: this.maxNick,
      allowRoomCreate: s.allow_room_create === '1',
      allowPm: s.allow_pm === '1',
      defaultRoom: s.default_room,
    };
  }

  // ---------- connection lifecycle ----------
  onConnection(conn, req, identity) {
    const ip = clientIp(req);
    if (!this.connLimiter.allow(ip)) {
      conn.send(JSON.stringify({ type: 'error', code: 'rate_limited', message: 'محاولات اتصال كتير، استنى شوية.' }));
      conn.close(1013, 'rate limited');
      return;
    }
    const sid = 's' + (++this.seq) + '-' + token(3);
    const s = new Session(this, conn, sid);
    s.ip = ip;
    s.cookieIdentity = identity || null;
    this.sessions.set(sid, s);
    this.log('connect', { sid, ip, account: !!identity });

    conn.on('message', (raw) => this.onRaw(s, raw));
    conn.on('close', () => this.onDisconnect(s));
    s.send('hello', {
      settings: this.publicSettings(),
      colors: PALETTE,
      genders: ['m', 'f', 'x'],
      account: identity ? publicIdentity(identity) : null,
    });
  }

  onRaw(s, raw) {
    if (s.closed) return;
    if (typeof raw !== 'string' || raw.length > 64 * 1024) {
      s.error('bad_frame', 'رسالة غير مفهومة.');
      return;
    }
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      s.error('bad_json', 'رسالة غير مفهومة.');
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string' || msg.type.length > 40) {
      s.error('bad_frame', 'رسالة غير مفهومة.');
      return;
    }
    if (!s.cmdLimiter.allow(s.sid)) {
      s.error('rate_limited', 'هدّي شوية، محاولات كتير.');
      return;
    }
    try {
      this.dispatch(s, msg);
    } catch (err) {
      this.log('handler_error', { sid: s.sid, type: msg.type, err: String((err && err.stack) || err) });
      s.error('server_error', 'حصل خطأ غير متوقع.');
    }
  }

  dispatch(s, msg) {
    switch (msg.type) {
      case 'hello': return this.handleHello(s, msg);
      case 'ping': return s.send('pong', { ts: now() });
      case 'bye': return s.close(1000, 'bye');
      case 'avatar_set': return this.handleAvatarSet(s, msg);
      default: break;
    }
    const handled =
      this.roomsDispatch(s, msg) ||
      this.messagesDispatch(s, msg) ||
      this.modDispatch(s, msg) ||
      this.authDispatch(s, msg) ||
      this.adminDispatch(s, msg);
    if (!handled) s.error('unknown_type', 'نوع رسالة غير معروف.');
  }

  // ---------- avatar image: stored on disk, served from /avatars/ ----------
  handleAvatarSet(s, msg) {
    if (!s.ready || !s.ident) return s.error('not_ready', 'ابدأ بالاسم الأول.');
    const dir = path.join(this.dataDir || process.env.DATA_DIR || 'data', 'avatars');
    const base = s.ident.id;
    const dropFiles = (keep) => {
      for (const e of ['png', 'jpg', 'webp']) {
        if (e === keep) continue;
        const f = path.join(dir, `${base}.${e}`);
        if (fs.existsSync(f)) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
      }
    };

    if (msg.data === '' || msg.data === null || msg.remove === true) {
      dropFiles('');
      this.store.updateProfile(base, { avatar: '' });
      s.ident.avatar = '';
      s.avatar = '';
      s.send('me', { me: publicIdentity(s.ident, { self: true }) });
      for (const roomId of s.rooms) this.broadcastRoom(roomId, 'users', { room: roomId, users: this.roomUsers(roomId) });
      return;
    }

    const data = typeof msg.data === 'string' ? msg.data : '';
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!m) return s.error('bad_image', 'صيغة الصورة غير مدعومة. استخدم PNG أو JPG أو WebP.');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 200 * 1024) return s.error('too_big', 'الصورة كبيرة. أقصى حجم 200 كيلوبايت.');
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const png = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const jpg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const webp = buf.length > 12 && buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP';
    if ((ext === 'png' && !png) || (ext === 'jpg' && !jpg) || (ext === 'webp' && !webp)) {
      return s.error('bad_image', 'الملف مش صورة صالحة.');
    }
    fs.mkdirSync(dir, { recursive: true });
    const name = `${base}.${ext}`;
    dropFiles(ext);
    fs.writeFileSync(path.join(dir, name), buf);
    this.store.updateProfile(base, { avatar: name });
    s.ident.avatar = name;
    s.avatar = name;
    s.send('me', { me: publicIdentity(s.ident, { self: true }) });
    for (const roomId of s.rooms) this.broadcastRoom(roomId, 'users', { room: roomId, users: this.roomUsers(roomId) });
    this.bus.emit('avatar:set', { uid: base, bytes: buf.length });
  }

  // ---------- hello: account or guest ----------
  handleHello(s, msg) {
    if (s.ready) return s.error('already_ready', 'أنت مسجل بالفعل.');

    const mode = msg.mode === 'guest' ? 'guest' : (s.cookieIdentity ? 'account' : 'guest');
    if (mode === 'account') return this.helloAccount(s, msg);
    return this.helloGuest(s, msg);
  }

  helloAccount(s, msg) {
    const ident = s.cookieIdentity;
    if (!ident) {
      return s.error('no_session', 'الجلسة انتهت، سجّل الدخول تاني.', { needLogin: true });
    }
    const ban = this.store.activeBanFor({ identity_id: ident.id, nickname: ident.nickname, ip: s.ip });
    if (ban) return this.rejectBanned(s, ban);

    this.bindIdentity(s, ident, { account: true });
    s.send('welcome', {
      me: publicIdentity(ident, { self: true }),
      account: true,
      rooms: this.roomList(),
      settings: this.publicSettings(),
      serverTime: now(),
    });
    this.log('hello', { sid: s.sid, uid: ident.id, mode: 'account' });
    this.bus.emit('session:ready', s);
  }

  helloGuest(s, msg) {
    let nick = cleanNickname(msg.nickname, this.maxNick);
    // زائر جديد من غير اسم: بندخله باسم مؤقت زي موقع المرجع، ويقدر يغيّره بعدين
    if (!String(msg.nickname || '').trim() && Array.from(nick).length < 2) {
      let tries = 0;
      do {
        nick = 'ضيف' + String(1000 + Math.floor(Math.random() * 9000));
        tries += 1;
      } while (tries < 12 && (this.byNick.has(normalizeNick(nick)) || this.store.getIdentityByUsername(nick)));
    }
    if (Array.from(nick).length < 2) return s.error('nickname_short', 'الاسم لازم يكون حرفين على الأقل.');
    if (RESERVED_NICKS.has(nick.toLowerCase())) {
      return s.error('nickname_reserved', 'الاسم ده محجوز للنظام. اختار اسم تاني.');
    }
    const reserved = this.store.getIdentityByUsername(nick);
    if (reserved) {
      return s.error('nickname_reserved', 'الاسم ده محجوز لحساب مسجل. اختار اسم تاني أو اعمل حساب.', {
        reservedAccount: true, suggestions: this.suggestNicks(nick),
      });
    }
    const gender = GENDERS.has(msg.gender) ? msg.gender : 'x';
    const color = PALETTE.includes(msg.color) ? msg.color : PALETTE[0];

    let ident = null;
    if (typeof msg.token === 'string' && msg.token.length >= 16) {
      const found = this.store.getIdentityByToken(msg.token);
      if (found && found.is_guest) ident = found;
    }
    const ban = this.store.activeBanFor({ identity_id: ident ? ident.id : null, nickname: nick, ip: s.ip });
    if (ban) return this.rejectBanned(s, ban);

    const taken = this.byNick.get(normalizeNick(nick));
    const heldByOther = taken && [...taken].some((o) => o !== s && o.uid && o.uid !== (ident && ident.id));
    if (heldByOther) {
      return s.error('nickname_taken', 'الاسم ده مستخدم الآن. اختار اسم تاني أو من الاقتراحات.', {
        suggestions: this.suggestNicks(nick),
      });
    }

    if (!ident) ident = this.store.createIdentity({ nickname: nick, gender, color });
    else this.store.updateProfile(ident.id, { nickname: nick, color, gender });

    const fresh = this.store.getIdentity(ident.id);
    this.bindIdentity(s, fresh, { account: false });
    s.send('welcome', {
      me: { ...publicIdentity(fresh, { self: true }), token: fresh.token },
      account: false,
      rooms: this.roomList(),
      settings: this.publicSettings(),
      serverTime: now(),
    });
    this.log('hello', { sid: s.sid, uid: fresh.id, mode: 'guest' });
    this.bus.emit('session:ready', s);
  }

  rejectBanned(s, ban) {
    s.send('banned', {
      reason: ban.reason || 'مخالفة قواعد الموقع',
      until: ban.expires_at,
      duration: require('./hub-util').fmtDuration(ban.expires_at ? ban.expires_at - now() : null),
    });
    s.close(1008, 'banned');
  }

  bindIdentity(s, ident, { account }) {
    // One live connection per identity: a new sign-in retires the old socket.
    const existing = this.byUid.get(ident.id);
    if (existing) {
      for (const old of [...existing]) {
        if (old === s) continue;
        old.send('session_replaced', { message: 'الجلسة اتفتحت من مكان تاني.' });
        this.onDisconnect(old);
        old.close(4001, 'replaced');
      }
    }
    s.ident = ident;
    s.nick = ident.nickname;
    s.gender = ident.gender;
    s.color = ident.color;
    s.avatar = ident.avatar || '';
    s.account = account;
    s.isAdmin = !!ident.is_admin;
    s.ready = true;
    addTo(this.byUid, ident.id, s);
    addTo(this.byNick, normalizeNick(ident.nickname), s);
    this.store.touchIdentity(ident.id, ident.nickname);
    this.refreshSessionFlags(s);
  }

  // Called when a profile change or admin flag changes under a live session.
  refreshSessionFlags(s) {
    if (!s.ident) return;
    const fresh = this.store.getIdentityById(s.ident.id);
    if (!fresh) return;
    s.ident = fresh;
    s.nick = fresh.nickname;
    s.color = fresh.color;
    s.gender = fresh.gender;
    s.isAdmin = !!fresh.is_admin;
    addTo(this.byNick, normalizeNick(fresh.nickname), s);
  }

  suggestNicks(nick) {
    const out = [];
    for (let i = 2; i < 60 && out.length < 3; i++) {
      const cand = `${nick}${i}`;
      const set = this.byNick.get(normalizeNick(cand));
      if ((!set || set.size === 0) && !this.store.getIdentityByUsername(cand)) out.push(cand);
    }
    return out;
  }

  // ---------- broadcast helpers ----------
  broadcastRoom(roomId, type, payload, exceptSid) {
    const set = this.roomMembers.get(roomId);
    if (!set) return;
    for (const s of set) if (s.sid !== exceptSid) s.send(type, payload);
  }

  sysLine(roomId, text, kind = 'info') {
    // system and join/leave lines are part of the room history, not just a live event
    let saved = null;
    try {
      saved = this.store.addMessage({
        room_id: roomId, identity_id: 'system', nickname: 'النظام', body: text, kind: kind === 'mod' ? 'mod' : 'system',
      });
    } catch { /* a logging failure must not break the live line */ }
    this.broadcastRoom(roomId, 'system', { room: roomId, text, kind, ts: now(), id: saved ? saved.id : null });
  }

  sendUsers(roomId) {
    this.broadcastRoom(roomId, 'users', { room: roomId, users: this.roomUsers(roomId) });
  }

  broadcastRooms() {
    const rooms = this.roomList();
    for (const s of this.sessions.values()) if (s.ready) s.send('rooms', { rooms });
  }

  sessionPublic(s) {
    return { uid: s.uid, nick: s.nick, gender: s.gender, color: s.color, admin: !!s.isAdmin, account: !!s.account };
  }

  // ---------- disconnect ----------
  onDisconnect(s) {
    if (s.gone) return;
    s.gone = true;
    s.closed = true;
    this.sessions.delete(s.sid);
    if (s.uid) removeFrom(this.byUid, s.uid, s);
    if (s.nick) removeFrom(this.byNick, normalizeNick(s.nick), s);
    const rooms = [...s.rooms];
    for (const roomId of rooms) {
      const set = this.roomMembers.get(roomId);
      if (set) set.delete(s);
      if (set && set.size === 0) this.roomMembers.delete(roomId);
      s.rooms.delete(roomId);
      this.sysLine(roomId, `${s.nick} خرج من الغرفة`, 'leave');
      this.bus.emit('room:leave', s, roomId);
      this.sendUsers(roomId);
    }
    if (rooms.length) this.broadcastRooms();
    this.bus.emit('session:gone', s);
  }

  // ---------- maintenance ----------
  tick() {
    for (const s of this.sessions.values()) {
      if (!s.conn.isAlive) {
        s.close(4002, 'idle');
        this.onDisconnect(s);
        continue;
      }
      s.conn.isAlive = false;
      s.conn.ping();
    }
    this.connLimiter.prune();
    this.store.pruneAuthSessions();
  }

  stats() {
    return {
      sessions: this.sessions.size,
      online: this.byUid.size,
      accounts: this.store.countAccounts(),
      rooms: this.store.listRooms().length,
      messages: this.store.prep('SELECT COUNT(*) c FROM messages').get().c,
      pms: this.store.prep('SELECT COUNT(*) c FROM pms').get().c,
      uptimeSec: Math.round((now() - this.startedAt) / 1000),
    };
  }
}

function publicIdentity(ident, { self = false } = {}) {
  const out = {
    uid: ident.id,
    nick: ident.nickname,
    gender: ident.gender,
    color: ident.color,
    avatar: ident.avatar || '',
    account: !ident.is_guest,
    username: ident.username || null,
    admin: !!ident.is_admin,
    rank: ident.rank || 0,
    rankName: require('./hub-util').rankName(ident.rank || 0),
    joined: ident.created_at,
    bio: ident.bio || '',
  };
  if (self) out.self = true;
  return out;
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || '';
}

// إشعار دائم: بيتحفظ في الداتابيز وبيتبعت للحظات لو صاحبه متصل.
Hub.prototype.notify = function notify(uid, { kind = 'info', text = '', room = null } = {}) {
  if (!uid || !text) return null;
  const id = this.store.addNotification({ identity_id: uid, kind, text, room_id: room });
  const unread = this.store.countUnreadNotifs(uid);
  const sessions = this.byUid.get(uid);
  if (sessions) for (const conn of sessions) conn.send('notif', { id, kind, text, room, ts: now(), unread });
  return id;
};

Object.assign(Hub.prototype, Rooms, Messages, Moderation, Admin, Auth);

module.exports = { Hub, Session, PALETTE, GENDERS, publicIdentity, clientIp, rank, cleanText };
