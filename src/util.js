'use strict';
const crypto = require('node:crypto');

const ID_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

function id(prefix = '') {
  const bytes = crypto.randomBytes(10);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += ID_ALPHABET[bytes[i] % 36];
  return prefix ? prefix + '-' + s : s;
}

function token(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function now() {
  return Date.now();
}

// scrypt password hashing: "scrypt$<saltHex>$<hashHex>"
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, 32, { N: 16384, r: 8, p: 1 });
  return 'scrypt$' + salt.toString('hex') + '$' + hash.toString('hex');
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  let salt, expected;
  try {
    salt = Buffer.from(parts[1], 'hex');
    expected = Buffer.from(parts[2], 'hex');
  } catch {
    return false;
  }
  let got;
  try {
    got = crypto.scryptSync(String(password), salt, expected.length, { N: 16384, r: 8, p: 1 });
  } catch {
    return false;
  }
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

// Normalise user text: strip control chars (keep \n), collapse whitespace runs,
// trim, hard cap by code points. Nothing here is trusted downstream; escaping
// happens in the browser with textContent.
function cleanText(input, maxLen) {
  if (typeof input !== 'string') return '';
  let s = input.replace(/\r\n?/g, '\n');
  // strip C0/C1 control chars except newline and tab
  s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '');
  // strip bidi override / zero-width controls that let a message spoof layout
  s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
  s = s.replace(/[ \t]{2,}/g, ' ');
  s = s.replace(/\n{3,}/g, '\n\n');
  s = s.trim();
  const chars = Array.from(s);
  if (chars.length > maxLen) s = chars.slice(0, maxLen).join('');
  return s;
}

function cleanNickname(input, maxLen = 20) {
  if (typeof input !== 'string') return '';
  let s = input.normalize('NFC');
  s = s.replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
  s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  // no angle brackets or slashes: keeps mentions and markup unambiguous
  s = s.replace(/[<>\/\\]/g, '');
  const chars = Array.from(s);
  if (chars.length > maxLen) s = chars.slice(0, maxLen).join('');
  return s;
}

// Token bucket, per key. `rate` tokens per second, burst capacity `burst`.
class RateLimiter {
  constructor(rate, burst) {
    this.rate = rate;
    this.burst = burst;
    this.buckets = new Map();
  }
  allow(key, cost = 1) {
    const t = now() / 1000;
    let b = this.buckets.get(key);
    if (!b) {
      b = { tokens: this.burst, ts: t };
      this.buckets.set(key, b);
    }
    b.tokens = Math.min(this.burst, b.tokens + (t - b.ts) * this.rate);
    b.ts = t;
    if (b.tokens < cost) return false;
    b.tokens -= cost;
    return true;
  }
  // seconds until one token is available
  retryAfter(key) {
    const b = this.buckets.get(key);
    if (!b) return 0;
    if (b.tokens >= 1) return 0;
    return Math.ceil((1 - b.tokens) / this.rate);
  }
  prune(maxAgeSec = 900) {
    const t = now() / 1000;
    for (const [k, b] of this.buckets) if (t - b.ts > maxAgeSec) this.buckets.delete(k);
  }
}

function slugify(name) {
  const base = String(name)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'room';
}

module.exports = {
  id, token, now, hashPassword, verifyPassword, safeEqual,
  cleanText, cleanNickname, RateLimiter, slugify,
};
