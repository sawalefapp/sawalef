'use strict';
/* إعدادات الموقع — نفس الشكل اللي الواجهة بتقراه من /api/site. */
const SITE = {
  title: 'سوالف',
  description: 'دردشة عربية كتابية وصوتية، بغرف ورسائل خاصة وهدايا وعضويات.',
  allowGuest: true,
  allowRegistration: true,
  maxUsername: 18,
  mediaUrl: '/media',
  perms: {
    useWallet: true,
    useGift: true,
    avatar: 0,
    upload: { chat: 50, private: 1, maxMb: 5 },
    style: { nameColor: 0, nameGrad: 100, nameNeon: 100, nameFont: 0, textColor: 0, textGrad: 100, textNeon: 100, textFont: 0 },
  },
  stories: true,
  visits: false,
  maxRooms: 3,
  messageMax: 118,
  storiesRank: 1,
  speaker: { protect: true, rank: 90 },
  theme: { main: '', chatBg: '' },
  painterRank: 1,
  youtubeSearch: 1,
  maint: null,
  chatDesign: 'current',
  skin: 'base',
  tiers: {
    vip: { name: 'VIP', icon: 'nx_row_purple.svg', order: 3, perks: [] },
    premium: { name: 'Premium', icon: 'nx_row_star.svg', order: 2, perks: [] },
    plus: { name: 'Plus', icon: 'nx_row_plus.svg', order: 1, perks: [] },
  },
};

const ROOMS = [
  { id: 1, name: 'الغرفة العامة', description: 'ملتقى الجميع، أهلاً بكم', topic: '', icon: '/media/room_icon/codely-customers.svg', maxUsers: 0, pinned: true, kind: 'default', mics: true, micOn: false, micSeats: 4, micRank: 0, micStyle: 'strip', micClosed: [], songs: false, cast: 'both', castStart: 0, castWatch: 0 },
  { id: 2, name: 'نادي الأعضاء', description: 'لأعضاء الموقع المسجلين', topic: '', icon: '/media/room_icon/codely-members.svg', maxUsers: 0, pinned: false, kind: 'default', mics: true, micOn: false, micSeats: 4, micRank: 1, micStyle: 'strip', micClosed: [], songs: false, cast: 'both', castStart: 0, castWatch: 0 },
  { id: 3, name: 'الموسيقى والأفلام', description: 'شارك اللي بتسمعه وتتفرج عليه', topic: '', icon: '/media/room_icon/codely-media.svg', maxUsers: 0, pinned: false, kind: 'default', mics: false, micOn: false, micSeats: 0, micRank: 0, micStyle: 'strip', micClosed: [], songs: true, cast: 'both', castStart: 0, castWatch: 0 },
  { id: 4, name: 'البث المباشر', description: 'كاميرات مباشرة', topic: '', icon: '/media/room_icon/codely-broadcast.svg', maxUsers: 0, pinned: false, kind: 'default', mics: false, micOn: false, micSeats: 0, micRank: 0, micStyle: 'strip', micClosed: [], songs: false, cast: 'both', castStart: 0, castWatch: 0 },
  { id: 5, name: 'الغرفة الصوتية', description: 'مقاعد مايك', topic: '', icon: '/media/room_icon/codely-conference.svg', maxUsers: 0, pinned: false, kind: 'voice', mics: true, micOn: true, micSeats: 6, micRank: 0, micStyle: 'seats', micClosed: [], songs: false, cast: 'none', castStart: 0, castWatch: 0 },
  { id: 6, name: 'غرفة الجوال', description: 'خفيفة وسريعة', topic: '', icon: '/media/room_icon/codely-mobile.svg', maxUsers: 0, pinned: false, kind: 'default', mics: false, micOn: false, micSeats: 0, micRank: 0, micStyle: 'strip', micClosed: [], songs: false, cast: 'both', castStart: 0, castWatch: 0 },
];

const PAGES = {
  about: { title: 'من نحن', body: 'سوالف منصة دردشة عربية: غرف كتابية وصوتية، رسائل خاصة، هدايا وعضويات، وإدارة كاملة.' },
  features: { title: 'المميزات', body: 'غرف كتابية وصوتية، رسائل خاصة، حائط وحالات، هدايا ومتجر، رتب وعضويات، إدارة كاملة.' },
  memberships: { title: 'العضويات', body: 'عضوية Plus وPremium وVIP — كل مستوى بيمنحك ميزات في المتجر والظهور.' },
  privacy: { title: 'سياسة الخصوصية', body: 'بنحفظ أقل قدر من البيانات اللازمة لتشغيل الشات، ومش بنشاركها مع طرف ثالث.' },
  terms: { title: 'شروط الاستخدام', body: 'استخدم الشات باحترام. الإدارة لها حق الحظر أو الكتم عند الإخلال.' },
  contact: { title: 'تواصل معنا', body: 'اكتب لنا من النموذج هنا وهنرد عليك في أقرب وقت.' },
};

// نصوص اللوحة بتقرا الأرقام دي مباشرة
SITE.announceHours = 24;
SITE.announceMax = 300;

module.exports = { SITE, ROOMS, PAGES };
