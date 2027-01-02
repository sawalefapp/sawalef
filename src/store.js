'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { ROOMS } = require('./config');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  name_lower    TEXT NOT NULL,
  password_hash TEXT,
  gender        INTEGER NOT NULL DEFAULT 1,
  rank          INTEGER NOT NULL DEFAULT 0,
  rank_key      TEXT NOT NULL DEFAULT 'user',
  avatar        TEXT NOT NULL DEFAULT '',
  is_guest      INTEGER NOT NULL DEFAULT 1,
  gold          INTEGER NOT NULL DEFAULT 0,
  ruby          INTEGER NOT NULL DEFAULT 0,
  tier          TEXT,
  verified      INTEGER NOT NULL DEFAULT 0,
  hidden        INTEGER NOT NULL DEFAULT 0,
  title         TEXT NOT NULL DEFAULT '',
  title_color   TEXT NOT NULL DEFAULT '',
  pm_mode       TEXT NOT NULL DEFAULT 'all',
  created_at    INTEGER NOT NULL,
  last_seen     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_name ON users (name_lower);

CREATE TABLE IF NOT EXISTS wall_posts (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, text TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'post', ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wall_comments (
  id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL, user_id INTEGER NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wall_likes (post_id INTEGER NOT NULL, user_id INTEGER NOT NULL, type INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (post_id, user_id));
CREATE TABLE IF NOT EXISTS statuses (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, text TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '', ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS status_views (status_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (status_id, user_id));
CREATE INDEX IF NOT EXISTS idx_wall_comments ON wall_comments (post_id);
CREATE INDEX IF NOT EXISTS idx_status_views ON status_views (status_id);

CREATE TABLE IF NOT EXISTS purchases (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL,
  code      TEXT NOT NULL,
  kind      TEXT NOT NULL,
  name      TEXT NOT NULL DEFAULT '',
  price     INTEGER NOT NULL DEFAULT 0,
  ts        INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_purchases_user ON purchases (user_id);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL,
  device     TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_device ON sessions (device);

CREATE TABLE IF NOT EXISTS rooms (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  topic       TEXT NOT NULL DEFAULT '',
  icon        TEXT NOT NULL DEFAULT '',
  kind        TEXT NOT NULL DEFAULT 'default',
  mics        INTEGER NOT NULL DEFAULT 0,
  mic_on      INTEGER NOT NULL DEFAULT 0,
  mic_seats   INTEGER NOT NULL DEFAULT 0,
  mic_rank    INTEGER NOT NULL DEFAULT 0,
  mic_style   TEXT NOT NULL DEFAULT 'strip',
  songs       INTEGER NOT NULL DEFAULT 0,
  cast        TEXT NOT NULL DEFAULT 'both',
  cast_start  INTEGER NOT NULL DEFAULT 0,
  cast_watch  INTEGER NOT NULL DEFAULT 0,
  max_users   INTEGER NOT NULL DEFAULT 0,
  pinned      INTEGER NOT NULL DEFAULT 0,
  access      INTEGER NOT NULL DEFAULT 0,
  locked      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS messages (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id  INTEGER NOT NULL,
  user_id  INTEGER NOT NULL,
  kind     TEXT NOT NULL DEFAULT 'message',
  text     TEXT NOT NULL DEFAULT '',
  media    TEXT NOT NULL DEFAULT '',
  reply_id INTEGER,
  ts       INTEGER NOT NULL,
  deleted  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_messages_room ON messages (room_id, id);

CREATE TABLE IF NOT EXISTS notifications (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind    TEXT NOT NULL DEFAULT 'system',
  text    TEXT NOT NULL DEFAULT '',
  ts      INTEGER NOT NULL,
  seen    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_notifs_user ON notifications (user_id, id);

CREATE TABLE IF NOT EXISTS pm_messages (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id  INTEGER NOT NULL,
  to_id    INTEGER NOT NULL,
  text     TEXT NOT NULL DEFAULT '',
  media    TEXT NOT NULL DEFAULT '',
  ts       INTEGER NOT NULL,
  read_at  INTEGER NOT NULL DEFAULT 0,
  del_from INTEGER NOT NULL DEFAULT 0,
  del_to   INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS friends (
  user_id INTEGER NOT NULL,
  peer_id INTEGER NOT NULL,
  state   TEXT NOT NULL DEFAULT 'pending',
  by_id   INTEGER NOT NULL,
  ts      INTEGER NOT NULL,
  PRIMARY KEY (user_id, peer_id)
);
CREATE TABLE IF NOT EXISTS ignores (
  user_id INTEGER NOT NULL,
  peer_id INTEGER NOT NULL,
  ts      INTEGER NOT NULL,
  PRIMARY KEY (user_id, peer_id)
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_pm_pair ON pm_messages (from_id, to_id, id);
CREATE INDEX IF NOT EXISTS idx_pm_to ON pm_messages (to_id, id);
`;

const now = () => Date.now();
let _dirty = true;
const touchDirty = () => { _dirty = true; };
const db = new DatabaseSync(path.join(DATA_DIR, 'sawalef.db'));
db.exec(SCHEMA);
// ترحيلات بعد إنشاء الجداول (عشان تشتغل على قاعدة جديدة كمان)
for (const sql of [
  "ALTER TABLE users ADD COLUMN pm_mode TEXT NOT NULL DEFAULT 'all'",
  "ALTER TABLE users ADD COLUMN banned_until INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN ban_reason TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN warnings INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE rooms ADD COLUMN sort INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE wall_likes ADD COLUMN type INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE users ADD COLUMN about TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN age INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN country TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN language TEXT NOT NULL DEFAULT 'ar'",
  "ALTER TABLE users ADD COLUMN relation TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN cover TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN tier_until INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN frame TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN bg TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN music TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN wears TEXT NOT NULL DEFAULT '{}'",
  "ALTER TABLE users ADD COLUMN chat_ver TEXT NOT NULL DEFAULT ''",
]) { try { db.exec(sql); } catch { /* العمود موجود */ } }

// بذور الغرف مرة واحدة
const roomCount = db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n;
if (!roomCount) {
  const ins = db.prepare(`INSERT INTO rooms (id,name,description,topic,icon,kind,mics,mic_on,mic_seats,mic_rank,mic_style,songs,cast,cast_start,cast_watch,max_users,pinned,access,locked)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const r of ROOMS) {
    ins.run(r.id, r.name, r.description, r.topic, r.icon, r.kind, r.mics ? 1 : 0, r.micOn ? 1 : 0, r.micSeats,
      r.micRank, r.micStyle, r.songs ? 1 : 0, r.cast, r.castStart, r.castWatch, r.maxUsers, r.pinned ? 1 : 0, 0, 0);
  }
}

const hash = (pw) => crypto.createHash('sha256').update(String(pw) + '|sawalef').digest('hex');
const token = () => crypto.randomBytes(24).toString('base64url');

const RANK_KEYS = { 0: 'guest', 1: 'user', 30: 'mod', 70: 'admin', 90: 'superadmin', 100: 'owner' };

function rankKeyFor(rank, isGuest) {
  if (isGuest) return 'guest';
  if (rank >= 100) return 'owner';
  if (rank >= 90) return 'superadmin';
  if (rank >= 70) return 'admin';
  if (rank >= 30) return 'mod';
  return 'user';
}

function publicUser(row) {
  if (!row) return null;
  const isGuest = !!row.is_guest;
  return {
    id: row.id,
    name: row.name,
    gender: row.gender,
    rank: row.rank,
    rankKey: row.rank_key,
    avatar: row.avatar,
    isGuest,
    gold: row.gold,
    ruby: row.ruby,
    tier: row.tier || null,
    tierUntil: Number(row.tier_until || 0),
    verified: !!row.verified,
    hidden: !!row.hidden,
    warnings: Number(row.warnings || 0),
    banned: Number(row.banned_until || 0) > Date.now(),
    bannedUntil: Number(row.banned_until || 0),
    banReason: row.ban_reason || '',
    title: row.title || '',
    titleColor: row.title_color || '',
    pmMode: row.pm_mode || 'all',
    joinedAt: row.created_at,
    frame: row.frame || null,
    bg: row.bg || null,
    music: row.music || null,
    wears: (() => { try { return JSON.parse(row.wears || '{}') || {}; } catch { return {}; } })(),
    seen: Number(row.last_seen || 0),
    chatVer: row.chat_ver || '',
    level: Number(row.level || 1),
    xp: Number(row.xp || 0),
    bubble: null,
    pbg: null,
    fx: null,
    badge: null,
    entrance: null,
    confetti: null,
    can: {
      admin: row.rank >= 70,
      useWallet: !isGuest,
      sendGold: row.rank >= 30,
      clear: row.rank >= 100,
      ban: row.rank >= 70,
      mute: row.rank >= 30,
    },
  };
}

const store = {
  now,

  createUser({ name, password, gender = 1, isGuest = true, rank }) {
    const startGold = isGuest ? 0 : Number(process.env.START_GOLD || 500);
    touchDirty();
    const ts = now();
    const r = rank === undefined ? (isGuest ? 0 : 1) : rank;
    const info = db.prepare(`INSERT INTO users (name,name_lower,password_hash,gender,rank,rank_key,is_guest,avatar,gold,created_at,last_seen)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
      .run(name, name.toLowerCase(), password ? hash(password) : null, gender, r,
        rankKeyFor(r, isGuest), isGuest ? 1 : 0, '/codely-avatar.svg', startGold, ts, ts);
    return db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid));
  },

  userByName(name) {
    return db.prepare('SELECT * FROM users WHERE name_lower = ?').get(String(name || '').toLowerCase());
  },
  userById(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  },
  setPassword(userId, pw) {
    touchDirty();
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash(pw), Number(userId));
    return true;
  },
  checkPassword(row, pw) {
    return !!row && !!row.password_hash && row.password_hash === hash(pw);
  },
  touch(id) {
    touchDirty();
    db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now(), id);
  },

  createSession(userId, device) {
    touchDirty();
    const t = token();
    const ts = now();
    db.prepare('INSERT INTO sessions (token,user_id,device,created_at,expires_at) VALUES (?,?,?,?,?)')
      .run(t, userId, device || null, ts, ts + 30 * 24 * 3600 * 1000);
    return t;
  },
  sessionUser(t) {
    if (!t) return null;
    const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(t);
    if (!s || s.expires_at < now()) return null;
    return this.userById(s.user_id);
  },
  sessionByDevice(dt) {
    if (!dt) return null;
    const s = db.prepare('SELECT * FROM sessions WHERE device = ? ORDER BY created_at DESC LIMIT 1').get(dt);
    if (!s || s.expires_at < now()) return null;
    return this.userById(s.user_id);
  },
  bindDevice(t, dt) {
    if (!t || !dt) return;
    db.prepare('UPDATE sessions SET device = ? WHERE token = ?').run(dt, t);
  },
  deleteSession(t) {
    touchDirty();
    db.prepare('DELETE FROM sessions WHERE token = ?').run(t);
  },

  rooms() {
    return db.prepare('SELECT * FROM rooms ORDER BY sort ASC, id ASC').all().map((r) => ({
      id: r.id, name: r.name, description: r.description, topic: r.topic, icon: r.icon,
      maxUsers: r.max_users, online: 0, locked: !!r.locked, access: r.access, pinned: !!r.pinned,
      kind: r.kind, mics: !!r.mics, micOn: !!r.mic_on, micSeats: r.mic_seats, micRank: r.mic_rank,
      micStyle: r.mic_style, micClosed: [], songs: !!r.songs, cast: r.cast,
      castStart: r.cast_start, castWatch: r.cast_watch,
    }));
  },
  roomById(id) {
    return db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);
  },

  addMessage({ roomId, userId, text = '', kind = 'message', replyId = null, media = '' }) {
    touchDirty();
    const ts = now();
    const info = db.prepare('INSERT INTO messages (room_id,user_id,kind,text,media,reply_id,ts) VALUES (?,?,?,?,?,?,?)')
      .run(roomId, userId, kind, text, media, replyId, ts);
    return this.message(Number(info.lastInsertRowid));
  },
  message(id) {
    const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
    if (!m) return null;
    const u = this.userById(m.user_id);
    let reply = null;
    if (m.reply_id) {
      const r = db.prepare('SELECT * FROM messages WHERE id = ?').get(m.reply_id);
      const ru = r ? this.userById(r.user_id) : null;
      if (r) reply = { id: r.id, name: ru ? ru.name : '', text: r.text };
    }
    return {
      id: m.id, roomId: m.room_id, kind: m.kind, text: m.text,
      ts: m.ts, date: Math.floor(m.ts / 1000),
      media: m.media || '', reply, user: publicUser(u),
    };
  },
  history(roomId, before, limit = 40) {
    const rows = before
      ? db.prepare('SELECT id FROM messages WHERE room_id = ? AND id < ? ORDER BY id DESC LIMIT ?').all(roomId, before, limit)
      : db.prepare('SELECT id FROM messages WHERE room_id = ? ORDER BY id DESC LIMIT ?').all(roomId, limit);
    return rows.reverse().map((r) => this.message(r.id)).filter(Boolean);
  },
  clearRoom(roomId) {
    touchDirty();
    // حذف حقيقي: الصفوف تتشال من الداتا، وميديا الرسايل تتمسح من القرص
    const rows = db.prepare('SELECT media FROM messages WHERE room_id = ?').all(roomId);
    const media = rows.map((r) => r.media).filter((m) => m && m.startsWith('/media/uploads/'));
    const info = db.prepare('DELETE FROM messages WHERE room_id = ?').run(roomId);
    for (const m of media) {
      try {
        const f = require('node:path').join(__dirname, '..', 'public', m.replace(/^\//, ''));
        if (require('node:fs').existsSync(f)) require('node:fs').unlinkSync(f);
      } catch { /* الملف مش موجود */ }
    }
    return { removed: Number(info.changes || 0), media: media.length };
  },
  removeMessage(id, byUser) {
    touchDirty();
    const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
    if (!m) return { ok: false, error: 'not_found' };
    const mine = m.user_id === byUser.id;
    if (!mine && byUser.rank < 100) return { ok: false, error: 'no_permission' };
    db.prepare('UPDATE messages SET deleted = 1, text = ? WHERE id = ?').run('', id);
    return { ok: true, message: m };
  },

  // ---------- الرسائل الخاصة ----------
  pmMessage(id) {
    const m = db.prepare('SELECT * FROM pm_messages WHERE id = ?').get(id);
    if (!m) return null;
    const from = this.userById(m.from_id);
    const to = this.userById(m.to_id);
    return {
      id: m.id,
      from: m.from_id,
      to: m.to_id,
      text: m.text,
      media: m.media || '',
      ts: m.ts,
      date: Math.floor(m.ts / 1000),
      read: !!m.read_at,
      user: publicUser(from),
      peer: publicUser(to),
    };
  },
  pmAdd({ fromId, toId, text = '', media = '' }) {
    touchDirty();
    const ts = now();
    const info = db.prepare('INSERT INTO pm_messages (from_id,to_id,text,media,ts) VALUES (?,?,?,?,?)')
      .run(fromId, toId, text, media, ts);
    return this.pmMessage(Number(info.lastInsertRowid));
  },
  pmThread(userId, peerId, before = 0, limit = 60) {
    const rows = before
      ? db.prepare(`SELECT id FROM pm_messages WHERE ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?))
          AND id < ? AND ((from_id=? AND del_from=0) OR (to_id=? AND del_to=0)) ORDER BY id DESC LIMIT ?`)
          .all(userId, peerId, peerId, userId, before, userId, userId, limit)
      : db.prepare(`SELECT id FROM pm_messages WHERE ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?))
          AND ((from_id=? AND del_from=0) OR (to_id=? AND del_to=0)) ORDER BY id DESC LIMIT ?`)
          .all(userId, peerId, peerId, userId, userId, userId, limit);
    return rows.reverse().map((r) => this.pmMessage(r.id)).filter(Boolean);
  },
  pmConvs(userId) {
    const rows = db.prepare(`SELECT * FROM pm_messages WHERE (from_id=? AND del_from=0) OR (to_id=? AND del_to=0) ORDER BY id DESC`).all(userId, userId);
    const seen = new Map();
    for (const m of rows) {
      const other = m.from_id === userId ? m.to_id : m.from_id;
      if (!seen.has(other)) seen.set(other, { lastId: m.id });
      const rec = seen.get(other);
      if (m.to_id === userId && !m.read_at) rec.unread = (rec.unread || 0) + 1;
    }
    const out = [];
    for (const [other, rec] of seen) {
      const peer = this.userById(other);
      if (!peer) continue;
      out.push({ peer: publicUser(peer), last: this.pmMessage(rec.lastId), unread: rec.unread || 0 });
    }
    return out;
  },
  pmUnread(userId) {
    return db.prepare('SELECT COUNT(*) AS n FROM pm_messages WHERE to_id = ? AND read_at = 0 AND del_to = 0').get(userId).n;
  },
  pmMarkRead(userId, peerId) {
    touchDirty();
    db.prepare('UPDATE pm_messages SET read_at = ? WHERE to_id = ? AND from_id = ? AND read_at = 0').run(now(), userId, peerId);
    return { ok: true };
  },
  pmMarkAllRead(userId) {
    touchDirty();
    db.prepare('UPDATE pm_messages SET read_at = ? WHERE to_id = ? AND read_at = 0').run(now(), userId);
    return { ok: true };
  },
  pmClear(userId, peerId) {
    touchDirty();
    db.prepare('UPDATE pm_messages SET del_from = 1 WHERE from_id = ? AND to_id = ?').run(userId, peerId);
    db.prepare('UPDATE pm_messages SET del_to = 1 WHERE to_id = ? AND from_id = ?').run(userId, peerId);
    return { ok: true };
  },
  pmClearAll(userId) {
    touchDirty();
    db.prepare('UPDATE pm_messages SET del_from = 1 WHERE from_id = ?').run(userId);
    db.prepare('UPDATE pm_messages SET del_to = 1 WHERE to_id = ?').run(userId);
    return { ok: true };
  },
  // ---------- الأصدقاء والتجاهل ----------
  friendState(a, b) {
    const r = db.prepare('SELECT * FROM friends WHERE user_id = ? AND peer_id = ?').get(a, b);
    if (!r) return 'none';
    return r.state;
  },
  friendRequest(fromId, toId) {
    touchDirty();
    const ts = now();
    db.prepare('INSERT INTO friends (user_id,peer_id,state,by_id,ts) VALUES (?,?,?,?,?) ON CONFLICT(user_id,peer_id) DO UPDATE SET state = excluded.state, ts = excluded.ts')
      .run(fromId, toId, 'pending', fromId, ts);
    db.prepare('INSERT INTO friends (user_id,peer_id,state,by_id,ts) VALUES (?,?,?,?,?) ON CONFLICT(user_id,peer_id) DO UPDATE SET state = excluded.state, ts = excluded.ts')
      .run(toId, fromId, 'incoming', fromId, ts);
    return 'pending';
  },
  friendAccept(meId, peerId) {
    touchDirty();
    db.prepare("UPDATE friends SET state='accepted' WHERE (user_id=? AND peer_id=?) OR (user_id=? AND peer_id=?)").run(meId, peerId, peerId, meId);
    return 'accepted';
  },
  friendRemove(meId, peerId) {
    touchDirty();
    db.prepare('DELETE FROM friends WHERE (user_id=? AND peer_id=?) OR (user_id=? AND peer_id=?)').run(meId, peerId, peerId, meId);
    return 'none';
  },
  friendsOf(userId, state = 'accepted') {
    const rows = db.prepare('SELECT peer_id FROM friends WHERE user_id = ? AND state = ?').all(userId, state);
    return rows.map((r) => publicUser(this.userById(r.peer_id))).filter(Boolean);
  },
  ignoreList(userId) {
    return db.prepare('SELECT peer_id FROM ignores WHERE user_id = ? ORDER BY ts DESC').all(userId).map((r) => r.peer_id);
  },
  ignoreToggle(userId, peerId) {
    touchDirty();
    const has = db.prepare('SELECT 1 AS x FROM ignores WHERE user_id = ? AND peer_id = ?').get(userId, peerId);
    if (has) db.prepare('DELETE FROM ignores WHERE user_id = ? AND peer_id = ?').run(userId, peerId);
    else db.prepare('INSERT INTO ignores (user_id,peer_id,ts) VALUES (?,?,?)').run(userId, peerId, now());
    return this.ignoreList(userId);
  },

  setUserSlot(userId, slot, code) {
    touchDirty();
    const col = { frame: 'frame', bg: 'bg', music: 'music' }[slot];
    if (col) { db.prepare(`UPDATE users SET ${col} = ? WHERE id = ?`).run(String(code || ''), userId); return; }
    const row = db.prepare('SELECT wears FROM users WHERE id = ?').get(userId);
    let wears = {};
    try { wears = JSON.parse(row && row.wears || '{}'); } catch { wears = {}; }
    if (code) wears[slot] = code; else delete wears[slot];
    db.prepare('UPDATE users SET wears = ? WHERE id = ?').run(JSON.stringify(wears), userId);
  },
  setTitle(userId, text, color) {
    touchDirty();
    db.prepare('UPDATE users SET title = ?, title_color = ? WHERE id = ?').run(String(text || ''), String(color || ''), userId);
  },
  setFrame(userId, code) {
    touchDirty();
    db.prepare('UPDATE users SET frame = ? WHERE id = ?').run(String(code || ''), userId);
  },
  getSetting(key, fallback = '') {
    const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return r ? r.value : fallback;
  },
  setSetting(key, value) {
    touchDirty();
    db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(String(key), String(value ?? ''));
    return this.getSetting(key);
  },
  settings() {
    const out = {};
    for (const r of db.prepare('SELECT key,value FROM settings').all()) out[r.key] = r.value;
    return out;
  },
  setGold(userId, gold) {
    touchDirty();
    const g = Math.max(0, Math.min(100000000, Math.trunc(Number(gold) || 0)));
    db.prepare('UPDATE users SET gold = ? WHERE id = ?').run(g, userId);
    return g;
  },
  addPurchase(userId, item) {
    touchDirty();
    db.prepare('INSERT INTO purchases (user_id,code,kind,name,price,ts) VALUES (?,?,?,?,?,?)')
      .run(userId, item.code, item.kind, item.name || '', Number(item.price || 0), Date.now());
  },
  listPurchases(userId) {
    if (!userId) return [];
    return db.prepare('SELECT code,kind,name,price,ts FROM purchases WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(userId);
  },
  addGold(userId, delta) {
    const u = this.userById(userId);
    if (!u) return null;
    return this.setGold(userId, u.gold + Math.trunc(Number(delta) || 0));
  },

  setBan(userId, { on, hours = 0, reason = '' } = {}) {
    touchDirty();
    const h = Math.max(0, Math.min(24 * 365, Math.trunc(Number(hours) || 0)));
    const until = on ? (h ? now() + h * 3600 * 1000 : 4102444800000) : 0;
    db.prepare('UPDATE users SET banned_until = ?, ban_reason = ? WHERE id = ?')
      .run(on ? until : 0, on ? String(reason || '').slice(0, 200) : '', userId);
    return { banned: !!on, until: on ? until : 0 };
  },
  isBanned(row) {
    if (!row) return false;
    return Number(row.banned_until || 0) > now();
  },
  setVerified(userId, on) {
    touchDirty();
    db.prepare('UPDATE users SET verified = ? WHERE id = ?').run(on ? 1 : 0, userId);
    return !!on;
  },
  setTier(userId, tier, days = 0) {
    touchDirty();
    const t = tier ? String(tier).slice(0, 30) : null;
    const d = Math.max(0, Math.trunc(Number(days) || 0));
    const until = t && d ? Date.now() + d * 86400000 : 0;
    db.prepare('UPDATE users SET tier = ?, tier_until = ? WHERE id = ?').run(t, until, userId);
    return t;
  },
  setChatVer(userId, ver) {
    touchDirty();
    const v = ver === 'adv' ? 'adv' : ver === 'basic' ? 'basic' : '';
    db.prepare('UPDATE users SET chat_ver = ? WHERE id = ?').run(v, userId);
    return v;
  },
  setRank(userId, rank) {
    touchDirty();
    const r = Math.max(0, Math.min(100, Math.trunc(Number(rank) || 0)));
    db.prepare('UPDATE users SET rank = ?, rank_key = ? WHERE id = ?').run(r, rankKeyFor(r, false), userId);
    return r;
  },
  setRankKey(userId) {
    const row = this.userById(userId);
    if (row) db.prepare('UPDATE users SET rank_key = ? WHERE id = ?').run(rankKeyFor(row.rank, !!row.is_guest), userId);
  },
  warn(userId, reason = '') {
    touchDirty();
    db.prepare('UPDATE users SET warnings = warnings + 1 WHERE id = ?').run(userId);
    const row = this.userById(userId);
    const text = String(reason || '').slice(0, 200);
    this.notify(userId, 'warning', text ? `تحذير إداري: ${text}` : 'وصلك تحذير إداري');
    return { warnings: row ? row.warnings : 0 };
  },
  deleteUser(userId) {
    touchDirty();
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    return true;
  },
  addRoom(r = {}) {
    touchDirty();
    const max = db.prepare('SELECT COALESCE(MAX(id),0) AS m FROM rooms').get().m;
    const id = Math.trunc(Number(r.id) || max + 1);
    db.prepare(`INSERT INTO rooms (id,name,description,topic,icon,kind,mics,mic_on,mic_seats,mic_rank,mic_style,songs,cast,cast_start,cast_watch,max_users,pinned,access,locked)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, String(r.name || 'غرفة').slice(0, 60), String(r.description || ''), String(r.topic || ''), String(r.icon || ''),
        String(r.kind || 'default'), r.mics ? 1 : 0, r.micOn ? 1 : 0, Math.trunc(Number(r.micSeats) || 0),
        Math.trunc(Number(r.micRank) || 0), String(r.micStyle || 'strip'), r.songs ? 1 : 0, String(r.cast || 'both'),
        r.castStart ? 1 : 0, r.castWatch ? 1 : 0, Math.trunc(Number(r.maxUsers) || 0), r.pinned ? 1 : 0,
        Math.trunc(Number(r.access) || 0), r.locked ? 1 : 0);
    return id;
  },
  updateRoom(id, patch = {}) {
    touchDirty();
    const row = this.roomById(id);
    if (!row) return false;
    const map = {
      name: 'name', description: 'description', topic: 'topic', icon: 'icon', kind: 'kind',
      micStyle: 'mic_style', cast: 'cast',
    };
    for (const [k, col] of Object.entries(map)) {
      if (patch[k] !== undefined) db.prepare(`UPDATE rooms SET ${col} = ? WHERE id = ?`).run(String(patch[k]).slice(0, 200), id);
    }
    const nums = { micSeats: 'mic_seats', micRank: 'mic_rank', maxUsers: 'max_users', access: 'access' };
    for (const [k, col] of Object.entries(nums)) {
      if (patch[k] !== undefined) db.prepare(`UPDATE rooms SET ${col} = ? WHERE id = ?`).run(Math.trunc(Number(patch[k]) || 0), id);
    }
    const bools = { mics: 'mics', micOn: 'mic_on', songs: 'songs', castStart: 'cast_start', castWatch: 'cast_watch', pinned: 'pinned', locked: 'locked' };
    for (const [k, col] of Object.entries(bools)) {
      if (patch[k] !== undefined) db.prepare(`UPDATE rooms SET ${col} = ? WHERE id = ?`).run(patch[k] ? 1 : 0, id);
    }
    return true;
  },
  deleteRoom(id) {
    touchDirty();
    db.prepare('DELETE FROM rooms WHERE id = ?').run(id);
    return true;
  },
  moveRoom(id, dir) {
    touchDirty();
    const rows = db.prepare('SELECT id FROM rooms ORDER BY sort ASC, id ASC').all().map((r) => r.id);
    const at = rows.indexOf(Number(id));
    if (at < 0) return false;
    const swap = dir === 'up' ? at - 1 : at + 1;
    if (swap < 0 || swap >= rows.length) return false;
    const a = rows[at];
    const b = rows[swap];
    db.prepare('UPDATE rooms SET sort = ? WHERE id = ?').run(swap, a);
    db.prepare('UPDATE rooms SET sort = ? WHERE id = ?').run(at, b);
    return true;
  },

  setPmMode(userId, mode) {    touchDirty();
    const ok = ['all', 'friends', 'nobody'].includes(mode) ? mode : 'all';
    db.prepare('UPDATE users SET pm_mode = ? WHERE id = ?').run(ok, userId);
    return ok;
  },

  notify(userId, kind, text) {    touchDirty();
    const info = db.prepare('INSERT INTO notifications (user_id,kind,text,ts) VALUES (?,?,?,?)')
      .run(userId, kind, text, now());
    const ts = now();
    return { id: Number(info.lastInsertRowid), type: kind, kind, text, date: Math.floor(ts / 1000), read: false, ts, seen: false, user: null, icon: '' };
  },
  notifications(userId) {
    // نفس أسماء الحقول اللي الواجهة بتقراها: type / date / read / text / user / icon
    return db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(userId)
      .map((n) => ({
        id: n.id,
        type: n.kind || 'system',
        kind: n.kind || 'system',
        text: n.text,
        date: Math.floor(Number(n.ts || 0) / 1000),
        read: !!n.seen,
        user: null,
        icon: '',
      }));
  },

  notifMarkSeen(userId) {
    touchDirty();
    db.prepare('UPDATE notifications SET seen = 1 WHERE user_id = ? AND seen = 0').run(userId);
  },
  notifUnread(userId) {
    return db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND seen = 0').get(userId).n;
  },

  // ---------- الحائط ----------
  wallList({ source = 'post', friendIds = null, before = 0, limit = 30 } = {}) {
    let sql = 'SELECT * FROM wall_posts';
    const args = [];
    const where = [];
    if (source === 'news') where.push("source = 'news'");
    if (friendIds) { where.push('(user_id IN (' + friendIds.map(() => '?').join(',') + '))'); args.push(...friendIds); }
    if (before) { where.push('id < ?'); args.push(Number(before)); }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY id DESC LIMIT ?';
    args.push(Math.max(1, Math.min(100, Number(limit) || 30)));
    const rows = db.prepare(sql).all(...args);
    return rows.map((r) => this.wallPost(r));
  },
  wallPost(row) {
    const comments = db.prepare('SELECT * FROM wall_comments WHERE post_id = ? ORDER BY id').all(row.id);
    const likes = db.prepare('SELECT user_id, type FROM wall_likes WHERE post_id = ?').all(row.id).map((x) => ({ user_id: x.user_id, type: Number(x.type) || 1 }));
    return { id: row.id, user_id: row.user_id, text: row.text, source: row.source, ts: row.ts, comments, likes };
  },
  wallAdd(userId, text, source = 'post') {
    touchDirty();
    const id = Date.now();
    db.prepare('INSERT INTO wall_posts (id,user_id,text,source,ts) VALUES (?,?,?,?,?)').run(id, userId, String(text).slice(0, 2000), source === 'news' ? 'news' : 'post', Date.now());
    return this.wallPost(db.prepare('SELECT * FROM wall_posts WHERE id = ?').get(id));
  },
  wallGet(id) { const r = db.prepare('SELECT * FROM wall_posts WHERE id = ?').get(Number(id)); return r ? this.wallPost(r) : null; },
  wallDelete(id) { touchDirty(); db.prepare('DELETE FROM wall_posts WHERE id = ?').run(Number(id)); db.prepare('DELETE FROM wall_comments WHERE post_id = ?').run(Number(id)); db.prepare('DELETE FROM wall_likes WHERE post_id = ?').run(Number(id)); },
  wallComment(postId, userId, text) {
    touchDirty();
    const id = Date.now();
    db.prepare('INSERT INTO wall_comments (id,post_id,user_id,text,ts) VALUES (?,?,?,?,?)').run(id, Number(postId), userId, String(text).slice(0, 500), Date.now());
    return db.prepare('SELECT * FROM wall_comments WHERE id = ?').get(id);
  },
  wallUncomment(postId, commentId) {
    touchDirty();
    const c = db.prepare('SELECT * FROM wall_comments WHERE id = ? AND post_id = ?').get(Number(commentId), Number(postId));
    if (!c) return null;
    db.prepare('DELETE FROM wall_comments WHERE id = ?').run(Number(commentId));
    return c;
  },
  wallLike(postId, userId, type, on) {
    touchDirty();
    const row = db.prepare('SELECT type FROM wall_likes WHERE post_id = ? AND user_id = ?').get(Number(postId), userId);
    const has = !!row;
    const t = Number(type) || 1;
    const same = has && Number(row.type) === t;
    const like = on === undefined ? !same : !!on;
    if (like) db.prepare('INSERT OR REPLACE INTO wall_likes (post_id,user_id,type) VALUES (?,?,?)').run(Number(postId), userId, t);
    else if (has) db.prepare('DELETE FROM wall_likes WHERE post_id = ? AND user_id = ?').run(Number(postId), userId);
    const rows = db.prepare('SELECT user_id, type FROM wall_likes WHERE post_id = ?').all(Number(postId));
    const reactions = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let my = 0;
    for (const r of rows) { const k = Number(r.type) || 1; reactions[k] = (reactions[k] || 0) + 1; if (r.user_id === userId) my = k; }
    return { on: like, type: t, reactions, my, likes: rows.length };
  },

  // ---------- الحالات ----------
  statusAll() {
    const rows = db.prepare('SELECT * FROM statuses WHERE ts > ? ORDER BY id DESC LIMIT 300').all(Date.now() - 24 * 3600 * 1000);
    return rows.map((r) => this.statusView(r));
  },
  statusView(row) {
    const viewers = db.prepare('SELECT user_id FROM status_views WHERE status_id = ?').all(row.id).map((x) => x.user_id);
    return { id: row.id, user_id: row.user_id, text: row.text, image: row.image, color: row.color, ts: row.ts, viewers };
  },
  statusGet(id) { const r = db.prepare('SELECT * FROM statuses WHERE id = ?').get(Number(id)); return r ? this.statusView(r) : null; },
  statusAdd(userId, { text = '', image = '', color = '' } = {}) {
    touchDirty();
    const id = Date.now();
    db.prepare('INSERT INTO statuses (id,user_id,text,image,color,ts) VALUES (?,?,?,?,?,?)').run(id, userId, String(text).slice(0, 300), String(image || ''), String(color || ''), Date.now());
    return this.statusGet(id);
  },
  statusDelete(id) { touchDirty(); db.prepare('DELETE FROM statuses WHERE id = ?').run(Number(id)); db.prepare('DELETE FROM status_views WHERE status_id = ?').run(Number(id)); },
  statusSeen(statusId, userId) { touchDirty(); db.prepare('INSERT OR IGNORE INTO status_views (status_id,user_id) VALUES (?,?)').run(Number(statusId), userId); },

  raw() { return db; },

  counts() {
    return {
      users: db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_guest = 0').get().n,
      guests: db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_guest = 1').get().n,
      messages: db.prepare('SELECT COUNT(*) AS n FROM messages').get().n,
      rooms: db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n,
    };
  },
};

// ---------- لقطة الحالة (للحفظ على D1) ----------
const SNAP_MSG_LIMIT = 3000;

function snapshot() {
  const users = db.prepare('SELECT * FROM users ORDER BY id').all();
  const rooms = db.prepare('SELECT * FROM rooms ORDER BY id').all();
  const messages = db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT ?').all(SNAP_MSG_LIMIT).reverse();
  const notifications = db.prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 2000').all().reverse();
  const pm = db.prepare('SELECT * FROM pm_messages ORDER BY id DESC LIMIT ?').all(SNAP_MSG_LIMIT).reverse();
  const sessions = db.prepare('SELECT * FROM sessions WHERE expires_at > ?').all(Date.now());
  const settings = db.prepare('SELECT key,value FROM settings').all();
  const friends = db.prepare('SELECT * FROM friends').all();
  const ignores = db.prepare('SELECT * FROM ignores').all();
  const purchases = db.prepare('SELECT * FROM purchases ORDER BY id DESC LIMIT 5000').all().reverse();
  const wallPosts = db.prepare('SELECT * FROM wall_posts ORDER BY id DESC LIMIT 1000').all().reverse();
  const wallComments = db.prepare('SELECT * FROM wall_comments ORDER BY id DESC LIMIT 3000').all().reverse();
  const wallLikes = db.prepare('SELECT * FROM wall_likes').all();
  const statuses = db.prepare('SELECT * FROM statuses ORDER BY id DESC LIMIT 1000').all().reverse();
  const statusViews = db.prepare('SELECT * FROM status_views').all();
  return { v: 1, at: Date.now(), users, rooms, messages, notifications, pm, sessions, settings, friends, ignores, purchases, wallPosts, wallComments, wallLikes, statuses, statusViews };
}

function isEmpty() {
  return db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0
    && db.prepare('SELECT COUNT(*) AS n FROM messages').get().n === 0;
}

function restore(snap) {
  if (!snap || !Array.isArray(snap.users)) return false;
  const insUser = db.prepare(`INSERT OR REPLACE INTO users (id,name,name_lower,password_hash,gender,rank,rank_key,avatar,is_guest,gold,ruby,tier,verified,hidden,title,title_color,pm_mode,created_at,last_seen,banned_until,ban_reason,warnings,about,age,country,language,relation,cover,frame,bg,music,wears)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insRoom = db.prepare(`INSERT OR REPLACE INTO rooms (id,name,description,topic,icon,kind,mics,mic_on,mic_seats,mic_rank,mic_style,songs,cast,cast_start,cast_watch,max_users,pinned,access,locked,sort)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insMsg = db.prepare(`INSERT OR REPLACE INTO messages (id,room_id,user_id,kind,text,media,reply_id,ts,deleted) VALUES (?,?,?,?,?,?,?,?,?)`);
  const insFriend = db.prepare('INSERT OR REPLACE INTO friends (user_id,peer_id,state,by_id,ts) VALUES (?,?,?,?,?)');
  const insIgnore = db.prepare('INSERT OR REPLACE INTO ignores (user_id,peer_id,ts) VALUES (?,?,?)');
  const insSetting = db.prepare('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)');
  const insPurchase = db.prepare('INSERT OR REPLACE INTO purchases (id,user_id,code,kind,name,price,ts) VALUES (?,?,?,?,?,?,?)');
  const insPm = db.prepare(`INSERT OR REPLACE INTO pm_messages (id,from_id,to_id,text,media,ts,read_at,del_from,del_to) VALUES (?,?,?,?,?,?,?,?,?)`);
  const insNotif = db.prepare(`INSERT OR REPLACE INTO notifications (id,user_id,kind,text,ts,seen) VALUES (?,?,?,?,?,?)`);
  const insSess = db.prepare(`INSERT OR REPLACE INTO sessions (token,user_id,device,created_at,expires_at) VALUES (?,?,?,?,?)`);
  const insWall = db.prepare('INSERT OR REPLACE INTO wall_posts (id,user_id,text,source,ts) VALUES (?,?,?,?,?)');
  const insWallC = db.prepare('INSERT OR REPLACE INTO wall_comments (id,post_id,user_id,text,ts) VALUES (?,?,?,?,?)');
  const insWallL = db.prepare('INSERT OR REPLACE INTO wall_likes (post_id,user_id,type) VALUES (?,?,?)');
  const insStatus = db.prepare('INSERT OR REPLACE INTO statuses (id,user_id,text,image,color,ts) VALUES (?,?,?,?,?,?)');
  const insStatusV = db.prepare('INSERT OR REPLACE INTO status_views (status_id,user_id) VALUES (?,?)');
  db.exec('BEGIN');
  try {
    for (const u of snap.users || []) insUser.run(u.id, u.name, u.name_lower, u.password_hash, u.gender, u.rank, u.rank_key, u.avatar, u.is_guest, u.gold, u.ruby, u.tier, u.verified, u.hidden, u.title, u.title_color, u.pm_mode || 'all', u.created_at, u.last_seen, Number(u.banned_until || 0), u.ban_reason || '', Number(u.warnings || 0), u.about || '', Number(u.age || 0), u.country || '', u.language || 'ar', u.relation || '', u.cover || '', u.frame || '', u.bg || '', u.music || '', u.wears || '{}');
    for (const r of snap.rooms || []) insRoom.run(r.id, r.name, r.description, r.topic, r.icon, r.kind, r.mics, r.mic_on, r.mic_seats, r.mic_rank, r.mic_style, r.songs, r.cast, r.cast_start, r.cast_watch, r.max_users, r.pinned, r.access, r.locked, Number(r.sort || 0));
    for (const m of snap.messages || []) insMsg.run(m.id, m.room_id, m.user_id, m.kind, m.text, m.media, m.reply_id, m.ts, m.deleted);
    for (const f of snap.friends || []) insFriend.run(f.user_id, f.peer_id, f.state, f.by_id, f.ts);
    for (const g of snap.ignores || []) insIgnore.run(g.user_id, g.peer_id, g.ts);
    for (const t of snap.settings || []) insSetting.run(t.key, t.value);
    for (const b of snap.purchases || []) insPurchase.run(b.id, b.user_id, b.code, b.kind, b.name || '', Number(b.price || 0), b.ts);
    for (const m of snap.pm || []) insPm.run(m.id, m.from_id, m.to_id, m.text, m.media, m.ts, m.read_at, m.del_from, m.del_to);
    for (const n of snap.notifications || []) insNotif.run(n.id, n.user_id, n.kind, n.text, n.ts, n.seen);
    for (const t of snap.sessions || []) insSess.run(t.token, t.user_id, t.device, t.created_at, t.expires_at);
    for (const w of snap.wallPosts || []) insWall.run(w.id, w.user_id, w.text, w.source || 'post', w.ts);
    for (const w of snap.wallComments || []) insWallC.run(w.id, w.post_id, w.user_id, w.text, w.ts);
    for (const w of snap.wallLikes || []) insWallL.run(w.post_id, w.user_id, Number(w.type) || 1);
    for (const st of snap.statuses || []) insStatus.run(st.id, st.user_id, st.text || '', st.image || '', st.color || '', st.ts);
    for (const sv of snap.statusViews || []) insStatusV.run(sv.status_id, sv.user_id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return true;
}

const raw = () => db;

const takeDirty = () => { const d = _dirty; _dirty = false; return d; };

// شكل الملف الشخصي اللي الواجهة بتقراه (نفس شكل profile:get و/api/profile)
function profilePayload(row, viewerId, online = false) {
  if (!row) return null;
  const u = publicUser(row);
  return {
    user: {
      ...u,
      country: row.country || null,
      color: row.title_color || null,
      mood: row.title || '',
      pbg: null,
    },
    cover: row.cover || null,
    online: !!online,
    liked: false,
    canLike: row.id !== viewerId,
    likes: 0,
    music: null,
    about: row.about || '',
    hidden: { seen: false, age: false, gender: false, gifts: false, location: false },
    age: Number(row.age || 0) || null,
    relation: row.relation || null,
    language: row.language || 'ar',
    joined: row.created_at ? Math.floor(row.created_at / 1000) : null,
    lastSeen: row.last_seen ? Math.floor(row.last_seen / 1000) : null,
    rooms: [],
    gifts: [],
    paused: false,
    can: {
      cover: true,
      avatar: true,
      name: true,
      about: true,
      age: true,
      gender: true,
      country: true,
      language: true,
      relation: true,
      music: false,
      pbg: false,
    },
  };
}

module.exports = { store, publicUser, rankKeyFor, hash, snapshot, restore, isEmpty, takeDirty, raw, profilePayload };
