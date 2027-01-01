#!/usr/bin/env node
'use strict';
// أفاتارات الحسابات التجريبية: رسمنا — دوائر وأكتاف بسيطة تُقرأ في 20px، مفيش أي صورة من المرجع.
//   node tools/make-avatars.js <DATA_DIR> [count]
// بيكتب <DATA_DIR>/avatars/demo-N.png (96×96) ويعرض أسماء الملفات.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const DATA_DIR = process.argv[2] || path.join(__dirname, '..', 'data');
const COUNT = Number(process.argv[3] || 15);
const OUT = path.join(DATA_DIR, 'avatars');
fs.mkdirSync(OUT, { recursive: true });

const PALETTE = [
  ['#f0b7a4', '#c9785f'], ['#9ec5fe', '#4f7fd6'], ['#f7b6c8', '#cf6b90'],
  ['#b9e2c1', '#5aa878'], ['#d9c2f0', '#8a63c4'], ['#ffd79a', '#d09a34'],
  ['#a7d8e8', '#4f95ad'], ['#f6c6a0', '#cf8a4e'], ['#c9d7f5', '#5f74b8'],
  ['#f2c3d6', '#c46a92'], ['#c7e7d4', '#4f9c74'], ['#e6d3b3', '#a98a55'],
  ['#bcd9f2', '#4c7fae'], ['#e8c9f0', '#9a63b8'], ['#d3e6b8', '#6f9c45'],
];

function crc32(buf) {
  let c; const table = crc32.table || (crc32.table = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
    return t;
  })());
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'latin1');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mix(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }

// ===== وجوه مسطّحة مرسومة بالكود: بشرة وشعر وخلفية وهدوم متنوّعة =====
const SKIN = ['#f2c9a8', '#e8b78d', '#d79a6a', '#b97a4e', '#8d5a37', '#6b4327', '#f7d9bf'];
const HAIR = ['#2b2119', '#4a2f1d', '#6b4a2a', '#1b1b1f', '#7a5230', '#3a2a3f'];
const CLOTH = ['#3f6fb5', '#4f9c74', '#c46a92', '#6b5bb5', '#c98a34', '#4f95ad', '#8a63c4', '#b8555a'];
const BGS = [['#e9f1fb', '#cfe0f4'], ['#fdeee6', '#f7d6c6'], ['#e9f7ee', '#cfe9d8'],
  ['#f2ecfb', '#ddd2f2'], ['#fdf6e0', '#f6e7bd'], ['#e8f6f8', '#cde9ef']];

function draw(i) {
  const S = 96, K = 4, N = S * K;                 // رسم على 384 ثم تصغير — حواف ناعمة
  const skin = hex(SKIN[i % SKIN.length]);
  const hair = hex(HAIR[(i * 3) % HAIR.length]);
  const cloth = hex(CLOTH[(i * 5) % CLOTH.length]);
  const [b0, b1] = BGS[i % BGS.length];
  const bg0 = hex(b0), bg1 = hex(b1);
  const variant = i % 5;                           // 0 قصير 1 طويل 2 كعكة 3 فرق جانبي 4 حجاب
  const glasses = i % 7 === 3;
  const beard = i % 6 === 2;
  const scarf = variant === 4 ? hex(CLOTH[(i * 2 + 1) % CLOTH.length]) : null;
  const dark = [38, 30, 26];

  const cx = N / 2, headY = N * 0.46, hrx = N * 0.205, hry = N * 0.235;
  const eyeY = headY - N * 0.02, eyeDx = N * 0.078, eyeR = N * 0.019;
  const big = Buffer.alloc(N * N * 4);

  const inEll = (x, y, ex, ey, rx, ry) => ((x - ex) / rx) ** 2 + ((y - ey) / ry) ** 2 <= 1;
  const smileAt = (x, y) => {
    // قوس الابتسامة: قطع ناقص رقيق تحت الفم
    const rx = N * 0.062, ry = N * 0.045, ey = eyeY + N * 0.105;
    const d = ((x - cx) / rx) ** 2 + ((y - ey) / ry) ** 2;
    return y > ey && d > 0.55 && d < 1.0;
  };

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const t = y / N;
      let col = mix(bg0, bg1, t);
      // هدوم/أكتاف
      if (inEll(x, y, cx, N * 1.02, N * 0.40, N * 0.26)) col = cloth;
      // رقبة
      if (Math.abs(x - cx) < N * 0.075 && y > headY + hry * 0.55 && y < N * 0.88) col = mix(skin, [0, 0, 0], 0.10);
      // رأس
      if (inEll(x, y, cx, headY, hrx, hry)) col = skin;
      // ودان
      if (inEll(x, y, cx - hrx * 0.98, headY + hry * 0.05, N * 0.035, N * 0.045)
        || inEll(x, y, cx + hrx * 0.98, headY + hry * 0.05, N * 0.035, N * 0.045)) col = mix(skin, [0, 0, 0], 0.08);
      // شعر
      const capTop = inEll(x, y, cx, headY - hry * 0.30, hrx * 1.06, hry * 0.86) && y < headY + hry * 0.10;
      const sideLong = (variant === 1) && Math.abs(x - cx) > hrx * 0.72 && Math.abs(x - cx) < hrx * 1.12 && y > headY - hry * 0.5 && y < headY + hry * 1.5;
      const bun = (variant === 2) && inEll(x, y, cx, headY - hry * 1.05, N * 0.085, N * 0.075);
      const part = (variant === 3) && inEll(x, y, cx - hrx * 0.35, headY - hry * 0.45, hrx * 0.95, hry * 0.75) && y < headY - hry * 0.05;
      if (capTop || sideLong || bun || part) col = hair;
      // حجاب
      if (scarf && inEll(x, y, cx, headY + hry * 0.15, hrx * 1.32, hry * 1.28)
          && !inEll(x, y, cx, headY + hry * 0.10, hrx * 0.86, hry * 0.92)) col = scarf;
      if (scarf && inEll(x, y, cx, headY - hry * 0.34, hrx * 1.10, hry * 0.80) && y < headY - hry * 0.02) col = scarf;
      // حواجب
      const brow = Math.abs(y - (eyeY - N * 0.052)) < N * 0.011
        && Math.abs(Math.abs(x - cx) - eyeDx) < N * 0.040;
      if (brow) col = mix(hair, [0, 0, 0], 0.1);
      // عيون
      if (inEll(x, y, cx - eyeDx, eyeY, eyeR, eyeR * 1.15) || inEll(x, y, cx + eyeDx, eyeY, eyeR, eyeR * 1.15)) col = dark;
      // نظارة
      if (glasses) {
        const ring = (ex) => { const d = ((x - ex) / (N * 0.052)) ** 2 + ((y - eyeY) / (N * 0.048)) ** 2; return d > 0.62 && d < 1.0; };
        if (ring(cx - eyeDx) || ring(cx + eyeDx) || (Math.abs(y - eyeY) < N * 0.006 && Math.abs(x - cx) < eyeDx)) col = [60, 60, 66];
      }
      // خدود
      if (inEll(x, y, cx - hrx * 0.62, eyeY + N * 0.075, N * 0.045, N * 0.028)
        || inEll(x, y, cx + hrx * 0.62, eyeY + N * 0.075, N * 0.045, N * 0.028)) col = mix(col, [229, 120, 120], 0.35);
      // لحية
      if (beard && inEll(x, y, cx, headY + hry * 0.52, hrx * 0.72, hry * 0.46) && y > headY + hry * 0.30
          && !smileAt(x, y) && !(Math.abs(x - cx) < N * 0.10 && y < eyeY + N * 0.09)) col = mix(hair, [0, 0, 0], 0.15);
      // ابتسامة
      if (smileAt(x, y)) col = mix(dark, skin, 0.15);
      const o = (y * N + x) * 4;
      big[o] = col[0]; big[o + 1] = col[1]; big[o + 2] = col[2]; big[o + 3] = 255;
    }
  }
  // تصغير 4× (متوسط) — الحواف تطلع ناعمة
  const px = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < K; dy++) for (let dx = 0; dx < K; dx++) {
        const o = ((y * K + dy) * N + (x * K + dx)) * 4;
        r += big[o]; g += big[o + 1]; b += big[o + 2];
      }
      const n = K * K, o = (y * S + x) * 4;
      px[o] = Math.round(r / n); px[o + 1] = Math.round(g / n); px[o + 2] = Math.round(b / n); px[o + 3] = 255;
    }
  }
  const file = `demo-${i + 1}.png`;
  fs.writeFileSync(path.join(OUT, file), encodePng(S, S, px));
  return file;
}

const names = [];
for (let i = 0; i < COUNT; i++) names.push(draw(i));
console.log(JSON.stringify(names));
