#!/usr/bin/env node
// Seed a database from docs/measure fixture so our page renders the reference's content.
const fs = require('node:fs');
const path = require('node:path');
const { Store } = require('/workspace/chat-v1/src/db.js');
const dataDir = process.argv[2];
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixture.json'), 'utf8'));
// جنس كل عضو في الغرفة التجريبية (المرجع مختلط: ذكور وإناث)
const GENDER = { 'سالم': 'm', 'أبو فيصل': 'm', 'رهف': 'f', 'كريم': 'm', 'جود': 'f', 'تالا': 'f',
  'ليان': 'f', 'سارة': 'f', 'يزن': 'm', 'جُـمَـــــانْ': 'f', 'زيد': 'm', 'برو': 'm', 'ثيي': 'f', 'ضيف': 'm' };
fs.mkdirSync(path.join(dataDir, 'avatars'), { recursive: true });
const store = new Store(path.join(dataDir, 'chat.db'));
let room = store.listRooms().find((r) => r.slug === fixture.room.slug);
if (!room) room = store.createRoom({ slug: fixture.room.slug, name: fixture.room.name, topic: fixture.room.topic, owner_id: null });
store.prep('DELETE FROM messages WHERE room_id = ?').run(room.id);
const identities = new Map();
for (const nick of fixture.members) {
  let ident = store.findIdentityByNickname ? store.findIdentityByNickname(nick) : null;
  const gender = GENDER[nick] || 'm';
  if (!ident) ident = store.createIdentity({ nickname: nick, gender, color: '#8aa2b6' });
  else store.updateProfile(ident.id, { gender });
  identities.set(nick, ident.id);
}
for (const row of fixture.rows) {
  if (row.kind === 'system') {
    store.addMessage({ room_id: room.id, identity_id: 'system', nickname: 'النظام', body: row.body, kind: 'system' });
  } else {
    store.addMessage({ room_id: room.id, identity_id: identities.get(row.nick) || 'x', nickname: row.nick, body: row.body, kind: 'user' });
  }
}
let fixtureAvatars = [];
try {
  fixtureAvatars = JSON.parse(require('node:child_process').execFileSync(process.execPath,
    [path.join(__dirname, 'make-avatars.js'), dataDir, String(fixture.members.length)], { encoding: 'utf8' }));
} catch (err) { /* الأفاتارات اختيارية */ }
fs.writeFileSync(path.join(dataDir, 'demo-members.json'), JSON.stringify(
  fixture.members.map((n, i) => ({ uid: `demo-${i}`, nick: n, gender: GENDER[n] || 'm', color: '#8aa2b6', avatar: fixtureAvatars[i] || '', role: ['chief','owner','super','admin','mod'][i] || 'member' })), null, 1));
console.log('seeded', fixture.members.length, 'members', fixture.rows.length, 'rows in', room.slug);
