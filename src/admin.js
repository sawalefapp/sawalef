'use strict';
/* لوحة التحكم — نفس عقد الواجهة: GET /api/admin/<part> للقراءة، POST بنفس المسار مع {action} للتغيير. */
const { store, publicUser } = require('./store');
const { send } = require('./api');

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e6) raw = raw.slice(0, 1e6); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

function dashboard(ctx) {
  const counts = store.counts();
  const rooms = ctx.roomsWithOnline();
  const online = rooms.reduce((n, r) => n + r.online, 0);
  const dayAgo = Date.now() - 24 * 3600 * 1000;
  const db = store.raw();
  const newToday = db.prepare('SELECT COUNT(*) AS n FROM users WHERE created_at > ?').get(dayAgo).n;
  const msgs = db.prepare('SELECT COUNT(*) AS n FROM messages WHERE ts > ?').get(dayAgo).n;
  const staff = db.prepare('SELECT COUNT(*) AS n FROM users WHERE rank >= 30').get().n;
  const gold = db.prepare('SELECT COALESCE(SUM(gold),0) AS n FROM users').get().n;
  const activity = [];
  for (let h = 23; h >= 0; h--) {
    const from = Date.now() - (h + 1) * 3600 * 1000;
    const to = Date.now() - h * 3600 * 1000;
    activity.push(db.prepare('SELECT COUNT(*) AS n FROM messages WHERE ts >= ? AND ts < ?').get(from, to).n);
  }
  return {
    online,
    members: counts.users,
    guests: counts.guests,
    newToday,
    messages: msgs,
    privates: 0,
    broadcasts: 0,
    speakers: 0,
    rooms: counts.rooms,
    staff,
    stories: 0,
    gifts: 0,
    sales: 0,
    gold,
    banned: 0,
    activity,
    busy: rooms.map((r) => ({ name: r.name, online: r.online })).sort((a, b) => b.online - a.online).slice(0, 6),
  };
}

function members() {
  const db = store.raw();
  const rows = db.prepare('SELECT * FROM users ORDER BY id DESC LIMIT 200').all();
  return { members: rows.map(publicUser), users: rows.map(publicUser), total: rows.length };
}

const PARTS = {
  dashboard,
  rooms: () => ({ rooms: store.rooms() }),
  members,
  users: members,
  banned: () => ({
    banned: store.raw().prepare('SELECT * FROM users WHERE banned_until > ? ORDER BY banned_until DESC').all(Date.now())
      .map((u) => ({ ...publicUser(u), until: u.banned_until, reason: u.ban_reason })),
  }),
  muted: () => ({ muted: [] }),
  ips: () => ({ ips: [] }),
  logs: () => ({ logs: [] }),
  inbox: () => ({ inbox: [] }),
  sales: () => ({ sales: [] }),
  gifts: () => ({ gifts: [], categories: [] }),
  store: () => ({ items: [], looks: [], packs: [] }),
  tiers: () => {
    const db = store.raw();
    const defs = [
      { key: 'vip', name: 'VIP', order: 1, icon: 'crown_fill' },
      { key: 'premium', name: 'مميزة', order: 2, icon: 'star_fill' },
      { key: 'gold', name: 'ذهبية', order: 3, icon: 'star_fill' },
      { key: 'silver', name: 'فضية', order: 4, icon: 'star_fill' },
      { key: 'diamond', name: 'ألماس', order: 5, icon: 'star_fill' },
      { key: 'platinum', name: 'بلاتينية', order: 6, icon: 'star_fill' },
      { key: 'bronze', name: 'برونزية', order: 7, icon: 'star_fill' },
      { key: 'basic', name: 'أساسية', order: 8, icon: 'star_fill' },
    ];
    const tiers = {};
    const counts = {};
    for (const d of defs) {
      tiers[d.key] = { name: d.name, order: d.order, icon: d.icon };
      counts[d.key] = db.prepare('SELECT COUNT(*) AS n FROM users WHERE tier = ?').get(d.key).n;
    }
    return { tiers, counts, icons: ['star_fill', 'crown_fill', 'checkmark_seal_fill', 'heart_fill', 'flame_fill'], items: [] };
  },
  staff: () => ({ staff: [] }),
  fakes: () => ({ fakes: [] }),
  words: () => ({ words: [] }),
  live: () => ({ live: [] }),
  // طلبات التوثيق — الواجهة بتقرا fee/months/pending.length
  verify: () => ({ pending: [], verified: [], members: [], fee: 0, months: [] }),
  fortban: () => ({ bans: [], links: [], attempts: [] }),
  announcements: () => ({ items: [] }),
  'auto-messages': () => ({ items: [], messages: [] }),
  filters: () => ({ words: [], filters: [], items: [] }),
  licence: () => ({ licence: null, items: [], logs: [] }),
  pages: () => ({ pages: [], items: [] }),
  radio: () => ({ streams: [], stations: [], items: [] }),
  stories: () => ({ stories: [], items: [] }),
};

// أي جزء لسه مش مبني بيرجّع شكل فاضي شامل بدل {} عشان مايوقّعش الصفحة البيضا
const EMPTY_PART = {
  items: [], list: [], rows: [], data: [], pending: [], verified: [], members: [], users: [], logs: [],
  rooms: [], banned: [], muted: [], ips: [], inbox: [], sales: [], gifts: [], categories: [],
  store: [], tiers: [], staff: [], fakes: [], words: [], live: [], stories: [], pages: [],
  stations: [], streams: [], filters: [], messages: [], links: [], attempts: [], bans: [], months: [], looks: [], packs: [],
  total: 0, fee: 0, count: 0,
};

async function handleAdmin(req, res, url, user, ctx) {
  let part = url.pathname.replace(/^\/api\/admin\/?/, '') || 'dashboard';
  // مسارات على شكل members/<id> (تعديل عضو) و members/<id>/ip
  const mId = /^members\/(\d+)$/.exec(part);
  const mIp = /^members\/(\d+)\/ip$/.exec(part);
  if (req.method === 'POST' && mId) part = 'members';
  if (req.method === 'GET' && mId) {
    const row = store.userById(Number(mId[1]));
    if (!row) return send(res, 404, { error: 'user_not_found' });
    return send(res, 200, {
      member: { ...publicUser(row), until: row.banned_until, reason: row.ban_reason },
      manage: true,
      ranks: [
        { rank: 0, key: 'guest', name: 'زائر' },
        { rank: 1, key: 'user', name: 'عضو' },
        { rank: 30, key: 'mod', name: 'مشرف' },
        { rank: 70, key: 'admin', name: 'أدمن' },
        { rank: 90, key: 'superadmin', name: 'سوبر' },
        { rank: 100, key: 'owner', name: 'المالك' },
      ],
      perms: [],
      tiers: [],
      level: { level: 1, xp: 0 },
      held: [],
    });
  }
  if (req.method === 'GET' && mIp) {
    const row = store.userById(Number(mIp[1]));
    if (!row) return send(res, 404, { error: 'user_not_found' });
    return send(res, 200, { target: publicUser(row), ips: [] });
  }
  if (req.method === 'POST') {
    const body = await readBody(req);
    if (mId && !body.id && !body.userId) body.id = Number(mId[1]);
    const action = String(body.action || '');
    const done = (extra) => send(res, 200, { ok: true, part, action, ...extra });

    // إعدادات: أي مفتاح يتبعت بيتحفظ في settings (الشات/الغرف/الرسائل/الشحن)
    if (part === 'settings' || part === 'shop' || part === 'chat' || part === 'messages') {
      if (action === 'save' || action === 'topup' || action === 'set') {
        const skip = new Set(['action', 'part']);
        for (const [k, v] of Object.entries(body)) {
          if (skip.has(k)) continue;
          const val = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v).slice(0, 4000);
          store.setSetting(k, val);
        }
        return done({ settings: store.settings() });
      }
    }
    // الغرف: إضافة/تعديل/حذف/ترتيب
    if (part === 'rooms') {
      if (action === 'add') return done({ id: store.addRoom(body), rooms: store.rooms() });
      if (action === 'edit' || action === 'update' || action === 'save') {
        const id = Number(body.id || body.roomId || 0);
        if (!id) return send(res, 400, { error: 'bad_room' });
        store.updateRoom(id, body);
        return done({ rooms: store.rooms() });
      }
      if (action === 'delete' || action === 'remove') {
        store.deleteRoom(Number(body.id || 0));
        return done({ rooms: store.rooms() });
      }
      if (action === 'order' || action === 'move') {
        store.moveRoom(Number(body.id || 0), body.dir === 'up' ? 'up' : 'down');
        return done({ rooms: store.rooms() });
      }
    }
    // الأعضاء: كل الأزرار اللي في اللوحة
    if (part === 'members' || part === 'users') {
      const id = Number(body.userId || body.id || 0);
      if (!id) return send(res, 400, { error: 'bad_user' });
      const target = store.userById(id);
      if (!target) return send(res, 404, { error: 'user_not_found' });
      if (action === 'gold' || action === 'addGold' || action === 'wallet') {
        const value = Math.trunc(Number(body.gold ?? body.amount ?? body.value ?? 0) || 0);
        const next = action === 'addGold' || body.amount !== undefined ? store.addGold(id, value) : store.setGold(id, value);
        store.notify(id, 'wallet', `تم تحديث رصيدك: ${next}`);
        return done({ user: publicUser(store.userById(id)) });
      }
      if (action === 'rank') {
        const rank = store.setRank(id, body.rank);
        store.notify(id, 'rank', `تم تحديث رتبتك: ${rank}`);
        return done({ user: publicUser(store.userById(id)) });
      }
      if (action === 'tier') {
        store.setTier(id, body.tier, body.days);
        return done({ user: publicUser(store.userById(id)) });
      }
      if (action === 'verify') {
        const on = body.on === undefined ? true : !!body.on;
        store.setVerified(id, on);
        store.notify(id, 'verify', on ? 'تم توثيق حسابك' : 'أُزيل توثيق حسابك');
        return done({ user: publicUser(store.userById(id)) });
      }
      if (action === 'ban') {
        const on = body.on === undefined ? true : !!body.on;
        const out = store.setBan(id, { on, hours: body.hours, reason: body.reason });
        if (on) store.notify(id, 'ban', `تم حظرك${body.reason ? ': ' + body.reason : ''}`);
        return done({ user: publicUser(store.userById(id)), ban: out });
      }
      if (action === 'warn') {
        const out = store.warn(id, body.reason || '');
        return done({ user: publicUser(store.userById(id)), warnings: out.warnings });
      }
      if (action === 'rename') {
        const name = String(body.name || '').trim().slice(0, 40);
        if (name) store.raw().prepare('UPDATE users SET name = ?, name_lower = ? WHERE id = ?').run(name, name.toLowerCase(), id);
        return done({ user: publicUser(store.userById(id)) });
      }
      if (action === 'delete') {
        if (id === 1 || Number(target.rank) >= 100) return send(res, 403, { error: 'owner_protected' });
        store.deleteUser(id);
        return done({ deleted: id });
      }
    }
    return send(res, 200, { ok: true, part, action: 'recorded' });
  }
  const fn = PARTS[part];
  if (!fn) return send(res, 200, { ...EMPTY_PART, part });
  return send(res, 200, fn(ctx));
}

module.exports = { handleAdmin };
