'use strict';
/* البث اللحظي — socket.io بنفس أسماء الأحداث اللي الواجهة بتستخدمها.
   كل حدث طلب بيرجّع {ok:true,data} أو {ok:false,error}. */
const { store, publicUser } = require('./store');
const { SITE } = require('./config');

function rtcIceServers() {
  const servers = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];
  const url = process.env.TURN_URL;
  if (url) servers.push({ urls: url.split(','), username: process.env.TURN_USERNAME || '', credential: process.env.TURN_CREDENTIAL || '' });
  return servers;
}

function attach(io, ctx) {
  const presence = new Map(); // roomId -> Map(socketId -> userId)
  const byUser = new Map();   // userId -> Set(socket)

  function roomUsers(roomId) {
    const ids = new Set();
    for (const uid of (presence.get(roomId) || new Map()).values()) ids.add(uid);
    return [...ids].map((id) => publicUser(store.userById(id))).filter(Boolean);
  }
  function broadcastRoomUsers(roomId) {
    io.to('room:' + roomId).emit('room:users', { roomId, users: roomUsers(roomId) });
    io.emit('room:counts', ctx.roomCounts());
    io.emit('counts', ctx.countsFor());
  }
  ctx.presence = { roomUsers, broadcastRoomUsers };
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
      if (body) {
        const last = store.history(room.id, 0, 1)[0];
        if (last && last.user && last.user.id === u.id && last.text === body && Date.now() - last.ts < 1500) return fail(cb, 'msg_same');
      }
      const msg = store.addMessage({ roomId: room.id, userId: u.id, text: body, replyId: replyTo ? Number(replyTo) : null });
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
    socket.on('notif:list', (_p, cb) => reply(cb, store.notifications(me().id)));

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
      reply(cb, msg);
    });
    socket.on('pm:read', ({ peerId } = {}, cb) => {
      const u = me();
      const peer = store.userById(Number(peerId));
      if (!peer) return fail(cb, 'user_not_found');
      store.pmMarkRead(u.id, peer.id);
      emitToUser(peer.id, 'pm:read', { peerId: u.id });
      reply(cb, { ok: true });
    });
    socket.on('pm:readall', (_p, cb) => { store.pmMarkAllRead(me().id); reply(cb, { ok: true }); });
    socket.on('pm:clearall', (_p, cb) => { store.pmClearAll(me().id); reply(cb, store.pmConvs(me().id)); });
    socket.on('pm:typing', ({ peerId } = {}) => {
      const u = me();
      const peer = store.userById(Number(peerId));
      if (peer) emitToUser(peer.id, 'pm:typing', { peerId: u.id });
    });
    // ---------- الحائط ----------
    // الواجهة بتقرا {enabled, canPost, posts[]} وكل بوست فيه user/comments/likes
    const WALL = ctx.wall || (ctx.wall = { posts: [] });
    const wallPost = (p, u) => ({
      id: p.id,
      text: p.text,
      date: p.date,
      user: publicUser(store.userById(p.userId)) || p.user,
      comments: p.comments || [],
      likes: (p.likes || []).length,
      liked: u ? (p.likes || []).includes(u.id) : false,
    });
    socket.on('wall:list', ({ source, friends, before } = {}, cb) => {
      const u = me();
      let posts = WALL.posts.slice();
      if (source === 'news') posts = posts.filter((p) => Number(store.userById(p.userId)?.rank || 0) >= 70);
      if (friends) {
        const fids = new Set(store.friendsOf(u.id, 'accepted').map((x) => x.id));
        posts = posts.filter((p) => fids.has(p.userId) || p.userId === u.id);
      }
      if (before) posts = posts.filter((p) => p.id < Number(before));
      return reply(cb, { enabled: true, canPost: true, posts: posts.slice(0, 30).map((p) => wallPost(p, u)) });
    });
    socket.on('wall:post', ({ text, source } = {}, cb) => {
      const u = me();
      const t = String(text || '').trim().slice(0, 2000);
      if (!t) return fail(cb, 'empty');
      const item = { id: Date.now(), userId: u.id, text: t, date: Math.floor(Date.now() / 1000), comments: [], likes: [], source: source || 'post' };
      WALL.posts.unshift(item);
      if (WALL.posts.length > 200) WALL.posts.length = 200;
      io.emit('wall:new', wallPost(item, u));
      return reply(cb, wallPost(item, u));
    });
    socket.on('wall:delete', ({ id } = {}, cb) => {
      const u = me();
      const at = WALL.posts.findIndex((p) => p.id === Number(id));
      if (at < 0) return fail(cb, 'not_found');
      if (WALL.posts[at].userId !== u.id && !(u.rank >= 70)) return fail(cb, 'no_permission');
      WALL.posts.splice(at, 1);
      io.emit('wall:removed', { id: Number(id) });
      return reply(cb, { ok: true });
    });
    socket.on('wall:comment', ({ id, text } = {}, cb) => {
      const u = me();
      const p = WALL.posts.find((x) => x.id === Number(id));
      if (!p) return fail(cb, 'not_found');
      const t = String(text || '').trim().slice(0, 500);
      if (!t) return fail(cb, 'empty');
      const c = { id: Date.now(), userId: u.id, user: publicUser(u), text: t, date: Math.floor(Date.now() / 1000) };
      p.comments.push(c);
      io.emit('wall:commented', { id: p.id, comment: c });
      return reply(cb, c);
    });
    socket.on('wall:uncomment', ({ id, commentId } = {}, cb) => {
      const u = me();
      const p = WALL.posts.find((x) => x.id === Number(id));
      if (!p) return fail(cb, 'not_found');
      const at = p.comments.findIndex((c) => c.id === Number(commentId));
      if (at < 0) return fail(cb, 'not_found');
      if (p.comments[at].userId !== u.id && !(u.rank >= 70)) return fail(cb, 'no_permission');
      p.comments.splice(at, 1);
      io.emit('wall:uncommented', { id: p.id, commentId: Number(commentId) });
      return reply(cb, { ok: true });
    });
    socket.on('wall:react', ({ id, on } = {}, cb) => {
      const u = me();
      const p = WALL.posts.find((x) => x.id === Number(id));
      if (!p) return fail(cb, 'not_found');
      const has = p.likes.includes(u.id);
      const like = on === undefined ? !has : !!on;
      if (like && !has) p.likes.push(u.id);
      if (!like && has) p.likes = p.likes.filter((x) => x !== u.id);
      io.emit('wall:reacted', { id: p.id, userId: u.id, on: like, likes: p.likes.length });
      return reply(cb, { id: p.id, on: like, likes: p.likes.length });
    });
    socket.on('wall:comments', ({ id } = {}, cb) => {
      const p = WALL.posts.find((x) => x.id === Number(id));
      return reply(cb, p ? p.comments : []);
    });

    // ---------- الحالات ----------
    const STATUSES = ctx.statuses || (ctx.statuses = { items: [] });
    const statusView = (s, u) => ({
      id: s.id,
      user: publicUser(store.userById(s.userId)) || s.user,
      text: s.text,
      image: s.image || '',
      color: s.color || '',
      date: s.date,
      viewers: (s.viewers || []).length,
      allSeen: u ? (s.viewers || []).includes(u.id) : false,
    });
    socket.on('status:list', (_p, cb) => {
      const u = me();
      const all = STATUSES.items.filter((s) => Date.now() / 1000 - s.date < 24 * 3600);
      const mine = all.filter((s) => s.userId === u.id).map((s) => statusView(s, u));
      const others = all.filter((s) => s.userId !== u.id).map((s) => statusView(s, u));
      const unseen = others.filter((s) => !(s.viewers || []).includes(u.id)).length;
      return reply(cb, { others, mine, seen: unseen });
    });
    socket.on('status:new', ({ text, image, color } = {}, cb) => {
      const u = me();
      const t = String(text || '').trim().slice(0, 300);
      if (!t && !image) return fail(cb, 'empty');
      const s = { id: Date.now(), userId: u.id, text: t, image: String(image || ''), color: String(color || ''), date: Math.floor(Date.now() / 1000), viewers: [] };
      STATUSES.items.unshift(s);
      if (STATUSES.items.length > 300) STATUSES.items.length = 300;
      io.emit('status:new', statusView(s, u));
      return reply(cb, statusView(s, u));
    });
    socket.on('status:delete', ({ id } = {}, cb) => {
      const u = me();
      const at = STATUSES.items.findIndex((s) => s.id === Number(id));
      if (at < 0) return fail(cb, 'not_found');
      if (STATUSES.items[at].userId !== u.id && !(u.rank >= 70)) return fail(cb, 'no_permission');
      STATUSES.items.splice(at, 1);
      io.emit('status:removed', { id: Number(id) });
      return reply(cb, { ok: true });
    });
    socket.on('status:view', ({ id } = {}, cb) => {
      const u = me();
      const s = STATUSES.items.find((x) => x.id === Number(id));
      if (!s) return fail(cb, 'not_found');
      if (s.userId !== u.id && !s.viewers.includes(u.id)) s.viewers.push(u.id);
      return reply(cb, statusView(s, u));
    });
    socket.on('status:viewers', ({ id } = {}, cb) => {
      const u = me();
      const s = STATUSES.items.find((x) => x.id === Number(id));
      if (!s) return fail(cb, 'not_found');
      if (s.userId !== u.id && !(u.rank >= 70)) return fail(cb, 'no_permission');
      return reply(cb, (s.viewers || []).map((id2) => publicUser(store.userById(id2))).filter(Boolean));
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
          song: null,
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
    socket.on('call:token', ({ peerId } = {}, cb) => reply(cb, { url: 'native:call', token: String(peerId || 0), ice: rtcIceServers() }));
    socket.on('call:start', off('call_offline'));
    socket.on('cast:start', ({ roomId, video } = {}, cb) => reply(cb, { url: 'native:cast', token: String(roomId || 0), video: !!video, ice: rtcIceServers() }));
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
