#!/usr/bin/env python3
"""Crop the same role from the reference and from our build, each at its OWN rect.

Rule: never crop by fixed coordinates. Every crop comes from the element rect that
side's own measurement recorded, so a shifted layout cannot silently sample a
neighbouring element.

usage:
  pair-crop.py --ref-shot REF.png --ref-skel ref-1440-skel.json --ref-match "substr of class" \
               --our-shot OURS.png --our-json ours-1440.json --our-match "class token" \
               --out out.png [--scale 3] [--pad 4]
"""
import argparse, json, sys
from PIL import Image, ImageDraw

def load_ref_skel(path):
    data = json.load(open(path))
    out = []
    for r in data['rows']:
        p, tag, cls, l, t, w, h = r.split('|')
        out.append({'path': p, 'tag': tag, 'cls': cls, 'rect': [int(l), int(t), int(w), int(h)]})
    return out

def load_ours(path):
    return json.load(open(path))['elements']

ap = argparse.ArgumentParser()
ap.add_argument('--ref-shot', required=True)
ap.add_argument('--ref-skel', required=True)
ap.add_argument('--ref-match', required=True)
ap.add_argument('--our-shot', required=True)
ap.add_argument('--our-json', required=True)
ap.add_argument('--our-match', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--scale', type=int, default=3)
ap.add_argument('--pad', type=int, default=4)
ap.add_argument('--index', type=int, default=0)
a = ap.parse_args()

refs = [e for e in load_ref_skel(a.ref_skel) if a.ref_match in e['cls']]
ours = [e for e in load_ours(a.our_json) if a.our_match in e['cls']]
if not refs or not ours:
    sys.exit(f'no element matched: ref={len(refs)} ours={len(ours)}')
ref_el = refs[min(a.index, len(refs)-1)]
our_el = ours[min(a.index, len(ours)-1)]

def crop(shot, rect, pad, scale):
    x, y, w, h = rect
    im = Image.open(shot).convert('RGB')
    x0 = max(0, min(im.width-1, x-pad)); y0 = max(0, min(im.height-1, y-pad))
    x1 = max(x0+1, min(im.width, x+w+pad)); y1 = max(y0+1, min(im.height, y+h+pad))
    box = (x0, y0, x1, y1)
    c = im.crop(box)
    return c.resize((c.width*scale, c.height*scale), Image.LANCZOS), rect

r_img, r_rect = crop(a.ref_shot, ref_el['rect'], a.pad, a.scale)
o_img, o_rect = crop(a.our_shot, our_el['rect'], a.pad, a.scale)
W = max(r_img.width, o_img.width)
out = Image.new('RGB', (W, r_img.height + o_img.height + 30), 'white')
out.paste(r_img, (0, 18)); out.paste(o_img, (0, r_img.height + 30))
d = ImageDraw.Draw(out)
d.text((4, 4), f"REF  rect={r_rect}", fill='red')
d.text((4, r_img.height + 20), f"OURS rect={o_rect}", fill='red')
out.save(a.out)
print(json.dumps({'ref': r_rect, 'ours': o_rect, 'out': a.out}))
