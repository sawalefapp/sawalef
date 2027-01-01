'use strict';
// Seeds a brand-new (empty) database through the normal Store path, so every
// statement also lands in the durable journal. A fresh deploy restores nothing
// but still comes up populated, and the seed survives the next restart.
const { hashPassword, slugify } = require('./util');

const PASSWORD = process.env.SEED_PASSWORD || 'sawalef123';
const MIN = 60 * 1000;

function seedIfEmpty(store, log = () => {}) {
  const rooms = store.prep('SELECT COUNT(*) AS c FROM rooms').get().c;
  if (rooms > 0) return { seeded: false, rooms };

  const now = Date.now();
  const account = (username, nick, color, gender) => {
    const found = store.getIdentityByUsername(username);
    if (found) return found;
    return store.createAccount({ username, password_hash: hashPassword(PASSWORD), nickname: nick, gender, color });
  };
  const room = (name, topic, { slug, owner = null, password = null, slowmode = 0 } = {}) => {
    let s = slug || slugify(name);
    let n = 2;
    while (store.getRoom(s)) s = `${slugify(name)}-${n++}`;
    return store.createRoom({ name, slug: s, topic, password_hash: password ? hashPassword(password) : null, owner_id: owner, slowmode });
  };

  const maryam = account('maryam', 'مريم', '#f472b6', 'f');
  const ahmed = account('ahmed', 'أحمد', '#6c8cff', 'm');
  const sara = account('sara', 'سارة', '#34d399', 'f');
  const khaled = account('khaled', 'خالد', '#fbbf24', 'm');
  const nour = account('nour', 'نور', '#a78bfa', 'f');

  const general = room('الرئيسية', 'كلام في كل حاجة — أهلاً بيكم', { slug: 'general', owner: maryam.id });
  const dev = room('البرمجة', 'كود، أدوات، ومشاريع', { slug: 'dev', owner: ahmed.id });
  const sport = room('كورة', 'ماتشات وتحليلات', { slug: 'sport', owner: khaled.id });
  const cinema = room('أفلام ومسلسلات', 'اللي اتفرجت عليه', { slug: 'cinema', owner: sara.id });
  const vip = room('غرفة الإدارة', 'غرفة مقفولة بكلمة سر', { slug: 'vip', owner: maryam.id, password: PASSWORD, slowmode: 5 });
  store.setRole(general.id, ahmed.id, 'mod');

  const script = [
    [general, maryam, 'صباح الخير يا جماعة ', 220], [general, ahmed, 'صباح الفل، إيه الأخبار؟', 218],
    [general, sara, 'أنا لسه صاحية، النهاردة أجازة عندي أخيرًا ', 214], [general, nour, 'أهلاً بيكم، أنا جديدة هنا.. إزاي أبدأ؟', 210],
    [general, maryam, 'أهلاً نور  اختاري غرفة من القايمة وابدئي اتكلمي عادي', 208], [general, khaled, 'أنا شغال على حاجة جديدة في المشروع', 200],
    [dev, ahmed, 'حد جرب WebSocket في مشروع صغير؟', 180], [dev, khaled, 'أيوه، وخصوصًا لو الرسايل كتير', 174],
    [sport, khaled, 'الماتش بكرة الساعة 9، حد هيتفرج؟', 150], [cinema, sara, 'شفت مسلسل جديد تحفته', 90],
    [vip, maryam, 'الغرفة دي للمشرفين بس', 45],
  ];
  for (const [r, ident, body, minutesAgo] of script) {
    store.prep('INSERT INTO messages(room_id, identity_id, nickname, body, created_at) VALUES(?,?,?,?,?)')
      .run(r.id, ident.id, ident.nickname, body, now - minutesAgo * MIN);
  }
  log('seed_done', { rooms: 5, accounts: store.countAccounts() });
  return { seeded: true, rooms: 5 };
}

module.exports = { seedIfEmpty };
