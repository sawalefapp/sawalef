#!/usr/bin/env node
// Geometric whole-page differ.
// Pairs every visible reference element with our element of the same tag whose
// rect is nearest (greedy, by distance), then reports rect match and the
// largest remaining deltas. Not semantic, but it covers every visible element
// on both sides, which is what the rect-match fraction has to mean.
// usage: node tools/wide-diff.js ref-full-1440.json ours-1440.json
const fs = require('node:fs');
const ref = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const ours = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const byTag = new Map();
for (const e of ours.elements) {
  if (!byTag.has(e.tag)) byTag.set(e.tag, []);
  byTag.get(e.tag).push(e);
}
const used = new Set();
const usedRef = new Set();
const dist = (a, b) => Math.abs(a[0]-b[0]) + Math.abs(a[1]-b[1]) + Math.abs(a[2]-b[2]) + Math.abs(a[3]-b[3]);
const STRUCTURAL = process.argv.includes('--structural');
const depthOf = (p) => p.split('>').length;
const lastOf = (p) => p.split('>').slice(-1)[0];
const keyOf = (e) => `${e.tag}|${depthOf(e.path)}|${lastOf(e.path)}`;
const pairs = [];
if (STRUCTURAL) {
  // same tag, same depth, same ordinal among siblings; ties broken by rect distance
  const oursByKey = new Map();
  for (const e of ours.elements) {
    const k = keyOf(e);
    if (!oursByKey.has(k)) oursByKey.set(k, []);
    oursByKey.get(k).push(e);
  }
  for (const r of ref.elements) {
    const cands = (oursByKey.get(keyOf(r)) || []).filter((c) => !used.has(c.path));
    if (!cands.length) { pairs.push({ ref: r, ours: null, d: Infinity }); continue; }
    cands.sort((a, b) => dist(r.rect, a.rect) - dist(r.rect, b.rect));
    used.add(cands[0].path); usedRef.add(r.path);
    pairs.push({ ref: r, ours: cands[0], d: dist(r.rect, cands[0].rect) });
  }
} else {
  // geometric: every same-tag candidate pair, closest first
  const byTag = new Map();
  for (const e of ours.elements) {
    if (!byTag.has(e.tag)) byTag.set(e.tag, []);
    byTag.get(e.tag).push(e);
  }
  const cands = [];
  for (let i = 0; i < ref.elements.length; i++) {
    const r = ref.elements[i];
    for (const c of (byTag.get(r.tag) || [])) {
      const d = dist(r.rect, c.rect);
      if (d <= 800) cands.push([d, i, c]);
    }
  }
  cands.sort((a, b) => a[0] - b[0]);
  for (const [d, i, c] of cands) {
    if (used.has(c.path) || usedRef.has(i)) continue;
    used.add(c.path); usedRef.add(i);
    pairs.push({ ref: ref.elements[i], ours: c, d });
  }
  for (let i = 0; i < ref.elements.length; i++) if (!usedRef.has(i)) pairs.push({ ref: ref.elements[i], ours: null, d: Infinity });
}
const matched = pairs.filter((p) => p.ours);
let propTotal = 0; let propSame = 0; const propDiffByProp = new Map();
for (const p of matched) {
  for (const [k, v] of Object.entries(p.ref.props || {})) {
    propTotal++;
    const b = p.ours.props ? p.ours.props[k] : undefined;
    if (String(v).trim() === String(b === undefined ? '' : b).trim()) propSame++;
    else propDiffByProp.set(k, (propDiffByProp.get(k) || 0) + 1);
  }
}
const topPropDiffs = [...propDiffByProp.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8);
const within1 = matched.filter((p) => p.ref.rect.every((v, i) => Math.abs(v - p.ours.rect[i]) <= 1));
const refUnmatched = pairs.filter((p) => !p.ours).length;
const oursUnmatched = ours.elements.filter((e) => !used.has(e.path)).length;
const worst = matched
  .map((p) => ({ cls: p.ref.cls || p.ref.tag, ref: p.ref.rect, ours: p.ours.rect,
                 d: [p.ours.rect[0]-p.ref.rect[0], p.ours.rect[1]-p.ref.rect[1], p.ours.rect[2]-p.ref.rect[2], p.ours.rect[3]-p.ref.rect[3]],
                 area: p.ref.rect[2]*p.ref.rect[3] }))
  .sort((a, b) => b.area - a.area)
  .filter((w) => w.d.some((v) => Math.abs(v) > 1))
  .slice(0, 8);
console.log(JSON.stringify({
  refVisible: ref.elements.length, ourVisible: ours.elements.length,
  rectMatch: `${within1.length}/${ref.elements.length}`,
  matchedPairs: matched.length, refUnmatched, oursUnmatched,
  propertyMatch: `${propSame}/${propTotal}`,
  topDifferingProperties: topPropDiffs,
  biggestRemaining: worst,
}, null, 1));
