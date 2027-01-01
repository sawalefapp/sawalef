'use strict';
// Shared helpers that hub, rooms, messages, mod and admin all need.
// Kept in its own file so those modules never require each other in a cycle.

function rank(role) {
  return { chief: 6, owner: 5, super: 4, admin: 3, mod: 2, member: 0 }[role] ?? 0;
}

function fmtDuration(ms) {
  if (ms == null) return 'دائمًا';
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} ساعة`;
  return `${Math.round(h / 24)} يوم`;
}

function addTo(map, key, value) {
  let set = map.get(key);
  if (!set) { set = new Set(); map.set(key, set); }
  set.add(value);
}

function removeFrom(map, key, value) {
  const set = map.get(key);
  if (!set) return;
  set.delete(value);
  if (set.size === 0) map.delete(key);
}

function normalizeNick(n) {
  return String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || '';
}

module.exports = { rank, fmtDuration, addTo, removeFrom, normalizeNick, clientIp };

// رتبة رقمية على الحساب، بنفس عتبات المرجع: ضيف 0، عضو 1، بلَس 50،
// إشراف 70، بريميوم 90، أدمن 100، مالك 111، نظام 999.
const RANK_LEVELS = { guest: 0, member: 1, plus: 50, staff: 70, premium: 90, admin: 100, owner: 111, system: 999 };
const RANK_NAMES = [
  [999, 'نظام'], [111, 'المالك'], [100, 'أدمن'], [90, 'Premium'], [70, 'إشرافي'], [50, 'Plus'], [1, 'عضو'], [0, 'ضيف'],
];
const rankName = (n) => (RANK_NAMES.find(([min]) => (n || 0) >= min) || [0, 'ضيف'])[1];
const atLeast = (ident, level) => !!ident && (ident.rank || 0) >= level;

module.exports = { ...module.exports, RANK_LEVELS, rankName, atLeast };
