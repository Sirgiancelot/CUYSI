#!/usr/bin/env python3
"""Sonda R88: contorno de la cabeza y candidatos de oreja CAÍDA.
Objetivo: oreja pegada al contorno (base tocando la coronilla), caída
hacia abajo, NADA por encima de la cabeza, y más cerca del ojo."""
import importlib.util

spec = importlib.util.spec_from_file_location('r87', '/home/z/my-project/scripts/make_cuy_logo_r87.py')
# NO ejecutar el módulo entero (regeneraría assets): copiamos lo mínimo
import numpy as np


def bez3(p0, p1, p2, p3, n=200):
    t = np.linspace(0, 1, n + 1)[:, None]
    u = 1 - t
    return (u**3 * np.array(p0) + 3 * u**2 * t * np.array(p1)
            + 3 * u * t**2 * np.array(p2) + t**3 * np.array(p3))


def bez2(p0, p1, p2, n=140):
    t = np.linspace(0, 1, n + 1)[:, None]
    u = 1 - t
    return (u**2 * np.array(p0) + 2 * u * t * np.array(p1) + t**2 * np.array(p2))


SEG1 = bez3((-92, -90), (-58, -104), (15, -96), (62, -76))
SEG2 = bez3((62, -76), (95, -66), (120, -52), (140, -22))
HEAD = np.vstack([SEG1, SEG2])  # contorno coronilla -> hocico

def outline_y(x):
    d = np.abs(HEAD[:, 0] - x)
    i = int(np.argmin(d))
    return float(HEAD[i, 1])

print('== contorno de la cabeza (rel) ==')
for x in range(10, 100, 5):
    print(f'  x={x:4d}  y={outline_y(x):7.1f}')

EYE_C = (100.0, -36.0)
EYE_BOX = (90, -46, 110, -26)

def ear_env(cx, cy, a, b, deg_svg):
    """Envolvente superior del pétalo + extremos del eje (SVG rotate)."""
    th = np.deg2rad(deg_svg)
    dirv = np.array([np.cos(th), np.sin(th)])      # eje mayor
    perp = np.array([-dirv[1], dirv[0]])
    ph = np.linspace(0, 2 * np.pi, 720)
    pts = (np.array([cx, cy])[None, :]
           + a * np.cos(ph)[:, None] * dirv[None, :]
           + b * np.sin(ph)[:, None] * perp[None, :])
    top_end = np.array([cx, cy]) - a * dirv   # extremo 'base' (opuesto al tip)
    tip = np.array([cx, cy]) + a * dirv
    return pts, top_end, tip

print('\n== candidatos (pétalo AQUA visible + blanco de respaldo) ==')
CANDS = [
    # nombre, aqua(cx,cy,a,b,svg_deg), blanco(cx,cy,a,b,svg_deg)  · R89: un poco más grande
    ('E1 a18x12.5 w19.5x14', (57, -58, 18, 12.5, 100),    (57.5, -56, 19.5, 14, 100)),
    ('E2 a17.5x12 w19x13.5', (56.5, -58, 17.5, 12, 100),  (57, -56, 19, 13.5, 100)),
    ('E3 a17.5x12.5 w19x14', (57, -57, 17.5, 12.5, 100),  (57.5, -55, 19, 14, 100)),
    ('E4 a17.5x12 w19x13.5b',(56, -58.5, 17.5, 12, 100),  (56.5, -56.5, 19, 13.5, 100)),
]
for name, (ax, ay, aa, ab, adeg), (wx, wy, wa, wb, wdeg) in CANDS:
    ok = True
    report = []
    for label, (cx, cy, a, b, deg) in (('aqua', (ax, ay, aa, ab, adeg)),
                                       ('white', (wx, wy, wa, wb, wdeg))):
        pts, base, tip = ear_env(cx, cy, a, b, deg)
        # margen: por cada x del pétalo, borde superior del pétalo vs contorno
        xmin, xmax = pts[:, 0].min(), pts[:, 0].max()
        worst = 1e9
        for px, py in pts:
            oy = outline_y(px)
            gap = py - oy   # >0 = debajo del contorno (bien)
            worst = min(worst, gap)
        base_m = base[1] - outline_y(base[0])
        tip_d = float(np.hypot(tip[0] - EYE_C[0], tip[1] - EYE_C[1]))
        report.append(f'    {label}: min_gap_outline={worst:6.1f} '
                      f'base_gap={base_m:6.1f} base=({base[0]:.1f},{base[1]:.1f}) '
                      f'tip=({tip[0]:.1f},{tip[1]:.1f}) dist_tip_ojo={tip_d:.0f}')
        if worst < 0.5:
            ok = False
    print(f'  {name}  ->  {"OK" if ok else "SOBRESALE"}')
    print('\n'.join(report))
