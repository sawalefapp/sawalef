'use strict';
/* لوحة التحكم — نفس عقد الواجهة: GET /api/admin/<part> للقراءة، POST بنفس المسار مع {action} للتغيير. */
const { store, publicUser } = require('./store');
const { SITE } = require('./config');

// الإعدادات المحفوظة من اللوحة بتتطبق فوراً على إعدادات الموقع الحقيقية
function applySiteSettings() {
  const g = (k, d) => store.getSetting(k, d);
  const t = g('siteTitle', '');
  if (t) SITE.title = t;
  const d = g('siteDescription', '');
  if (d) SITE.description = d;
  const mm = Number(g('messageMax', '0'));
  if (mm >= 20) SITE.messageMax = mm;
  const ag = g('allowGuest', '');
  if (ag !== '') SITE.allowGuest = ag === '1';
  const ar = g('allowRegistration', '');
  if (ar !== '') SITE.allowRegistration = ar === '1';
}
const { send, clientIp } = require('./api');

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e6) raw = raw.slice(0, 1e6); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

// كتالوج المتجر (نفس ملف الواجهة) — بتقراه صفحات اللوحة: العناصر/الإطلالات/الحزم/امتيازات العضويات
function shopCatalog() {
  try {
    return JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'shop.json'), 'utf8'));
  } catch { return { sections: [], items: [] }; }
}

// العضويات: نفس مفاتيح المرجع بالضبط (plus / premium / vip) — أي مفتاح ناقص بيوقّع الصفحة
const TIER_KEYS = ['plus', 'premium', 'vip'];
const TIER_BASE = {
  plus: { name: 'Plus', order: 1, icon: 'nx_row_plus.svg', perks: [] },
  premium: { name: 'Premium', order: 2, icon: 'nx_row_star.svg', perks: [] },
  vip: { name: 'VIP', order: 3, icon: 'nx_row_purple.svg', perks: [] },
};

// السجل الإداري: كل فعل من اللوحة بيتسجل عشان صفحة «السجل الإداري» تعرضه
function logAdmin(user, part, action, body) {
  try {
    const db = store.raw();
    const target = String(body && (body.name || body.word || body.ip || body.text || body.id || body.userId) || '').slice(0, 60);
    const detail = Object.entries(body || {})
      .filter(([k]) => !['action', 'part', 'text'].includes(k))
      .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`.slice(0, 80))
      .join(' · ')
      .slice(0, 300);
    const row = { date: Math.floor(Date.now() / 1000), actor: (user && user.name) || '—', action: action || part, target, detail, part };
    db.prepare('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)').run('log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), JSON.stringify(row));
    const old = db.prepare("SELECT key FROM settings WHERE key LIKE 'log_%' ORDER BY rowid DESC LIMIT -1 OFFSET 200").all();
    for (const r of old) db.prepare('DELETE FROM settings WHERE key = ?').run(r.key);
  } catch { /* السجل مش لازم يوقف الفعل */ }
}

function settingsGroups(section, defs) {
  const fields = defs.map(([key, label, type, min, max]) => {
    const raw = store.getSetting(key, '');
    let value = raw;
    if (raw === '') {
      if (type === 'toggle') value = '0';
      else if (type === 'number') value = String(min || 0);
      else value = '';
    }
    const f = { key, label, type, value };
    if (type === 'number') { f.min = min; f.max = max; }
    return f;
  });
  return { groups: [{ id: section, title: 'الإعدادات', fields }] };
}

function tiersPayload() {
  const db = store.raw();
  let saved = {};
  try { saved = JSON.parse(store.getSetting('tiers', '') || '{}'); } catch { saved = {}; }
  const tiers = {};
  const counts = {};
  for (const key of TIER_KEYS) {
    const s = saved && saved[key] && typeof saved[key] === 'object' ? saved[key] : {};
    const row = { ...TIER_BASE[key], ...s };
    row.perks = Array.isArray(row.perks) ? row.perks : [];
    row.name = String(row.name || TIER_BASE[key].name).slice(0, 20);
    row.order = Number(row.order || TIER_BASE[key].order);
    row.icon = String(row.icon || TIER_BASE[key].icon);
    tiers[key] = row;
    counts[key] = db.prepare('SELECT COUNT(*) AS n FROM users WHERE tier = ?').get(key).n;
  }
  const items = (shopCatalog().items || []).map((i) => i.code).filter((c) => c && !String(c).startsWith('look_'));
  return { tiers, counts, items, icons: ['nx_row_plus.svg', 'nx_row_star.svg', 'nx_row_purple.svg', 'crown_fill', 'star_fill'] };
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

function members(ctx) {
  const db = store.raw();
  const sp = (ctx && ctx.search) || new URLSearchParams();
  const q = String(sp.get('q') || '').trim().slice(0, 40);
  const filter = String(sp.get('filter') || 'all');
  const page = Math.max(0, Math.trunc(Number(sp.get('page') || 0)) || 0);
  const size = 25;
  const where = [];
  const args = [];
  if (q) { where.push('(name LIKE ? OR name_lower LIKE ?)'); args.push('%' + q + '%', '%' + q.toLowerCase() + '%'); }
  if (filter === 'members') where.push('is_guest = 0');
  else if (filter === 'guests') where.push('is_guest = 1');
  else if (filter === 'speakers') where.push('rank >= 50');
  else if (filter === 'tiers') where.push("tier IS NOT NULL AND tier <> ''");
  else if (filter === 'staff') where.push('rank >= 70');
  else if (filter === 'banned') { where.push('banned_until > ?'); args.push(Date.now()); }
  const clause = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = db.prepare('SELECT COUNT(*) AS n FROM users' + clause).get(...args).n;
  const rows = db.prepare('SELECT * FROM users' + clause + ' ORDER BY id DESC LIMIT ? OFFSET ?').all(...args, size, page * size);
  const list = rows.map(publicUser);
  return { members: list, users: list, total, page, more: (page + 1) * size < total };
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
  muted: () => {
    const rows = store.raw().prepare('SELECT * FROM users').all();
    const muted = [];
    for (const u of rows) {
      const until = Number(store.getSetting('mute:' + u.id, '0') || 0);
      if (until > Date.now()) muted.push({ ...publicUser(u), until });
    }
    return { muted };
  },
  ips: () => ({ ips: [] }),
  logs: (ctx) => {
    const page = Math.max(0, Number((ctx && ctx.search && ctx.search.get('page')) || 0));
    const rows = store.raw().prepare("SELECT * FROM settings WHERE key LIKE 'log_%' ORDER BY rowid DESC LIMIT 100 OFFSET ?").all(page * 100)
      .map((r) => { try { return JSON.parse(r.value); } catch { return null; } })
      .filter(Boolean);
    return { rows, logs: rows, page };
  },
  inbox: () => ({ inbox: [] }),
  // إعدادات الأقسام: كل قسم بيقرا settings/<id> وبيعرض groups[].fields[]
  'settings/points': () => settingsGroups('points', [
    ['startGold', 'رصيد الترحيب للعضو الجديد', 'number', 0, 100000],
    ['giftMin', 'أقل رصيد يُسمح بإرساله', 'number', 0, 10000],
    ['levelStep', 'خبرة كل مستوى', 'number', 1, 100000],
  ]),
  'settings/seo': () => settingsGroups('seo', [
    ['siteTitle', 'عنوان الموقع', 'text'],
    ['siteDescription', 'وصف الموقع', 'text'],
    ['messageMax', 'أقصى طول للرسالة', 'number', 20, 2000],
    ['allowGuest', 'السماح بالدخول كزائر', 'toggle'],
    ['allowRegistration', 'السماح بالتسجيل', 'toggle'],
  ]),
  'settings/chat': () => settingsGroups('chat', [
    ['mainColor', 'اللون الرئيسي', 'text'],
    ['chatBg', 'خلفية الدردشة', 'text'],
    ['bubbleRadius', 'استدارة الفقاعات', 'number', 0, 30],
    ['darkMode', 'الوضع الليلي افتراضياً', 'toggle'],
  ]),
  'settings/rooms': () => settingsGroups('rooms', [
    ['roomMax', 'أقصى عدد في الغرفة', 'number', 0, 5000],
    ['micRank', 'أقل رتبة تفتح المايك', 'rank'],
  ]),
  'settings/staffPerms': () => settingsGroups('staffPerms', [
    ['p_ban', 'الحظر', 'rank'],
    ['p_mute', 'الكتم', 'rank'],
    ['p_kick', 'الطرد', 'rank'],
    ['p_clear', 'مسح الرسائل', 'rank'],
    ['p_gold', 'إرسال رصيد', 'rank'],
    ['p_rooms', 'إدارة الغرف', 'rank'],
    ['p_words', 'فلتر الكلمات', 'rank'],
    ['p_announce', 'الإعلانات', 'rank'],
  ]),
  'settings/memberPerms': () => settingsGroups('memberPerms', [
    ['m_pm', 'الرسائل الخاصة', 'rank'],
    ['m_upload', 'رفع الملفات', 'rank'],
    ['m_mic', 'المايك', 'rank'],
    ['m_cast', 'البث', 'rank'],
    ['m_color', 'ألوان الاسم', 'rank'],
  ]),
  'settings/ban': () => settingsGroups('ban', [
    ['banHours', 'مدة الحظر الافتراضية (ساعة، 0 = دائم)', 'number', 0, 8760],
    ['warnLimit', 'عدد التحذيرات قبل الحظر', 'number', 0, 20],
  ]),
  'settings/maint': () => settingsGroups('maint', [
    ['maintOn', 'إغلاق الموقع مؤقتاً', 'toggle'],
    ['maintText', 'رسالة الصيانة', 'text'],
    ['maintMinutes', 'مدة الصيانة (دقيقة، 0 = مفتوح)', 'number', 0, 10080],
  ]),
  'settings/entry': () => settingsGroups('entry', [
    ['allowRegistration', 'السماح بالتسجيل', 'toggle'],
    ['allowGuest', 'السماح بالدخول كزائر', 'toggle'],
    ['nameMax', 'أقصى طول للاسم', 'number', 3, 40],
    ['minAge', 'أقل عمر مسموح', 'number', 0, 99],
  ]),
  'settings/fortban': () => settingsGroups('fortban', [
    ['fortOn', 'تشغيل الحظر النهائي', 'toggle'],
    ['fortHours', 'مدة الحظر النهائي (ساعة، 0 = دائم)', 'number', 0, 8760],
  ]),
  'settings/giftOptions': () => settingsGroups('giftOptions', [
    ['giftDaily', 'حد الهدايا اليومي لكل عضو', 'number', 0, 100000],
    ['giftGuest', 'السماح للزوار بإرسال هدايا', 'toggle'],
  ]),
  'settings/hidden': () => settingsGroups('hidden', [
    ['hiddenRank', 'أقل رتبة للدخول المخفي', 'rank'],
  ]),
  'settings/join': () => settingsGroups('join', [
    ['joinAuto', 'قبول طلبات الانضمام تلقائياً', 'toggle'],
    ['joinText', 'رسالة الترحيب بالعضو الجديد', 'text'],
  ]),
  'settings/look': () => settingsGroups('look', [
    ['lookDefault', 'المظهر الافتراضي', 'text'],
    ['lookColors', 'السماح للعضو بتغيير الألوان', 'toggle'],
  ]),
  'settings/roomOptions': () => settingsGroups('roomOptions', [
    ['stayInRoom', 'البقاء في الغرفة عند إغلاق الصفحة', 'toggle'],
    ['roomEnterText', 'رسالة دخول الغرفة', 'text'],
  ]),
  'settings/speaker': () => settingsGroups('speaker', [
    ['speakerRank', 'أقل رتبة تفتح المايك', 'rank'],
    ['speakerMinutes', 'مدة المايك (دقيقة)', 'number', 1, 240],
  ]),
  'settings/stories': () => settingsGroups('stories', [
    ['storiesOn', 'تشغيل القصص', 'toggle'],
    ['storiesDays', 'مدة بقاء القصة (يوم)', 'number', 1, 30],
  ]),
  'settings/tent': () => settingsGroups('tent', [
    ['tentOn', 'تشغيل الخيمة', 'toggle'],
    ['tentText', 'نص الخيمة', 'text'],
  ]),
  'settings/wall': () => settingsGroups('wall', [
    ['wallOn', 'تشغيل الحائط والأخبار', 'toggle'],
    ['wallMax', 'أقصى عدد منشورات في الصفحة', 'number', 1, 100],
  ]),
  'settings/writing': () => settingsGroups('writing', [
    ['writingOn', 'تشغيل صفحة الكتابة', 'toggle'],
    ['writingText', 'نص صفحة الكتابة', 'text'],
  ]),
  'settings/email': () => settingsGroups('email', [
    ['emailDomains', 'نطاقات البريد المسموحة (مفصولة بفاصلة)', 'text'],
  ]),
  'settings/skin': () => {
    const skin = store.getSetting('skin', 'base') || 'base';
    const val = (k, def) => store.getSetting(k, def);
    return {
      groups: [
        {
          id: 'skin',
          title: 'السكين',
          fields: [
            { key: 'skin', label: 'سكين الشات (الإصدار الكلاسيكي)', type: 'select', value: skin, options: [['base', 'الأساسي'], ['warm', 'دافئ'], ['night', 'ليلي']] },
          ],
        },
        {
          id: 'theme',
          title: 'الألوان والتصميم',
          fields: [
            { key: 'mainColor', label: 'اللون الرئيسي', type: 'text', value: val('mainColor', '#e07430') },
            { key: 'chatBg', label: 'خلفية الدردشة', type: 'text', value: val('chatBg', '') },
            { key: 'bubbleRadius', label: 'استدارة الفقاعات', type: 'number', min: 0, max: 30, value: val('bubbleRadius', '14') },
            { key: 'darkMode', label: 'الوضع الليلي افتراضياً', type: 'toggle', value: val('darkMode', '0') },
          ],
        },
      ],
    };
  },
  store: () => {
    const d = shopCatalog();
    const sales = store.raw().prepare('SELECT p.id, p.code, p.kind, p.name, p.price, p.ts, u.name AS userName, u.avatar AS userAvatar FROM purchases p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 200')
      .all()
      .map((r) => ({ id: r.id, user: { name: r.userName || '—', avatar: r.userAvatar || '' }, name: r.name, code: r.code, kind: r.kind, price: r.price, date: Math.floor(Number(r.ts) / 1000) }));
    return {
      sales,
      items: d.items || [],
      looks: (d.items || []).filter((x) => x.kind === 'frame'),
      packs: (d.items || []).filter((x) => x.kind === 'pack'),
      sections: d.sections || [],
    };
  },
  tiers: () => tiersPayload(),
  sales: () => ({
    sales: store.raw().prepare('SELECT p.id, p.code, p.kind, p.name, p.price, p.ts, u.name AS userName, u.avatar AS userAvatar FROM purchases p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 500')
      .all()
      .map((r) => ({ id: r.id, user: { name: r.userName || '—', avatar: r.userAvatar || '' }, name: r.name, code: r.code, kind: r.kind, price: r.price, date: r.ts })),
  }),
  gifts: () => {
    let gifts = [];
    try {
      const raw = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'gifts.json'), 'utf8'));
      gifts = Array.isArray(raw) ? raw : (Array.isArray(raw && raw.gifts) ? raw.gifts : []);
    } catch { gifts = []; }
    const names = [];
    for (const g of gifts) {
      const c = g && g.cat ? String(g.cat) : '';
      if (c && !names.includes(c)) names.push(c);
    }
    const categories = names.map((name, i) => ({ id: i + 1, name }));
    const byName = new Map(categories.map((c) => [c.name, c.id]));
    const rows = gifts.map((g) => ({ ...g, catId: byName.get(String(g && g.cat ? g.cat : '')) || 0 }));
    return { gifts: rows, categories, items: rows };
  },
  staff: () => {
    const rows = store.raw().prepare('SELECT * FROM users WHERE rank >= 70 AND rank <> 999 ORDER BY rank DESC, id').all();
    const members = rows.map((r) => ({ ...publicUser(r), grants: [] }));
    return { staff: members, members };
  },
  fakes: () => ({ fakes: [], list: [], rooms: store.rooms(), total: 0 }),
  words: () => ({ words: [] }),
  live: (ctx) => {
    const snap = (ctx && ctx.adminLive && ctx.adminLive.snapshot()) || { casts: [], speakers: [] };
    return { casts: snap.casts, speakers: snap.speakers, live: [...snap.casts, ...snap.speakers], streams: [] };
  },
  // طلبات التوثيق — الواجهة بتقرا fee/months/pending.length
  // طلبات التوثيق — طلبات حقيقية من الأعضاء + الموثّقون فعلاً
  verify: () => {
    let reqs = [];
    try { const v = JSON.parse(store.getSetting('verify_requests', '[]')); reqs = Array.isArray(v) ? v : []; } catch { reqs = []; }
    const db = store.raw();
    const verified = db.prepare('SELECT * FROM users WHERE verified = 1').all()
      .map((u) => ({ user: publicUser(u), until: Number(u.verified_until || 0) }));
    return {
      pending: reqs.map((r) => ({ id: r.id, user: publicUser(store.userById(r.userId) || { id: r.userId, name: '—' }), fee: Number(r.fee || 0), created: Math.floor(Number(r.at || 0) / 1000) })),
      verified,
      members: [],
      fee: Number(store.getSetting('verify_fee', '100') || 0),
      months: Number(store.getSetting('verify_months', '1') || 1),
    };
  },
  fortban: () => ({ bans: [], links: [], attempts: [] }),
  announcements: (ctx) => {
    const list = ctx.announces || (ctx.announces = []);
    return { items: list.slice().reverse().map((x) => ({ ...x, from: x.from || { name: x.fromName || 'الإدارة' } })) };
  },
  'auto-messages': () => {
    let items = [];
    try { const v = JSON.parse(store.getSetting('auto_messages', '[]')); items = Array.isArray(v) ? v : []; } catch { items = []; }
    return { items, messages: items };
  },
  filters: () => {
    const raw = (k) => {
      try { const v = JSON.parse(store.getSetting('filter_' + k, '[]')); return Array.isArray(v) ? v : []; } catch { return []; }
    };
    const words = [];
    for (const type of ['word', 'spam', 'username', 'email']) {
      for (const w of raw(type)) words.push({ id: type + ':' + String(w), type, word: String(w) });
    }
    const ips = raw('ips').map((b) => ({ id: String(b && b.ip || b), ip: String(b && b.ip || b), name: String(b && b.name || '') }));
    return { words, ips, word: raw('word'), spam: raw('spam'), username: raw('username'), email: raw('email'), filters: [], items: [] };
  },
  // معلومات الترخيص — بيانات حقيقية عن النسخة اللي شغالة، مش أرقام مزوّرة
  licence: (ctx) => {
    let version = '2.0.0';
    try { version = require('../package.json').version || version; } catch { /* */ }
    let install = '';
    try { install = require('node:crypto').createHash('sha1').update(String(store.counts().users) + '|' + String(process.env.RENDER_SERVICE_ID || 'local')).digest('hex').slice(0, 16); } catch { /* */ }
    return {
      licence: { name: 'سوالف', version },
      version,
      title: 'تعمل — تشغيل ذاتي بدون مفتاح ترخيص خارجي',
      state: 'active',
      customer: '',
      domain: String((ctx && ctx.host) || ''),
      expires: 0,
      code: '',
      install,
      checked: Math.floor(Date.now() / 1000),
      items: [],
      logs: [],
    };
  },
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
      canDelete: row.id !== 1 && Number(row.rank) < 100 && (!user || row.id !== user.id),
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
      tiers: TIER_KEYS.slice(),
      level: { level: Number(row.level || 1), xp: Number(row.xp || 0) },
      held: store.listPurchases(row.id).map((p) => p.code),
    });
  }
  if (req.method === 'GET' && mIp) {
    const row = store.userById(Number(mIp[1]));
    if (!row) return send(res, 404, { error: 'user_not_found' });
    return send(res, 200, { target: publicUser(row), ips: [] });
  }
  // تشخيص: العنوان اللي السيرفر شايفه للطلب ده (بيستخدمه الأدمن في الحظر)
  if (req.method === 'GET' && part === 'client-ip') {
    return send(res, 200, { ip: clientIp(req), cf: String(req.headers['cf-connecting-ip'] || ''), xff: String(req.headers['x-forwarded-for'] || '') });
  }
  if (req.method === 'POST') {
    const body = await readBody(req);
    if (mId && !body.id && !body.userId) body.id = Number(mId[1]);
    const action = String(body.action || '');
    const done = (extra) => {
      logAdmin(user, part, action || part, body);
      return send(res, 200, { ok: true, part, action, ...extra });
    };

    // التوثيق: قبول/رفض طلب، وحفظ الرسوم والمدة
    if (part === 'verify' || /^verify\/\d+$/.test(part)) {
      const list = () => { try { const v = JSON.parse(store.getSetting('verify_requests', '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
      const save = (v) => store.setSetting('verify_requests', JSON.stringify(v.slice(0, 200)));
      const reqId = /^verify\/(\d+)$/.test(part) ? Number(part.split('/')[1]) : Number(body.id || 0);
      if (reqId) {
        const reqs = list();
        const at = reqs.findIndex((r) => Number(r.id) === reqId);
        if (at < 0) return send(res, 404, { error: 'request_not_found' });
        const req = reqs[at];
        const target = store.userById(Number(req.userId));
        if (body.approve) {
          if (target) { store.setVerified(Number(req.userId), true); store.notify(Number(req.userId), 'verify', 'تم توثيق حسابك'); }
        } else if (target) {
          if (Number(req.fee) > 0) store.addGold(Number(req.userId), Number(req.fee));
          store.notify(Number(req.userId), 'verify', 'رُفض طلب التوثيق وأُعيدت الرسوم');
        }
        reqs.splice(at, 1);
        save(reqs);
        return done({ approved: !!body.approve, userId: req.userId });
      }
      if (body.fee !== undefined) store.setSetting('verify_fee', String(Math.max(0, Math.trunc(Number(body.fee) || 0))));
      if (body.months !== undefined) store.setSetting('verify_months', String(Math.max(1, Math.trunc(Number(body.months) || 1))));
      return done({ fee: Number(store.getSetting('verify_fee', '100') || 0), months: Number(store.getSetting('verify_months', '1') || 1) });
    }
    // الرسائل التلقائية: إضافة/حفظ/حذف/إرسال فوري
    if (part === 'auto-messages' || /^auto-messages\/\d+\/(send|delete)$/.test(part)) {
      const load = () => { try { const v = JSON.parse(store.getSetting('auto_messages', '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
      const save = (v) => store.setSetting('auto_messages', JSON.stringify(v.slice(0, 100)));
      const m = /^auto-messages\/(\d+)\/(send|delete)$/.exec(part);
      if (m) {
        const id = Number(m[1]);
        const items = load();
        const at = items.findIndex((x) => Number(x.id) === id);
        if (at < 0) return send(res, 404, { error: 'not_found' });
        if (m[2] === 'delete') {
          items.splice(at, 1);
          save(items);
          return done({ deleted: id });
        }
        // إرسال فوري للغرف اللي فيها أحد
        if (ctx.autoSend) ctx.autoSend(items[at]);
        return done({ sent: id });
      }
      const body2 = body || {};
      const items = load();
      const id = Number(body2.id || 0);
      const row = {
        id: id || Date.now(),
        roomId: Number(body2.roomId || 0),
        text: String(body2.text || '').trim().slice(0, 300),
        color: String(body2.color || '').slice(0, 20),
        every: Math.max(1, Math.min(1440, Number(body2.every) || 10)),
        active: body2.active === undefined ? true : !!body2.active,
      };
      if (!row.text) return send(res, 400, { error: 'empty' });
      const at = items.findIndex((x) => Number(x.id) === id);
      if (at >= 0) items[at] = { ...items[at], ...row }; else items.unshift(row);
      save(items);
      return done({ items });
    }
    // المايك والبث الآن: إنزال عن المايك / إيقاف البث
    if (part === 'live/stop') {
      const kind = String(body.kind || 'mic');
      const roomId = Number(body.roomId || 0);
      const userId = Number(body.userId || 0);
      if (!roomId || !userId) return send(res, 400, { error: 'bad_target' });
      if (kind === 'cast') {
        if (ctx.adminLive) ctx.adminLive.stopCast(roomId, userId);
        return done({ stopped: 'cast', roomId, userId });
      }
      if (ctx.adminLive) ctx.adminLive.dropSeat(roomId, userId);
      return done({ stopped: 'mic', roomId, userId });
    }
    // الإعلانات: إرسال للجميع + حذف — الواجهة بتبعت {text} أو {remove:id}
    if (part === 'announcements') {
      const list = ctx.announces || (ctx.announces = []);
      if (body.remove !== undefined || body.id !== undefined && body.text === undefined) {
        const id = Number(body.remove ?? body.id ?? 0);
        const at = list.findIndex((x) => Number(x.id) === id);
        if (at >= 0) list.splice(at, 1);
        store.setSetting('announcements', JSON.stringify(list.slice(0, 50)));
        if (ctx.io) ctx.io.emit('announce:removed', { id });
        return done({ id });
      }
      const text = String(body.text || '').trim().slice(0, Number(require('./config').SITE.announceMax || 300));
      if (!text) return send(res, 400, { error: 'empty' });
      const item = { id: Date.now(), text, date: Math.floor(Date.now() / 1000), from: { name: (user && user.name) || 'الإدارة' } };
      list.unshift(item);
      list.length = Math.min(list.length, 50);
      store.setSetting('announcements', JSON.stringify(list));
      if (ctx.io) ctx.io.emit('announce:new', item);
      return done({ item });
    }
    // فلتر الكلمات وحظر العناوين — نفس أفعال اللوحة
    if (part === 'filters') {
      const TYPES = ['word', 'spam', 'username', 'email'];
      const list = (k) => { try { const v = JSON.parse(store.getSetting('filter_' + k, '[]')); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
      const save = (k, arr) => store.setSetting('filter_' + k, JSON.stringify(arr.slice(0, 500)));
      const listRaw = (k) => { try { const v = JSON.parse(store.getSetting('filter_' + k, '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
      if (action === 'addWord') {
        const type = TYPES.includes(String(body.type)) ? String(body.type) : 'word';
        const word = String(body.word || '').trim().slice(0, 60);
        if (word.length < 2) return send(res, 400, { error: 'bad_word' });
        const arr = list(type);
        if (!arr.some((w) => w.toLowerCase() === word.toLowerCase())) arr.unshift(word);
        save(type, arr);
        return done();
      }
      if (action === 'removeWord') {
        const id = String(body.id || '');
        const [type, ...rest] = id.split(':');
        const word = rest.join(':');
        const t = TYPES.includes(type) ? type : 'word';
        save(t, list(t).filter((w) => w !== word));
        return done();
      }
      if (action === 'addIp') {
        const ip = String(body.ip || '').trim().slice(0, 45).replace(/^::ffff:/, '');
        const ok = /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) || /^[0-9a-fA-F:]{6,45}$/.test(ip);
        if (!ok) return send(res, 400, { error: 'bad_ip' });
        const arr = listRaw('ips').filter((b) => String(b && b.ip || b) !== ip);
        arr.unshift({ ip, name: String(body.name || ''), ts: Date.now() });
        save('ips', arr);
        return done();
      }
      if (action === 'removeIp') {
        const ip = String(body.id || body.ip || '');
        save('ips', listRaw('ips').filter((b) => String(b && b.ip || b) !== ip));
        return done();
      }
    }
    // كتم عضو من إدارة الأعضاء
    if ((part === 'members' || part === 'users') && (action === 'mute' || action === 'unmute')) {
      const id = Number(body.userId || body.id || 0);
      if (!id) return send(res, 400, { error: 'bad_user' });
      const hours = Math.max(0, Number(body.hours ?? 1) || 0);
      store.setSetting('mute:' + id, String(action === 'mute' ? Date.now() + hours * 3600 * 1000 : 0));
      return done({ muted: action === 'mute', until: action === 'mute' ? Date.now() + hours * 3600 * 1000 : 0 });
    }

    // إعدادات: أي مفتاح يتبعت بيتحفظ في settings (الشات/الغرف/الرسائل/الشحن)
    if (part === 'settings' || part === 'shop' || part === 'chat' || part === 'messages') {
      if (action === 'save' || action === 'topup' || action === 'set') {
        const skip = new Set(['action', 'part']);
        for (const [k, v] of Object.entries(body)) {
          if (skip.has(k)) continue;
          const val = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v).slice(0, 4000);
          store.setSetting(k, val);
        }
        applySiteSettings();
        return done({ settings: store.settings() });
      }
    }
    // العضويات: حفظ إعداداتها (الاسم/الترتيب/الأيقونة/الامتيازات)
    if (part === 'tiers') {
      const incoming = body.tiers && typeof body.tiers === 'object' ? body.tiers : body;
      const clean = {};
      for (const key of TIER_KEYS) {
        const s = incoming && incoming[key];
        if (!s || typeof s !== 'object') continue;
        clean[key] = {
          name: String(s.name || TIER_BASE[key].name).slice(0, 20),
          order: Number(s.order || TIER_BASE[key].order),
          icon: String(s.icon || TIER_BASE[key].icon),
          perks: Array.isArray(s.perks) ? s.perks.map(String).slice(0, 200) : [],
        };
      }
      store.setSetting('tiers', JSON.stringify(clean));
      return done(tiersPayload());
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
  return send(res, 200, fn({ ...ctx, search: url.searchParams }));
}

module.exports = { handleAdmin, applySiteSettings };
// restart-proof 1798843848
