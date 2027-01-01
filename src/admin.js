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
  // طلبات التوثيق — الواجهة بتقرا fee/months/pending.length
  verify: () => ({ pending: [], verified: [], members: [], fee: 0, months: [] }),
  fortban: () => ({ bans: [], links: [], attempts: [] }),
  announcements: () => ({ items: [] }),
  'auto-messages': () => ({ items: [], messages: [] }),
  filters: () => ({ words: [], filters: [], items: [] }),
  licence: () => ({ licence: null, items: [], logs: [] }),
  pages: () => ({ pages: [], items: [] }),
  radio: () => ({ stations: [], items: [] }),
  stories: () => ({ stories: [], items: [] }),
};

// أي جزء لسه مش مبني بيرجّع شكل فاضي شامل بدل {} عشان مايوقّعش الصفحة البيضا
const EMPTY_PART = {
  items: [], list: [], rows: [], data: [], pending: [], verified: [], members: [], users: [], logs: [],
  rooms: [], banned: [], muted: [], ips: [], inbox: [], sales: [], gifts: [], categories: [],
  store: [], tiers: [], staff: [], fakes: [], words: [], live: [], stories: [], pages: [],
  stations: [], filters: [], messages: [], links: [], attempts: [], bans: [], months: [], looks: [], packs: [],
  total: 0, fee: 0, count: 0,
};

async function handleAdmin(req, res, url, user, ctx) {
  const part = url.pathname.replace(/^\/api\/admin\/?/, '') || 'dashboard';
  if (req.method === 'POST') {
    const body = await readBody(req);
    const action = String(body.action || '');
    const done = (extra) => send(res, 200, { ok: true, part, action, ...extra });

    // إعدادات الشحن: النص اللي بيظهر للعضو في «شراء رصيد» — زي المرجع بالظبط
    if (part === 'settings' || part === 'shop') {
      if (action === 'topup' || action === 'save') {
        if (body.topup !== undefined) store.setSetting('topup', String(body.topup).slice(0, 2000));
        for (const k of ['title', 'description']) if (body[k] !== undefined) store.setSetting(k, String(body[k]).slice(0, 300));
        return done({ settings: store.settings() });
      }
    }
    // رصيد العضو: زيادة أو تعيين (ده اللي بيخلّي الشحن يشتغل من غير بوابة)
    if (part === 'members' || part === 'users') {
      const id = Number(body.userId || body.id || 0);
      if (!id) return send(res, 400, { error: 'bad_user' });
      const target = store.userById(id);
      if (!target) return send(res, 404, { error: 'user_not_found' });
      if (action === 'gold' || action === 'addGold' || action === 'wallet') {
        const value = Math.trunc(Number(body.gold ?? body.value ?? 0) || 0);
        const next = action === 'addGold' ? store.addGold(id, value) : store.setGold(id, value);
        store.notify(id, 'wallet', `تم تحديث رصيدك: ${next}`);
        return done({ user: publicUser(store.userById(id)) });
      }
      if (action === 'rank') {
        const db = store.raw();
        const rank = Math.max(0, Math.min(100, Math.trunc(Number(body.rank) || 0)));
        db.prepare('UPDATE users SET rank = ? WHERE id = ?').run(rank, id);
        return done({ user: publicUser(store.userById(id)) });
      }
    }
    return send(res, 200, { ok: true, part, action: 'recorded' });
  }
  const fn = PARTS[part];
  if (!fn) return send(res, 200, { ...EMPTY_PART, part });
  return send(res, 200, fn(ctx));
}

module.exports = { handleAdmin };
