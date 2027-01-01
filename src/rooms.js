'use strict';
// Rooms: listing, membership, join/leave with passwords, history paging,
// room creation and room settings. Attached to Hub.prototype.
const { cleanText, cleanNickname, hashPassword, verifyPassword, now, slugify } = require('./util');
const { rank, addTo } = require('./hub-util');

module.exports = {
  roomsDispatch(s, msg) {
    switch (msg.type) {
      case 'join': this.handleJoin(s, msg); return true;
      case 'leave': this.handleLeave(s, msg); return true;
      case 'history': this.handleHistory(s, msg); return true;
      case 'rooms': s.send('rooms', { rooms: this.roomList() }); return true;
      case 'create_room': this.handleCreateRoom(s, msg); return true;
      case 'room_update': this.handleRoomUpdate(s, msg); return true;
      default: return false;
    }
  },

  // ---------- queries ----------
  roomList() {
    return this.store.listRooms().map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      topic: r.topic,
      locked: !!r.password_hash,
      slowmode: r.slowmode,
      online: this.memberCount(r.id),
      ownerId: r.owner_id,
    }));
  },

  setDemoMembers(list) {
    this.demoMembers = Array.isArray(list) ? list : [];
  },

  memberCount(roomId) {
    const set = this.roomMembers.get(roomId);
    return set ? set.size : 0;
  },

  roomUsers(roomId) {
    const set = this.roomMembers.get(roomId);
    if (!set) return [];
    const seen = new Map();
    for (const s of set) {
      if (!s.uid) continue;
      const entry = {
        uid: s.uid,
        nick: s.nick,
        gender: s.gender,
        color: s.color,
        avatar: s.avatar || '',
        role: this.roleOf(roomId, s),
        muted: this.isMuted(roomId, s),
        admin: !!s.isAdmin,
        account: !!s.account,
      };
      const prev = seen.get(s.uid);
      if (!prev || rank(entry.role) > rank(prev.role)) seen.set(s.uid, entry);
    }
    for (const d of (this.demoMembers || [])) {
      if (!seen.has(d.uid)) seen.set(d.uid, {
        uid: d.uid, nick: d.nick, gender: d.gender, color: d.color,
        avatar: d.avatar || '',
        role: d.role || 'member', muted: false, admin: false, account: false, demo: true,
      });
    }
    return [...seen.values()].sort((a, b) => rank(b.role) - rank(a.role) || a.nick.localeCompare(b.nick, 'ar'));
  },

  roleOf(roomId, s) {
    if (s.isAdmin) return 'admin';
    if (!s.ident) return 'member';
    const role = this.store.getRole(roomId, s.ident.id);
    if (role) return role;
    const room = this.store.getRoom(roomId);
    if (room && room.owner_id && room.owner_id === s.ident.id) return 'owner';
    return 'member';
  },

  canMod(roomId, s) {
    return rank(this.roleOf(roomId, s)) >= 1;
  },

  isMuted(roomId, s) {
    if (!s.ident) return false;
    return !!this.store.activeMute(roomId, s.ident.id);
  },

  // ---------- join / leave ----------
  handleJoin(s, msg) {
    if (!s.ready) return s.error('not_ready', 'ابدأ بالاسم الأول.');
    const room = this.store.getRoom(String(msg.room || ''));
    if (!room || room.archived) return s.error('no_room', 'الغرفة مش موجودة.');
    if (s.rooms.has(room.id)) return this.sendRoomState(s, room, 0);

    if (room.password_hash) {
      if (s.pwTries >= 5) return s.error('too_many_tries', 'محاولات كلمة سر كتير. جرّب بعد شوية.');
      if (!verifyPassword(String(msg.password || ''), room.password_hash)) {
        s.pwTries++;
        return s.error('bad_password', 'كلمة السر غلط.', { room: room.slug, needPassword: true });
      }
    }
    s.pwTries = 0;

    addTo(this.roomMembers, room.id, s);
    s.rooms.add(room.id);
    this.sendRoomState(s, room, 0);
    this.sysLine(room.id, `${s.nick} دخل الغرفة`, 'join');
    this.bus.emit('room:join', s, room);
    this.sendUsers(room.id);
    this.broadcastRooms();
    this.log('join', { sid: s.sid, room: room.slug, uid: s.uid });
  },

  sendRoomState(s, room, before) {
    const messages = this.store.messagePage(room.id, before || null, 40);
    const mute = s.uid ? this.store.activeMute(room.id, s.uid) : null;
    s.send('room_state', {
      room: {
        id: room.id, slug: room.slug, name: room.name, topic: room.topic,
        locked: !!room.password_hash, slowmode: room.slowmode, ownerId: room.owner_id,
      },
      messages,
      hasMore: messages.length === 40,
      users: this.roomUsers(room.id),
      me: {
        role: this.roleOf(room.id, s),
        muted: !!mute,
        muteUntil: mute ? mute.until_at : null,
      },
    });
  },

  handleLeave(s, msg) {
    const room = this.store.getRoom(String(msg.room || ''));
    if (!room || !s.rooms.has(room.id)) return;
    this.leaveRoom(s, room.id);
  },

  leaveRoom(s, roomId) {
    const set = this.roomMembers.get(roomId);
    s.rooms.delete(roomId);
    if (set) set.delete(s);
    if (set && set.size === 0) this.roomMembers.delete(roomId);
    const room = this.store.getRoom(roomId);
    if (room) {
      this.sysLine(roomId, `${s.nick} خرج من الغرفة`, 'leave');
      this.bus.emit('room:leave', s, room);
      this.sendUsers(roomId);
    }
    this.broadcastRooms();
  },

  handleHistory(s, msg) {
    const room = this.store.getRoom(String(msg.room || ''));
    if (!room || !s.rooms.has(room.id)) return s.error('not_in_room', 'أنت مش في الغرفة دي.');
    const before = Number(msg.before) || null;
    const messages = this.store.messagePage(room.id, before, 30);
    s.send('history', { room: room.id, before, messages, hasMore: messages.length === 30 });
  },

  // ---------- create / edit ----------
  handleCreateRoom(s, msg) {
    if (!s.ready) return s.error('not_ready', 'ابدأ بالاسم الأول.');
    if (this.settings.allow_room_create !== '1' && !s.isAdmin) {
      return s.error('rooms_locked', 'إنشاء الغرف مقفول حاليًا.');
    }
    const name = cleanText(msg.name, 40);
    if (Array.from(name).length < 2) return s.error('bad_name', 'اسم الغرفة لازم يكون حرفين على الأقل.');
    const topic = cleanText(msg.topic || '', 120);
    const password = typeof msg.password === 'string' && msg.password.length ? msg.password : '';
    if (password && password.length < 4) return s.error('weak_password', 'كلمة سر الغرفة 4 حروف على الأقل.');
    if (password.length > 64) return s.error('bad_password', 'كلمة السر طويلة أوي.');

    let slug = slugify(name);
    let n = 2;
    while (this.store.getRoom(slug)) slug = `${slugify(name)}-${n++}`;

    const room = this.store.createRoom({
      name, slug, topic,
      password_hash: password ? hashPassword(password) : null,
      owner_id: s.uid,
      slowmode: Math.max(0, Math.min(600, parseInt(msg.slowmode, 10) || parseInt(this.settings.slowmode_default, 10) || 0)),
    });
    this.audit(room.id, s, 'create_room', room.id, room.name, password ? 'غرفة مقفولة' : '');
    this.broadcastRooms();
    this.bus.emit('room:create', room, s);
    s.send('room_created', { room: { id: room.id, slug: room.slug, name: room.name, locked: !!room.password_hash } });
    this.log('room_create', { by: s.uid, room: room.slug });
    if (this.pushAdminState) this.pushAdminState();
  },

  handleRoomUpdate(s, msg) {
    const room = this.store.getRoom(String(msg.room || ''));
    if (!room || !s.rooms.has(room.id)) return s.error('not_in_room', 'أنت مش في الغرفة دي.');
    const role = this.roleOf(room.id, s);
    if (rank(role) < 2) return s.error('no_permission', 'إعدادات الغرفة لصاحب الغرفة أو الإدارة.');

    const fields = {};
    if (msg.name != null) {
      const name = cleanText(msg.name, 40);
      if (Array.from(name).length < 2) return s.error('bad_name', 'اسم الغرفة قصير.');
      fields.name = name;
    }
    if (msg.topic != null) fields.topic = cleanText(msg.topic, 120);
    if (msg.slowmode != null) fields.slowmode = Math.max(0, Math.min(600, parseInt(msg.slowmode, 10) || 0));
    if (msg.password !== undefined) {
      const pw = typeof msg.password === 'string' ? msg.password : '';
      if (pw && pw.length < 4) return s.error('weak_password', 'كلمة سر الغرفة 4 حروف على الأقل.');
      fields.password_hash = pw ? hashPassword(pw) : null;
    }
    this.store.updateRoom(room.id, fields);
    const fresh = this.store.getRoom(room.id);
    this.audit(room.id, s, 'room_update', room.id, room.name, Object.keys(fields).join(','));
    this.sysLine(room.id, `تم تحديث بيانات الغرفة (بواسطة ${s.nick})`, 'mod');
    this.broadcastRoom(room.id, 'room_updated', {
      room: { id: fresh.id, slug: fresh.slug, name: fresh.name, topic: fresh.topic, locked: !!fresh.password_hash, slowmode: fresh.slowmode },
    });
    this.broadcastRooms();
    this.bus.emit('room:update', fresh, s);
    if (this.pushAdminState) this.pushAdminState();
  },
};
