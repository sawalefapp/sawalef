'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const remote = require('./remote');
const { now } = require('./util');

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS identities (
  id            TEXT PRIMARY KEY,
  token         TEXT NOT NULL UNIQUE,
  username      TEXT UNIQUE COLLATE NOCASE,
  password_hash TEXT,
  nickname      TEXT NOT NULL,
  gender        TEXT NOT NULL DEFAULT 'x',
  color         TEXT NOT NULL DEFAULT '#6c8cff',
  is_guest      INTEGER NOT NULL DEFAULT 1,
  is_admin      INTEGER NOT NULL DEFAULT 0,
  rank          INTEGER NOT NULL DEFAULT 0,
  bio           TEXT NOT NULL DEFAULT '',
  avatar        TEXT NOT NULL DEFAULT '',
  created_at    INTEGER NOT NULL,
  last_seen     INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_identities_username ON identities (username COLLATE NOCASE) WHERE username IS NOT NULL;

CREATE TABLE IF NOT EXISTS auth_sessions (
  token       TEXT PRIMARY KEY,
  identity_id TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  ip          TEXT,
  user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_ident ON auth_sessions (identity_id);

CREATE TABLE IF NOT EXISTS rooms (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  topic         TEXT NOT NULL DEFAULT '',
  password_hash TEXT,
  owner_id      TEXT,
  created_at    INTEGER NOT NULL,
  slowmode      INTEGER NOT NULL DEFAULT 0,
  archived      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS room_roles (
  room_id     TEXT NOT NULL,
  identity_id TEXT NOT NULL,
  role        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (room_id, identity_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id     TEXT NOT NULL,
  identity_id TEXT NOT NULL,
  nickname    TEXT NOT NULL,
  body        TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'user',
  created_at  INTEGER NOT NULL,
  deleted_at  INTEGER,
  deleted_by  TEXT
);
CREATE INDEX IF NOT EXISTS idx_messages_room ON messages (room_id, id);

CREATE TABLE IF NOT EXISTS pms (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id    TEXT NOT NULL,
  to_id      TEXT NOT NULL,
  from_nick  TEXT NOT NULL,
  to_nick    TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at    INTEGER
);
CREATE INDEX IF NOT EXISTS idx_pms_pair ON pms (from_id, to_id, id);

CREATE TABLE IF NOT EXISTS notifications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  identity_id TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'info',
  text        TEXT NOT NULL,
  room_id     TEXT,
  created_at  INTEGER NOT NULL,
  read_at     INTEGER
);
CREATE INDEX IF NOT EXISTS idx_notifs_uid ON notifications (identity_id, id);

CREATE TABLE IF NOT EXISTS media (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL,
  kind       TEXT NOT NULL DEFAULT 'image',
  mime       TEXT NOT NULL,
  name       TEXT NOT NULL DEFAULT '',
  size       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS media_chunks (
  media_id TEXT NOT NULL,
  seq      INTEGER NOT NULL,
  data     TEXT NOT NULL,
  PRIMARY KEY (media_id, seq)
);

CREATE TABLE IF NOT EXISTS bans (
  id          TEXT PRIMARY KEY,
  identity_id TEXT,
  nickname    TEXT,
  ip          TEXT,
  reason      TEXT NOT NULL DEFAULT '',
  created_by  TEXT,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER,
  revoked_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_bans_active ON bans (revoked_at, expires_at);

CREATE TABLE IF NOT EXISTS mutes (
  id          TEXT PRIMARY KEY,
  room_id     TEXT NOT NULL,
  identity_id TEXT NOT NULL,
  until_at    INTEGER,
  created_by  TEXT,
  created_at  INTEGER NOT NULL,
  revoked_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_mutes_room ON mutes (room_id, identity_id);

CREATE TABLE IF NOT EXISTS audit (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          INTEGER NOT NULL,
  room_id     TEXT,
  actor_id    TEXT,
  actor_nick  TEXT NOT NULL,
  action      TEXT NOT NULL,
  target_id   TEXT,
  target_nick TEXT,
  detail      TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit (id);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

const DEFAULT_SETTINGS = {
  site_name: 'سوالف',
  site_tagline: 'دردشة عربية سريعة، بدون تسجيل',
  welcome_text: 'أهلاً بيك. اختار اسمك وادخل الغرفة.',
  max_message_length: '600',
  max_nickname_length: '20',
  slowmode_default: '0',
  allow_room_create: '1',
  allow_pm: '1',
  allow_register: '1',
  default_room: 'general',
};

function open(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  // additive migrations for databases created before a column existed
  const cols = new Set(db.prepare('PRAGMA table_info(identities)').all().map((c) => c.name));
  if (!cols.has('avatar')) db.exec("ALTER TABLE identities ADD COLUMN avatar TEXT NOT NULL DEFAULT ''");
  if (!cols.has('rank')) {
    db.exec('ALTER TABLE identities ADD COLUMN rank INTEGER NOT NULL DEFAULT 0');
    db.exec('UPDATE identities SET rank = 1 WHERE is_guest = 0');
  }
  const mcols = new Set(db.prepare('PRAGMA table_info(messages)').all().map((c) => c.name));
  if (!mcols.has('kind')) db.exec("ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'user'");
  // رد مرتبط برسالة: بنخزن صاحب الرسالة الأصلية ونصها وقت الرد، عشان الرد يفضل
  // معروف حتى لو الأصل اتحذف بعدين.
  if (!mcols.has('reply_to')) db.exec('ALTER TABLE messages ADD COLUMN reply_to INTEGER');
  if (!mcols.has('reply_nick')) db.exec("ALTER TABLE messages ADD COLUMN reply_nick TEXT NOT NULL DEFAULT ''");
  if (!mcols.has('reply_body')) db.exec("ALTER TABLE messages ADD COLUMN reply_body TEXT NOT NULL DEFAULT ''");
  if (!mcols.has('media_id')) db.exec('ALTER TABLE messages ADD COLUMN media_id TEXT');
  if (!mcols.has('media_kind')) db.exec("ALTER TABLE messages ADD COLUMN media_kind TEXT NOT NULL DEFAULT ''");
  if (!mcols.has('media_name')) db.exec("ALTER TABLE messages ADD COLUMN media_name TEXT NOT NULL DEFAULT ''");
  if (!mcols.has('media_size')) db.exec('ALTER TABLE messages ADD COLUMN media_size INTEGER NOT NULL DEFAULT 0');
  const stmt = db.prepare('INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) stmt.run(k, v);
  return db;
}

class Store {
  constructor(file, { log } = {}) {
    this.log = log || (() => {});
    this.db = open(file);
    this.q = new Map();
    this.journal = null;
    this._journalCfg = file;
  }

  // Called once before the server starts serving. With a remote journal
  // configured this either restores the journal into an empty local database
  // or throws, and the caller must not start listening on a throw.
  async init() {
    const journal = remote.fromEnv(this.log);
    if (!journal) {
      this.log('journal_disabled', { reason: 'no TURSO_URL/TURSO_TOKEN' });
      return { durable: false, replayed: 0 };
    }
    await journal.init();
    this.journal = journal;
    const local = this.db.prepare('SELECT COUNT(*) AS c FROM identities').get().c;
    let replayed = 0;
    if (!local) {
      replayed = await journal.replay(this.db, this.log);
      this.q.clear();
      this.log('journal_replayed', { statements: replayed });
    }
    return { durable: true, replayed };
  }

  prep(sql) {
    let s = this.q.get(sql);
    if (!s) {
      s = this.db.prepare(sql);
      if (this.journal && remote.isMutation(sql)) {
        const journal = this.journal;
        const run = s.run.bind(s);
        s.run = (...args) => {
          const out = run(...args);
          // Only statements that actually changed a row go in the journal: the
          // session-cleanup DELETE runs every 25s and would otherwise write a
          // no-op line forever.
          if (!out || out.changes !== 0) journal.append(sql, args).catch(() => {});
          return out;
        };
      }
      this.q.set(sql, s);
    }
    return s;
  }

  // ---- settings ----
  settings() {
    const out = { ...DEFAULT_SETTINGS };
    for (const row of this.prep('SELECT key, value FROM settings').all()) out[row.key] = row.value;
    return out;
  }
  setting(key, fallback = '') {
    const row = this.prep('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? row.value : fallback;
  }
  setSetting(key, value) {
    this.prep('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(String(key), String(value));
  }

  // ---- identities ----
  createIdentity({ nickname, gender, color }) {
    const { id, token } = require('./util');
    const ident = { id: id('u'), token: token(), nickname, gender, color };
    this.prep(`INSERT INTO identities(id, token, nickname, gender, color, is_guest, created_at, last_seen)
               VALUES(?,?,?,?,?,1,?,?)`)
      .run(ident.id, ident.token, ident.nickname, ident.gender, ident.color, now(), now());
    return this.getIdentity(ident.id);
  }

  createAccount({ username, password_hash, nickname, gender, color }) {
    const { id, token } = require('./util');
    const ident = { id: id('u'), token: token(), username, password_hash, nickname, gender, color };
    this.prep(`INSERT INTO identities(id, token, username, password_hash, nickname, gender, color, is_guest, rank, created_at, last_seen)
               VALUES(?,?,?,?,?,?,?,0,1,?,?)`)
      .run(ident.id, ident.token, ident.username, ident.password_hash, ident.nickname, ident.gender, ident.color, now(), now());
    return this.getIdentity(ident.id);
  }

  getIdentity(idOrToken) {
    return this.prep('SELECT * FROM identities WHERE id = ? OR token = ?').get(idOrToken, idOrToken);
  }
  getIdentityById(id) {
    return this.prep('SELECT * FROM identities WHERE id = ?').get(id);
  }
  getIdentityByToken(token) {
    return this.prep('SELECT * FROM identities WHERE token = ?').get(token);
  }
  getIdentityByUsername(username) {
    return this.prep('SELECT * FROM identities WHERE username = ? COLLATE NOCASE').get(String(username || ''));
  }
  touchIdentity(id, nickname) {
    if (nickname) this.prep('UPDATE identities SET last_seen = ?, nickname = ? WHERE id = ?').run(now(), nickname, id);
    else this.prep('UPDATE identities SET last_seen = ? WHERE id = ?').run(now(), id);
  }
  updateProfile(id, { nickname, color, gender, bio, avatar }) {
    const sets = [];
    const vals = [];
    if (nickname != null) { sets.push('nickname = ?'); vals.push(nickname); }
    if (color != null) { sets.push('color = ?'); vals.push(color); }
    if (gender != null) { sets.push('gender = ?'); vals.push(gender); }
    if (bio != null) { sets.push('bio = ?'); vals.push(bio); }
    if (avatar != null) { sets.push('avatar = ?'); vals.push(avatar); }
    if (!sets.length) return;
    this.prep(`UPDATE identities SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
  }
  setPassword(id, password_hash) {
    this.prep('UPDATE identities SET password_hash = ? WHERE id = ?').run(password_hash, id);
  }
  setAdmin(id, on = true) {
    this.prep('UPDATE identities SET is_admin = ? WHERE id = ?').run(on ? 1 : 0, id);
  }
  listIdentities(limit = 200) {
    return this.prep('SELECT * FROM identities ORDER BY last_seen DESC LIMIT ?').all(limit);
  }
  countAccounts() {
    return this.prep('SELECT COUNT(*) c FROM identities WHERE username IS NOT NULL').get().c;
  }

  // ---- rooms ----
  createRoom({ name, slug, topic, password_hash, owner_id, slowmode }) {
    const { id } = require('./util');
    const rid = id('r');
    this.prep(`INSERT INTO rooms(id, slug, name, topic, password_hash, owner_id, created_at, slowmode)
               VALUES(?,?,?,?,?,?,?,?)`)
      .run(rid, slug, name, topic || '', password_hash || null, owner_id || null, now(), slowmode || 0);
    if (owner_id) this.setRole(rid, owner_id, 'owner');
    return this.getRoom(rid);
  }
  getRoom(idOrSlug) {
    return this.prep('SELECT * FROM rooms WHERE id = ? OR slug = ?').get(idOrSlug, idOrSlug);
  }
  listRooms({ includeArchived = false } = {}) {
    const sql = includeArchived
      ? 'SELECT * FROM rooms ORDER BY archived ASC, created_at ASC'
      : 'SELECT * FROM rooms WHERE archived = 0 ORDER BY created_at ASC';
    return this.prep(sql).all();
  }
  updateRoom(id, fields) {
    const allowed = ['name', 'topic', 'password_hash', 'slowmode', 'archived'];
    const keys = Object.keys(fields).filter((k) => allowed.includes(k));
    if (!keys.length) return;
    const sets = keys.map((k) => `${k} = ?`).join(', ');
    this.prep(`UPDATE rooms SET ${sets} WHERE id = ?`).run(...keys.map((k) => fields[k]), id);
  }
  deleteRoom(id) {
    this.prep('DELETE FROM messages WHERE room_id = ?').run(id);
    this.prep('DELETE FROM room_roles WHERE room_id = ?').run(id);
    this.prep('DELETE FROM mutes WHERE room_id = ?').run(id);
    this.prep('DELETE FROM rooms WHERE id = ?').run(id);
  }
  setRole(roomId, identityId, role) {
    this.prep(`INSERT INTO room_roles(room_id, identity_id, role, created_at) VALUES(?,?,?,?)
               ON CONFLICT(room_id, identity_id) DO UPDATE SET role = excluded.role`)
      .run(roomId, identityId, role, now());
  }
  removeRole(roomId, identityId) {
    this.prep('DELETE FROM room_roles WHERE room_id = ? AND identity_id = ?').run(roomId, identityId);
  }
  getRole(roomId, identityId) {
    const row = this.prep('SELECT role FROM room_roles WHERE room_id = ? AND identity_id = ?').get(roomId, identityId);
    return row ? row.role : null;
  }
  listRoles(roomId) {
    return this.prep('SELECT identity_id, role FROM room_roles WHERE room_id = ?').all(roomId);
  }

  // ---- messages ----
  addMessage({ room_id, identity_id, nickname, body, kind = 'user', reply_to = null, reply_nick = '', reply_body = '',
               media_id = null, media_kind = '', media_name = '', media_size = 0 }) {
    const ts = now();
    const info = this.prep(`INSERT INTO messages(room_id, identity_id, nickname, body, kind, reply_to, reply_nick, reply_body,
               media_id, media_kind, media_name, media_size, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(room_id, identity_id, nickname, body, kind, reply_to, reply_nick, reply_body,
        media_id, media_kind, media_name, media_size, ts);
    return {
      id: Number(info.lastInsertRowid), room: room_id, uid: identity_id, nick: nickname, body, kind, ts,
      reply: reply_to ? { id: reply_to, nick: reply_nick, body: reply_body } : null,
      media: media_id ? { id: media_id, kind: media_kind, name: media_name, size: media_size } : null,
    };
  }

  // ---- media: الصور/الملفات بتتخزن في D1 على أجزاء صغيرة ----
  addMedia({ id, owner_id, kind, mime, name, size, chunks }) {
    const ts = now();
    this.prep('INSERT INTO media(id, owner_id, kind, mime, name, size, created_at) VALUES(?,?,?,?,?,?,?)')
      .run(id, owner_id, kind, mime, name, size, ts);
    const st = this.prep('INSERT INTO media_chunks(media_id, seq, data) VALUES(?,?,?)');
    chunks.forEach((c, i) => st.run(id, i, c));
    return { id, kind, name, size };
  }
  getMedia(id) {
    return this.prep('SELECT * FROM media WHERE id = ?').get(id);
  }
  getMediaChunks(id) {
    return this.prep('SELECT data FROM media_chunks WHERE media_id = ? ORDER BY seq ASC').all(id).map((r) => r.data);
  }
  messagePage(roomId, before, limit = 40) {
    const rows = before
      ? this.prep('SELECT * FROM messages WHERE room_id = ? AND id < ? ORDER BY id DESC LIMIT ?').all(roomId, before, limit)
      : this.prep('SELECT * FROM messages WHERE room_id = ? ORDER BY id DESC LIMIT ?').all(roomId, limit);
    return rows.reverse().map(rowToMsg);
  }
  getMessage(id) {
    return this.prep('SELECT * FROM messages WHERE id = ?').get(id);
  }
  deleteMessage(id, byId) {
    this.prep('UPDATE messages SET deleted_at = ?, deleted_by = ? WHERE id = ? AND deleted_at IS NULL').run(now(), byId, id);
  }

  // ---- private messages ----
  addPm({ from_id, to_id, from_nick, to_nick, body }) {
    const ts = now();
    const info = this.prep('INSERT INTO pms(from_id, to_id, from_nick, to_nick, body, created_at) VALUES(?,?,?,?,?,?)')
      .run(from_id, to_id, from_nick, to_nick, body, ts);
    return { id: Number(info.lastInsertRowid), from: from_id, to: to_id, fromNick: from_nick, toNick: to_nick, body, ts };
  }
  pmThread(a, b, limit = 50) {
    const rows = this.prep(`SELECT * FROM pms WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)
                            ORDER BY id DESC LIMIT ?`).all(a, b, b, a, limit);
    return rows.reverse().map(rowToPm);
  }
  markPmRead(toId, fromId) {
    this.prep('UPDATE pms SET read_at = ? WHERE to_id = ? AND from_id = ? AND read_at IS NULL').run(now(), toId, fromId);
  }

  // ---- bans ----
  addBan({ identity_id, nickname, ip, reason, created_by, expires_at }) {
    const { id } = require('./util');
    const bid = id('b');
    this.prep(`INSERT INTO bans(id, identity_id, nickname, ip, reason, created_by, created_at, expires_at)
               VALUES(?,?,?,?,?,?,?,?)`)
      .run(bid, identity_id || null, nickname || null, ip || null, reason || '', created_by || null, now(), expires_at || null);
    return bid;
  }
  activeBanFor({ identity_id, nickname, ip }) {
    const ts = now();
    return this.prep(`SELECT * FROM bans
                      WHERE revoked_at IS NULL
                        AND (expires_at IS NULL OR expires_at > ?)
                        AND ((identity_id IS NOT NULL AND identity_id = ?)
                          OR (nickname IS NOT NULL AND nickname = ? COLLATE NOCASE)
                          OR (ip IS NOT NULL AND ip = ?))
                      ORDER BY created_at DESC LIMIT 1`).get(ts, identity_id || '', nickname || '', ip || '');
  }
  listBans(limit = 200) {
    return this.prep(`SELECT * FROM bans WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT ?`).all(limit);
  }
  revokeBan(id) {
    this.prep('UPDATE bans SET revoked_at = ? WHERE id = ?').run(now(), id);
  }
  getBan(id) {
    return this.prep('SELECT * FROM bans WHERE id = ?').get(id);
  }

  // ---- mutes ----
  addMute({ room_id, identity_id, until_at, created_by }) {
    const { id } = require('./util');
    const mid = id('m');
    this.prep('INSERT INTO mutes(id, room_id, identity_id, until_at, created_by, created_at) VALUES(?,?,?,?,?,?)')
      .run(mid, room_id, identity_id, until_at || null, created_by || null, now());
    return mid;
  }
  activeMute(roomId, identityId) {
    return this.prep(`SELECT * FROM mutes WHERE room_id = ? AND identity_id = ? AND revoked_at IS NULL
                      AND (until_at IS NULL OR until_at > ?) ORDER BY created_at DESC LIMIT 1`)
      .get(roomId, identityId, now());
  }
  revokeMutes(roomId, identityId) {
    this.prep('UPDATE mutes SET revoked_at = ? WHERE room_id = ? AND identity_id = ? AND revoked_at IS NULL')
      .run(now(), roomId, identityId);
  }

  // ---- audit ----
  addAudit({ room_id, actor_id, actor_nick, action, target_id, target_nick, detail }) {
    this.prep(`INSERT INTO audit(ts, room_id, actor_id, actor_nick, action, target_id, target_nick, detail)
               VALUES(?,?,?,?,?,?,?,?)`)
      .run(now(), room_id || null, actor_id || null, actor_nick, action, target_id || null, target_nick || null, detail || '');
  }
  listAudit(limit = 100) {
    return this.prep('SELECT * FROM audit ORDER BY id DESC LIMIT ?').all(limit);
  }

  // ---- login sessions (accounts) ----
  createAuthSession({ identity_id, ip, user_agent, ttlMs = 30 * 24 * 3600 * 1000 }) {
    const { token } = require('./util');
    const t = token(32);
    this.prep('INSERT INTO auth_sessions(token, identity_id, created_at, expires_at, ip, user_agent) VALUES(?,?,?,?,?,?)')
      .run(t, identity_id, now(), now() + ttlMs, ip || '', String(user_agent || '').slice(0, 300));
    return t;
  }
  authSessionIdentity(t) {
    if (!t) return null;
    const row = this.prep('SELECT * FROM auth_sessions WHERE token = ?').get(String(t));
    if (!row || row.expires_at <= now()) return null;
    return this.getIdentityById(row.identity_id);
  }
  dropAuthSession(t) {
    if (!t) return;
    this.prep('DELETE FROM auth_sessions WHERE token = ?').run(String(t));
  }
  dropAuthSessionsFor(identityId) {
    this.prep('DELETE FROM auth_sessions WHERE identity_id = ?').run(identityId);
  }
  addNotification({ identity_id, kind = 'info', text, room_id = null }) {
    const info = this.prep('INSERT INTO notifications(identity_id, kind, text, room_id, created_at) VALUES(?,?,?,?,?)')
      .run(identity_id, kind, text, room_id, now());
    return Number(info.lastInsertRowid);
  }
  listNotifications(identityId, limit = 60) {
    return this.prep('SELECT * FROM notifications WHERE identity_id = ? ORDER BY id DESC LIMIT ?')
      .all(identityId, limit)
      .map((r) => ({ id: r.id, kind: r.kind, text: r.text, room: r.room_id, ts: r.created_at, read: !!r.read_at }));
  }
  countUnreadNotifs(identityId) {
    return this.prep('SELECT COUNT(*) AS c FROM notifications WHERE identity_id = ? AND read_at IS NULL').get(identityId).c;
  }
  markNotifsRead(identityId) {
    this.prep('UPDATE notifications SET read_at = ? WHERE identity_id = ? AND read_at IS NULL').run(now(), identityId);
  }
  pruneNotifications(keep = 200) {
    this.prep('DELETE FROM notifications WHERE id IN (SELECT id FROM notifications WHERE identity_id = ? ORDER BY id DESC LIMIT -1 OFFSET ?)')
      .run(keep, keep);
  }

  pruneAuthSessions() {
    this.prep('DELETE FROM auth_sessions WHERE expires_at < ?').run(now());
  }
}

function rowToMsg(r) {
  return {
    id: r.id,
    room: r.room_id,
    uid: r.identity_id,
    nick: r.nickname,
    body: r.deleted_at ? '' : r.body,
    ts: r.created_at,
    kind: r.kind || 'user',
    deleted: !!r.deleted_at,
    reply: r.reply_to ? { id: r.reply_to, nick: r.reply_nick || '', body: r.reply_body || '' } : null,
    media: r.media_id ? { id: r.media_id, kind: r.media_kind || 'file', name: r.media_name || '', size: r.media_size || 0 } : null,
  };
}

function rowToPm(r) {
  return {
    id: r.id,
    from: r.from_id,
    to: r.to_id,
    fromNick: r.from_nick,
    toNick: r.to_nick,
    body: r.body,
    ts: r.created_at,
  };
}

module.exports = { Store, rowToMsg, rowToPm, DEFAULT_SETTINGS };
