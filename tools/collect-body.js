const PROPS = ['display','position','top','right','bottom','left','width','height',
  'margin-top','margin-right','margin-bottom','margin-left',
  'padding-top','padding-right','padding-bottom','padding-left',
  'border-top-width','border-right-width','border-bottom-width','border-left-width',
  'border-top-color','border-right-color','border-bottom-color','border-left-color',
  'border-radius','background-color','background-image','color','font-family','font-size',
  'font-weight','font-style','line-height','letter-spacing','text-align','direction',
  'unicode-bidi','white-space','overflow','box-shadow','opacity','z-index',
  'flex-direction','flex-wrap','justify-content','align-items','gap',
  'grid-template-columns','transform','cursor'];
const pathOf = (el) => {
  const parts = [];
  let n = el;
  while (n && n.nodeType === 1 && n !== document.documentElement) {
    let i = 1;
    let s = n.previousElementSibling;
    while (s) { if (s.tagName === n.tagName) i++; s = s.previousElementSibling; }
    parts.unshift(`${n.tagName.toLowerCase()}:nth-of-type(${i})`);
    n = n.parentElement;
  }
  return parts.join('>');
};
const out = [];
for (const el of document.body.querySelectorAll('*')) {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') continue;
  if (r.width === 0 && r.height === 0) continue;
  const rec = {
    path: pathOf(el),
    tag: el.tagName.toLowerCase(),
    cls: (el.getAttribute('class') || ''),
    id: el.id || '',
    rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    props: {},
  };
  for (const p of PROPS) rec.props[p] = cs.getPropertyValue(p);
  out.push(rec);
}
return { url: location.href, viewport: [innerWidth, innerHeight], count: out.length, elements: out };
