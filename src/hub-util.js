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
