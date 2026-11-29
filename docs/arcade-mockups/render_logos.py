#!/usr/bin/env python3
"""Original pixel-art club marks for Captain Adventure.

Both sports share one invented list. Shapes are drawn here (not traced from
a commercial logo). Silhouettes were checked against public-domain photos:
HAER Golden Gate tower (Jet Lowe, 1984), NPS Gateway Arch and Washington
Monument, NPS Mount Rushmore, Library of Congress Alamo facade (Highsmith),
Library of Congress Statue of Liberty torch construction photo, and NASA's
1925 Goddard rocket photo. Those photos are references only. They are not
painted into the marks.

Run: python3 docs/arcade-mockups/render_logos.py [out_dir]
"""

from __future__ import annotations

import math
import os
import sys

from PIL import Image

# Captain chrome and the Gulls uniform already in the football canvas.
NAVY = (13, 39, 72)
NAVY_DEEP = (8, 24, 48)
GOLD = (255, 210, 63)
GOLD_DEEP = (214, 158, 32)
INK = (22, 14, 10)
WHITE = (252, 252, 252)

# International orange sampled from the sunlit HAER tower steel, plus its shadow.
BRIDGE = (196, 75, 50)
BRIDGE_LIT = (214, 110, 78)
BRIDGE_DIM = (140, 48, 36)

# Rushmore granite vs the pale carved face (NPS photo).
ROCK = (150, 146, 132)
ROCK_LIT = (196, 190, 174)
ROCK_DIM = (96, 92, 82)
FACE = (214, 206, 186)

# Alamo limestone (Highsmith facade reads cool cream, not yellow adobe).
STONE = (214, 208, 198)
STONE_LIT = (236, 232, 224)
STONE_DIM = (150, 144, 136)

# Gateway Arch stainless (NPS photo: white highlight, cool gray shade).
STEEL = (214, 218, 222)
STEEL_LIT = (246, 247, 248)
STEEL_DIM = (120, 128, 136)

# Washington Monument marble. Upper shaft in the NPS photo is warmer than the base.
MARBLE = (236, 232, 206)
MARBLE_TOP = (206, 196, 160)
MARBLE_LIT = (250, 246, 226)

# 1886 torch: weathered copper, gilded flame.
COPPER = (47, 122, 104)
COPPER_LIT = (102, 184, 150)
COPPER_DIM = (24, 78, 66)
FLAME = (242, 176, 48)
FLAME_HOT = (255, 236, 170)
FLAME_DEEP = (210, 92, 28)

W, H = 96, 96
CX = CY = 48

FONT = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    "J": ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "01010", "01010", "00100"],
    "W": ["10001", "10001", "10001", "10101", "10101", "01010", "01010"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    "Z": ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    ",": ["00000", "00000", "00000", "00000", "00110", "00110", "01100"],
    ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
    "!": ["00100", "00100", "00100", "00100", "00000", "00100", "00000"],
}


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


class Pix:
    def __init__(self, w, h, bg=(0, 0, 0, 0)):
        self.w = w
        self.h = h
        self.im = Image.new("RGBA", (w, h), bg if len(bg) == 4 else bg + (255,))
        self.px = self.im.load()
        self.obj = set()

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[x, y]
        return (0, 0, 0, 0)

    def set(self, x, y, c, obj=False):
        x, y = int(x), int(y)
        if not (0 <= x < self.w and 0 <= y < self.h):
            return
        col = c if len(c) == 4 else c + (255,)
        self.px[x, y] = col
        if obj:
            self.obj.add((x, y))

    def rect(self, x, y, w, h, c, obj=False):
        for yy in range(int(y), int(y + h)):
            for xx in range(int(x), int(x + w)):
                self.set(xx, yy, c, obj)

    def fill_ellipse(self, cx, cy, rx, ry, c, obj=False):
        if rx <= 0 or ry <= 0:
            return
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1:
                    self.set(x, y, c, obj)

    def blob(self, cx, cy, rx, ry, light, mid, dark, obj=True):
        """Rounded volume. Light comes from the upper left."""
        if rx <= 0 or ry <= 0:
            return
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                dx = (x + 0.5 - cx) / rx
                dy = (y + 0.5 - cy) / ry
                if dx * dx + dy * dy > 1:
                    continue
                lit = -dx * 0.55 - dy * 0.85
                if lit > 0.38:
                    col = light
                elif lit < -0.22:
                    col = dark
                else:
                    col = mid
                self.set(x, y, col, obj)

    def fill_poly(self, pts, c, obj=False):
        if len(pts) < 3:
            return
        y0 = int(min(p[1] for p in pts))
        y1 = int(max(p[1] for p in pts))
        for y in range(y0, y1 + 1):
            xs = []
            for i in range(len(pts)):
                x1, y1 = pts[i]
                x2, y2 = pts[(i + 1) % len(pts)]
                if (y1 <= y < y2) or (y2 <= y < y1):
                    if y2 != y1:
                        t = (y + 0.5 - y1) / (y2 - y1)
                        xs.append(x1 + t * (x2 - x1))
            xs.sort()
            for i in range(0, len(xs) - 1, 2):
                for x in range(int(xs[i] + 0.5), int(xs[i + 1] + 0.5) + 1):
                    self.set(x, y, c, obj)

    def line(self, x0, y0, x1, y1, c, t=1, obj=False):
        x0, y0, x1, y1 = float(x0), float(y0), float(x1), float(y1)
        steps = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        r = max(0, (t - 1) / 2)
        for i in range(steps + 1):
            u = i / steps if steps else 0
            x = x0 + (x1 - x0) * u
            y = y0 + (y1 - y0) * u
            if r <= 0:
                self.set(x, y, c, obj)
            else:
                self.fill_ellipse(x, y, r + 0.6, r + 0.6, c, obj)

    def stroke_ellipse(self, cx, cy, rx, ry, c, thick=1.2, obj=False):
        inner = max(0.2, thick)
        for y in range(int(cy - ry - thick) - 1, int(cy + ry + thick) + 2):
            for x in range(int(cx - rx - thick) - 1, int(cx + rx + thick) + 2):
                dx = (x + 0.5 - cx) / rx
                dy = (y + 0.5 - cy) / ry
                d = math.sqrt(dx * dx + dy * dy)
                if abs(d - 1) <= inner / min(rx, ry):
                    self.set(x, y, c, obj)

    def star(self, cx, cy, r, c, obj=True):
        pts = []
        for i in range(10):
            ang = -math.pi / 2 + i * math.pi / 5
            rad = r if i % 2 == 0 else r * 0.42
            pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
        self.fill_poly(pts, c, obj)

    def outline(self, color=INK):
        extra = []
        for x, y in self.obj:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if (nx, ny) not in self.obj:
                    extra.append((nx, ny))
        for x, y in extra:
            if (x, y) not in self.obj:
                self.set(x, y, color, obj=False)

    def mask_badge(self, ring):
        """Keep a circular mark. Corners become transparent. Ring sits on the rim."""
        for y in range(self.h):
            for x in range(self.w):
                d = math.hypot(x + 0.5 - CX, y + 0.5 - CY)
                if d > 46:
                    self.px[x, y] = (0, 0, 0, 0)
                elif d > 43.5:
                    self.px[x, y] = INK + (255,)
                elif d > 40.5:
                    self.px[x, y] = ring + (255,)

    def text(self, s, x, y, scale, color, align="left", shadow=None):
        width = text_width(s, scale)
        if align == "center":
            x -= width // 2
        elif align == "right":
            x -= width
        if shadow:
            self._glyphs(s, x + scale, y + scale, scale, shadow)
        self._glyphs(s, x, y, scale, color)

    def _glyphs(self, s, x, y, scale, color):
        cursor = int(x)
        for ch in s:
            if ch == " ":
                cursor += 3 * scale
                continue
            glyph = FONT.get(ch, FONT.get(ch.upper()))
            if not glyph:
                cursor += 4 * scale
                continue
            for gy, row in enumerate(glyph):
                for gx, bit in enumerate(row):
                    if bit == "1":
                        self.rect(cursor + gx * scale, y + gy * scale, scale, scale, color)
            cursor += (len(glyph[0]) + 1) * scale


def text_width(s, scale):
    w = 0
    for ch in s:
        if ch == " ":
            w += 3 * scale
        else:
            glyph = FONT.get(ch, FONT.get(ch.upper(), ["0000"]))
            w += (len(glyph[0]) + 1) * scale
    return max(0, w - scale)


def new_badge(bg):
    p = Pix(W, H, bg)
    p.rect(0, 0, W, H, bg)
    return p


def finish(p, ring):
    p.outline(INK)
    p.mask_badge(ring)
    return p.im


def gulls():
    """Seagull in a captain's hat. Navy and gold, matching the Gulls uniform."""
    p = new_badge((18, 74, 150))
    # soft sky oval so the white bird separates from a flat field
    p.fill_ellipse(48, 50, 34, 32, (36, 104, 184))
    # wing, then a round chest and a big head
    p.blob(34, 62, 18, 11, (176, 196, 210), (120, 142, 158), (70, 90, 108))
    p.fill_ellipse(22, 60, 7, 4, (28, 36, 48), obj=True)  # black wing tip
    p.blob(46, 64, 22, 15, (255, 255, 255), (236, 242, 246), (190, 204, 214))
    p.blob(58, 44, 16, 15, (255, 255, 255), (244, 248, 252), (200, 214, 224))
    # tail
    p.fill_poly([(28, 66), (16, 60), (18, 72), (30, 70)], (230, 236, 240), obj=True)
    # beak: yellow, with the small red spot gulls actually have
    p.fill_poly([(70, 42), (86, 46), (70, 52)], (240, 176, 40), obj=True)
    p.fill_ellipse(74, 48, 2.2, 1.6, (216, 40, 32), obj=True)
    # eye
    p.fill_ellipse(64, 42, 3.2, 3.4, INK, obj=True)
    p.set(63, 41, WHITE, obj=True)
    p.set(65, 43, (40, 24, 16), obj=True)
    # smile line under the beak base
    p.line(60, 50, 68, 51, (180, 196, 206), 1, obj=True)
    # captain's peaked cap: white crown, gold band, black visor. Sits back so the eye shows.
    p.blob(56, 30, 14, 7, (255, 255, 255), (236, 236, 232), (190, 190, 186))
    p.rect(44, 33, 26, 4, GOLD, obj=True)
    p.fill_ellipse(70, 38, 12, 3.2, (18, 18, 20), obj=True)
    p.fill_ellipse(70, 37, 10, 1.6, (70, 70, 74), obj=True)
    # feet
    p.line(40, 76, 36, 82, (230, 170, 40), 2, obj=True)
    p.line(52, 77, 56, 83, (230, 170, 40), 2, obj=True)
    return finish(p, GOLD)


def gladiators():
    """Bronze galea in front of two international-orange bridge towers."""
    p = new_badge((126, 186, 214))
    # bay
    p.rect(0, 58, 96, 38, (46, 120, 168))
    p.line(8, 64, 88, 66, (186, 220, 232), 1)
    p.line(12, 72, 80, 70, (186, 220, 232), 1)

    def tower(x):
        # portal frame: two legs, three X bays, art-deco stepped crown
        p.rect(x, 28, 5, 44, BRIDGE, obj=True)
        p.rect(x + 12, 28, 5, 44, BRIDGE_DIM, obj=True)
        p.rect(x, 28, 5, 44, BRIDGE, obj=True)
        for yy in (36, 48, 60):
            p.rect(x, yy, 17, 3, BRIDGE_LIT, obj=True)
        # X braces in the two lower bays (the roadway bay stays open)
        p.line(x + 1, 39, x + 15, 48, BRIDGE_DIM, 1, obj=True)
        p.line(x + 15, 39, x + 1, 48, BRIDGE_DIM, 1, obj=True)
        p.line(x + 1, 51, x + 15, 60, BRIDGE_DIM, 1, obj=True)
        p.line(x + 15, 51, x + 1, 60, BRIDGE_DIM, 1, obj=True)
        # stepped crown, wider than the legs, then a small saddle
        p.rect(x - 2, 24, 21, 6, BRIDGE, obj=True)
        p.rect(x + 2, 19, 13, 6, BRIDGE_LIT, obj=True)
        p.rect(x + 6, 15, 5, 5, BRIDGE, obj=True)
        p.rect(x + 7, 12, 3, 4, (230, 230, 236), obj=True)

    tower(16)
    tower(63)
    # main cables: a shallow catenary between the saddles, plus side falls
    for i, yb in enumerate((20, 22)):
        pts = []
        for s in range(17):
            u = s / 16
            x = 22 + u * 52
            y = yb + math.sin(u * math.pi) * 10
            pts.append((x, y))
        for a, b in zip(pts, pts[1:]):
            p.line(a[0], a[1], b[0], b[1], (40, 44, 48), 1, obj=True)
    # side cables falling away
    p.line(22, 20, 6, 58, (40, 44, 48), 1, obj=True)
    p.line(74, 20, 90, 58, (40, 44, 48), 1, obj=True)

    # galea in front of the towers. Bowl, brow, cheek plates, neck guard.
    # Yellow bronze so it does not melt into the vermilion steel. No sword.
    bronze, bronze_l, bronze_d = (212, 168, 72), (244, 214, 130), (122, 78, 28)
    p.blob(48, 52, 16, 12, bronze_l, bronze, bronze_d)  # bowl
    p.blob(48, 34, 3.5, 10, (255, 110, 78), (198, 36, 32), (130, 16, 18))  # crest
    p.fill_ellipse(48, 24, 3, 3, (255, 150, 110), obj=True)
    p.rect(34, 46, 28, 4, bronze_d, obj=True)  # brow band
    # face opening: a wide slot, empty, framed in metal
    p.rect(40, 50, 16, 10, (42, 24, 16), obj=True)
    p.rect(38, 50, 3, 10, bronze_l, obj=True)
    p.rect(55, 50, 3, 10, bronze, obj=True)
    # cheek plates hang past the bowl
    p.rect(32, 54, 6, 14, bronze, obj=True)
    p.rect(58, 54, 6, 14, bronze_d, obj=True)
    p.rect(33, 54, 2, 12, bronze_l, obj=True)
    # neck guard sticks out, so the shape is a helmet and not a mound
    p.fill_ellipse(48, 66, 18, 5, bronze_d, obj=True)
    p.fill_ellipse(48, 64, 16, 3, bronze_l, obj=True)
    for rx, ry in ((36, 48), (60, 48), (34, 62), (62, 62)):
        p.set(rx, ry, (255, 230, 160), obj=True)
    return finish(p, BRIDGE_LIT)


def rockets():
    """Skinny 1930s liquid rocket cut from Rushmore granite, face carved in.

    The 1926 Goddard vehicle was an open pipe frame with the motor on top.
    At badge size that reads as a ladder. This mark uses the later 1930s
    pencil (nose, long body, small fins, nozzle at the bottom) and keeps it
    unpainted stone. The face is a recess in that stone, not a pasted oval.
    """
    p = new_badge((94, 166, 216))
    # exhaust first, behind a narrow nozzle
    p.fill_poly([(44, 80), (48, 90), (52, 80)], (255, 214, 90), obj=True)
    p.fill_poly([(45, 80), (48, 87), (51, 80)], (255, 120, 40), obj=True)
    # small low fins, not the big triangles of a cartoon rocket
    p.fill_poly([(40, 68), (30, 82), (41, 76)], ROCK_DIM, obj=True)
    p.fill_poly([(56, 68), (66, 82), (55, 76)], ROCK, obj=True)
    # long pencil body
    p.blob(48, 54, 9, 28, ROCK_LIT, ROCK, ROCK_DIM)
    # long nose, same granite
    p.fill_poly([(48, 12), (39, 36), (57, 36)], ROCK_LIT, obj=True)
    p.fill_poly([(48, 14), (43, 36), (48, 32)], ROCK, obj=True)
    # nozzle bell
    p.fill_poly([(42, 76), (38, 84), (58, 84), (54, 76)], ROCK_DIM, obj=True)
    p.rect(40, 82, 16, 2, (70, 66, 58), obj=True)
    p.line(40, 40, 56, 40, ROCK_DIM, 1, obj=True)
    # speckle, only on stone pixels
    stone_cols = {ROCK, ROCK_LIT, ROCK_DIM, FACE}
    rng_pts = []
    for y in range(H):
        for x in range(W):
            if p.get(x, y)[:3] in stone_cols:
                rng_pts.append((x, y))
    for i, (x, y) in enumerate(rng_pts):
        if (x * 13 + y * 7) % 11 == 0:
            p.set(x, y, ROCK_DIM if (i % 2 == 0) else ROCK_LIT, obj=True)

    def paint_if_stone(x, y, col):
        if p.get(x, y)[:3] in (ROCK, ROCK_LIT, ROCK_DIM, (70, 66, 58)):
            p.set(x, y, col, obj=True)

    # Relief, not a pasted face. Brow and eye sockets are recesses in the
    # same granite. The nose is a lighter ridge that stays inside the body.
    for y in range(46, 50):
        for x in range(42, 55):
            paint_if_stone(x, y, ROCK_DIM)
    # wide sockets under the brow, like a carving, not round dot eyes
    for cx in (44, 52):
        for x in range(cx - 2, cx + 3):
            paint_if_stone(x, 53, (58, 52, 46))
            paint_if_stone(x, 54, (48, 44, 38))
    for y in range(50, 62):
        paint_if_stone(48, y, ROCK_LIT)
    for x in range(45, 52):
        paint_if_stone(x, 64, (72, 66, 58))
    return finish(p, (90, 110, 140))


def outlaws():
    """1836 wide-brim hat, crossed lassos, a star, and the Alamo's stepped parapet."""
    p = new_badge((28, 78, 150))
    # A short facade, not a hat: rectangular steps, a door, two niches.
    p.rect(26, 24, 44, 16, STONE, obj=True)
    p.rect(30, 19, 36, 6, STONE, obj=True)
    p.rect(35, 15, 26, 5, STONE_LIT, obj=True)
    p.rect(42, 11, 12, 5, STONE, obj=True)
    p.rect(26, 24, 3, 16, STONE_DIM, obj=True)
    p.rect(44, 30, 8, 10, (72, 46, 30), obj=True)  # door
    p.fill_ellipse(48, 30, 4, 3, (72, 46, 30), obj=True)
    p.rect(32, 28, 4, 7, (150, 130, 112), obj=True)
    p.rect(60, 28, 4, 7, (150, 130, 112), obj=True)
    # two open rope loops, light against the sky, crossed behind the brim
    for cx, col in ((32, (222, 186, 130)), (64, (186, 140, 86))):
        p.stroke_ellipse(cx, 64, 13, 15, col, 1.25, obj=True)
        for ang in range(0, 360, 30):
            rad = math.radians(ang)
            p.set(cx + 13 * math.cos(rad), 64 + 15 * math.sin(rad), (248, 228, 180), obj=True)
    # 1836 hat in front: low round crown, wide brim, star on the band
    p.blob(48, 70, 28, 5, (168, 112, 60), (122, 74, 38), (74, 42, 22))
    p.blob(48, 60, 12, 8, (186, 128, 70), (130, 80, 40), (82, 48, 24))
    p.fill_ellipse(48, 53, 8, 3, (200, 150, 90), obj=True)
    p.rect(38, 62, 20, 3, (92, 28, 26), obj=True)
    p.star(48, 63, 4, GOLD, obj=True)
    return finish(p, GOLD_DEEP)


def explorers():
    """Head-on Gateway Arch (catenary, as tall as it is wide), coonskin cap, compass."""
    p = new_badge((150, 198, 216))
    # grass bank
    p.rect(0, 74, 96, 22, (70, 140, 78))
    p.rect(0, 74, 96, 3, (96, 168, 96))
    # arch from the NPS equation, thicker at the legs
    samples = []
    for i in range(48):
        xft = -299.2239 + 598.4478 * i / 47
        yft = 693.8597 - 68.7672 * math.cosh(0.0100333 * xft)
        yft = max(0.0, yft)
        px = 48 + (xft / 299.2239) * 34
        py = 78 - (yft / 625.09) * 62
        samples.append((px, py, i / 47))
    for x, y, u in samples:
        edge = min(u, 1 - u) * 2  # 0 at feet, 1 at crown
        rad = 5.4 - edge * 2.4
        shade = STEEL_LIT if x < 48 else STEEL
        if edge < 0.15:
            shade = STEEL_DIM
        p.fill_ellipse(x, y, rad, rad * 0.92, shade, obj=True)
    # left highlight along the inner crown
    for x, y, u in samples:
        if 0.35 < u < 0.55:
            p.set(x - 1, y, STEEL_LIT, obj=True)
    # compass high in the opening, clear of the cap so it cannot read as a head
    p.stroke_ellipse(48, 34, 7, 7, (180, 130, 48), 1.2, obj=True)
    p.fill_ellipse(48, 34, 5.5, 5.5, (232, 210, 160), obj=True)
    for ang in range(0, 360, 45):
        rad = math.radians(ang - 90)
        length = 5 if ang % 90 == 0 else 3
        p.line(48, 34, 48 + length * math.cos(rad), 34 + length * math.sin(rad), (120, 72, 28), 1, obj=True)
    p.fill_poly([(48, 29), (50, 34), (46, 34)], (176, 32, 32), obj=True)
    # Fur cap low, with a flat opening. Tail hangs to the right in pale and black rings.
    fur, fur_l, fur_d = (176, 124, 72), (214, 168, 110), (110, 72, 40)
    p.blob(38, 68, 10, 9, fur_l, fur, fur_d)
    p.rect(29, 74, 18, 3, fur_d, obj=True)
    for i, (tx, ty) in enumerate(((48, 66), (54, 70), (59, 75), (63, 80))):
        p.fill_ellipse(tx, ty, 3.4, 3.0, (24, 16, 12) if i % 2 == 0 else (242, 214, 160), obj=True)
    return finish(p, STEEL_LIT)


def minutemen():
    """1775 tricorn, a musket stood on its butt, and a tall two-tone obelisk."""
    p = new_badge((120, 176, 214))
    p.rect(0, 78, 96, 18, (86, 150, 86))
    # obelisk: about 8:1, pyramidion, and the stone joint partway up
    top, bot = 8, 84
    height = bot - top
    base_w = 11
    pyr = int(height * 0.12)
    joint = bot - int(height * 0.30)
    # shaft as a tapered quad
    top_w = 7
    p.fill_poly(
        [
            (48 - top_w / 2, top + pyr),
            (48 + top_w / 2, top + pyr),
            (48 + base_w / 2, bot),
            (48 - base_w / 2, bot),
        ],
        MARBLE,
        obj=True,
    )
    # warmer upper stone
    p.fill_poly(
        [
            (48 - top_w / 2, top + pyr),
            (48 + top_w / 2, top + pyr),
            (48 + base_w / 2 * 0.7, joint),
            (48 - base_w / 2 * 0.7, joint),
        ],
        MARBLE_TOP,
        obj=True,
    )
    # lit edge
    p.line(48 - top_w / 2, top + pyr, 48 - base_w / 2, bot, MARBLE_LIT, 1, obj=True)
    # pyramidion
    p.fill_poly(
        [(48, top), (48 - top_w / 2 - 0.5, top + pyr), (48 + top_w / 2 + 0.5, top + pyr)],
        (186, 176, 140),
        obj=True,
    )
    p.line(48, top, 48 - 1, top + pyr, MARBLE_LIT, 1, obj=True)
    # joint line
    jw = base_w * 0.72
    p.line(48 - jw / 2, joint, 48 + jw / 2, joint, (160, 150, 120), 1, obj=True)
    # two tiny windows near the cap
    p.set(47, top + pyr + 3, (90, 100, 120), obj=True)
    p.set(49, top + pyr + 3, (90, 100, 120), obj=True)

    # Tricorn kept clear of the shaft. Round crown, wide brim, three short corners.
    cx, cy = 22, 68
    hat, hat_l, hat_d = (22, 40, 92), (58, 86, 150), (10, 18, 48)
    p.fill_ellipse(cx, cy, 13, 5, hat, obj=True)
    p.blob(cx, cy - 8, 7, 6, hat_l, hat, hat_d)
    p.fill_poly([(cx - 11, cy - 2), (cx - 16, cy - 7), (cx - 7, cy - 3)], hat, obj=True)
    p.fill_poly([(cx + 11, cy - 2), (cx + 16, cy - 7), (cx + 7, cy - 3)], hat_d, obj=True)
    p.fill_poly([(cx - 5, cy + 2), (cx + 5, cy + 2), (cx, cy + 10)], hat, obj=True)
    p.line(cx - 10, cy - 1, cx + 10, cy - 1, GOLD, 1, obj=True)

    # Musket at order arms. Thin barrel, wooden stock, wide butt. Muzzle up.
    p.rect(79, 34, 2, 20, (54, 58, 64), obj=True)
    p.rect(78, 52, 4, 18, (110, 74, 40), obj=True)
    p.fill_poly([(77, 78), (84, 78), (83, 68), (78, 68)], (78, 48, 26), obj=True)
    p.rect(82, 54, 4, 5, (70, 46, 28), obj=True)
    p.line(85, 54, 85, 48, (36, 36, 40), 1, obj=True)
    return finish(p, MARBLE_LIT)


def torches():
    """1886 copper torch: verdigris cup and rail, gilded flame, a few sparks."""
    p = new_badge((14, 36, 72))
    # harbor night, a few window dots so it is a place and not a void
    for x, y in ((16, 22), (24, 30), (78, 18), (84, 36), (18, 48)):
        p.set(x, y, (255, 220, 140))
        p.set(x + 1, y, (255, 220, 140))
    # handle runs up into the cup so the torch is one object
    p.blob(48, 68, 5, 18, COPPER_LIT, COPPER, COPPER_DIM)
    p.rect(44, 58, 8, 3, (180, 140, 70), obj=True)  # grip band
    # cup flares, with the balcony rail the 1886 torch carried
    p.fill_poly([(40, 52), (30, 40), (66, 40), (56, 52)], COPPER, obj=True)
    p.fill_poly([(42, 50), (34, 42), (48, 42), (48, 50)], COPPER_LIT, obj=True)
    p.fill_ellipse(48, 40, 18, 5, COPPER_LIT, obj=True)
    p.stroke_ellipse(48, 39, 16, 4.5, (20, 70, 60), 1.1, obj=True)
    # rail posts
    for x in (34, 42, 48, 54, 62):
        p.line(x, 36, x, 40, COPPER_DIM, 1, obj=True)
    # gilded flame, several tongues, sitting in the cup
    p.fill_poly([(48, 14), (34, 38), (62, 38)], FLAME, obj=True)
    p.fill_poly([(48, 18), (40, 36), (56, 36)], FLAME_HOT, obj=True)
    p.fill_poly([(40, 22), (34, 36), (44, 34)], FLAME_DEEP, obj=True)
    p.fill_poly([(56, 20), (62, 36), (52, 34)], (255, 140, 40), obj=True)
    p.fill_ellipse(48, 30, 4, 6, (255, 250, 220), obj=True)
    # sparks, short and upward, not a second flame
    for x, y, dx, dy in (
        (30, 28, -2, -4),
        (66, 24, 3, -3),
        (28, 18, -1, -3),
        (70, 32, 2, -4),
        (36, 14, 0, -3),
        (60, 12, 2, -2),
    ):
        p.line(x, y, x + dx, y + dy, FLAME_HOT, 1, obj=True)
        p.set(x + dx, y + dy, WHITE, obj=True)
    return finish(p, FLAME)


def coconuts():
    """Smiling coconut in a white sailor cap."""
    p = new_badge((110, 196, 214))
    p.rect(0, 70, 96, 26, (232, 196, 120))  # sand
    p.rect(0, 64, 96, 8, (36, 140, 160))  # water line
    p.line(8, 66, 30, 64, WHITE, 1)
    p.line(50, 67, 80, 64, WHITE, 1)
    # husk
    p.blob(48, 58, 22, 20, (196, 132, 72), (140, 84, 42), (90, 52, 28))
    # fiber ticks
    for x, y, x2, y2 in (
        (32, 50, 28, 46),
        (36, 66, 30, 70),
        (64, 50, 70, 46),
        (66, 66, 72, 72),
        (48, 74, 48, 78),
    ):
        p.line(x, y, x2, y2, (96, 60, 32), 1, obj=True)
    # three pores: two eyes and the smaller nose pore, plus a smile
    p.fill_ellipse(40, 54, 2.6, 3.0, (48, 26, 16), obj=True)
    p.fill_ellipse(56, 54, 2.6, 3.0, (48, 26, 16), obj=True)
    p.set(39, 53, WHITE, obj=True)
    p.set(55, 53, WHITE, obj=True)
    p.fill_ellipse(48, 60, 1.6, 1.4, (72, 40, 24), obj=True)
    p.line(40, 66, 44, 69, (48, 26, 16), 1, obj=True)
    p.line(44, 69, 52, 69, (48, 26, 16), 1, obj=True)
    p.line(52, 69, 56, 66, (48, 26, 16), 1, obj=True)
    # blush
    p.fill_ellipse(36, 60, 2.5, 1.6, (196, 100, 80), obj=True)
    p.fill_ellipse(60, 60, 2.5, 1.6, (196, 100, 80), obj=True)
    # sailor cap: white crown, navy ribbon, short brim
    p.blob(48, 38, 18, 8, (255, 255, 252), (230, 236, 240), (180, 190, 198))
    p.rect(32, 40, 32, 4, (18, 48, 110), obj=True)
    p.fill_ellipse(64, 44, 8, 2.4, (18, 48, 110), obj=True)
    # ribbon tails
    p.line(62, 44, 70, 52, (18, 48, 110), 2, obj=True)
    p.line(66, 44, 74, 50, (18, 48, 110), 1, obj=True)
    return finish(p, (18, 48, 110))


TEAMS = [
    {
        "id": "harbor-gulls",
        "lines": ["HARBOR", "GULLS"],
        "home": True,
        "mark": gulls,
        "primary": (30, 95, 168),
        "blurb": "A white gull in a captain's hat, on the navy-and-gold home colors.",
    },
    {
        "id": "golden-gate-gladiators",
        "lines": ["GOLDEN GATE", "GLADIATORS"],
        "home": False,
        "mark": gladiators,
        "primary": BRIDGE,
        "blurb": "A bronze gladiator helmet in front of two vermilion bridge towers.",
    },
    {
        "id": "rushmore-rockets",
        "lines": ["RUSHMORE", "ROCKETS"],
        "home": False,
        "mark": rockets,
        "primary": ROCK_DIM,
        "blurb": "A skinny 1930s granite rocket with a face carved into the stone.",
    },
    {
        "id": "alamo-outlaws",
        "lines": ["ALAMO", "OUTLAWS"],
        "home": False,
        "mark": outlaws,
        "primary": (122, 74, 38),
        "blurb": "An 1836 round-crown hat, crossed lassos, a star, and the stepped Alamo parapet.",
    },
    {
        "id": "gateway-arch-explorers",
        "lines": ["GATEWAY ARCH", "EXPLORERS"],
        "home": False,
        "mark": explorers,
        "primary": (90, 110, 124),
        "blurb": "A stainless catenary arch, a ringed coonskin cap, and a brass compass.",
    },
    {
        "id": "monument-minutemen",
        "lines": ["MONUMENT", "MINUTEMEN"],
        "home": False,
        "mark": minutemen,
        "primary": (40, 70, 120),
        "blurb": "A navy tricorn and a musket stood on its butt, in front of a tall obelisk.",
    },
    {
        "id": "liberty-torches",
        "lines": ["LIBERTY", "TORCHES"],
        "home": False,
        "mark": torches,
        "primary": COPPER,
        "blurb": "An 1886 copper-green torch with a gilded flame and a few sparks.",
    },
    {
        "id": "coastal-coconuts",
        "lines": ["COASTAL", "COCONUTS"],
        "home": False,
        "mark": coconuts,
        "primary": (140, 84, 42),
        "blurb": "A smiling coconut in a white sailor cap with a navy ribbon.",
    },
]


def card_image(team, mark):
    """Circular mark plus the two-line name. Home club gets a small gold tag."""
    card = Pix(96, 128, NAVY)
    card.rect(0, 0, 96, 128, NAVY)
    card.im.paste(mark, (0, 0), mark)
    card.rect(10, 98, 76, 2, GOLD)
    card.text(team["lines"][0], 48, 104, 1, GOLD, align="center")
    card.text(team["lines"][1], 48, 114, 1, WHITE, align="center")
    if team["home"]:
        card.rect(34, 88, 28, 8, GOLD)
        card.text("HOME", 48, 89, 1, NAVY, align="center")
    return card.im


def up(im, scale):
    return im.resize((im.width * scale, im.height * scale), Image.NEAREST)


def save(im, path):
    im.save(path, "PNG", optimize=True)


def draw_field(p, y0, y1):
    for y in range(y0, y1):
        band = (y // 8) % 2
        p.rect(0, y, p.w, 1, (47, 168, 79) if band == 0 else (54, 184, 90))
    for x in range(0, p.w, 40):
        p.rect(x, y0, 1, y1 - y0, (255, 255, 255, 180))


def draw_park(p):
    """Night band, packed stands, grass. Same crowd colors the derby already uses."""
    p.rect(0, 0, p.w, 28, (32, 32, 92))
    crowd = [(252, 152, 56), (252, 252, 252), (216, 40, 0), (248, 216, 120), (60, 188, 252)]
    for i in range(420):
        x = (i * 37) % p.w
        y = 6 + (i * 7) % 18
        p.rect(x, y, 2, 2, crowd[i % 5])
    for y in range(28, p.h):
        band = ((y - 28) // 6) % 2
        p.rect(0, y, p.w, 1, (0, 168, 68) if band == 0 else (0, 184, 76))


def picker(title, subtitle, ticket, sport, marks, scale_mark=2):
    """One team-picker grid. Football uses the field; baseball uses the park."""
    Wd, Hd = 960, 640
    p = Pix(Wd, Hd, NAVY_DEEP)
    if sport == "football":
        draw_field(p, 0, Hd)
        p.rect(0, 0, Wd, 78, NAVY)
    else:
        draw_park(p)
        p.rect(0, 0, Wd, 78, (12, 24, 64))
        # dirt diamond hint behind the cards
        # dirt infield and two foul lines, so this board is a park and not a second field
        p.rect(0, 78, Wd, Hd - 78, (176, 122, 72))
        p.fill_poly([(0, 200), (480, 78), (960, 200), (960, Hd), (0, Hd)], (36, 140, 64))
        p.line(40, Hd - 8, 480, 90, WHITE, 2)
        p.line(920, Hd - 8, 480, 90, WHITE, 2)
    p.text(title, 24, 14, 3, GOLD, shadow=INK)
    p.text(subtitle, 24, 44, 2, WHITE)
    p.text(ticket, 936, 22, 2, GOLD, align="right")
    # cards
    mw = marks[0].width * scale_mark
    mh = marks[0].height * scale_mark
    gap_x, gap_y = 18, 14
    grid_w = 4 * mw + 3 * gap_x
    x0 = (Wd - grid_w) // 2
    y0 = 96
    for i, im in enumerate(marks):
        col, row = i % 4, i // 4
        x = x0 + col * (mw + gap_x)
        y = y0 + row * (mh + gap_y)
        big = up(im, scale_mark)
        p.im.paste(big, (x, y), big)
    return p.im


def title_banner(p, line_a, line_b, ticket):
    # Tall enough that the second line sits above the gold rule and the field.
    p.rect(0, 0, p.w, 70, NAVY)
    p.rect(0, 68, p.w, 3, GOLD)
    p.text("CAPTAIN ADVENTURE", 8, 3, 1, (140, 190, 220))
    p.text(line_a, 8, 14, 3, GOLD, shadow=INK)
    p.text(line_b, 8, 46, 2, WHITE)
    p.text(ticket, p.w - 6, 6, 1, GOLD, align="right")


def start_bar(p, extra):
    p.rect(0, p.h - 28, p.w, 28, NAVY)
    # start button, large even after the 3x scale (about 70px tall)
    p.rect(118, p.h - 24, 84, 18, GOLD)
    p.text("START", 160, p.h - 20, 2, NAVY, align="center")
    p.text("EASY", 8, p.h - 18, 2, WHITE)
    p.text(extra, p.w - 6, p.h - 18, 1, (190, 220, 240), align="right")


def title_gridiron(gulls_mark, rival_mark):
    p = Pix(320, 200, NAVY)
    draw_field(p, 40, 200)
    # end zones
    p.rect(0, 70, 36, 100, (198, 40, 40))
    p.rect(284, 70, 36, 100, (30, 95, 168))
    p.text("GULLS", 18, 110, 1, WHITE, align="center")
    # crowd
    crowd = [GOLD, WHITE, (255, 107, 107), (125, 211, 252), (30, 95, 168)]
    for i in range(180):
        p.rect((i * 17) % 320, 54 + (i % 5) * 3, 3, 3, crowd[i % 5])
    title_banner(p, "GRIDIRON BLITZ", "PICK A PLAY, THEN HIKE.", "TICKET 30")
    g = gulls_mark.resize((72, 72), Image.NEAREST)
    r = rival_mark.resize((72, 72), Image.NEAREST)
    p.im.paste(g, (70, 78), g)
    p.im.paste(r, (178, 78), r)
    p.text("VS", 160, 100, 3, WHITE, align="center", shadow=INK)
    p.text("HARBOR GULLS", 106, 152, 1, GOLD, align="center")
    p.text("GLADIATORS", 214, 152, 1, WHITE, align="center")
    start_bar(p, "90 SEC")
    return up(p.im, 3)


def title_derby(gulls_mark, rival_mark):
    p = Pix(320, 200, (32, 32, 92))
    draw_park(p)
    # outfield wall and an invented distance, not a famous park's number
    p.rect(0, 78, 320, 16, (30, 95, 168))
    p.rect(0, 78, 320, 2, GOLD)
    p.text("380 FT", 160, 82, 1, WHITE, align="center")
    # diamond already suggested by the wall and the grass
    p.fill_ellipse(160, 150, 18, 6, (190, 120, 60))
    title_banner(p, "HOME RUN DERBY", "SWING FOR THE FENCES", "TICKET 30")
    g = gulls_mark.resize((64, 64), Image.NEAREST)
    r = rival_mark.resize((64, 64), Image.NEAREST)
    p.im.paste(g, (36, 100), g)
    p.im.paste(r, (220, 100), r)
    p.text("GULLS", 68, 166, 1, GOLD, align="center")
    p.text("COCONUTS", 252, 166, 1, WHITE, align="center")
    # baseball
    p.fill_ellipse(160, 128, 8, 8, WHITE)
    p.line(154, 124, 166, 132, (216, 40, 0), 1)
    p.line(166, 124, 154, 132, (216, 40, 0), 1)
    start_bar(p, "75 SEC  3 OUTS")
    return up(p.im, 3)


def title_field_goal(gulls_mark):
    p = Pix(320, 200, (126, 196, 230))
    p.rect(0, 120, 320, 80, (47, 168, 79))
    for y in range(120, 200, 8):
        p.rect(0, y, 320, 4, (54, 184, 90))
    # football posts below the title band: uprights continue above the crossbar
    p.rect(124, 76, 4, 52, GOLD)
    p.rect(192, 76, 4, 52, GOLD)
    p.rect(124, 98, 72, 4, GOLD)
    p.rect(156, 102, 4, 26, WHITE)
    # ball
    p.fill_ellipse(70, 150, 10, 6, (120, 64, 32))
    p.line(64, 150, 76, 150, WHITE, 1)
    # wind pennant
    p.line(250, 70, 250, 130, (80, 60, 40), 2)
    p.fill_poly([(250, 74), (290, 84), (250, 96)], (220, 40, 40))
    p.text("WIND", 268, 100, 1, NAVY, align="center")
    title_banner(p, "FIELD GOAL", "KICKER", "TICKET 10")
    # the banner covers the sky; repaint the second line area is already in the banner
    g = gulls_mark.resize((48, 48), Image.NEAREST)
    p.im.paste(g, (8, 76), g)
    p.text("LAST-SECOND", 78, 128, 1, WHITE, align="center")
    start_bar(p, "60 SEC")
    return up(p.im, 3)


def build(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    marks = []
    cards = []
    blurbs = []
    for team in TEAMS:
        mark = team["mark"]()
        card = card_image(team, mark)
        marks.append(mark)
        cards.append(card)
        save(up(card, 4), os.path.join(out_dir, f"logo-{team['id']}.png"))
        blurbs.append((team["id"], team["blurb"]))
    by_id = {team["id"]: mark for team, mark in zip(TEAMS, marks)}
    save(
        picker(
            "GRIDIRON BLITZ",
            "EIGHT CLUBS. GULLS ARE HOME.",
            "TICKET 30",
            "football",
            cards,
        ),
        os.path.join(out_dir, "grid-gridiron-blitz-teams.png"),
    )
    save(
        picker(
            "HOME RUN DERBY",
            "SAME CLUBS ON THE PARK BOARD.",
            "TICKET 30",
            "baseball",
            cards,
        ),
        os.path.join(out_dir, "grid-home-run-derby-teams.png"),
    )
    save(
        title_gridiron(by_id["harbor-gulls"], by_id["golden-gate-gladiators"]),
        os.path.join(out_dir, "title-gridiron-blitz.png"),
    )
    save(
        title_derby(by_id["harbor-gulls"], by_id["coastal-coconuts"]),
        os.path.join(out_dir, "title-home-run-derby.png"),
    )
    save(
        title_field_goal(by_id["harbor-gulls"]),
        os.path.join(out_dir, "title-field-goal-kicker.png"),
    )
    return blurbs


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__))
    blurbs = build(out)
    for name, blurb in blurbs:
        print(f"logo-{name}.png  {blurb}")
    print("grid-gridiron-blitz-teams.png")
    print("grid-home-run-derby-teams.png")
    print("title-gridiron-blitz.png")
    print("title-home-run-derby.png")
    print("title-field-goal-kicker.png")


if __name__ == "__main__":
    main()
