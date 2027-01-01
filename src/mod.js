'use strict';
// Moderation: delete, mute, kick, ban (temporary + permanent), roles, audit.
const { now } = require('./util');
const { fmtDuration, rank } = require('./hub-util');

const MOD_ACTIONS = new Set(['del', 'mute', 'unmute', 'kick', 'ban', 'unban', 'appoint', 'unappoint']);

module.exports = {
  modDispatch(s, msg) {
    if (msg.type !== 'mod') return false;
    const action = String(msg.action || '');
    if (!MOD_ACTIONS.has(action)) {
      s.error('bad_action', 'إجراء غير معروف.');
      return true;
    }
    if (!s.ready) {
      s.error('not_ready', 'ابدأ بالاسم الأول.');
      return true;
    }
    try {
      this.applyMod(s, action, msg);
    } catch (err) {
      this.log('mod_error', { action, err: String(err && err.stack || err) });
      s.error('server_error', 'الإجراء ما اتنفذش.');
    }
    return true;
  },

  applyMod(s, action, msg) {
    const room = this.store.getRoom(String(msg.room || ''));
    const needRoom = action !== 'ban' && action !== 'unban';
    if (needRoom) {
      if (!room || !s.rooms.has(room.id)) return s.error('not_in_room', 'أنت مش في الغرفة دي.');
    }
    const isMod = room ? this.canMod(room.id, s) : s.isAdmin;
    const myRank = room ? rank(this.roleOf(room.id, s)) : (s.isAdmin ? 3 : 0);

    if (action === 'del') return this.modDelete(s, room, msg, isMod);

    if (action === 'ban' || action === 'unban') {
      if (myRank < 1) return s.error('no_permission', 'الإجراء ده للمشرفين بس.');
    } else if (!isMod) {
      return s.error('no_permission', 'الإجراء ده للمشرفين بس.');
    }

    const target = this.resolveTarget(room, msg, s);
    if (action === 'unban') return this.modUnban(s, msg);
    if (!target) return s.error('no_target', 'المستخدم مش موجود في الغرفة.');

    const targetRank = rank(this.roleOf(room.id, target));
    if (targetRank >= myRank) return s.error('no_permission', 'مش ممكن تنفذ إجراء على حد بصلاحيتك أو أعلى.');

    switch (action) {
      case 'mute': return this.modMute(s, room, target, msg);
      case 'unmute': return this.modUnmute(s, room, target);
      case 'kick': return this.modKick(s, room, target, msg);
      case 'ban': return this.modBan(s, target, msg);
      case 'appoint': return this.modAppoint(s, room, target, msg, myRank);
      case 'unappoint': return this.modAppoint(s, room, target, msg, myRank, true);
      default: return s.error('bad_action', 'إجراء غير معروف.');
    }
  },

  resolveTarget(room, msg, s) {
    const uid = msg.uid ? String(msg.uid) : '';
    const nick = msg.nick ? String(msg.nick).trim().toLowerCase() : '';
    const set = room ? this.roomMembers.get(room.id) : null;
    if (set) {
      for (const o of set) {
        if (uid && o.uid === uid) return o;
        if (!uid && nick && o.nick.toLowerCase() === nick) return o;
      }
    }
    if (uid) {
      const sessions = this.byUid.get(uid);
      if (sessions && sessions.size) return [...sessions][0];
    }
    return null;
  },

  modDelete(s, room, msg, isMod) {
    const id = Number(msg.id);
    if (!id) return s.error('bad_id', 'رقم الرسالة غلط.');
    const m = this.store.getMessage(id);
    if (!m || m.room_id !== room.id) return s.error('no_message', 'الرسالة مش موجودة.');
    if (m.identity_id !== s.uid) {
      const mine = s.ident || {};
      const target = this.store.getIdentityById(m.identity_id) || {};
      const byRank = (mine.rank || 0) >= 100 || (mine.rank || 0) > (target.rank || 0);
      if (!isMod && !byRank) return s.error('no_permission', 'مش ممكن تحذف رسالة حد تاني.');
      if (isMod && !byRank && (mine.rank || 0) < 70) return s.error('no_permission', 'مش ممكن تحذف رسالة حد تاني.');
    }
    if (m.deleted_at) return;
    this.store.deleteMessage(id, s.uid);
    this.broadcastRoom(room.id, 'msg_deleted', { room: room.id, id, by: s.nick });
    this.audit(room.id, s, 'delete_message', m.identity_id, m.nickname, `رسالة #${id}`);
    this.sysLine(room.id, `تم حذف رسالة من ${m.nickname} (بواسطة ${s.nick})`, 'mod');
    if (this.pushAdminState) this.pushAdminState();
  },

  modMute(s, room, target, msg) {
    const minutes = msg.minutes == null || msg.minutes === 0 ? null : Math.min(60 * 24 * 365, Math.max(1, Number(msg.minutes) || 0));
    const until = minutes ? now() + minutes * 60000 : null;
    this.store.revokeMutes(room.id, target.uid);
    this.store.addMute({ room_id: room.id, identity_id: target.uid, until_at: until, created_by: s.uid });
    this.audit(room.id, s, 'mute', target.uid, target.nick, until ? `${minutes} دقيقة` : 'دائم');
    this.broadcastRoom(room.id, 'user_muted', {
      room: room.id, uid: target.uid, until, by: s.nick,
      text: `تم كتم ${target.nick} ${until ? 'لمدة ' + fmtDuration(minutes * 60000) : 'دائمًا'} (بواسطة ${s.nick})`,
    });
    this.sysLine(room.id, `تم كتم ${target.nick} ${until ? 'لمدة ' + fmtDuration(minutes * 60000) : 'دائمًا'} (بواسطة ${s.nick})`, 'mod');
    target.send('you_muted', { room: room.id, until, by: s.nick, text: 'تم كتمك في الغرفة دي.' });
    this.sendUsers(room.id);
    if (this.pushAdminState) this.pushAdminState();
  },

  modUnmute(s, room, target) {
    this.store.revokeMutes(room.id, target.uid);
    this.audit(room.id, s, 'unmute', target.uid, target.nick, '');
    this.sysLine(room.id, `تم فك الكتم عن ${target.nick} (بواسطة ${s.nick})`, 'mod');
    target.send('you_unmuted', { room: room.id });
    this.sendUsers(room.id);
    if (this.pushAdminState) this.pushAdminState();
  },

  modKick(s, room, target, msg) {
    const reason = String(msg.reason || '').slice(0, 200);
    this.audit(room.id, s, 'kick', target.uid, target.nick, reason);
    target.send('you_kicked', { room: room.id, by: s.nick, reason, text: `تم طردك من ${room.name} بواسطة ${s.nick}` });
    this.leaveRoom(target, room.id);
    this.sysLine(room.id, `تم طرد ${target.nick} من الغرفة (بواسطة ${s.nick})`, 'mod');
    this.sendUsers(room.id);
    if (this.pushAdminState) this.pushAdminState();
  },

  modBan(s, target, msg) {
    const minutes = msg.minutes == null || msg.minutes === 0 ? null : Math.min(60 * 24 * 365, Math.max(1, Number(msg.minutes) || 0));
    const until = minutes ? now() + minutes * 60000 : null;
    const reason = String(msg.reason || 'مخالفة القواعد').slice(0, 200);
    // Bans follow the identity and the nickname, not the IP: behind a proxy or
    // on a shared network an IP ban would hit everyone.
    const banId = this.store.addBan({
      identity_id: target.uid,
      nickname: target.nick,
      ip: null,
      reason,
      created_by: s.uid,
      expires_at: until,
    });
    const rooms = [...target.rooms];
    this.audit(rooms[0] || null, s, 'ban', target.uid, target.nick, `${until ? minutes + ' دقيقة' : 'دائم'} - ${reason}`);
    for (const roomId of rooms) {
      this.sysLine(roomId, `تم حظر ${target.nick} ${until ? 'لمدة ' + fmtDuration(minutes * 60000) : 'دائمًا'} (بواسطة ${s.nick})`, 'mod');
    }
    const sessions = this.byUid.get(target.uid);
    if (sessions) {
      for (const t of [...sessions]) {
        t.send('banned', { reason, until, duration: fmtDuration(until ? minutes * 60000 : null), by: s.nick });
        this.onDisconnect(t);
        t.close(1008, 'banned');
      }
    }
    for (const roomId of rooms) {
      this.sendUsers(roomId);
    }
    this.broadcastRooms();
    this.log('ban', { by: s.uid, target: target.uid, until });
    if (this.pushAdminState) this.pushAdminState();
    s.send('mod_ok', { action: 'ban', uid: target.uid, nick: target.nick, banId });
  },

  modUnban(s, msg) {
    const id = String(msg.banId || msg.id || '');
    const ban = this.store.getBan(id);
    if (!ban) return s.error('no_ban', 'الحظر مش موجود.');
    this.store.revokeBan(id);
    this.audit(ban.room_id || null, s, 'unban', ban.identity_id, ban.nickname, id);
    s.send('mod_ok', { action: 'unban', banId: id, nick: ban.nickname });
    if (this.pushAdminState) this.pushAdminState();
  },

  modAppoint(s, room, target, msg, myRank, remove = false) {
    if (myRank < 2) return s.error('no_permission', 'ده صلاحية صاحب الغرفة أو الإدارة.');
    if (remove) {
      this.store.removeRole(room.id, target.uid);
      this.audit(room.id, s, 'unappoint', target.uid, target.nick, '');
      this.sysLine(room.id, `${target.nick} بقى عضو عادي (بواسطة ${s.nick})`, 'mod');
      target.send('role_changed', { room: room.id, role: 'member' });
    } else {
      this.store.setRole(room.id, target.uid, 'mod');
      this.audit(room.id, s, 'appoint', target.uid, target.nick, 'mod');
      this.sysLine(room.id, `تم تعيين ${target.nick} مشرف في الغرفة (بواسطة ${s.nick})`, 'mod');
      target.send('role_changed', { room: room.id, role: 'mod' });
    }
    this.sendUsers(room.id);
    if (this.pushAdminState) this.pushAdminState();
  },

  audit(roomId, actor, action, targetId, targetNick, detail) {
    this.store.addAudit({
      room_id: roomId || null,
      actor_id: actor.uid,
      actor_nick: actor.nick,
      action,
      target_id: targetId,
      target_nick: targetNick,
      detail,
    });
  },
};
