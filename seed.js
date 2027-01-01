'use strict';
// Seed data for a fresh install: rooms, a few accounts, a real conversation.
// Usage:  node seed.js            (adds only if the database is empty)
//         node seed.js --reset    (deletes the database first — stop the server)
const fs = require('node:fs');
const path = require('node:path');
const { Store } = require('./src/db');
const { hashPassword, slugify } = require('./src/util');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'chat.db');
const reset = process.argv.includes('--reset');

if (reset) {
  for (const f of [DB_FILE, DB_FILE + '-wal', DB_FILE + '-shm']) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  console.log('تم حذف قاعدة البيانات القديمة.');
}

const store = new Store(DB_FILE);
const existing = store.prep('SELECT COUNT(*) c FROM rooms').get().c;
if (existing > 0 && !reset) {
  console.log(`في ${existing} غرفة بالفعل — مش هضيف تاني. استخدم --reset لو عايز تبدأ من الأول.`);
  process.exit(0);
}

const PASSWORD = process.env.SEED_PASSWORD || 'sawalef123';
const now = Date.now();
const MIN = 60 * 1000;

function account(username, nick, color, gender = 'x') {
  const found = store.getIdentityByUsername(username);
  if (found) return found;
  const ident = store.createAccount({
    username, password_hash: hashPassword(PASSWORD), nickname: nick, gender, color,
  });
  return ident;
}

function room(name, topic, { slug: wanted = '', owner = null, password = null, slowmode = 0 } = {}) {
  let slug = wanted || slugify(name);
  let n = 2;
  while (store.getRoom(slug)) slug = `${slugify(name)}-${n++}`;
  return store.createRoom({
    name, slug, topic,
    password_hash: password ? hashPassword(password) : null,
    owner_id: owner, slowmode,
  });
}

const maryam = account('maryam', 'مريم', '#f472b6', 'f');
const ahmed = account('ahmed', 'أحمد', '#6c8cff', 'm');
const sara = account('sara', 'سارة', '#34d399', 'f');
const khaled = account('khaled', 'خالد', '#fbbf24', 'm');
const nour = account('nour', 'نور', '#a78bfa', 'f');

const general = room('الرئيسية', 'كلام في كل حاجة — أهلاً بيكم', { slug: 'general', owner: maryam.id });
const dev = room('البرمجة', 'كود، أدوات، ومشاريع', { slug: 'dev', owner: ahmed.id });
const sport = room('كورة', 'ماتشات وتحليلات', { slug: 'sport', owner: khaled.id });
const cinema = room('أفلام ومسلسلات', 'اللي اتفرجت عليه', { slug: 'cinema', owner: sara.id });
const vip = room('غرفة الإدارة', 'غرفة مقفولة بكلمة سر', { slug: 'vip', owner: maryam.id, password: 'sawalef123', slowmode: 5 });

store.setRole(general.id, ahmed.id, 'mod');

const script = [
  [general, maryam, 'صباح الخير يا جماعة ', 220],
  [general, ahmed, 'صباح الفل، إيه الأخبار؟', 218],
  [general, sara, 'أنا لسه صاحية، النهاردة أجازة عندي أخيرًا ', 214],
  [general, nour, 'أهلاً بيكم، أنا جديدة هنا.. إزاي أبدأ؟', 210],
  [general, maryam, 'أهلاً نور  اختاري غرفة من القايمة وابدئي اتكلمي عادي، مفيش تسجيل ولا أي حاجة', 208],
  [general, khaled, 'أنا شغال على حاجة جديدة في المشروع، هوريكم لما تخلص', 200],
  [general, ahmed, 'قولي بس لو محتاج مساعدة في أي حاجة', 198],
  [general, sara, 'حد عنده اقتراح لفيلم نتفرج عليه بليل؟', 120],
  [general, nour, 'فيلم أجنبي ولا عربي؟', 116],
  [general, maryam, 'خلينا نتفق على حاجة خفيفة، يوم طويل ورانا ', 60],
  [general, khaled, 'أنا مع أي حاجة فيها أكشن ', 30],
  [general, ahmed, 'خلاص اتفقنا، هجهز القايمة وأبعتهالكم هنا', 12],
  [dev, ahmed, 'حد جرب WebSocket في مشروع صغير؟ أسرع بكتير من الـ polling', 180],
  [dev, khaled, 'أيوه، وخصوصًا لو الرسايل كتير. الفرق واضح في الأداء', 174],
  [dev, maryam, 'وبيوفر سيرفر كمان، مش محتاج طلبات كل ثانية', 170],
  [sport, khaled, 'الماتش بكرة الساعة 9، حد هيتفرج؟', 150],
  [sport, ahmed, 'أنا معاك، هجيب العشاء وأجي', 140],
  [cinema, sara, 'شفت مسلسل جديد تحفته، هحكيلكم عليه بكرة', 90],
  [vip, maryam, 'الغرفة دي للمشرفين بس، كلمة السر معروفة للفريق', 45],
];

for (const [r, ident, body, minutesAgo] of script) {
  const ts = now - minutesAgo * MIN;
  const info = store.prep('INSERT INTO messages(room_id, identity_id, nickname, body, created_at) VALUES(?,?,?,?,?)')
    .run(r.id, ident.id, ident.nickname, body, ts);
  void info;
}

store.addPm({
  from_id: maryam.id, to_id: ahmed.id, from_nick: 'مريم', to_nick: 'أحمد',
  body: 'شوفت الرسالة اللي بعتهالك في البرمجة؟',
});
store.addPm({
  from_id: ahmed.id, to_id: maryam.id, from_nick: 'أحمد', to_nick: 'مريم',
  body: 'أيوه، هرد عليك حالاً ',
});

store.addAudit({
  room_id: general.id, actor_id: ahmed.id, actor_nick: 'أحمد',
  action: 'appoint', target_id: null, target_nick: 'أحمد', detail: 'mod',
});

console.log('تم تجهيز البيانات:');
console.log(`  غرف: ${store.listRooms().length}`);
console.log(`  حسابات: ${store.countAccounts()} (كلمة السر: ${PASSWORD})`);
console.log(`  رسايل: ${store.prep('SELECT COUNT(*) c FROM messages').get().c}`);

// Showcase members for the member list (labelled as demo accounts in the UI).
const DEMO = [
  ['سالم', 'm'], ['أبو فضل', 'm'], ['هدى', 'f'], ['كريم', 'm'], ['دعاء', 'f'],
  ['ليان', 'f'], ['سارة', 'f'], ['بدر', 'm'], ['ريان', 'm'], ['تيسير', 'm'],
  ['عبدالله', 'm'], ['منى', 'f'], ['هدير', 'f'], ['ياسين', 'm'], ['طمطم', 'm'],
];
const COLORS = ['#e6b8a2','#9ec5fe','#f7b6c8','#b9e2c1','#d9c2f0','#ffd79a','#a7d8e8'];
// أفاتارات الحسابات التجريبية: صور من رسمنا (tools/make-avatars.js)، مش صور المرجع
const { execFileSync } = require('node:child_process');
let demoAvatars = [];
try {
  demoAvatars = JSON.parse(execFileSync(process.execPath, [path.join(__dirname, 'tools', 'make-avatars.js'), DATA_DIR, String(DEMO.length)], { encoding: 'utf8' }));
} catch (err) {
  console.log('  تحذير: أفاتارات التجربة ماتولّدتش (' + err.message.split('\n')[0] + ')');
}
const demoMembers = DEMO.map(([nick, gender], i) => ({
  uid: `demo-${i + 1}`, nick, gender, color: COLORS[i % COLORS.length],
  avatar: demoAvatars[i] || '',
}));
fs.writeFileSync(path.join(DATA_DIR, 'demo-members.json'), JSON.stringify(demoMembers, null, 2));

console.log(`  غرفة مقفولة: ${vip.slug} بكلمة سر ${'sawalef123'}`);
