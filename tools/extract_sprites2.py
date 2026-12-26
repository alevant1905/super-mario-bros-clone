#!/usr/bin/env python3
"""Lift the sprites World 1-2, 1-3 and 1-4 need out of the reference maps.

The maps in .smb_research are 1:1 NES scale.  Their terrain grid sits one row
above the row js/areas.js counts it on (map y = level y - 16, which align.py
measures as row_off 1), and an object is drawn a little below its own record,
so every target here searches a window around the record its enemy's entry
names and then grows the sprite out of that window:

  1. seed with the colours only this sprite has (a red koopa's reds, a firebar's
     oranges, Bowser's greens), which ignores terrain of the same shape;
  2. grow the bounding box outwards, absorbing any neighbouring pixel that is
     not the map's background for this area, until nothing new joins it - that
     picks up the sprite's whites and blacks, which a colour filter alone would
     cut off.

Colours are matched against the palettes the clone already draws with
(SMB.PAL, SMB.SPR_PAL, SMB.PALS) plus the NES colours these maps use, so an
index in the art generated here means the same colour in js/sprites.js.

    python3 tools/extract_sprites2.py probe    print what was found
    python3 tools/extract_sprites2.py write    write js/sprites2.js
"""
import os
import re
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, ".smb_research")
OUT = os.path.join(ROOT, "js", "sprites2.js")
ALPHA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"


def js_cols(path, start, end=None):
    src = open(os.path.join(ROOT, path), encoding="utf-8").read()
    i = src.index(start)
    j = src.index(end, i) if end else src.index("]", i)
    return [c.lower() for c in re.findall(r'"(#[0-9a-fA-F]{6})"', src[i:j])]


KNOWN = (js_cols("js/sprites.js", "SMB.SPR_PAL = [")
         + js_cols("js/tiles.js", "SMB.PAL = [")
         + js_cols("js/art2.js", "SMB.PALS = {", "}")
         + js_cols("js/art2.js", "SMB.TILE_BG = {", "}"))

# The NES colours these maps carry that the clone has no name for yet.
EXTRA = ["#d82800", "#b53120", "#fc9838", "#fcfcfc", "#f8d8a8", "#80d010",
         "#00a800", "#ffa440", "#e45c10", "#007c8d", "#b5ebf2", "#666666",
         "#fcbcb0", "#ffc8b8", "#e69c21", "#f83800", "#2a6e3f", "#49487f",
         "#9c4a00", "#ac7c00", "#b8b8b8", "#a4a3bf", "#0d9300", "#ea9e22",
         "#976d7f", "#c08550", "#0061a4", "#0000bc", "#3cbcfc", "#63adff",
         "#e89d21", "#f4b673", "#a93e10", "#5b1910", "#546f00", "#799810",
         "#c37411", "#064a00", "#754f11", "#d39a59", "#bc9690", "#649548",
         "#51803f", "#997350", "#decac8", "#cbb5bf", "#0c9300", "#8cd600",
         "#109400", "#ffcec5", "#ffccc5", "#994b0c", "#00b800", "#f8f8f8"]
PAL = list(dict.fromkeys(KNOWN + EXTRA))
RGB = {c: tuple(int(c[1 + i * 2:3 + i * 2], 16) for i in range(3)) for c in PAL}


def nearest(c, allow):
    """Snap a map pixel to the closest colour the sprite is allowed to use."""
    hexc = "#%02x%02x%02x" % c
    if hexc in PAL:
        return hexc if hexc in allow else None
    best, bd = None, 1 << 30
    for a in allow:
        d = sum((RGB[a][i] - c[i]) ** 2 for i in range(3))
        if d < bd:
            best, bd = a, d
    return best if bd <= 900 else None


# ---------------------------------------------------------------- targets ---
# name, map, area, enemy type, which one, window (left, top, width, height in
# pixels relative to the record's x and the clone's y), the colours that make
# up this sprite, and the colours the area draws its background/terrain with.
SKY, DARK = "#5c94fc", "#000000"
GROUND_BG = [SKY, "#c84c0c", "#80d010", "#00a800", "#0d9300", "#fcbcb0", "#3cbcfc"]
CASTLE_BG = [DARK, "#bcbcbc", "#747474", "#fcfcfc", "#666666", "#a4a3bf", "#c84c0c",
             "#80d010", "#00a800", "#5c94fc"]
UNDER_BG = ["#007c8d", "#b8b8b8", "#747474", "#fcfcfc", "#666666", "#b5ebf2",
            "#c84c0c", "#0c9300", "#8cd600", "#e89d21", "#d82800", "#fc9838"]
TARGETS = [
    ("KOOPA_R1", "map_1_3.png", "1-3", "koopaRed", 0, -24, -44, 64, 56,
     ["#d82800", "#b53120", "#fc9838"], GROUND_BG),
    ("KOOPA_R2", "map_1_3.png", "1-3", "koopaRed", 1, -24, -44, 64, 56,
     ["#d82800", "#b53120", "#fc9838"], GROUND_BG),
    ("PTROOPA1", "map_1_3.png", "1-3", "paratroopaRed", 0, -24, -44, 64, 56,
     ["#d82800", "#b53120", "#fc9838"], GROUND_BG),
    ("PTROOPA2", "map_1_3.png", "1-3", "paratroopaRed", 1, -24, -44, 64, 56,
     ["#d82800", "#b53120", "#fc9838"], GROUND_BG),
    ("PLAT_SIDE", "map_1_3.png", "1-3", "platformSide", 0, -24, -44, 96, 56,
     ["#d82800", "#b53120", "#fc9838"], GROUND_BG),
    ("PLAT_VERT", "map_1_3.png", "1-3", "platformVert", 0, -24, -44, 96, 56,
     ["#d82800", "#b53120", "#fc9838"], GROUND_BG),
    ("BOWSER", "map_1_4.png", "1-4", "bowser", 0, -40, -48, 112, 80,
     ["#0d9300", "#00a800", "#80d010", "#2a6e3f", "#51803f", "#649548"], CASTLE_BG),
    ("FLAME", "map_1_4.png", "1-4", "bowserFlame", 0, -40, -48, 112, 72,
     ["#d82800", "#b53120", "#fc9838", "#f83800", "#e45c10", "#ffa440"], CASTLE_BG),
    ("RETAINER", "map_1_4.png", "1-4", "retainer", 0, -40, -48, 96, 80,
     ["#2a6e3f", "#0d9300", "#00a800", "#80d010", "#51803f", "#649548",
      "#f8d8a8", "#ffc8b8"], CASTLE_BG),
    ("PLAT_LIFT", "map_1_2.png", "1-2", "platformDown", 0, -40, -40, 96, 56,
     ["#d82800", "#b53120", "#fc9838", "#fcfcfc", "#f8d8a8", "#ffa440"],
     UNDER_BG),
    ("FIREBAR", "map_1_4.png", "1-4", "firebar", 4, -40, -48, 112, 80,
     ["#d82800", "#b53120", "#fc9838", "#f83800", "#e45c10", "#ffa440",
      "#ac7c00", "#9c4a00"], CASTLE_BG),
]


def enemies_of(area, typ):
    src = open(os.path.join(ROOT, "js", "areas.js"), encoding="utf-8").read()
    i = src.index('SMB.AREAS["%s"]' % area)
    j = src.find("SMB.AREAS[", i + 10)
    body = src[i:j if j > 0 else len(src)]
    m = re.search(r"\n  enemies: (.*?),\n  coins", body, re.S)
    return [(int(a), int(b)) for t, a, b in
            re.findall(r'type: "([^"]+)", x: (-?\d+), y: (-?\d+)', m.group(1))
            if t == typ]


def lift(name, mapf, area, typ, idx, dx, dy, w, h, allow, bgcols):
    im = Image.open(os.path.join(RES, mapf)).convert("RGB")
    W, H = im.size
    px = im.load()
    rx, ry = enemies_of(area, typ)[idx]
    x0, y0 = max(0, rx + dx), max(0, ry + dy)
    x1, y1 = min(W, x0 + w), min(H, y0 + h)
    bg = set(bgcols)

    def at(x, y):
        return nearest(px[x, y], allow)

    # 1. seed on the densest patch of the sprite's own colours, so a stray pixel
    #    of the same colour somewhere in the window cannot start the growth.
    def density(cx, cy):
        n = 0
        for yy in range(cy - 2, cy + 3):
            for xx in range(cx - 2, cx + 3):
                if y0 <= yy < y1 and x0 <= xx < x1 and at(xx, yy):
                    n += 1
        return n

    seed, best = None, 0
    for y in range(y0, y1):
        for x in range(x0, x1):
            if not at(x, y):
                continue
            d = density(x, y)
            if d > best:
                best, seed = d, (x, y)
    if not seed or best < 6:
        return None
    box = [seed[0], seed[1], seed[0], seed[1]]

    # 2. flood out from the seed over every pixel that is not this area's
    #    background, which picks up the sprite's whites and blacks as well as the
    #    colours it was seeded on.  Anything the flood reaches belongs to the
    #    sprite; the rest of the window is left transparent.
    def live(x, y):
        if at(x, y):
            return True
        return ("#%02x%02x%02x" % px[x, y]) not in bg

    filled = set([seed])
    stack = [seed]
    while stack:
        cx, cy = stack.pop()
        for ny in range(cy - 1, cy + 2):
            for nx in range(cx - 1, cx + 2):
                if not (x0 <= nx < x1 and y0 <= ny < y1):
                    continue
                if (nx, ny) in filled or not live(nx, ny):
                    continue
                filled.add((nx, ny))
                stack.append((nx, ny))
    xs = [p[0] for p in filled]
    ys = [p[1] for p in filled]
    box = [min(xs), min(ys), max(xs), max(ys)]
    if (box[2] - box[0] + 1) * (box[3] - box[1] + 1) > 48 * 48:
        return None

    cols, art = [], []
    for y in range(box[1], box[3] + 1):
        row = []
        for x in range(box[0], box[2] + 1):
            if (x, y) not in filled:
                row.append(".")
                continue
            c = nearest(px[x, y], PAL)
            if c not in cols:
                cols.append(c)
            # Emit the index into PAL itself, not a per-sprite index, so the art
            # in js/sprites2.js can be drawn straight from SMB.SPR_PAL2.
            row.append(ALPHA[PAL.index(c)])
        art.append("".join(row))
    return dict(name=name, rec=(rx, ry), box=(box[0], box[1], box[2], box[3]),
                cols=cols, art=art, w=box[2] - box[0] + 1, h=box[3] - box[1] + 1)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "probe"
    out = []
    for t in TARGETS:
        r = lift(*t)
        if r is None:
            print("%-10s NOT FOUND" % t[0])
            continue
        out.append(r)
        print("== %-10s %2dx%-2d map box %s  record x=%d y=%d  cols %s"
              % (r["name"], r["w"], r["h"], r["box"], r["rec"][0], r["rec"][1],
                 " ".join("%s=%s" % (ALPHA[PAL.index(c)], c) for c in r["cols"])))
        if mode == "probe":
            for row in r["art"]:
                print("   |%s" % row)
    if mode != "write" or not out:
        return

    lines = [
        "// ---------------------------------------------------------------------------",
        "// The sprites World 1-2, 1-3 and 1-4 add to World 1-1: the red koopa and its",
        "// winged paratroopa, the moving platforms, one firebar segment (js/render.js",
        "// rotates it into a bar), Bowser, Bowser's flame and a retainer.",
        "//",
        "// GENERATED FILE - do not hand edit.  Run:",
        "//     python3 tools/extract_sprites2.py write",
        "// Lifted out of the reference maps in .smb_research at the position each",
        "// enemy's own record names, following tools/extract_sprites2.py.  The palette",
        "// below is js/sprites.js's SMB.SPR_PAL with the NES colours those maps use",
        "// appended, so an index here means the same colour there.",
        "// SMB.SPR_SWAP borrows art js/sprites.js already has with a different",
        "// palette, which is exactly what the NES does with a red koopa: the same",
        "// CHR tiles, a different palette row (InitRedKoopa -> RedKoopa $03).",
        "// ---------------------------------------------------------------------------",
        "window.SMB = window.SMB || {};",
        "",
        "SMB.SPR_PAL2 = [" + ", ".join('"%s"' % c for c in PAL) + "],",
        "",
        "SMB.SPR_ART2 = {"]
    for r in out:
        lines.append("  // %s, map pixels %s, from the record of %s at x=%d y=%d"
                     % (r["name"], r["box"], r["name"], r["rec"][0], r["rec"][1]))
        lines.append("  %s: [" % r["name"])
        for row in r["art"]:
            lines.append('    "%s",' % row)
        lines.append("  ],")
    lines.append("};")
    lines.append("")
    lines.append("SMB.SPR_META2 = {")
    for r in out:
        lines.append("  %s: [%d, %d, 0, 0]," % (r["name"], r["w"], r["h"]))
    lines.append("};")
    lines.append("")
    lines.append("// Same CHR data as the green koopa, another palette.")
    lines.append("SMB.SPR_SWAP = {")
    lines.append("  KOOPA_R1: { art: 'KOOPA1', pal: { B: '#d82800' } },")
    lines.append("  KOOPA_R2: { art: 'KOOPA2', pal: { B: '#d82800' } },")
    lines.append("  SHELL_R:  { art: 'SHELL',  pal: { B: '#d82800' } },")
    lines.append("};")
    lines.append("")
    open(OUT, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print("wrote %s (%d sprites)" % (OUT, len(out)))


if __name__ == "__main__":
    main()
