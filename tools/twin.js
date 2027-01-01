#!/usr/bin/env node
// Build a static twin page from the reference dump: same tags, same nesting,
// same sibling order, computed values applied as inline styles.
// usage: node tools/twin.js /tmp/ref-twin-1440.json docs/twin/twin-1440.html
const fs = require('node:fs');
const [src, out] = process.argv.slice(2);
const dump = JSON.parse(fs.readFileSync(src, 'utf8'));
const KEEP = ['display','position','top','right','bottom','left','width','height',
  'margin-top','margin-right','margin-bottom','margin-left',
  'padding-top','padding-right','padding-bottom','padding-left',
  'border-top-width','border-right-width','border-bottom-width','border-left-width',
  'border-top-style','border-right-style','border-bottom-style','border-left-style',
  'border-top-color','border-right-color','border-bottom-color','border-left-color',
  'border-radius','background-color','color','font-family','font-size','font-weight','font-style',
  'line-height','letter-spacing','text-align','direction','unicode-bidi','white-space','overflow',
  'box-shadow','opacity','z-index','flex-direction','flex-wrap','justify-content','align-items','gap',
  'grid-template-columns','transform','vertical-align','text-decoration-line','list-style-type'];
// tree from paths
const root = { tag: 'body', children: [], el: null };
const byPath = new Map();
for (const e of dump.elements) {
  byPath.set(e.path, e);
  const segs = e.path.split('>');
  let node = root;
  for (let i = 0; i < segs.length; i++) {
    const p = segs.slice(0, i + 1).join('>');
    let child = node.children.find((c) => c.path === p);
    if (!child) { child = { tag: segs[i].split(':')[0], path: p, children: [], el: byPath.get(p) || null }; node.children.push(child); }
    node = child;
  }
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const styleOf = (el, pseudo) => {
  const p = pseudo || el.props;
  const bits = ['box-sizing:border-box'];
  for (const k of KEEP) {
    let v = p[k];
    if (v == null || v === '' ) continue;
    if (k === 'background-image') continue;
    if (k.startsWith('border') && (v === '0px' || v === 'none')) continue;
    bits.push(`${k}:${v}`);
  }
  if (!pseudo && el.props['background-image'] && el.props['background-image'] !== 'none') {
    // no hotlinking their assets: flat colour placeholder of the same box
    bits.push('background-image:none');
  }
  return bits.join(';');
};
const render = (node, depth) => {
  const el = node.el;
  const kids = node.children.map((c) => render(c, depth + 1)).join('');
  const text = el && el.text ? esc(el.text) : '';
  let pseudo = '';
  if (el && el.pseudo) {
    for (const [k, ps] of Object.entries(el.pseudo)) {
      const bits = ['position:absolute', `content:${esc(ps.content)}`];
      for (const prop of ['backgroundColor','width','height','display','color','fontSize','borderRadius','marginLeft','marginTop','transform']) {
        const v = ps[prop];
        if (v && v !== 'auto' && v !== 'normal' && v !== 'none') bits.push(`${prop.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}:${v}`);
      }
      pseudo += `<span data-pseudo="${k}" style="${bits.join(';')}"></span>`;
    }
  }
  if (!el) return kids; // element not in the dump (hidden in the reference): keep children only
  const tag = node.tag === 'body' ? 'div' : node.tag;
  return `<${tag} data-path="${esc(node.path)}" style="${styleOf(el)}">${pseudo}${text}${kids}</${tag}>`;
};
const body = root.children.map((c) => render(c, 0)).join('\n');
const html = `<!doctype html><html><head><meta charset="utf-8"><title>twin</title>
<style>html,body{margin:0;padding:0;background:#fff} *{box-sizing:border-box}</style>
</head><body>${body}</body></html>`;
fs.writeFileSync(out, html);
console.log('wrote', out, html.length, 'bytes');
