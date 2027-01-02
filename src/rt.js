'use strict';
/* البث اللحظي — socket.io بنفس أسماء الأحداث اللي الواجهة بتستخدمها.
   كل حدث طلب بيرجّع {ok:true,data} أو {ok:false,error}. */
const { store, publicUser } = require('./store');
const { SITE } = require('./config');
const { blockedWord, maskWords } = require('./api');

function rtcIceServers() {
  const servers = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];
  const url = process.env.TURN_URL;
  if (url) servers.push({ urls: url.split(','), username: process.env.TURN_USERNAME || '', credential: process.env.TURN_CREDENTIAL || '' });
  return servers;
}

function attach(io, ctx) {
  ctx.io = io;
  if (!ctx.announces) {
    try { const v = JSON.parse(store.getSetting('announcements', '[]')); ctx.announces = Array.isArray(v) ? v : []; } catch { ctx.announces = []; }
  }
  const presence = new Map(); // roomId -> Map(socketId -> userId)
  const byUser = new Map();   // userId -> Set(socket)

  // ترتيب قائمة الأعضاء ثابت ومش معتمد على مين دخل الأول:
  // الرتبة الأعلى الأول، وبعدها الموثّق، وبعدها الاسم أبجدياً، وأخيراً رقم العضو
  function orderMembers(list) {
    return list.sort((a, b) => (Number(b.rank) || 0) - (Number(a.rank) || 0)
      || (b.verified ? 1 : 0) - (a.verified ? 1 : 0)
      || String(a.name || '').localeCompare(String(b.name || ''), 'ar')
      || (Number(a.id) || 0) - (Number(b.id) || 0));
  }
  function roomUsers(roomId) {
    const ids = new Set();
    for (const uid of (presence.get(roomId) || new Map()).values()) ids.add(uid);
    return orderMembers([...ids].map((id) => publicUser(store.userById(id))).filter(Boolean));
  }
  function broadcastRoomUsers(roomId) {
    io.to('room:' + roomId).emit('room:users', { roomId, users: roomUsers(roomId) });
    io.emit('room:counts', ctx.roomCounts());
    io.emit('counts', ctx.countsFor());
  }
  ctx.presence = { roomUsers, broadcastRoomUsers };
  // عدّاد الخاص/الإشعارات بيتحسب لكل عضو لوحده (الواجهة بتقرا badges.private و badges.notifs)
  // الرسائل التلقائية: بتتبعت كل «every» دقيقة للغرف اللي فيها أحد
  ctx.autoSend = (item, force) => {
    if (!item || !item.text) return 0;
    const ids = Number(item.roomId) ? [Number(item.roomId)] : store.rooms().map((x) => x.id);
    let sent = 0;
    for (const rid of ids) {
      const online = (presence.get(rid) || new Map()).size;
      if (!online) continue;
      const msg = store.addMessage({ roomId: rid, userId: 1, kind: 'auto', text: String(item.text).slice(0, 300) });
      io.to('room:' + rid).emit('msg:new', msg);
      sent += 1;
    }
    return sent;
  };
  const autoTimer = setInterval(() => {
    let items = [];
    try { const v = JSON.parse(store.getSetting('auto_messages', '[]')); items = Array.isArray(v) ? v : []; } catch { return; }
    let changed = false;
    for (const it of items) {
      if (!it.active) continue;
      const every = Math.max(1, Number(it.every) || 10) * 60000;
      if (Date.now() - Number(it.lastSent || 0) < every) continue;
      if (ctx.autoSend(it)) { it.lastSent = Date.now(); changed = true; }
    }
    if (changed) store.setSetting('auto_messages', JSON.stringify(items));
  }, 30000);
  if (autoTimer.unref) autoTimer.unref();
  ctx.sendCounts = (uid) => {
    const payload = ctx.countsFor(uid);
    for (const sk of (byUser.get(Number(uid)) || [])) sk.emit('counts', payload);
  };
  ctx.socketsFor = (uid) => [...(byUser.get(uid) || [])];

  io.on('connection', (socket) => {
    const auth = socket.handshake.auth || {};
    let user = store.sessionByDevice(auth.dt);
    if (!user) {
      const cookie = socket.handshake.headers.cookie || '';
      const m = /(?:^|;\s*)nx_sid=([^;]+)/.exec(cookie);
      if (m) user = store.sessionUser(decodeURIComponent(m[1]));
    }
    if (!user) return socket.disconnect(true);

    socket.data.userId = user.id;
    store.touch(user.id);
    if (!byUser.has(user.id)) byUser.set(user.id, new Set());
    byUser.get(user.id).add(socket);
    socket.data.rooms = new Set();

    const reply = (cb, data) => (typeof cb === 'function' ? cb({ ok: true, data }) : undefined);
    const fail = (cb, error) => (typeof cb === 'function' ? cb({ ok: false, error }) : undefined);
    const me = () => store.userById(socket.data.userId);

    // قائمة التجاهل بتتبعت مع الاتصال عشان الواجهة تعرف تتجاهل رسايلهم
    socket.emit('ignore:list', store.ignoreList(user.id));
    if (ctx.sendCounts) setTimeout(() => ctx.sendCounts(user.id), 300);

    // ---------- الغرف ----------
    socket.on('room:join', ({ roomId, resume } = {}, cb) => {
      const room = store.roomById(Number(roomId));
      if (!room) return fail(cb, 'room_not_found');
      const u = me();
      if (Number(store.getSetting('kick:' + u.id, '0') || 0) > Date.now()) return fail(cb, 'kicked');
      if (room.mic_rank > u.rank) return fail(cb, 'room_access');
      if (socket.data.rooms.size >= (SITE.maxRooms || 3) && !socket.data.rooms.has(room.id)) return fail(cb, 'rooms_max');
      socket.data.rooms.add(room.id);
      socket.join('room:' + room.id);
      if (!presence.has(room.id)) presence.set(room.id, new Map());
      presence.get(room.id).set(socket.id, u.id);
      const messages = store.history(room.id, 0, 40);
      reply(cb, { messages, users: roomUsers(room.id), room: ctx.roomWithOnline(room.id), resume: !!resume });
      broadcastRoomUsers(room.id);
      if (ctx.voiceSeats && ctx.voiceSeats.has(room.id)) socket.emit('voice:speakers', speakersPayload(room.id));
    });

    socket.on('room:active', ({ roomId } = {}) => {
      const id = Number(roomId);
      if (!socket.data.rooms.has(id)) return;
      socket.data.active = id;
    });

    socket.on('room:leave', ({ roomId } = {}) => {
      const id = Number(roomId);
      socket.leave('room:' + id);
      socket.data.rooms.delete(id);
      const p = presence.get(id);
      if (p) { p.delete(socket.id); if (!p.size) presence.delete(id); }
      broadcastRoomUsers(id);
    });

    // ---------- الرسائل ----------
    socket.on('msg:send', ({ roomId, text, replyTo, upload } = {}, cb) => {
      const u = me();
      const room = store.roomById(Number(roomId));
      if (!room) return fail(cb, 'room_not_found');
      if (!socket.data.rooms.has(room.id)) return fail(cb, 'not_in_room');
      const body = String(text || '').slice(0, SITE.messageMax);
      if (!body && !upload) return fail(cb, 'empty');
      const mutedUntil = Number(store.getSetting('mute:' + u.id, '0') || 0);
      if (mutedUntil > Date.now()) return fail(cb, 'muted');
      const safeBody = maskWords(body, 'word');
      if (body) {
        const last = store.history(room.id, 0, 1)[0];
        if (last && last.user && last.user.id === u.id && last.text === body && Date.now() - last.ts < 1500) return fail(cb, 'msg_same');
      }
      const msg = store.addMessage({ roomId: room.id, userId: u.id, text: safeBody, replyId: replyTo ? Number(replyTo) : null });
      io.to('room:' + room.id).emit('msg:new', msg);
      reply(cb, msg);
    });

    socket.on('msg:history', ({ roomId, before } = {}, cb) => {
      const list = store.history(Number(roomId), Number(before) || 0, 40);
      reply(cb, list);
    });

    socket.on('msg:remove', ({ id } = {}, cb) => {
      const r = store.removeMessage(Number(id), me());
      if (!r.ok) return fail(cb, r.error);
      io.emit('msg:delete', { id: Number(id), roomId: r.message.room_id });
      reply(cb, { ok: true });
    });

    // حذف العام للجميع: بيتمسح من الداتا ويتبعت room:cleared لكل اللي في الغرفة
    socket.on('room:clear', ({ roomId } = {}, cb) => {
      const u = me();
      if (!u || !(u.rank >= 70)) return fail(cb, 'no_permission');
      const id = Number(roomId || 0);
      const room = store.roomById(id);
      if (!room) return fail(cb, 'room_not_found');
      const res = store.clearRoom(id);
      io.to('room:' + id).emit('room:cleared', { roomId: id, by: u.name });
      return reply(cb, { roomId: id, cleared: true, removed: res.removed, media: res.media });
    });

    socket.on('typing', ({ roomId } = {}) => {
      const u = me();
      socket.to('room:' + Number(roomId)).emit('typing', { roomId: Number(roomId), user: publicUser(u) });
    });

    // ---------- الإشعارات ----------
    socket.on('notif:list', (_p, cb) => {
      const u = me();
      const list = store.notifications(u.id);
      // فتح قائمة الإشعارات بيعلّمها مقروءة وبيصفّر شارة الجرس
      store.notifMarkSeen(u.id);
      if (ctx.sendCounts) ctx.sendCounts(u.id);
      return reply(cb, list);
    });

    // ---------- أسطح لسه — بترجّع فراغ بشكل صحيح بدل ما الصفحة تتكسر ----------
    const empty = (data) => (_p, cb) => reply(cb, data);
    // ---------- الرسائل الخاصة ----------
    const emitToUser = (uid, ev, payload) => {
      for (const sk of byUser.get(uid) || []) sk.emit(ev, payload);
    };
    const pmCanSend = (from, to) => {
      if (!to || to.id === from.id) return 'pm_self';
      if (to.pm_mode === 'nobody') return 'pm_off';
      if (to.pm_mode === 'friends') return 'pm_friends_only';
      return null;
    };
    socket.on('pm:list', (_p, cb) => reply(cb, store.pmConvs(me().id)));
    socket.on('pm:open', ({ peerId, before } = {}, cb) => {
      const u = me();
      const peer = store.userById(Number(peerId));
      if (!peer) return fail(cb, 'user_not_found');
      const messages = store.pmThread(u.id, peer.id, Number(before) || 0, 60);
      // فتح المحادثة بيمسح عدّادها
      store.pmMarkRead(u.id, peer.id);
      if (ctx.sendCounts) ctx.sendCounts(u.id);
      emitToUser(peer.id, 'pm:read', { peerId: u.id });
      reply(cb, { peer: publicUser(peer), messages, canSend: !pmCanSend(u, peer), min: 0 });
    });
    socket.on('pm:send', ({ peerId, text, upload } = {}, cb) => {
      const mm = Number(store.getSetting('mute:' + me().id, '0') || 0);
      if (mm > Date.now()) return fail(cb, 'muted');
      const u = me();
      const peer = store.userById(Number(peerId));
      if (!peer) return fail(cb, 'user_not_found');
      const blocked = pmCanSend(u, peer);
      if (blocked) return fail(cb, blocked);
      const body = String(text || '').slice(0, SITE.messageMax);
      if (!body && !upload) return fail(cb, 'empty');
      const mutedUntil = Number(store.getSetting('mute:' + u.id, '0') || 0);
      if (mutedUntil > Date.now()) return fail(cb, 'muted');
      const msg = store.pmAdd({ fromId: u.id, toId: peer.id, text: body, media: String(upload || '') });
      emitToUser(peer.id, 'pm:new', { message: msg, peer: publicUser(u) });
      for (const sk of byUser.get(u.id) || []) sk.emit('pm:new', { message: msg, peer: publicUser(peer) });
      const notif = store.notify(peer.id, 'pm', `${u.name}: ${body.slice(0, 60)}`);
      emitToUser(peer.id, 'notif:new', { ...notif, user: publicUser(u) });
      if (ctx.sendCounts) ctx.sendCounts(peer.id);
      reply(cb, msg);
    });
    socket.on('counts', (_p, cb) => { if (ctx.sendCounts) ctx.sendCounts(me().id); return reply(cb, ctx.countsFor(me().id)); });
    socket.on('pm:read', ({ peerId } = {}, cb) => {
      const u = me();
      const peer = store.userById(Number(peerId));
      if (!peer) return fail(cb, 'user_not_found');
      store.pmMarkRead(u.id, peer.id);
      emitToUser(peer.id, 'pm:read', { peerId: u.id });
      if (ctx.sendCounts) ctx.sendCounts(u.id);
      reply(cb, { ok: true });
    });
    socket.on('pm:readall', (_p, cb) => { store.pmMarkAllRead(me().id); reply(cb, { ok: true }); });
    socket.on('pm:clearall', (_p, cb) => { store.pmClearAll(me().id); reply(cb, store.pmConvs(me().id)); });
    socket.on('pm:typing', ({ peerId } = {}) => {
      const u = me();
      const peer = store.userById(Number(peerId));
      if (peer) emitToUser(peer.id, 'pm:typing', { peerId: u.id });
    });
    // ---------- الحائط (متخزن في قاعدة البيانات) ----------
    const wallOut = (p, u) => {
      const owner = publicUser(store.userById(p.user_id)) || { id: p.user_id, name: '—' };
      const reactions = { 1: 0, 2: 0, 3: 0, 4: 0 };
      let my = 0;
      for (const l of (p.likes || [])) {
        const uid = typeof l === 'object' ? l.user_id : l;
        const t = (typeof l === 'object' && Number(l.type)) || 1;
        reactions[t] = (reactions[t] || 0) + 1;
        if (u && uid === u.id) my = t;
      }
      return {
        id: p.id,
        source: p.source === 'news' ? 'news' : 'post',
        text: p.text,
        image: p.image || null,
        date: Math.floor(p.ts / 1000),
        user: owner,
        comments: (p.comments || []).map((c) => ({ id: c.id, user: publicUser(store.userById(c.user_id)) || { id: c.user_id, name: '—' }, text: c.text, date: Math.floor(c.ts / 1000), canDelete: u ? (c.user_id === u.id || u.rank >= 70) : false })),
        commentCount: (p.comments || []).length,
        reactions,
        my,
        canReact: true,
        canComment: true,
        canDelete: u ? (p.user_id === u.id || u.rank >= 70) : false,
        likes: (p.likes || []).length,
      };
    };
    socket.on('wall:list', ({ source, friends, before } = {}, cb) => {
      const u = me();
      const friendIds = friends ? store.friendsOf(u.id, 'accepted').map((x) => x.id).concat([u.id]) : null;
      const posts = store.wallList({ source: source === 'news' ? 'news' : 'post', friendIds, before: Number(before || 0) });
      return reply(cb, { enabled: true, canPost: true, posts: posts.map((p) => wallOut(p, u)) });
    });
    socket.on('wall:post', ({ text, source } = {}, cb) => {
      const u = me();
      const t = String(text || '').trim().slice(0, 2000);
      if (!t) return fail(cb, 'empty');
      const p = store.wallAdd(u.id, t, source);
      const out = wallOut(p, u);
      io.emit('wall:new', out);
      return reply(cb, out);
    });
    socket.on('wall:delete', ({ id } = {}, cb) => {
      const u = me();
      const p = store.wallGet(id);
      if (!p) return fail(cb, 'not_found');
      if (p.user_id !== u.id && !(u.rank >= 70)) return fail(cb, 'no_permission');
      store.wallDelete(p.id);
      io.emit('wall:removed', { id: p.id });
      return reply(cb, { ok: true });
    });
    socket.on('wall:comment', ({ id, text } = {}, cb) => {
      const u = me();
      const p = store.wallGet(id);
      if (!p) return fail(cb, 'not_found');
      const t = String(text || '').trim().slice(0, 500);
      if (!t) return fail(cb, 'empty');
      const c = store.wallComment(p.id, u.id, t);
      const out = { id: c.id, user: publicUser(u), text: c.text, date: Math.floor(c.ts / 1000) };
      io.emit('wall:commented', { id: p.id, comment: out });
      return reply(cb, out);
    });
    socket.on('wall:uncomment', ({ id, commentId } = {}, cb) => {
      const u = me();
      const c = store.wallUncomment(id, commentId);
      if (!c) return fail(cb, 'not_found');
      if (c.user_id !== u.id && !(u.rank >= 70)) return fail(cb, 'no_permission');
      io.emit('wall:uncommented', { id: Number(id), commentId: Number(commentId) });
      return reply(cb, { ok: true });
    });
    socket.on('wall:react', ({ id, type, on } = {}, cb) => {
      const u = me();
      const p = store.wallGet(id);
      if (!p) return fail(cb, 'not_found');
      const out = store.wallLike(p.id, u.id, type, on);
      const post = wallOut(store.wallGet(p.id), u);
      io.emit('wall:reacted', { id: p.id, userId: u.id, reactions: out.reactions, my: out.my, post });
      return reply(cb, { id: p.id, reactions: out.reactions, my: out.my, post });
    });
    socket.on('wall:comments', ({ id } = {}, cb) => {
      const p = store.wallGet(id);
      return reply(cb, p ? p.comments : []);
    });

    // ---------- الحالات (متخزنة في قاعدة البيانات) ----------
    const statusOut = (s, u) => {
      const owner = publicUser(store.userById(s.user_id)) || { id: s.user_id, name: '—' };
      const seen = u ? (s.viewers || []).includes(u.id) : false;
      return {
        id: s.id,
        user: owner,
        text: s.text,
        image: s.image || '',
        color: s.color || '',
        type: s.image ? 'image' : 'text',
        date: Math.floor(s.ts / 1000),
        views: (s.viewers || []).length,
        viewers: (s.viewers || []).length,
        seen,
        allSeen: seen,
      };
    };
    socket.on('status:list', (_p, cb) => {
      const u = me();
      const all = store.statusAll();
      const mine = all.filter((s) => s.user_id === u.id).map((s) => statusOut(s, u));
      // الواجهة بتستقبل «others» مجمّعة بالعضو: [{user, items:[...], allSeen}]
      const groups = new Map();
      for (const s of all) {
        if (s.user_id === u.id) continue;
        const item = statusOut(s, u);
        let g = groups.get(s.user_id);
        if (!g) { g = { user: item.user, items: [], allSeen: true }; groups.set(s.user_id, g); }
        g.items.push(item);
        if (!item.seen) g.allSeen = false;
      }
      const others = [...groups.values()];
      const unseen = others.filter((g) => !g.allSeen).length;
      return reply(cb, { others, mine, seen: unseen });
    });
    socket.on('status:new', ({ text, image, color } = {}, cb) => {
      const u = me();
      const t = String(text || '').trim().slice(0, 300);
      if (!t && !image) return fail(cb, 'empty');
      const s = store.statusAdd(u.id, { text: t, image, color });
      const out = statusOut(s, u);
      io.emit('status:new', out);
      return reply(cb, out);
    });
    socket.on('status:delete', ({ id } = {}, cb) => {
      const u = me();
      const s = store.statusGet(id);
      if (!s) return fail(cb, 'not_found');
      if (s.user_id !== u.id && !(u.rank >= 70)) return fail(cb, 'no_permission');
      store.statusDelete(s.id);
      io.emit('status:removed', { id: s.id });
      return reply(cb, { ok: true });
    });
    socket.on('status:view', ({ id } = {}, cb) => {
      const u = me();
      const s = store.statusGet(id);
      if (!s) return fail(cb, 'not_found');
      const before = (s.viewers || []).length;
      if (s.user_id !== u.id) store.statusSeen(s.id, u.id);
      const after = store.statusGet(id);
      // إشارة تحديث: الواجهة بتعيد جلب قائمة الحالات على حدث status:new فتتحدث أعداد المشاهدات فوراً
      if ((after.viewers || []).length !== before) io.emit('status:new');
      return reply(cb, statusOut(after, u));
    });
    socket.on('status:viewers', ({ id } = {}, cb) => {
      const u = me();
      const s = store.statusGet(id);
      if (!s) return fail(cb, 'not_found');
      if (s.user_id !== u.id && !(u.rank >= 70)) return fail(cb, 'no_permission');
      const when = Math.floor(s.ts / 1000);
      return reply(cb, (s.viewers || []).map((id2) => {
        const u2 = publicUser(store.userById(id2));
        return u2 ? { user: u2, date: when } : null;
      }).filter(Boolean));
    });

    // ---------- الرصيد ----------
    socket.on('wallet:balance', (_p, cb) => {
      const u = me();
      return reply(cb, { gold: Number(u.gold || 0), ruby: Number(u.ruby || 0) });
    });
    // كتالوج الهدايا من أصول المرجع (data/gifts.json): 33 هدية في 3 تصنيفات
    let GIFT_DATA = { categories: [], gifts: [] };
    try {
      GIFT_DATA = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'gifts.json'), 'utf8'));
    } catch { /* ملف مش موجود */ }
    const GIFTS = (GIFT_DATA.gifts || []).map((g) => ({ ...g }));

    socket.on('gift:list', (_p, cb) => {
      const u = me();
      return reply(cb, {
        enabled: true,
        gifts: GIFTS,
        categories: GIFT_DATA.categories && GIFT_DATA.categories.length ? GIFT_DATA.categories : ['افتراضي'],
        gold: u ? Number(u.gold || 0) : 0,
        ruby: u ? Number(u.ruby || 0) : 0,
      });
    });
    socket.on('rank:sheet', empty({ ranks: [], tiers: [] }));
    socket.on('style:get', empty({}));
    const modStateFor = (viewer, targetId) => {
      const t = store.userById(Number(targetId || 0));
      const staff = !!viewer && viewer.rank >= 70;
      const mod = !!viewer && viewer.rank >= 30;
      return {
        can: {
          mute: mod, mmute: mod, pmute: mod, hmute: mod, ghost: staff,
          kick: staff, ban: staff, warn: mod, remove: staff, fortban: !!viewer && viewer.rank >= 100,
        },
        until: (() => {
          const out = {};
          if (!t) return out;
          const muteUntil = Number(store.getSetting('mute:' + t.id, '0') || 0);
          if (muteUntil > Date.now()) { out.mute = Math.floor(muteUntil / 1000); out.mmute = Math.floor(muteUntil / 1000); }
          if (Number(t.banned_until || 0) > Date.now()) out.ban = Math.floor(Number(t.banned_until) / 1000);
          const kickUntil = Number(store.getSetting('kick:' + t.id, '0') || 0);
          if (kickUntil > Date.now()) out.kick = Math.floor(kickUntil / 1000);
          return out;
        })(),
        warn: t ? Number(t.warnings || 0) : 0,
        remove: staff,
      };
    };
    socket.on('mod:state', ({ targetId } = {}, cb) => reply(cb, modStateFor(me(), targetId)));
    socket.on('fortban:apply', ({ targetId, reason } = {}, cb) => {
      const u = me();
      if (!u || !(u.rank >= 100)) return fail(cb, 'no_permission');
      const id = Number(targetId || 0);
      const target = store.userById(id);
      if (!target || id === 1 || Number(target.rank) >= 100) return fail(cb, 'owner_protected');
      store.setBan(id, { on: true, hours: 0, reason: reason || 'حظر نهائي' });
      for (const sk of byUser.get(id) || []) sk.emit('mod:kicked', { by: u.name, reason: reason || 'حظر نهائي' });
      for (const sk of byUser.get(id) || []) sk.disconnect(true);
      return reply(cb, { user: publicUser(store.userById(id)) });
    });
    // ---------- الإعلانات ----------
    // الواجهة بتقرا announce:list.items و announce:pending كمصفوفة، وannounce:send بيرجّع الإعلان نفسه
    const ANNOUNCES = ctx.announces || (ctx.announces = []);
    // التوثيق: حالة العضو + إرسال الطلب (بيتخصم الرسوم وتترجع لو اترفض)
    const verifyFee = () => Math.max(0, Number(store.getSetting('verify_fee', '100') || 0));
    const verifyMonths = () => Math.max(1, Number(store.getSetting('verify_months', '1') || 1));
    const verifyList = () => { try { const v = JSON.parse(store.getSetting('verify_requests', '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
    socket.on('verify:state', (_p, cb) => {
      const u = me();
      const mine = verifyList().find((x) => Number(x.userId) === u.id) || null;
      return reply(cb, { gold: u.gold, fee: verifyFee(), months: verifyMonths(), verified: !!u.verified, until: Number(u.verified_until || 0), pending: !!mine });
    });
    socket.on('verify:ask', (_p, cb) => {
      const u = me();
      if (u.verified) return fail(cb, 'already_verified');
      const list = verifyList();
      if (list.some((x) => Number(x.userId) === u.id)) return fail(cb, 'pending');
      const fee = verifyFee();
      if (fee > 0 && Number(u.gold) < fee) return fail(cb, 'no_gold');
      if (fee > 0) store.addGold(u.id, -fee);
      list.push({ id: Date.now(), userId: u.id, fee, at: Date.now() });
      store.setSetting('verify_requests', JSON.stringify(list.slice(0, 200)));
      return reply(cb, { gold: store.userById(u.id).gold, fee, months: verifyMonths(), verified: false, pending: true });
    });

    socket.on('announce:list', (_p, cb) => reply(cb, { items: ANNOUNCES.slice(0, 50) }));
    socket.on('announce:pending', ({ after } = {}, cb) => reply(cb, ANNOUNCES.filter((a) => a.id > Number(after || 0))));
    socket.on('announce:send', ({ text } = {}, cb) => {
      const u = me();
      const t = String(text || '').trim();
      if (!t) return fail(cb, 'empty');
      if (!(u.rank >= 70)) return fail(cb, 'no_permission');
      const item = { id: Date.now(), text: t, date: Math.floor(Date.now() / 1000), from: publicUser(u) };
      ANNOUNCES.unshift(item);
      io.emit('announce:new', item);
      return reply(cb, item);
    });
    socket.on('announce:delete', ({ id } = {}, cb) => {
      const u = me();
      if (!(u.rank >= 70)) return fail(cb, 'no_permission');
      const at = ANNOUNCES.findIndex((a) => a.id === Number(id));
      if (at >= 0) ANNOUNCES.splice(at, 1);
      io.emit('announce:removed', { id: Number(id) });
      return reply(cb, { ok: true });
    });
    socket.on('member:find', empty([]));

    // ---------- الملف الشخصي ----------
    // الواجهة بتطلب profile:get عبر السوكيت وبتعرض سبينر لحد ما تيجي الإجابة،
    // فلو الحدث مش موجود الصفحة تفضل فاضية/سبينر للأبد.
    const PROFILE_LIKES = ctx.profileLikes || (ctx.profileLikes = new Map()); // toId -> Set(userId)
    const secs = (ms) => (ms ? Math.floor(Number(ms) / 1000) : null);
    const profilePayloadFor = (targetId, viewerId) => {
      const row = store.userById(Number(targetId));
      if (!row) return null;
      const base = require('./store').profilePayload(row, viewerId, (ctx.socketsFor(row.id) || []).length > 0);
      const likes = PROFILE_LIKES.get(row.id) || new Set();
      return { ...base, liked: likes.has(viewerId), likes: likes.size };
    };
    socket.on('mod:apply', ({ targetId, action, undo, minutes, reason } = {}, cb) => {
      const u = me();
      if (!u || !(u.rank >= 70)) return fail(cb, 'no_permission');
      const id = Number(targetId || 0);
      const target = store.userById(id);
      if (!target) return fail(cb, 'user_not_found');
      if (action === 'kick') {
        if (undo) {
          store.setSetting('kick:' + id, '');
        } else {
          const mins = Math.max(1, Math.trunc(Number(minutes) || 10));
          const until = Date.now() + mins * 60000;
          store.setSetting('kick:' + id, String(until));
          for (const sk of byUser.get(id) || []) sk.emit('mod:kicked', { by: u.name, reason: reason || '', minutes: mins, until: Math.floor(until / 1000) });
          for (const sk of byUser.get(id) || []) sk.disconnect(true);
        }
      } else if (action === 'mute' || action === 'ban' || action === 'warn') {
        if (action === 'ban') {
          store.setBan(id, { on: !undo, hours: minutes ? minutes / 60 : 0, reason: reason || '' });
          if (!undo) for (const sk of byUser.get(id) || []) sk.emit('mod:kicked', { by: u.name, reason: reason || 'محظور' });
        } else if (action === 'mute') {
          store.setSetting('mute:' + id, undo ? '' : String(Date.now() + Math.max(1, Number(minutes) || 10) * 60000));
          for (const sk of byUser.get(id) || []) sk.emit('mod:muted', { until: undo ? 0 : Number(store.getSetting('mute:' + id, '0') || 0) });
        } else {
          store.warn(id, reason || '');
          for (const sk of byUser.get(id) || []) sk.emit('mod:warned', { text: reason || 'تحذير إداري' });
        }
      }
      return reply(cb, modStateFor(u, id));
    });
    socket.on('mod:warn', ({ targetId, reason } = {}, cb) => {
      const u = me();
      if (!u || !(u.rank >= 30)) return fail(cb, 'no_permission');
      const id = Number(targetId || 0);
      if (!store.userById(id)) return fail(cb, 'user_not_found');
      store.warn(id, reason || '');
      for (const sk of byUser.get(id) || []) sk.emit('mod:warned', { text: reason || 'تحذير إداري' });
      return reply(cb, modStateFor(u, id));
    });
    socket.on('mod:delete', ({ targetId } = {}, cb) => {
      const u = me();
      if (!u || !(u.rank >= 100)) return fail(cb, 'no_permission');
      const id = Number(targetId || 0);
      const target = store.userById(id);
      if (!target || id === 1 || Number(target.rank) >= 100) return fail(cb, 'owner_protected');
      store.deleteUser(id);
      for (const sk of byUser.get(id) || []) sk.disconnect(true);
      io.emit('user:erased', { id });
      return reply(cb, { deleted: id });
    });

    socket.on('profile:get', ({ userId } = {}, cb) => {
      const data = profilePayloadFor(userId, socket.data.userId);
      if (!data) return fail(cb, 'user_not_found');
      return reply(cb, data);
    });
    socket.on('profile:like', ({ userId } = {}, cb) => {
      const target = Number(userId);
      if (!target || target === socket.data.userId) return fail(cb, 'no_permission');
      if (!store.userById(target)) return fail(cb, 'user_not_found');
      if (!PROFILE_LIKES.has(target)) PROFILE_LIKES.set(target, new Set());
      const set = PROFILE_LIKES.get(target);
      if (set.has(socket.data.userId)) set.delete(socket.data.userId); else set.add(socket.data.userId);
      return reply(cb, { likes: set.size, liked: set.has(socket.data.userId) });
    });

    // ---------- إشارة WebRTC (محركنا بدل LiveKit) ----------
    const rtcGroups = ctx.rtcGroups || (ctx.rtcGroups = new Map()); // key -> Set(userId)
    const gkey = (scope, id) => scope + ':' + Number(id || 0);
    const groupPeers = (key, exceptId) => {
      const ids = [...(rtcGroups.get(key) || [])].filter((x) => x !== exceptId);
      return ids.map((id) => ({ id, name: (store.userById(id) || {}).name || '' }));
    };
    const relayTo = (uid, ev, payload) => { for (const sk of byUser.get(uid) || []) sk.emit(ev, payload); };
    socket.on('rtc:join', ({ scope = 'room', id } = {}, cb) => {
      const u = me();
      const key = gkey(scope, id);
      if (!rtcGroups.has(key)) rtcGroups.set(key, new Set());
      const peers = groupPeers(key, u.id);
      rtcGroups.get(key).add(u.id);
      socket.data.rtc = socket.data.rtc || new Set();
      socket.data.rtc.add(key);
      for (const p of peers) relayTo(p.id, 'rtc:peers', { scope, id: Number(id || 0), peers: groupPeers(key, p.id) });
      reply(cb, { peers, ice: rtcIceServers() });
    });
    socket.on('rtc:leave', ({ scope = 'room', id } = {}) => {
      const u = me();
      const key = gkey(scope, id);
      const g = rtcGroups.get(key);
      if (g) g.delete(u.id);
      socket.data.rtc && socket.data.rtc.delete(key);
      for (const p of groupPeers(key, u.id)) relayTo(p.id, 'rtc:peers', { scope, id: Number(id || 0), peers: groupPeers(key, p.id) });
    });
    socket.on('rtc:offer', ({ to, sdp, kind } = {}) => { const u = me(); relayTo(Number(to), 'rtc:offer', { from: u.id, sdp, kind }); });
    socket.on('rtc:answer', ({ to, sdp } = {}) => { const u = me(); relayTo(Number(to), 'rtc:answer', { from: u.id, sdp }); });
    socket.on('rtc:ice', ({ to, candidate } = {}) => { const u = me(); relayTo(Number(to), 'rtc:ice', { from: u.id, candidate }); });
    socket.on('disconnect', () => {
      const u = me();
      for (const key of socket.data.rtc || []) {
        const g = rtcGroups.get(key);
        if (g) g.delete(u.id);
        const [scope, id] = key.split(':');
        for (const p of groupPeers(key, u.id)) relayTo(p.id, 'rtc:peers', { scope, id: Number(id), peers: groupPeers(key, p.id) });
      }
    });

    const off = (code) => (_p, cb) => fail(cb, code);
    socket.on('voice:token', ({ roomId } = {}, cb) => reply(cb, { url: 'native:voice', token: String(roomId || 0), ice: rtcIceServers() }));
    // ---------- المايك/المقاعد (الصوت نفسه على محرك WebRTC بتاعنا) ----------
    const seatsByRoom = ctx.voiceSeats || (ctx.voiceSeats = new Map()); // roomId -> Map(seat -> {id, muted})
    const closedByRoom = ctx.voiceClosed || (ctx.voiceClosed = new Map()); // roomId -> Set(seat)
    const speakersPayload = (roomId) => {
      const room = store.roomById(roomId) || {};
      const m = seatsByRoom.get(roomId) || new Map();
      const at = {}; const users = []; const muted = [];
      for (const [seat, rec] of m) {
        const u = store.userById(rec.id);
        if (!u) continue;
        at[u.id] = Number(seat);
        users.push(publicUser(u));
        if (rec.muted) muted.push(u.id);
      }
      const closed = [...(closedByRoom.get(roomId) || new Set())];
      return {
        roomId,
        users,
        seats: {
          at,
          muted,
          n: Number(room.micSeats || room.mics || 4),
          closed,
          rank: Number(room.micRank || 0),
          song: (ctx.voiceSongs && ctx.voiceSongs.get(roomId)) || null,
        },
      };
    };
    const broadcastSpeakers = (roomId) => io.to('room:' + roomId).emit('voice:speakers', speakersPayload(roomId));
    const seatOf = (roomId, userId) => {
      const m = seatsByRoom.get(roomId);
      if (!m) return -1;
      for (const [seat, rec] of m) if (rec.id === userId) return Number(seat);
      return -1;
    };
    socket.on('voice:talk', ({ roomId } = {}, cb) => {
      const u = me();
      const id = Number(roomId) || 0;
      if (!seatsByRoom.has(id)) seatsByRoom.set(id, new Map());
      const m = seatsByRoom.get(id);
      if (seatOf(id, u.id) < 0) {
        let seat = 0;
        while (m.has(seat)) seat++;
        m.set(seat, { id: u.id, muted: false });
      }
      broadcastSpeakers(id);
      reply(cb, { ok: true, seat: seatOf(id, u.id), speakers: speakersPayload(id) });
    });
    socket.on('voice:stop', ({ roomId } = {}, cb) => {
      const u = me();
      const id = Number(roomId) || 0;
      const m = seatsByRoom.get(id);
      if (m) for (const [seat, rec] of m) if (rec.id === u.id) m.delete(seat);
      broadcastSpeakers(id);
      reply(cb, { ok: true, speakers: speakersPayload(id) });
    });
    socket.on('voice:mute', ({ roomId, muted } = {}, cb) => {
      const u = me();
      const id = Number(roomId) || 0;
      const seat = seatOf(id, u.id);
      if (seat >= 0) seatsByRoom.get(id).get(seat).muted = !!muted;
      broadcastSpeakers(id);
      reply(cb, { ok: true });
    });
    socket.on('voice:seat', ({ roomId, seat, userId, closed } = {}, cb) => {
      const id = Number(roomId) || 0;
      const u = me();
      if (!seatsByRoom.has(id)) seatsByRoom.set(id, new Map());
      const m = seatsByRoom.get(id);
      const s = Number(seat);
      if (closed) {
        m.delete(s);
        if (!closedByRoom.has(id)) closedByRoom.set(id, new Set());
        closedByRoom.get(id).add(s);
      } else {
        const target = Number(userId) || u.id;
        for (const [k, rec] of m) if (rec.id === target) m.delete(k);
        if (closedByRoom.has(id)) closedByRoom.get(id).delete(s);
        m.set(s, { id: target, muted: false });
      }
      broadcastSpeakers(id);
      reply(cb, { ok: true, seat: seatOf(id, u.id), speakers: speakersPayload(id) });
    });
    // إنزال عضو من المايك (إداري أو الأعلى رتبة)
    socket.on('voice:remove', ({ roomId, userId } = {}, cb) => {
      const u = me();
      const id = Number(roomId) || 0;
      const target = Number(userId) || 0;
      if (!target) return fail(cb, 'bad_user');
      if (!(u.rank >= 50 || u.id === target)) return fail(cb, 'no_permission');
      const m = seatsByRoom.get(id);
      if (m) for (const [seat, rec] of m) if (rec.id === target) m.delete(seat);
      broadcastSpeakers(id);
      for (const sk of ctx.socketsFor(target)) sk.emit('voice:removed', { roomId: id });
      return reply(cb, { ok: true, speakers: speakersPayload(id) });
    });
    // مشاركة أغنية في الغرفة
    const songs = ctx.voiceSongs || (ctx.voiceSongs = new Map());
    socket.on('voice:song', ({ roomId, id: songId } = {}, cb) => {
      const u = me();
      const rid = Number(roomId) || 0;
      if (!songId) return fail(cb, 'bad_song');
      const song = { id: String(songId), by: publicUser(u), pos: 0, t0: Date.now() };
      songs.set(rid, song);
      broadcastSpeakers(rid);
      io.to('room:' + rid).emit('voice:song', { roomId: rid, song });
      return reply(cb, { ok: true, song });
    });
    socket.on('voice:song:stop', ({ roomId } = {}, cb) => {
      const u = me();
      const rid = Number(roomId) || 0;
      const cur = songs.get(rid);
      if (cur && cur.by && cur.by.id !== u.id && !(u.rank >= 50)) return fail(cb, 'no_permission');
      songs.delete(rid);
      broadcastSpeakers(rid);
      io.to('room:' + rid).emit('voice:song:stop', { roomId: rid });
      return reply(cb, { ok: true });
    });
    socket.on('voice:speakers', ({ roomId } = {}, cb) => reply(cb, speakersPayload(Number(roomId) || 0)));

    socket.on('call:token', ({ peerId } = {}, cb) => reply(cb, { url: 'native:call', token: String(peerId || 0), ice: rtcIceServers() }));
    socket.on('call:start', ({ peerId } = {}, cb) => {
      const u = me();
      const peer = store.userById(Number(peerId) || 0);
      if (!peer || peer.id === u.id) return fail(cb, 'bad_peer');
      const online = ctx.socketsFor(peer.id).length > 0;
      if (!online) return fail(cb, 'call_offline');
      calls.set(u.id, { peerId: peer.id, at: Date.now() });
      for (const sk of ctx.socketsFor(peer.id)) sk.emit('call:event', { type: 'ring', peerId: u.id, peer: publicUser(u) });
      return reply(cb, { ok: true, peer: publicUser(peer) });
    });
    // المكالمة: الطلب والرد والإغلاق بين عضوين
    const calls = ctx.calls || (ctx.calls = new Map()); // callerId -> {peerId, at}
    socket.on('call:answer', ({ peerId, accept } = {}, cb) => {
      const u = me();
      const peer = Number(peerId) || 0;
      if (!peer) return fail(cb, 'bad_peer');
      if (accept) calls.set(u.id, { peerId: peer, at: Date.now() });
      else calls.delete(peer);
      for (const sk of ctx.socketsFor(peer)) sk.emit('call:event', { type: accept ? 'accepted' : 'rejected', peerId: u.id, peer: publicUser(u) });
      return reply(cb, { ok: true, accepted: !!accept });
    });
    socket.on('call:end', (_p, cb) => {
      const u = me();
      const rec = calls.get(u.id);
      const peer = rec ? rec.peerId : 0;
      calls.delete(u.id);
      if (peer) for (const sk of ctx.socketsFor(peer)) sk.emit('call:event', { type: 'ended', peerId: u.id });
      for (const [k, v] of [...calls]) if (v.peerId === u.id) { calls.delete(k); for (const sk of ctx.socketsFor(k)) sk.emit('call:event', { type: 'ended', peerId: u.id }); }
      return reply(cb, { ok: true });
    });

    // البث: الحالة والمشاهدون والإيقاف والاستثناء
    const casts = ctx.casts || (ctx.casts = new Map()); // roomId -> Map(userId -> {video, startedAt, exclude:Set})
    const castState = (roomId) => {
      const m = casts.get(roomId) || new Map();
      const list = [];
      for (const [uid, rec] of m) {
        const cu = publicUser(store.userById(uid));
        if (cu) list.push({ user: cu, roomId, video: !!rec.video, startedAt: rec.startedAt });
      }
      return list;
    };
    const broadcastCast = (roomId) => io.to('room:' + roomId).emit('cast:state', { roomId, casts: castState(roomId) });
    // سطح مشترك مع لوحة الإدارة: «المايك والبث الآن» بيقرا من هنا ويقدر ينزّل/يوقف
    ctx.adminLive = {
      snapshot: () => {
        const out = { casts: [], speakers: [] };
        for (const [roomId, m] of seatsByRoom) {
          const room = store.roomById(roomId) || {};
          for (const [seat, rec] of m) {
            const u = store.userById(rec.id);
            if (!u) continue;
            out.speakers.push({ roomId, room: room.name || '', seat: Number(seat), muted: !!rec.muted, user: publicUser(u) });
          }
        }
        for (const [roomId, m] of casts) {
          const room = store.roomById(roomId) || {};
          for (const [uid, rec] of m) {
            const u = store.userById(uid);
            if (!u) continue;
            out.casts.push({ roomId, room: room.name || '', video: !!rec.video, startedAt: rec.startedAt, viewers: roomUsers(roomId).length, user: publicUser(u) });
          }
        }
        return out;
      },
      stopCast: (roomId, userId) => {
        const m = casts.get(roomId);
        if (m) m.delete(userId);
        broadcastCast(roomId);
        io.to('room:' + roomId).emit('cast:ended', { roomId, userId, reason: 'stopped' });
        return true;
      },
      dropSeat: (roomId, userId) => {
        const m = seatsByRoom.get(roomId);
        if (m) for (const [seat, rec] of [...m]) if (rec.id === userId) m.delete(seat);
        broadcastSpeakers(roomId);
        for (const sk of (ctx.socketsFor ? ctx.socketsFor(userId) : [])) sk.emit('voice:speakers', speakersPayload(roomId));
        return true;
      },
    };
    socket.on('cast:stop', ({ roomId, userId } = {}, cb) => {
      const u = me();
      const rid = Number(roomId) || 0;
      const target = Number(userId) || u.id;
      const m = casts.get(rid);
      if (m) m.delete(target);
      broadcastCast(rid);
      io.to('room:' + rid).emit('cast:ended', { roomId: rid, userId: target, reason: 'stopped' });
      return reply(cb, { ok: true });
    });
    socket.on('cast:unwatch', ({ roomId, userId } = {}, cb) => {
      const rid = Number(roomId) || 0;
      const target = Number(userId) || 0;
      for (const sk of ctx.socketsFor(target)) sk.emit('cast:unwatched', { roomId: rid, userId: me().id });
      return reply(cb, { ok: true });
    });
    socket.on('cast:viewers', ({ roomId } = {}, cb) => reply(cb, { roomId: Number(roomId) || 0, users: roomUsers(Number(roomId) || 0) }));
    socket.on('cast:exclude', ({ roomId, userId } = {}, cb) => {
      const u = me();
      const rid = Number(roomId) || 0;
      const target = Number(userId) || 0;
      const m = casts.get(rid);
      const rec = m && m.get(u.id);
      if (rec) { rec.exclude = rec.exclude || new Set(); rec.exclude.add(target); }
      for (const sk of ctx.socketsFor(target)) sk.emit('cast:ended', { roomId: rid, userId: u.id, reason: 'excluded' });
      return reply(cb, { ok: true });
    });
    socket.on('cast:start', ({ roomId, video } = {}, cb) => {
      const u = me();
      const rid = Number(roomId) || 0;
      if (!casts.has(rid)) casts.set(rid, new Map());
      casts.get(rid).set(u.id, { video: !!video, startedAt: Date.now(), exclude: new Set() });
      broadcastCast(rid);
      return reply(cb, { url: 'native:cast', token: String(rid), video: !!video, ice: rtcIceServers() });
    });
    socket.on('cast:watch', ({ roomId, userId } = {}, cb) => reply(cb, { url: 'native:cast', token: String(roomId || 0), userId: Number(userId || 0), ice: rtcIceServers() }));
    socket.on('wall:post', off('no_permission'));
    socket.on('status:add', off('stories_off'));
    socket.on('gift:send', ({ targetId, giftId, qty } = {}, cb) => {
      const sender = store.userById(socket.data.userId);
      if (!sender) return fail(cb, 'unauthorized');
      const gift = GIFTS.find((g) => g.id === Number(giftId));
      if (!gift) return fail(cb, 'gift_not_found');
      const target = store.userById(Number(targetId));
      if (!target) return fail(cb, 'user_not_found');
      if (target.id === sender.id) return fail(cb, 'gift_self');
      const n = Math.max(1, Math.min(99, Number(qty) || 1));
      const total = gift.cost * n;
      if (sender.gold < total) return fail(cb, 'no_gold');
      store.raw().prepare('UPDATE users SET gold = gold - ? WHERE id = ?').run(total, sender.id);
      const from = publicUser(store.userById(sender.id));
      const to = publicUser(target);
      const payload = { giftId: gift.id, title: gift.title, image: gift.image, qty: n, cost: gift.cost, secs: gift.secs, motion: gift.motion, from, to };
      socket.emit('wallet', { gold: from.gold, ruby: from.ruby });
      const targetSockets = ctx.socketsFor ? ctx.socketsFor(target.id) : [];
      for (const sk of targetSockets) sk.emit('gift:received', payload);
      const roomId = Number(socket.data.active) || 1;
      const msg = store.addMessage({ roomId, userId: sender.id, kind: 'gift', text: `${gift.title} ×${n}` });
      const withGift = { ...msg, gift: { giftId: gift.id, title: gift.title, image: gift.image, qty: n, from: publicUser(store.userById(sender.id)), to: publicUser(store.userById(target.id)) } };
      io.to('room:' + roomId).emit('msg:new', withGift);
      reply(cb, { ok: true, gold: from.gold });
    });

    socket.on('disconnect', () => {
      // اللي بيقفل الصفحة بينزل من المايك وبيتوقف بثه
      const goneId = socket.data.userId;
      if (goneId) {
        for (const [rid, m] of seatsByRoom) {
          let hit = false;
          for (const [seat, rec] of [...m]) if (rec.id === goneId) { m.delete(seat); hit = true; }
          if (hit) broadcastSpeakers(rid);
        }
        for (const [rid, m] of casts) {
          if (m && m.delete(goneId)) { broadcastCast(rid); io.to('room:' + rid).emit('cast:ended', { roomId: rid, userId: goneId, reason: 'left' }); }
        }
      }
      for (const id of socket.data.rooms) {
        const p = presence.get(id);
        if (p) { p.delete(socket.id); if (!p.size) presence.delete(id); }
        broadcastRoomUsers(id);
      }
      const set = byUser.get(socket.data.userId);
      if (set) { set.delete(socket); if (!set.size) byUser.delete(socket.data.userId); }
    });
  });

  return { presence, byUser };
}

module.exports = { attach };
// restart 1798851637
