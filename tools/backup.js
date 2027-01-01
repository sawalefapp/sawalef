#!/usr/bin/env node
'use strict';
// نسخة احتياطية آمنة وقاعدة البيانات شغالة:
//   node tools/backup.js [DATA_DIR] [OUT_DIR]
// بيستخدم VACUUM INTO (نسخة متسقة من غير ما توقف السيرفر)، وبعدها بيطبع
// الملفات التانية اللي لازم تتنسخ معاها (الأفاتارات + باسورد الأدمن).
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dataDir = process.argv[2] || process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const outDir = process.argv[3] || path.join(dataDir, 'backups');
const dbPath = path.join(dataDir, 'chat.db');

if (!fs.existsSync(dbPath)) {
  console.error('مفيش قاعدة بيانات على ' + dbPath);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const target = path.join(outDir, 'chat-' + stamp + '.db');

const db = new DatabaseSync(dbPath);
try {
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
} finally {
  db.close();
}
const size = fs.statSync(target).size;
console.log('✅ نسخة القاعدة: ' + target + ' (' + Math.round(size / 1024) + ' KB)');

const avatars = path.join(dataDir, 'avatars');
if (fs.existsSync(avatars)) {
  const n = fs.readdirSync(avatars).length;
  console.log('   معاها: ' + avatars + ' (' + n + ' ملف)');
} else {
  console.log('   مفيش مجلد أفاتارات لسه');
}
const pw = path.join(dataDir, 'admin-password.txt');
if (fs.existsSync(pw)) console.log('   معاها: ' + pw + ' (باسورد الأدمن الأول — سيبها في مكان آمن)');
console.log('\nللاسترجاع: وقف السيرفر، حط الملف مكان ' + dbPath + '، امسح chat.db-wal و chat.db-shm، شغّل السيرفر.');
