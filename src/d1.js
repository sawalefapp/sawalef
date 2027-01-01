'use strict';
/* حفظ دائم على Cloudflare D1 — لقطة حالة (snapshot) في جدول صغير.
   ليه لقطة مش journal: الحالة صغيرة (حسابات، غرف، رسائل، إشعارات)، واللقطة أبسط
   وأقل عرضة للخطأ من إعادة تشغيل سجل كامل. لو الإعداد مش موجود، السيرفر بيشتغل
   محليًا عادي (بس من غير ضمان بعد إعادة التشغيل) وبيقول كده في اللوج. */

const ACCOUNT = process.env.CF_ACCOUNT_ID || '';
const DB_ID = process.env.CF_D1_DATABASE_ID || '';
const TOKEN = process.env.CF_API_TOKEN || '';
const TABLE = process.env.D1_TABLE || 'sawalef_v2_state';
const BASE = process.env.D1_BASE_URL || 'https://api.cloudflare.com/client/v4';

const enabled = !!(ACCOUNT && DB_ID && TOKEN);

async function query(sql, params = []) {
  const res = await fetch(`${BASE}/accounts/${ACCOUNT}/d1/database/${DB_ID}/query`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ sql, params }),
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!res.ok || !body || body.success === false) {
    throw new Error(`d1 http ${res.status}: ${String(body ? JSON.stringify(body.errors || body) : text).slice(0, 300)}`);
  }
  return body.result || [];
}

async function ensure() {
  if (!enabled) return false;
  await query(`CREATE TABLE IF NOT EXISTS ${TABLE} (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at INTEGER NOT NULL)`);
  return true;
}

async function save(key, value) {
  if (!enabled) return;
  const json = JSON.stringify(value);
  await query(
    `INSERT INTO ${TABLE} (k, v, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at`,
    [key, json, Date.now()],
  );
}

async function load(key) {
  if (!enabled) return null;
  const rows = await query(`SELECT v FROM ${TABLE} WHERE k = ?`, [key]);
  const first = Array.isArray(rows) && rows[0] && Array.isArray(rows[0].results) ? rows[0].results[0] : null;
  if (!first || !first.v) return null;
  try { return JSON.parse(first.v); } catch { return null; }
}

module.exports = { enabled, ensure, save, load, table: TABLE };
