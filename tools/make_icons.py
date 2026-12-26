"""Vẽ biểu tượng app (ba vạch sóng âm trong vòng vàng trên nền trời đêm) bằng thư viện chuẩn của Python."""
import struct, sys, zlib
from pathlib import Path

BG, FG = (13, 20, 56), (243, 223, 174)
BARS = [(0.355, 0.11), (0.50, 0.20), (0.645, 0.145)]  # (tâm x, nửa chiều cao)
HALF = 0.042
RINGS = [(0.385, 0.010), (0.345, 0.004)]  # (bán kính, nửa độ dày)

def inside(x, y):
    away = ((x - .5) ** 2 + (y - .5) ** 2) ** .5
    if any(abs(away - r) <= w for r, w in RINGS):
        return True
    for cx, h in BARS:
        dy = max(abs(y - 0.5) - (h - HALF), 0)
        if (x - cx) ** 2 + dy ** 2 <= HALF ** 2:
            return True
    return False

def png(size, n=3):
    rows = bytearray()
    for py in range(size):
        rows.append(0)
        for px in range(size):
            hit = sum(inside((px + (i + .5) / n) / size, (py + (j + .5) / n) / size) for i in range(n) for j in range(n)) / n ** 2
            rows += bytes(round(b + (f - b) * hit) for b, f in zip(BG, FG))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(bytes(rows), 9)) + chunk(b'IEND', b'')

out = Path(sys.argv[1])
for size in (180, 192, 512):
    (out / f'icon-{size}.png').write_bytes(png(size))
