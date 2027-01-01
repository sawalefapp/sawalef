#!/usr/bin/env node
// Flat paint twin: every reference element emitted as an absolutely positioned
// box at its own measured rect, in document order, with its computed paint
// properties. No flow layout, so this proves paint fidelity only.
// usage: node tools/twin-flat.js ref-twin-1440.json out.html
const fs = require('node:fs');
const [src, out] = process.argv.slice(2);
const dump = JSON.parse(fs.readFileSync(src, 'utf8'));
const PAINT = ['background-color','border-top-width','border-right-width','border-bottom-width','border-left-width',
  'border-top-style','border-right-style','border-bottom-style','border-left-style',
  'border-top-color','border-right-color','border-bottom-color','border-left-color',
  'border-radius','box-shadow','opacity','color','font-family','font-size','font-weight','font-style',
  'line-height','letter-spacing','text-align','direction','white-space','overflow','vertical-align','transform','z-index'];
const esc = (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
let html = '';
for (const e of dump.elements) {
  const [x, y, w, h] = e.rect;
  const bits = [`position:absolute`, `left:${x}px`, `top:${y}px`, `width:${w}px`, `height:${h}px`, 'box-sizing:border-box'];
  for (const k of PAINT) {
    const v = e.props[k];
    if (!v || v === 'none' && k !== 'transform') continue;
    if (k.startsWith('border') && (v === '0px')) continue;
    bits.push(`${k}:${v}`);
  }
  // gradients are CSS and belong in the twin; url() assets are not ours to use
  const bi = e.props['background-image'];
  if (bi && bi !== 'none' && !bi.includes('url(')) bits.push(`background-image:${bi}`);
  // their icon font is not ours to copy: an icon ligature becomes an empty box
  const isIconName = /^[a-z0-9_]{4,40}$/.test((e.text || '').trim()) && (e.text || '').trim().includes('_');
  const text = e.text && !isIconName ? esc(e.text) : '';
  const tag = ['div','span','p','b','strong','i','em','small','h1','h2','h3','h4','li','td','th','label','button'].includes(e.tag) ? e.tag : 'div';
  html += `<${tag} style="${bits.join(';')}">${text}</${tag}>\n`;
}
fs.writeFileSync(out, `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff;font-family:Tahoma,"Noto Sans Arabic",Arial,sans-serif}*{box-sizing:border-box}</style></head><body>${html}</body></html>`);
console.log('wrote', out, html.length);
