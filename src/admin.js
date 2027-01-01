'use strict';
// Admin surface: one snapshot, a small set of real actions. Only signed-in
// accounts with is_admin can use it. Attached to Hub.prototype.
const { cleanText, now, hashPassword } = require('./util');
const { fmtDuration } = require('./hub-util');

const EDITABLE_SETTINGS = new Set([
  'site_name', 'site_tagline', 'welcome_text', 'max_message_length',
  'max_nickname_length', 'slowmode_default', 'allow_room_create', 'allow_pm',
  'allow_register', 'default_room',
]);

module.exports = {
  adminDispatch(s, msg) {
    if (msg.type !== 'admin_state' && msg.type !== 'admin') return false;
    if (!s.ready || !s.isAdmin) {
      s.error('no_permission', 'لوحة الإدارة للحسابات الإدارية بس.');
      return true;
    }
    if (msg.type === 'admin_state') {
      s.send('admin_state', { state: this.adminSnapshot() });
      return true;
    }
    try {
      this.adminAction(s, msg);
    } catch (err) {
      this.log('admin_error', { err: String((err && err.stack) || err) });
      s.error('server_error', 'الإجراء ما اتنفذش.');
    }
    return true;
  },

  adminSnapshot() {
    const rooms = this.store.listRooms({ includeArchived: true }).map((r) => ({
      id: r.id, slug: r.slug, name: r.name, topic: r.topic, locked: !!r.password_hash,
      slowmode: r.slowmode, archived: !!r.archived, createdAt: r.created_at,
      online: this.memberCount(r.id), ownerId: r.owner_id,
    }));
    const online = [];
    for (const s of this.sessions.values()) {
      if (!s.ready) continue;
      online.push({
        uid: s.uid, nick: s.nick, account: !!s.account, admin: !!s.isAdmin,
        ip: s.ip, rooms: s.rooms.size, since: s.ident ? s.ident.created_at : null,
      });
    }
    const accounts = this.store.listIdentities(60).map((i) => ({
      uid: i.id, username: i.username, nick: i.nickname, guest: !!i.is_guest,
      admin: !!i.is_admin, rank: i.rank || 0, created: i.created_at, lastSeen: i.last_seen,
    }));
    const bans = this.store.listBans(100).map((b) => ({
      id: b.id, uid: b.identity_id, nick: b.nickname, ip: b.ip, reason: b.reason,
      created: b.created_at, expires: b.expires_at,
    }));
    const audit = this.store.listAudit(60).map((a) => ({
      id: a.id, ts: a.ts, room: a.room_id, actor: a.actor_nick, action: a.action,
      target: a.target_nick, detail: a.detail,
    }));
    const mutes = [];
    return { rooms, online, accounts, bans, audit, mutes, settings: this.store.settings(), stats: this.stats() };
  },

  pushAdminState() {
    if (!this._adminSnapshotAt || now() - this._adminSnapshotAt > 250) {
      this._adminSnapshotAt = now();
      this._adminSnapshot = this.adminSnapshot();
    }
    for (const s of this.sessions.values()) {
      if (s.ready && s.isAdmin) s.send('admin_state', { state: this._adminSnapshot });
    }
  },

  adminAction(s, msg) {
    const action = String(msg.action || '');
    const ok = (extra) => s.send('admin_ok', { action, ...(extra || {}) });

    if (action === 'settings') {
      const patch = msg.settings && typeof msg.settings === 'object' ? msg.settings : {};
      for (const [k, v] of Object.entries(patch)) {
        if (!EDITABLE_SETTINGS.has(k)) continue;
        this.store.setSetting(k, String(v).slice(0, 500));
      }
      this.refreshSettings();
      this.audit(null, s, 'settings_update', null, null, Object.keys(patch).join(','));
      const settings = this.publicSettings();
      for (const sess of this.sessions.values()) if (sess.ready) sess.send('settings', { settings });
      this.pushAdminState();
      return ok();
    }

    if (action === 'ban') {
      const uid = msg.uid ? String(msg.uid) : null;
      const nick = msg.nick ? String(msg.nick).slice(0, 40) : null;
      if (!uid && !nick) return s.error('bad_target', 'حدد المستخدم.');
      const ident = uid ? this.store.getIdentityById(uid) : this.store.getIdentityByUsername(nick) || null;
      const minutes = msg.minutes == null || msg.minutes === 0 ? null : Math.max(1, Math.min(60 * 24 * 365, Number(msg.minutes) || 0));
      const expires = minutes ? now() + minutes * 60000 : null;
      const banId = this.store.addBan({
        identity_id: ident ? ident.id : uid,
        nickname: ident ? ident.nickname : nick,
        reason: cleanText(msg.reason || 'قرار إداري', 200),
        created_by: s.uid,
        expires_at: expires,
      });
      this.audit(null, s, 'ban', uid, nick, minutes ? `${minutes} دقيقة` : 'دائم');
      this.bus.emit('ban', { id: banId, uid, nick, expires }, s, null);
      if (uid) {
        const sessions = this.byUid.get(uid);
        if (sessions) {
          for (const t of [...sessions]) {
            t.send('banned', { reason: cleanText(msg.reason || 'قرار إداري', 200), until: expires, duration: fmtDuration(expires ? expires - now() : null) });
            this.onDisconnect(t);
            t.close(1008, 'banned');
          }
        }
      }
      this.broadcastRooms();
      this.pushAdminState();
      return ok({ banId });
    }

    if (action === 'unban') {
      const id = String(msg.banId || msg.id || '');
      const ban = this.store.getBan(id);
      if (!ban) return s.error('no_ban', 'الحظر مش موجود.');
      this.store.revokeBan(id);
      this.audit(null, s, 'unban', ban.identity_id, ban.nickname, id);
      this.pushAdminState();
      return ok({ banId: id });
    }

    if (action === 'kick') {
      const uid = String(msg.uid || '');
      const sessions = this.byUid.get(uid);
      if (!sessions || !sessions.size) return s.error('not_online', 'المستخدم مش متصل.');
      const rooms = msg.roomId ? [String(msg.roomId)] : null;
      for (const t of [...sessions]) {
        const targets = rooms || [...t.rooms];
        for (const roomId of targets) this.leaveRoom(t, roomId);
        t.send('you_kicked', { room: rooms ? rooms[0] : null, by: s.nick, text: 'تم فصلك بواسطة الإدارة.' });
      }
      this.audit(null, s, 'kick', uid, sessions.values().next().value.nick, '');
      this.pushAdminState();
      return ok();
    }

    if (action === 'mute' || action === 'unmute') {
      const uid = String(msg.uid || '');
      const roomId = String(msg.roomId || '');
      const room = this.store.getRoom(roomId);
      if (!room) return s.error('no_room', 'الغرفة مش موجودة.');
      const ident = this.store.getIdentityById(uid);
      if (!ident) return s.error('no_target', 'المستخدم مش موجود.');
      if (action === 'unmute') {
        this.store.revokeMutes(room.id, uid);
      } else {
        const minutes = msg.minutes == null || msg.minutes === 0 ? null : Math.max(1, Number(msg.minutes) || 0);
        this.store.revokeMutes(room.id, uid);
        this.store.addMute({ room_id: room.id, identity_id: uid, until_at: minutes ? now() + minutes * 60000 : null, created_by: s.uid });
      }
      this.audit(room.id, s, action, uid, ident.nickname, room.name);
      this.sysLine(room.id, `إجراء إداري: ${action === 'mute' ? 'كتم' : 'فك كتم'} ${ident.nickname}`, 'mod');
      this.sendUsers(room.id);
      this.pushAdminState();
      return ok();
    }

    if (action === 'delete_room') {
      const room = this.store.getRoom(String(msg.roomId || ''));
      if (!room) return s.error('no_room', 'الغرفة مش موجودة.');
      for (const sess of [...(this.roomMembers.get(room.id) || [])]) {
        sess.send('room_deleted', { room: room.id, name: room.name });
        this.leaveRoom(sess, room.id);
      }
      this.store.deleteRoom(room.id);
      this.audit(null, s, 'delete_room', room.id, room.name, '');
      this.broadcastRooms();
      this.bus.emit('room:delete', room.id, s);
      this.pushAdminState();
      return ok();
    }

    if (action === 'room_update') {
      const room = this.store.getRoom(String(msg.roomId || ''));
      if (!room) return s.error('no_room', 'الغرفة مش موجودة.');
      const fields = {};
      if (msg.name != null) fields.name = cleanText(msg.name, 40) || room.name;
      if (msg.topic != null) fields.topic = cleanText(msg.topic, 120);
      if (msg.slowmode != null) fields.slowmode = Math.max(0, Math.min(600, parseInt(msg.slowmode, 10) || 0));
      if (msg.archived != null) fields.archived = msg.archived ? 1 : 0;
      if (msg.password !== undefined) {
        const pw = typeof msg.password === 'string' ? msg.password : '';
        if (pw && pw.length < 4) return s.error('weak_password', 'كلمة السر قصيرة.');
        fields.password_hash = pw ? hashPassword(pw) : null;
      }
      this.store.updateRoom(room.id, fields);
      const fresh = this.store.getRoom(room.id);
      this.audit(room.id, s, 'room_update', room.id, room.name, Object.keys(fields).join(','));
      this.broadcastRoom(room.id, 'room_updated', {
        room: { id: fresh.id, slug: fresh.slug, name: fresh.name, topic: fresh.topic, locked: !!fresh.password_hash, slowmode: fresh.slowmode },
      });
      this.broadcastRooms();
      this.pushAdminState();
      return ok();
    }

    if (action === 'set_rank') {
      const uid = String(msg.uid || '');
      const ident = this.store.getIdentityById(uid);
      if (!ident) return s.error('no_target', 'الحساب مش موجود.');
      const rank = Math.max(0, Math.min(999, parseInt(msg.rank, 10) || 0));
      this.store.setRank(uid, rank);
      this.audit(null, s, 'set_rank', uid, ident.nickname, String(rank));
      for (const sess of this.sessions.values()) if (sess.uid === uid) this.refreshSessionFlags(sess);
      this.pushAdminState();
      return ok({ rank });
    }

    if (action === 'set_admin') {
      const uid = String(msg.uid || '');
      const ident = this.store.getIdentityById(uid);
      if (!ident) return s.error('no_target', 'الحساب مش موجود.');
      this.store.setAdmin(uid, !!msg.on);
      this.audit(null, s, 'set_admin', uid, ident.nickname, msg.on ? 'منح' : 'سحب');
      for (const sess of this.sessions.values()) if (sess.uid === uid) this.refreshSessionFlags(sess);
      this.pushAdminState();
      return ok();
    }

    if (action === 'delete_message') {
      const id = Number(msg.id);
      const m = id ? this.store.getMessage(id) : null;
      if (!m) return s.error('no_message', 'الرسالة مش موجودة.');
      this.store.deleteMessage(id, s.uid);
      this.broadcastRoom(m.room_id, 'msg_deleted', { room: m.room_id, id, by: s.nick });
      this.audit(m.room_id, s, 'delete_message', m.identity_id, m.nickname, `رسالة #${id}`);
      this.pushAdminState();
      return ok();
    }

    return s.error('bad_action', 'إجراء غير معروف.');
  },
};
