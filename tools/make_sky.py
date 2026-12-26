"""Vẽ nền trời đêm: sky.svg (sao và chòm sao), dial.svg (vòng thiên văn)
và frame.svg (khung quanh ảnh bìa trong trình phát).

Chạy: python tools/make_sky.py .
"""
import math, random, sys
from pathlib import Path

rnd = random.Random(7)
W, H = 420, 900
GOLD = '#d9b36a'

def star(x, y, r):
    """Sao bốn cánh."""
    k = r * .16
    pts = [(0, -r), (k, -k), (r, 0), (k, k), (0, r), (-k, k), (-r, 0), (-k, -k)]
    return 'M' + 'L'.join(f'{x + a:.1f} {y + b:.1f}' for a, b in pts) + 'z'

def sky():
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
    for _ in range(90):
        x, y, r = rnd.uniform(3, W - 3), rnd.uniform(3, H - 3), rnd.choice([.5, .5, .7, .7, 1, 1.4])
        out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="#e8ebff" opacity="{rnd.uniform(.2, .6):.2f}"/>')
    # Vài chòm sao: các điểm gần nhau nối bằng nét rất mờ.
    for cx, cy in [(70, 330), (340, 560), (110, 760)]:
        pts = [(cx + i * 26 - 50 + rnd.uniform(-8, 8), cy + rnd.uniform(-34, 34)) for i in range(5)]
        out.append('<path d="M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in pts) + '" fill="none" stroke="#aab6ff" stroke-opacity=".22" stroke-width=".7"/>')
        out += [f'<circle cx="{x:.0f}" cy="{y:.0f}" r="1.6" fill="#fff" opacity=".7"/>' for x, y in pts]
    d = ''.join(star(rnd.uniform(15, W - 15), rnd.uniform(15, H - 15), rnd.uniform(4, 7)) for _ in range(9))
    out.append(f'<path d="{d}" fill="#f3dfae" opacity=".38"/></svg>')
    return ''.join(out)

def ticks(r1, r2, n):
    d = ''
    for i in range(n):
        a = math.tau * i / n
        d += f'M{200 + r1 * math.cos(a):.1f} {200 + r1 * math.sin(a):.1f}L{200 + r2 * math.cos(a):.1f} {200 + r2 * math.sin(a):.1f}'
    return d

def dial():
    ring = lambda r, w: f'<circle cx="200" cy="200" r="{r}" stroke-width="{w}"/>'
    rays = ''
    for i in range(12):
        a, long = math.tau * i / 12, i % 3 == 0
        tip, base = (112 if long else 84), 44
        p = lambda r, t: f'{200 + r * math.cos(t):.1f} {200 + r * math.sin(t):.1f}'
        rays += f'M{p(base, a - .09)}L{p(tip, a)}L{p(base, a + .09)}z'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><g fill="none" stroke="{GOLD}">'
            + ring(196, 1.2) + ring(182, .8) + ring(150, 1.6) + ring(142, .6) + ring(118, .6) + ring(40, 1.2) + ring(32, .6)
            + f'<path d="{ticks(182, 190, 120)}" stroke-width=".7"/><path d="{ticks(182, 196, 24)}" stroke-width="1.2"/>'
            + f'<path d="{ticks(142, 150, 60)}" stroke-width=".7"/>'
            + '<ellipse cx="200" cy="200" rx="166" ry="64" transform="rotate(-32 200 200)" stroke-width="1"/>'
            + '<ellipse cx="200" cy="200" rx="166" ry="64" transform="rotate(38 200 200)" stroke-width=".7"/></g>'
            + f'<path d="{rays}" fill="{GOLD}" opacity=".7"/>'
            + f'<circle cx="336" cy="105" r="6" fill="{GOLD}"/><circle cx="66" cy="110" r="4" fill="{GOLD}"/></svg>')

def frame():
    """Khung 400 x 460. Ảnh bìa nằm ở ô 348 x 348 từ điểm (26, 76); style.css dùng đúng tỉ lệ này."""
    L, T, S = 8, 58, 384
    R, B = L + S, T + S
    marks = ''
    for i in range(1, 64):
        at, size = S * i / 64, 8 if i % 8 == 0 else 4
        marks += (f'M{L + at:.1f} {T}v{size}M{L + at:.1f} {B}v-{size}M{L} {T + at:.1f}h{size}M{R} {T + at:.1f}h-{size}')
    arcs = f'M{L + 34} {T}a34 34 0 0 1-34 34M{R - 34} {T}a34 34 0 0 0 34 34M{L + 34} {B}a34 34 0 0 0-34-34M{R - 34} {B}a34 34 0 0 1 34-34'
    corners = ''.join(star(x, y, 10) for x in (L, R) for y in (T, B))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 460"><defs><linearGradient id="g" x2="1" y2="1">'
            '<stop stop-color="#b8924e"/><stop offset=".3" stop-color="#f3dfae"/><stop offset=".6" stop-color="#b8924e"/><stop offset="1" stop-color="#f3dfae"/></linearGradient></defs>'
            f'<g fill="none" stroke="url(#g)"><rect x="{L}" y="{T}" width="{S}" height="{S}" stroke-width="2"/>'
            f'<rect x="{L + 10}" y="{T + 10}" width="{S - 20}" height="{S - 20}" stroke-width=".7"/>'
            f'<path d="{marks}" stroke-width=".8"/><path d="{arcs}" stroke-width="1"/></g>'
            # Đỉnh khung: trăng khuyết ôm ngôi sao, trên đế xanh đêm.
            '<path d="M152 58q22-3 30-16h36q8 13 30 16z" fill="#0d1438" stroke="#d9b36a" stroke-width="1.5"/>'
            '<path d="M212 6a20 20 0 1 0 8 27 16 16 0 1 1-8-27z" fill="#f3dfae"/>'
            f'<path d="{star(211, 20, 8)}{corners}" fill="#fff3d0"/>'
            '<rect x="140" y="431" width="120" height="22" rx="3" fill="#0d1438" stroke="#d9b36a"/>'
            '<text x="201.500" y="446.500" text-anchor="middle" font-family="Georgia,serif" font-size="12" letter-spacing="3" fill="#f3dfae">NHẠC MỞ</text></svg>')

out = Path(sys.argv[1])
(out / 'sky.svg').write_text(sky() + '\n')
(out / 'dial.svg').write_text(dial() + '\n')
(out / 'frame.svg').write_text(frame() + '\n', encoding='utf8')
