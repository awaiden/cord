#!/usr/bin/env python3
"""Generate crisp SVG and anti-aliased RGBA PNG PWA icons for Cord using Python stdlib."""

import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ICONS_DIR = ROOT / "public" / "icons"

# Discord-inspired Cord Blurple gradient stops
C1 = (88.0, 101.0, 242.0)   # #5865F2
C2 = (71.0, 82.0, 196.0)    # #4752C4


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def smooth_cov(sdf: float) -> float:
    """Convert signed distance in pixels (negative inside) to anti-aliased coverage [0, 1]."""
    return clamp(0.5 - sdf, 0.0, 1.0)


def sd_rounded_box(px: float, py: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    dx = abs(px - cx) - (hw - r)
    dy = abs(py - cy) - (hh - r)
    qx = max(dx, 0.0)
    qy = max(dy, 0.0)
    return math.hypot(qx, qy) + min(max(dx, dy), 0.0) - r


def sd_triangle(
    px: float,
    py: float,
    ax: float,
    ay: float,
    bx: float,
    by: float,
    cx: float,
    cy: float,
) -> float:
    e0x, e0y = bx - ax, by - ay
    e1x, e1y = cx - bx, cy - by
    e2x, e2y = ax - cx, ay - cy

    v0x, v0y = px - ax, py - ay
    v1x, v1y = px - bx, py - by
    v2x, v2y = px - cx, py - cy

    t0 = clamp((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y))
    t1 = clamp((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y))
    t2 = clamp((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y))

    pq0x, pq0y = v0x - e0x * t0, v0y - e0y * t0
    pq1x, pq1y = v1x - e1x * t1, v1y - e1y * t1
    pq2x, pq2y = v2x - e2x * t2, v2y - e2y * t2

    s = 1.0 if (e0x * e2y - e0y * e2x) > 0 else -1.0
    d0 = (pq0x * pq0x + pq0y * pq0y, s * (v0x * e0y - v0y * e0x))
    d1 = (pq1x * pq1x + pq1y * pq1y, s * (v1x * e1y - v1y * e1x))
    d2 = (pq2x * pq2x + pq2y * pq2y, s * (v2x * e2y - v2y * e2x))

    min_d2 = min(d0[0], d1[0], d2[0])
    min_s = min(d0[1], d1[1], d2[1])
    return -math.sqrt(min_d2) * (1.0 if min_s >= 0.0 else -1.0)


def sd_circle(px: float, py: float, cx: float, cy: float, r: float) -> float:
    return math.hypot(px - cx, py - cy) - r


def smin(a: float, b: float, k: float) -> float:
    """Smooth union to subtly round the speech bubble tail junction."""
    if k <= 0.0:
        return min(a, b)
    h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1.0 - h) + a * h - k * h * (1.0 - h)


def write_png(path: Path, width: int, height: int, rgba: bytearray) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)  # filter type 0
        start = y * stride
        raw_rows.extend(rgba[start : start + stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    compressed = zlib.compress(bytes(raw_rows), level=9)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png_bytes)


def render_icon(size: int, *, rounded: bool, glyph_scale: float) -> bytearray:
    buf = bytearray(size * size * 4)
    s = float(size)

    # Background rounded box parameters
    bg_r = (112.0 / 512.0) * s if rounded else 0.0

    # Speech bubble coordinates normalized to 512x512 canvas around center (256, 256)
    cx = 0.5 * s
    cy = 0.5 * s - 0.022 * s * glyph_scale

    # Main bubble rect
    bw = (146.0 / 512.0) * s * glyph_scale
    bh = (112.0 / 512.0) * s * glyph_scale
    br = (46.0 / 512.0) * s * glyph_scale

    # Bubble tail triangle (bottom-left pointing down-left)
    tx1, ty1 = cx - 0.45 * bw, cy + bh - 0.05 * bh
    tx2, ty2 = cx - 0.72 * bw, cy + bh + 0.52 * bh
    tx3, ty3 = cx - 0.05 * bw, cy + bh - 0.01 * bh

    # Two accent dots inside the bubble
    dot_dx = (52.0 / 512.0) * s * glyph_scale
    dot_r = (21.5 / 512.0) * s * glyph_scale
    dot_y = cy

    smooth_k = max(1.0, (4.0 / 512.0) * s * glyph_scale)

    idx = 0
    for y in range(size):
        py = y + 0.5
        yn = py / s
        for x in range(size):
            px = x + 0.5
            xn = px / s

            t = 0.5 * (xn + yn)
            br_c = C1[0] + (C2[0] - C1[0]) * t
            bg_c = C1[1] + (C2[1] - C1[1]) * t
            bb_c = C1[2] + (C2[2] - C1[2]) * t

            if rounded:
                bg_sd = sd_rounded_box(px, py, 0.5 * s, 0.5 * s, 0.5 * s, 0.5 * s, bg_r)
                bg_cov = smooth_cov(bg_sd)
            else:
                bg_cov = 1.0

            if bg_cov <= 0.0:
                buf[idx] = 0
                buf[idx + 1] = 0
                buf[idx + 2] = 0
                buf[idx + 3] = 0
                idx += 4
                continue

            # Subtle diagonal highlight gloss near top edge
            gloss = max(0.0, 1.0 - (yn * 1.9)) * 10.0
            base_r = min(255.0, br_c + gloss)
            base_g = min(255.0, bg_c + gloss)
            base_b = min(255.0, bb_c + gloss * 0.5)

            # White speech bubble (smooth union of rounded box + tail)
            d_box = sd_rounded_box(px, py, cx, cy, bw, bh, br)
            d_tail = sd_triangle(px, py, tx1, ty1, tx2, ty2, tx3, ty3)
            d_bubble = smin(d_box, d_tail, smooth_k)
            bubble_cov = smooth_cov(d_bubble)

            # Composite white bubble onto blurple base
            r = base_r * (1.0 - bubble_cov) + 255.0 * bubble_cov
            g = base_g * (1.0 - bubble_cov) + 255.0 * bubble_cov
            b = base_b * (1.0 - bubble_cov) + 255.0 * bubble_cov

            # Cut two blurple accent dots on top of the white bubble
            d_dot_l = sd_circle(px, py, cx - dot_dx, dot_y, dot_r)
            d_dot_r = sd_circle(px, py, cx + dot_dx, dot_y, dot_r)
            dot_cov = smooth_cov(min(d_dot_l, d_dot_r)) * bubble_cov

            if dot_cov > 0.0:
                r = r * (1.0 - dot_cov) + C1[0] * dot_cov
                g = g * (1.0 - dot_cov) + C1[1] * dot_cov
                b = b * (1.0 - dot_cov) + C1[2] * dot_cov

            buf[idx] = int(round(clamp(r, 0.0, 255.0)))
            buf[idx + 1] = int(round(clamp(g, 0.0, 255.0)))
            buf[idx + 2] = int(round(clamp(b, 0.0, 255.0)))
            buf[idx + 3] = int(round(clamp(bg_cov * 255.0, 0.0, 255.0)))
            idx += 4

    return buf


def generate_svg() -> str:
    return """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="cord-bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#5865F2" />
      <stop offset="100%" stop-color="#4752C4" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" ry="112" fill="url(#cord-bg)" />
  <path
    d="M156 132h200c25.4 0 46 20.6 46 46v132c0 25.4-20.6 46-46 46H236l-76 58c-5.2 4-12.6-.1-12-6.6l4.6-51.4H156c-25.4 0-46-20.6-46-46V178c0-25.4 20.6-46 46-46z"
    fill="#ffffff"
  />
  <circle cx="204" cy="244" r="21.5" fill="#5865F2" />
  <circle cx="308" cy="244" r="21.5" fill="#5865F2" />
</svg>
"""


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    (ICONS_DIR / "icon.svg").write_text(generate_svg(), encoding="utf-8")

    specs = [
        ("icon-512.png", 512, True, 1.00),
        ("icon-192.png", 192, True, 1.00),
        ("favicon-32.png", 32, True, 1.02),
        ("icon-maskable-512.png", 512, False, 0.78),
        ("icon-maskable-192.png", 192, False, 0.78),
        ("apple-touch-icon.png", 180, False, 0.86),
    ]

    for filename, size, rounded, scale in specs:
        rgba = render_icon(size, rounded=rounded, glyph_scale=scale)
        write_png(ICONS_DIR / filename, size, size, rgba)
        print(f"Generated {filename} ({size}x{size}, rounded={rounded}, scale={scale})")


if __name__ == "__main__":
    main()
