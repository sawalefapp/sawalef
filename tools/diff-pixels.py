#!/usr/bin/env python3
"""Pixel diff + heat map.  usage: diff-pixels.py ref.png ours.png out-heat.png [label]"""
import sys
from PIL import Image, ImageChops
import numpy as np

ref_p, ours_p, heat_p = sys.argv[1], sys.argv[2], sys.argv[3]
label = sys.argv[4] if len(sys.argv) > 4 else ''
a = Image.open(ref_p).convert('RGB')
b = Image.open(ours_p).convert('RGB')
if a.size != b.size:
    print(f'SIZE MISMATCH ref={a.size} ours={b.size}')
    w = min(a.width, b.width); h = min(a.height, b.height)
    a = a.crop((0, 0, w, h)); b = b.crop((0, 0, w, h))
na = np.asarray(a).astype(int); nb = np.asarray(b).astype(int)
d = np.abs(na - nb).max(axis=2)
changed = d > 12          # ignore sub-perceptual antialias noise
total = d.size
n = int(changed.sum())
pct = 100.0 * n / total
heat = np.zeros((d.shape[0], d.shape[1], 3), dtype=np.uint8)
heat[..., 0] = np.clip(d * 3, 0, 255)
heat[..., 1] = np.clip(d // 2, 0, 255)
base = (na * 0.25).astype(np.uint8)
heat = np.clip(heat + base, 0, 255).astype(np.uint8)
Image.fromarray(heat).save(heat_p)
print(f'{label} changed_px={n} total_px={total} pct={pct:.2f}% heat={heat_p}')
