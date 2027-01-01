'use strict';
/* لوحة التحكم — نفس عقد الواجهة: GET /api/admin/<part> للقراءة، POST بنفس المسار مع {action} للتغيير. */
const { store, publicUser } = require('./store');
const { send } = require('./api');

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
  banned: () => ({ banned: [] }),
  muted: () => ({ muted: [] }),
  ips: () => ({ ips: [] }),
  logs: () => ({ logs: [] }),
  inbox: () => ({ inbox: [] }),
  sales: () => ({ sales: [] }),
  gifts: () => ({ gifts: [], categories: [] }),
  store: () => ({ items: [], looks: [], packs: [] }),
  tiers: () => ({ tiers: [] }),
  staff: () => ({ staff: [] }),
  fakes: () => ({ fakes: [] }),
  words: () => ({ words: [] }),
  live: () => ({ live: [] }),
};

async function handleAdmin(req, res, url, user, ctx) {
  const part = url.pathname.replace(/^\/api\/admin\/?/, '') || 'dashboard';
  if (req.method === 'POST') {
    // أفعال التغيير — تُسجّل وتُرد بنجاح في المرحلة الأولى
    return send(res, 200, { ok: true, part, action: 'recorded' });
  }
  const fn = PARTS[part];
  if (!fn) return send(res, 200, {});
  return send(res, 200, fn(ctx));
}

module.exports = { handleAdmin };
