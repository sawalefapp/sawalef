#!/usr/bin/env node
// Compare a curated role mapping between the reference measurement and ours.
// usage: node tools/differ.js <ref-roles.json> <ours.json>
const fs = require('node:fs');
const ref = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const ours = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const MAPPING = [
  ['brand', (e) => e.cls.includes('brand-l')],
  ['footer', (e) => e.cls.includes('chat-footer')],
  ['memberRow', (e) => e.tag === 'strong' && e.rect[0] > 1100],
  ['online', (e) => e.id === 'membersCount'],
  ['panelTab', (e) => e.cls.includes('p-tab') && e.cls.includes('active')],
  ['promo', (e) => e.cls.includes('promo-text')],
  ['send', (e) => e.cls.includes('c-send')],
  ['speakerIcon', (e) => e.cls.includes('sys-ico')],
  ['name', (e) => e.cls.includes('msg-name')],
  ['rowText', (e) => e.cls.includes('msg-text')],
  ['avatar', (e) => e.cls === 'msg-av'],
  ['input', (e) => e.id === 'msgInput'],
];
const norm = (v) => String(v).replace(/\s+/g, ' ').trim();
let mapped = 0; let diffs = 0; let compared = 0; let within1 = 0; const rectRows = []; const rows = [];
for (const [role, find] of MAPPING) {
  const theirs = ref[role];
  const mine = ours.elements.find(find);
  if (!theirs || !mine) { rows.push({ role, missing: !theirs ? 'ref' : 'ours' }); continue; }
  mapped++;
  for (const [p, v] of Object.entries(theirs.props || {})) {
    compared++;
    const a = norm(v); const b = norm(mine.props[p] ?? '');
    if (a !== b) { diffs++; rows.push({ role, prop: p, theirs: a, ours: b }); }
  }
  const rd = [mine.rect[0]-theirs.rect[0], mine.rect[1]-theirs.rect[1], mine.rect[2]-theirs.rect[2], mine.rect[3]-theirs.rect[3]];
  const ok = rd.every((d) => Math.abs(d) <= 1);
  if (ok) within1++;
  rectRows.push({ role, dx: rd[0], dy: rd[1], dw: rd[2], dh: rd[3], within1: ok });
}
const missingRoles = rows.filter((r) => r.missing);
console.log(JSON.stringify({
  refElements: ref.elCount || null,
  ourElements: ours.count,
  mappedPairs: mapped,
  rectMatchWithin1px: `${within1}/${mapped}`,
  rectDeltas: rectRows,
  propertyMatch: `${compared - diffs}/${compared}`,
  differingPropertyValues: diffs,
  missingPairs: missingRoles.length,
  missingDetail: missingRoles,
  differences: rows.filter((r) => !r.missing).slice(0, 60),
}, null, 1));
