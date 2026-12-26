"""Pull the sprites World 1-2, 1-3 and 1-4 need out of the reference maps.

The maps in .smb_research (mw_1_2.png, mw_1_3.png, mw_1_4.png) are 1:1 NES
scale: map pixel (x, y) is level pixel (x, y - 32), the 32-pixel band at the
top being the status bar.  js/areas.js already gives every enemy's position in
those same coordinates, so a sprite is found by cropping a window around the
position its own record names and taking the bounding box of everything in it
that is not the local background.

Every sampled colour is snapped to the nearest entry of the palettes the clone
already uses (SMB.PAL in js/tiles.js, SMB.SPR_PAL in js/sprites.js,
SMB.PAL_EXTRA in js/art2.js), which is what keeps a lifted sprite on the same
colours as the ones js/sprites.js drew by hand.

    python3 tools/extract_sprites.py probe      print what was found
    python3 tools/extract_sprites.py write      write js/sprites2.js
"""
import os
import re
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, ".smb_research")
ALPHA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

# ---------------------------------------------------------------- palettes --
def js_list(path, name):
    src = open(os.path.join(ROOT, path)).read()
    i = src.index(name)
    j = src.index("]", i)
    return [c.lower() for c in re.findall(r'"#([0-9a-fA-F]{6})"', src[i:j])]


def hexes(rgb):
    return "#%02x%02x%02x" % rgb


def load_palette():
    cols = []
    for path, name in (("js/tiles.js", "SMB.PAL = ["),
                       ("js/sprites.js", "SMB.SPR_PAL = ["),
                       ("js/art2.js", "SMB.PAL_EXTRA = ["),
                       ("js/art2.js", "SMB.PALS = {")):
        for h in js_list(path, name):
            if h not in cols:
                cols.append(h)
    return cols


PAL = load_palette()
RGB = [tuple(int(h[1 + i * 2: 3 + i * 2], 16) for i in range(3)) for h in PAL]


def snap(c):
    """Nearest known palette entry."""
    best, bi = 1 << 30, 0
    for i, p in enumerate(RGB):
        d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2
        if d < best:
            best, bi = d, i
    return PAL[bi], best


# ------------------------------------------------------------------ targets --
# map file, level id in js/areas.js, enemy index in that area's list, and the
# size of the window to look in.
# How a map lines up with the level: map_1_3/1_4 are a plain strip of the
# playfield with one spare row on top (align.py puts the grid at row 1 of the
# map), so a playfield y is 16 pixels higher in the file than the engine counts
# it.  The mw_ maps carry the 32-pixel status bar instead.
MAP_OFF = {"map_1_2.png": (0, -16), "map_1_3.png": (0, -16),
           "map_1_4.png": (0, -16), "mw_1_2.png": (0, 0),
           "mw_1_3.png": (0, 0), "mw_1_4.png": (0, 0)}

# map, area, enemy type, which one of them, then the window: how far left and
# above the record's position to look, and how wide and tall the window is.
TARGETS = [
    ("map_1_4.png", "1-4", "bowser", 0, 8, 8, 64, 64),
    ("map_1_4.png", "1-4", "bowserFlame", 0, 8, 8, 48, 32),
    ("map_1_4.png", "1-4", "retainer", 0, 16, 8, 48, 48),
    ("map_1_3.png", "1-3", "paratroopaRed", 0, 8, 8, 40, 40),
    ("map_1_3.png", "1-3", "paratroopaRed", 1, 8, 8, 40, 40),
    ("map_1_3.png", "1-3", "platformSide", 0, 8, 8, 96, 40),
    ("map_1_3.png", "1-3", "platformSide", 1, 8, 8, 96, 40),
    ("map_1_3.png", "1-3", "platformVert", 0, 8, 8, 96, 40),
    ("map_1_3.png", "1-3", "koopaRed", 0, 8, 8, 40, 40),
    ("map_1_3.png", "1-3", "koopaRed", 1, 8, 8, 40, 40),
    ("map_1_4.png", "1-4", "firebar", 0, 24, 24, 80, 80),
    ("map_1_2.png", "1-2", "platformDown", 0, 8, 8, 48, 32),
    ("map_1_2.png", "1-2", "platformUp", 0, 8, 8, 48, 32),
]


def enemies_of(level, typ):
    src = open(os.path.join(ROOT, "js/areas.js")).read()
    i = src.index('SMB.AREAS["%s"]' % level)
    j = src.find("SMB.AREAS[", i + 10)
    if j < 0:
        j = len(src)
    m = re.search(r"\n  enemies: (.*?),\n  coins", src[i:j], re.S)
    out = []
    for mm in re.finditer(r'type: "([^"]+)", x: (-?\d+), y: (-?\d+)', m.group(1)):
        if mm.group(1) == typ:
            out.append((int(mm.group(2)), int(mm.group(3))))
    return out


def crop_window(im, x, y, dx, dy, dw, dh):
    x0 = max(0, x - dx)
    y0 = max(0, y - dy)
    return im.crop((x0, y0, min(im.width, x0 + dw), min(im.height, y0 + dh))), x0, y0


def content_box(px, w, h, bg):
    xs = [x for x in range(w) for y in range(h) if px[x, y] != bg]
    ys = [y for y in range(h) for x in range(w) if px[x, y] != bg]
    if not xs:
        return None
    return min(xs), min(ys), max(xs), max(ys)


def find_target(t):
    mapf, level, typ, idx, dx, dy, dw, dh = t
    im = Image.open(os.path.join(RES, mapf)).convert("RGB")
    pos = enemies_of(level, typ)
    x, y = pos[idx]
    ox, oy = MAP_OFF[mapf]
    win, x0, y0 = crop_window(im, x + ox, y + oy, dx, dy, dw, dh)
    w, h = win.size
    px = win.load()
    freq = {}
    for cy in range(h):
        for cx in range(w):
            c = px[cx, cy]
            freq[c] = freq.get(c, 0) + 1
    bg = max(freq.items(), key=lambda kv: kv[1])[0]
    box = content_box(px, w, h, bg)
    if box is None:
        return None
    x1, y1, x2, y2 = box
    art = []
    cols = []
    for cy in range(y1, y2 + 1):
        row = []
        for cx in range(x1, x2 + 1):
            c = px[cx, cy]
            if c == bg:
                row.append(".")
                continue
            hexc, _ = snap(c)
            if hexc not in cols:
                cols.append(hexc)
            row.append(ALPHA[cols.index(hexc)])
        art.append("".join(row))
    return dict(map=mapf, typ=typ, x=x, y=y, box=(x0 + x1, y0 + y1, x0 + x2, y0 + y2),
                bg=hexes(bg), cols=cols, art=art, w=x2 - x1 + 1, h=y2 - y1 + 1)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "probe"
    found = []
    for t in TARGETS:
        r = find_target(t)
        found.append(r)
        if r is None:
            print("%-14s NOT FOUND" % t[2])
            continue
        print("== %s  (%s at x=%d y=%d)  box %s  %dx%d  bg %s"
              % (t[2], t[0], r["x"], r["y"], r["box"], r["w"], r["h"], r["bg"]))
        print("   cols: " + " ".join("%s=%s" % (ALPHA[i], c) for i, c in enumerate(r["cols"])))
        if mode == "probe":
            for row in r["art"]:
                print("   |%s" % row)
    if mode == "write":
        write(out=found)


if __name__ == "__main__":
    main()
