'use strict';
// Public room messages and private messages. Attached to Hub.prototype.
const { cleanText, now } = require('./util');

module.exports = {
  messagesDispatch(s, msg) {
    switch (msg.type) {
      case 'msg': this.handleMsg(s, msg); return true;
      case 'pm': this.handlePm(s, msg); return true;
      case 'pm_thread': this.handlePmThread(s, msg); return true;
      case 'notifs': this.handleNotifs(s); return true;
      case 'notifs_read': this.handleNotifsRead(s); return true;
      default: return false;
    }
  },

  handleNotifs(s) {
    if (!s.uid) return s.send('notifs', { items: [], unread: 0 });
    s.send('notifs', {
      items: this.store.listNotifications(s.uid, 60),
      unread: this.store.countUnreadNotifs(s.uid),
    });
  },

  handleNotifsRead(s) {
    if (!s.uid) return;
    this.store.markNotifsRead(s.uid);
    s.send('notifs', { items: this.store.listNotifications(s.uid, 60), unread: 0 });
  },

  handleMsg(s, msg) {
    if (!s.ready) return s.error('not_ready', 'ابدأ بالاسم الأول.');
    const room = this.store.getRoom(String(msg.room || ''));
    if (!room || !s.rooms.has(room.id)) return s.error('not_in_room', 'أنت مش في الغرفة دي.');

    if (!s.msgLimiter.allow(s.sid)) {
      return s.error('rate_limited', 'بعثت رسايل كتير بسرعة. استنى لحظة.', {
        retryAfter: s.msgLimiter.retryAfter(s.sid),
      });
    }
    const mute = s.uid ? this.store.activeMute(room.id, s.uid) : null;
    if (mute) {
      const until = mute.until_at ? mute.until_at - now() : null;
      return s.error('muted', `أنت مكتوم في الغرفة دي (${require('./hub-util').fmtDuration(until)}).`, { until: mute.until_at });
    }
    if (room.slowmode > 0) {
      const key = s.sid + ':' + room.id;
      const last = this.lastPost.get(key) || 0;
      const wait = last + room.slowmode * 1000 - now();
      if (wait > 0) {
        return s.error('slowmode', `الوضع الهادي: استنى ${Math.ceil(wait / 1000)} ثانية.`, { wait: Math.ceil(wait / 1000) });
      }
      this.lastPost.set(key, now());
    }

    // وسائط: لازم تكون مرفوعة بنفس الحساب
    let media = null;
    const mediaId = String(msg.media || '');
    if (mediaId) {
      const m = this.store.getMedia(mediaId);
      if (m && m.owner_id === s.uid) media = { id: m.id, kind: m.kind, name: m.name, size: m.size };
    }

    const raw = typeof msg.body === 'string' ? msg.body : '';
    const body = cleanText(raw, this.maxLen);
    if (!body && !media) return s.error('empty', 'الرسالة فاضية.');
    if (Array.from(raw).length > this.maxLen) return s.error('too_long', `الحد الأقصى ${this.maxLen} حرف.`);

    // رد مرتبط: لازم الرسالة الأصلية تكون في نفس الغرفة ولسه موجودة.
    let reply = null;
    const replyId = Number(msg.replyTo || 0);
    if (replyId) {
      const parent = this.store.getMessage(replyId);
      if (parent && parent.room_id === room.id && !parent.deleted_at) {
        reply = {
          id: parent.id,
          uid: parent.identity_id,
          nick: parent.nickname,
          body: String(parent.body || '').replace(/\s+/g, ' ').slice(0, 120),
        };
      }
    }
    const message = this.store.addMessage({
      room_id: room.id, identity_id: s.uid, nickname: s.nick, body,
      reply_to: reply ? reply.id : null,
      reply_nick: reply ? reply.nick : '',
      reply_body: reply ? reply.body : '',
      media_id: media ? media.id : null,
      media_kind: media ? media.kind : '',
      media_name: media ? media.name : '',
      media_size: media ? media.size : 0,
    });
    this.broadcastRoom(room.id, 'msg', { room: room.id, message });
    this.bus.emit('message', message, s, room);

    // إشعارات: الرد على رسالتك، والمنشن باسمك
    try {
      if (reply && reply.uid && reply.uid !== s.uid) {
        this.notify(reply.uid, {
          kind: 'reply',
          text: `${s.nick} رد على رسالتك في ${room.name}`,
          room: room.id,
        });
      }
      const mentioned = new Set();
      for (const u of this.roomMembers.get(room.id) || []) {
        const id = u.uid;
        if (!id || id === s.uid || mentioned.has(id)) continue;
        if (!u.nick || u.nick.length < 2) continue;
        if (body.includes(u.nick)) {
          mentioned.add(id);
          this.notify(id, { kind: 'mention', text: `${s.nick} ذكرك في ${room.name}`, room: room.id });
        }
        if (mentioned.size >= 8) break;
      }
    } catch (err) { this.log('notify_failed', { err: String(err).slice(0, 200) }); }
    this.log('msg', { room: room.slug, uid: s.uid, len: body.length });
  },

  handlePm(s, msg) {
    if (!s.ready) return s.error('not_ready', 'ابدأ بالاسم الأول.');
    if (this.settings.allow_pm !== '1') return s.error('pm_off', 'الرسايل الخاصة مقفولة حاليًا.');
    if (!s.msgLimiter.allow(s.sid)) return s.error('rate_limited', 'بعثت رسايل كتير بسرعة.');
    const toUid = String(msg.to || '');
    if (toUid === s.uid) return s.error('pm_self', 'مش ممكن تبعت لنفسك.');
    const targets = this.byUid.get(toUid);
    if (!targets || targets.size === 0) {
      return s.error('pm_offline', 'المستخدم ده مش متصل دلوقتي. الرسايل الخاصة للشبكة الحالية بس.', { to: toUid });
    }
    const body = cleanText(typeof msg.body === 'string' ? msg.body : '', this.maxLen);
    if (!body) return s.error('empty', 'الرسالة فاضية.');
    const peer = [...targets][0];
    const pm = this.store.addPm({
      from_id: s.uid, to_id: toUid, from_nick: s.nick, to_nick: peer.nick, body,
    });
    for (const t of targets) t.send('pm', { pm: { ...pm, mine: false } });
    s.send('pm', { pm: { ...pm, mine: true } });
    this.notify(toUid, { kind: 'pm', text: `${s.nick}: ${body.slice(0, 80)}` });
    this.bus.emit('pm', pm, s);
    this.log('pm', { from: s.uid, to: toUid });
  },

  handlePmThread(s, msg) {
    if (!s.ready) return s.error('not_ready', 'ابدأ بالاسم الأول.');
    const withUid = String(msg.with || '');
    if (!withUid) return s.error('bad_target', 'حدد المستخدم.');
    const rows = this.store.pmThread(s.uid, withUid, 50);
    const peerSessions = this.byUid.get(withUid);
    const peer = peerSessions ? [...peerSessions][0] : null;
    let nick = peer ? peer.nick : '';
    if (!nick && rows.length) {
      const last = rows[rows.length - 1];
      nick = last.from === withUid ? last.fromNick : last.toNick;
    }
    const profile = this.store.getIdentityById(withUid);
    s.send('pm_thread', {
      with: withUid,
      nick: nick || (profile ? profile.nickname : ''),
      color: profile ? profile.color : '#6c8cff',
      online: !!peer,
      messages: rows.map((p) => ({ ...p, mine: p.from === s.uid })),
    });
    this.store.markPmRead(s.uid, withUid);
  },
};
