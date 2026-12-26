#!/usr/bin/env python3
"""Extract the metatiles World 1-2, 1-3 and 1-4 use and World 1-1 never shows.

js/tiles.js draws World 1-1 with art that was lifted out of the original level,
pixel for pixel.  The other three levels of World 1 use metatiles 1-1 never
shows - coin rows, side pipes, tree ledges, lava, Bowser's bridge, the chains,
the axe, the castle block - and js/tiles.js has no art for them.

    python3 tools/extract_tiles.py --align    where each map strip lines up
    python3 tools/extract_tiles.py --palette  the colour each area uses per tile
    python3 tools/extract_tiles.py --report   the new art, as text
    python3 tools/extract_tiles.py --png      crops of it for the eye to check
    python3 tools/extract_tiles.py            write js/art2.js

How it works
  1. tools/decode_level.py reproduces the original loader, so the column and row
     of every metatile each area draws is known exactly.
  2. The reference maps are strips of 16x16 tiles whose top two rows are the
     status bar the map was captured with.  Where a strip lines up with the
     decoded grid is found by scoring every (column, row) offset on the whole
     grid of cells, which is the only test that can tell one all-ground level
     from another all-ground level.
  3. Every instance of a metatile in the strip is sampled and its pixels voted
     on, so one place where the map differs cannot corrupt the art.
  4. Tiles that 1-1 also has are compared against js/tiles.js's art pixel by
     pixel.  Same pattern, different colour -> that palette index simply means
     something else in this area, which is recorded as an override for the area
     kind.  That is the whole underground/castle palette story: the NES draws
     the very same CHR with a different palette row.
  5. New metatiles are then written with those same indices, so they come out
     in the area's colours for free.  Only colours no area has (the castle
     greys, lava) become new palette entries.
"""

import os
import re
import sys
import collections

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from PIL import Image

import decode_level as D
import gen_level_js as GL

ROOT = D.ROOT
RES = os.path.join(ROOT, ".smb_research")
OUT = os.path.join(ROOT, "js", "art2.js")

ROWS = D.ROWS               # 13 playfield rows
CELL = 16
BAND_ROWS = 15              # map strip rows, of which the first two are the HUD

# Reference strips (MarioWiki's NES maps of the three levels).  1-2intro is not
# among them: it draws nothing that 1-1 does not already draw, and the 1-2 map
# only carries its first 16 columns before carrying straight on with the
# underground area, which is far too little to align on.
MAPS = {
    "1-2": "mw_1_2.png",
    "1-3": "mw_1_3.png",
    "1-4": "mw_1_4.png",
}

# Columns of the area that are actually on the strip.
RANGE = {"1-2": 208}

PIN = {}

# Which map a metatile's art is taken from when more than one shows it.
PREFERRED = ["1-3", "1-4", "1-2"]

# Art js/tiles.js already has for a terrain character, and therefore which of
# its palette indices that character's colours are.
SHARED = {
    "#": "GROUND", "B": "BRICK", "Q": "QBLOCK", "S": "SOLID", "u": "USED",
    "k": "CASTLE_C", "p": "PIPE_TL", "P": "PIPE_TR", "l": "PIPE_SL",
    "r": "PIPE_SR", "o": "POLE_BALL", "|": "POLE_SHAFT",
    "a": "CASTLE_A", "b": "CASTLE_B", "c": "CASTLE_C", "d": "CASTLE_D",
    "e": "CASTLE_E", "f": "CASTLE_F", "X": "CASTLE_DOOR",
}

NEW = {
    "$": "COIN_TILE",
    "7": "SIDEPIPE_TL", "8": "SIDEPIPE_TC", "9": "SIDEPIPE_TR",
    "4": "SIDEPIPE_BL", "5": "SIDEPIPE_BC", "6": "SIDEPIPE_BR",
    "[": "LEDGE_L", "=": "LEDGE_C", "]": "LEDGE_R", ":": "LEDGE_TRUNK",
    "/": "LAVA_TOP", "~": "LAVA_BODY",
    "M": "BRIDGE", "y": "CHAIN", "A": "AXE", "K": "CASTLE_BLOCK",
}

KIND = GL.KIND


# --------------------------------------------------------------------- pal ---
INDEX = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"


def load_master():
    """SMB.PAL and SMB.TILE_ART straight out of js/tiles.js."""
    src = open(os.path.join(ROOT, "js", "tiles.js"), encoding="utf-8").read()
    m = re.search(r"SMB\.PAL = \[(.*?)\]", src, re.S)
    pal = [c.lower() for c in re.findall(r'"(#[0-9a-fA-F]{6})"', m.group(1))]
    arts = {}
    for name, body in re.findall(r'    ([A-Z0-9_]+): \[\n((?:      "[^"]*",?\n)+?)    \],?\n', src):
        arts[name] = re.findall(r"\"([^\"]*)\"", body)
    return pal, arts


PAL, MASTER = load_master()


def rgb(hexcol):
    return (int(hexcol[1:3], 16), int(hexcol[3:5], 16), int(hexcol[5:7], 16))


def hexof(col):
    return "#%02x%02x%02x" % col


PAL_RGB = [rgb(c) for c in PAL]
EXTRA = []                      # colours no 1-1 tile has


def dist(a, b):
    return abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2])


def new_index(col, tol=0x28):
    """Palette index for a colour: an existing one if something is close enough."""
    for i, p in enumerate(PAL_RGB):
        if dist(p, col) <= tol:
            return i, 0
    for i, p in enumerate(EXTRA):
        if dist(p, col) <= tol:
            return len(PAL) + i, 0
    EXTRA.append(col)
    return len(PAL) + len(EXTRA) - 1, 1


# ------------------------------------------------------------------- grid ---
def decoded(level):
    cols = GL.area_width(level)
    limit = RANGE.get(level, cols)
    _, _, parser, _ = D.load(level)
    grid, _ = parser.run(cols)
    return grid, cols, limit


# ------------------------------------------------------------- alignment ---
def band_crop(im, band=0):
    return im.crop((0, band * BAND_ROWS * CELL, im.width,
                    band * BAND_ROWS * CELL + BAND_ROWS * CELL)).convert("RGB")


def cell_counts(crop, rows):
    """Non-background pixel count of every 16x16 cell in the strip."""
    data = list(crop.getdata())
    w = crop.width
    bg = collections.Counter(data).most_common(1)[0][0]
    out = []
    for r in range(rows):
        row = []
        for c in range(w // CELL):
            n = 0
            for y in range(r * CELL, r * CELL + CELL):
                base = y * w + c * CELL
                for x in range(base, base + CELL):
                    if data[x] != bg:
                        n += 1
            row.append(n)
        out.append(row)
    return out, bg


def sample(data, w, col, row):
    return [data[(row * CELL + y) * w + col * CELL:
                 (row * CELL + y) * w + col * CELL + CELL] for y in range(CELL)]


def align(level, grid, cols, limit, cells):
    mapc = [1 if any(cells[r][c] for r in range(BAND_ROWS)) else 0
            for c in range(len(cells[0]))]

    def score(off, ro):
        bad = 0
        for r in range(ROWS):
            row = grid[r]
            mrow = cells[r + ro]
            for c in range(limit):
                mc = c + off
                b = 1 if 0 <= mc < len(mapc) and mrow[mc] else 0
                if b != (1 if row[c] != 0x00 else 0):
                    bad += 1
        return bad

    if level in PIN:
        off, ro = PIN[level]
        return off, ro, score(off, ro), [(score(off, ro), off, ro)]

    results = []
    for off in range(-40, 61):
        for ro in range(BAND_ROWS - ROWS + 1):
            results.append((score(off, ro), off, ro))
    results.sort()
    bad, off, ro = results[0]
    return off, ro, bad, results[:8]


def extract(level, im):
    grid, cols, limit = decoded(level)
    crop = band_crop(im)
    w = crop.width
    data = list(crop.getdata())
    cells, bg = cell_counts(crop, BAND_ROWS)
    off, row0, bad, cands = align(level, grid, cols, limit, cells)

    votes = {}
    for r in range(ROWS):
        for c in range(limit):
            ch = D.TILE_CHAR.get(grid[r][c])
            if ch is None or ch == ".":
                continue
            col = c + off
            if col < 0 or col >= w // CELL:
                continue
            blk = sample(data, w, col, r + row0)
            v = votes.setdefault(ch, [[collections.Counter() for _ in range(CELL)]
                                      for _ in range(CELL)])
            for y in range(CELL):
                for x in range(CELL):
                    v[y][x][blk[y][x]] += 1
    return {"level": level, "kind": KIND[level], "off": off, "row": row0,
            "bad": bad, "cands": cands, "bg": bg, "votes": votes,
            "cols": cols, "map_cols": w // CELL, "limit": limit}


def majority(votes, ch):
    """Vote grid -> 16 rows of (colour, background?) with the winning colour."""
    if ch not in votes:
        return None
    grid = []
    for y in range(CELL):
        line = []
        for x in range(CELL):
            cnt = votes[ch][y][x]
            if not cnt:
                line.append(None)
                continue
            col, n = cnt.most_common(1)[0]
            line.append(col)
        grid.append(line)
    return grid


# ------------------------------------------------------ area palettes ------
def area_palette(a):
    """For this area, what each js/tiles.js palette index is drawn as."""
    votes = a["votes"]
    pair = collections.defaultdict(collections.Counter)
    for ch, name in SHARED.items():
        if name not in MASTER or ch not in votes:
            continue
        art = MASTER[name]
        for y in range(CELL):
            for x in range(CELL):
                m = art[y][x]
                if m == ".":
                    continue
                col = votes[ch][y][x].most_common(1)[0][0]
                pair[INDEX.index(m)][col] += 1
    out = {}
    for i, cnt in pair.items():
        col, n = cnt.most_common(1)[0]
        total = sum(cnt.values())
        if n * 2 > total and n >= 8:
            out[i] = col
    return out


# ------------------------------------------------------------------ art ----
def art_of(a, ch, apal):
    grid = majority(a["votes"], ch)
    if grid is None:
        return None
    bg = a["bg"]
    rows = []
    for y in range(CELL):
        line = []
        for x in range(CELL):
            col = grid[y][x]
            if col is None or col == bg:
                line.append(".")
                continue
            # the area's own meaning for this colour first, then the master one
            best, bestd = -1, 1 << 30
            for i, c in apal.items():
                d = dist(c, col)
                if d < bestd:
                    best, bestd = i, d
            if best < 0 or bestd > 0x40:
                best, _ = new_index(col)
            line.append(INDEX[best])
        rows.append("".join(line))
    return rows


def build():
    cache = {}
    for level, fname in MAPS.items():
        cache[level] = extract(level, Image.open(os.path.join(RES, fname)))
    for a in cache.values():
        a["apal"] = area_palette(a)
        a["arts"] = {}
        for ch, name in NEW.items():
            for pref in PREFERRED:
                if a["level"] != pref:
                    continue
                rows = art_of(cache[pref], ch, cache[pref]["apal"])
                if rows:
                    a["arts"][name] = (pref, rows)
                    break
    return cache


# ------------------------------------------------------------------ main ---
def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "--write"
    cache = build()

    if mode == "--align":
        for level, a in cache.items():
            print("%-9s %-10s %3d cols (%2d on map) vs %3d map cols  "
                  "col_off=%3d row_off=%d  bad=%4d  bg=%s"
                  % (level, MAPS[level], a["cols"], a["limit"], a["map_cols"],
                     a["off"], a["row"], a["bad"], hexof(a["bg"])))
            print("          (bad, col_off, row_off):", a["cands"][:6])
        return

    if mode == "--palette":
        for level, a in cache.items():
            print("== %s (%s)  bg=%s" % (level, a["kind"], hexof(a["bg"])))
            for i in sorted(a["apal"]):
                got, want = hexof(a["apal"][i]), PAL[i]
                tag = "" if dist(a["apal"][i], rgb(want)) <= 0x28 else "  <- recolour"
                print("   %s  map %s   tiles.js %s%s" % (INDEX[i], got, want, tag))
        return

    if mode == "--report":
        for ch, name in sorted(NEW.items(), key=lambda kv: kv[1]):
            src = None
            for level in PREFERRED:
                if name in cache[level]["arts"]:
                    src = level
                    break
            if not src:
                print("%-13s NOT ON ANY MAP" % name)
                continue
            pref, rows = cache[src]["arts"][name]
            print("%-13s from %-9s" % (name, pref))
            for r in rows:
                print("      \"%s\"," % r)
        print("new palette:", [(INDEX[len(PAL) + i], hexof(c))
                               for i, c in enumerate(EXTRA)])
        return

    if mode == "--sheet":
        out = os.path.join(RES, "sheets")
        os.makedirs(out, exist_ok=True)
        for level, a in cache.items():
            crop = band_crop(Image.open(os.path.join(RES, MAPS[level])))
            grid, cols, limit = decoded(level)
            seen = {}
            for r in range(ROWS):
                for c in range(limit):
                    ch = D.TILE_CHAR.get(grid[r][c])
                    if ch and ch != "." and ch not in seen:
                        seen[ch] = (c, r)
            order = sorted(seen)
            Z = 4
            sheet = Image.new("RGB", (len(order) * (CELL * Z + 2) + 2,
                                      CELL * Z + 22), (40, 40, 40))
            from PIL import ImageDraw
            dr = ImageDraw.Draw(sheet)
            for i, ch in enumerate(order):
                c, r = seen[ch]
                x0, y0 = (c + a["off"]) * CELL, (r + a["row"]) * CELL
                tile = crop.crop((x0, y0, x0 + CELL, y0 + CELL)).resize(
                    (CELL * Z, CELL * Z), Image.NEAREST)
                x = i * (CELL * Z + 2) + 2
                sheet.paste(tile, (x, 2))
                dr.text((x, CELL * Z + 4), "%s$%s" % (ch, hexof(a["bg"])),
                        fill=(255, 255, 255))
                dr.text((x, CELL * Z + 12), "%d,%d" % (c, r), fill=(200, 200, 200))
            sheet.save(os.path.join(out, "%s.png" % level))
            print("%-9s %2d tiles: %s" % (level, len(order), " ".join(order)))
        return

    if mode == "--png":
        out = os.path.join(RES, "art_crops")
        os.makedirs(out, exist_ok=True)
        for level, a in cache.items():
            crop = band_crop(Image.open(os.path.join(RES, MAPS[level])))
            grid, cols, limit = decoded(level)
            seen = {}
            for r in range(ROWS):
                for c in range(limit):
                    ch = D.TILE_CHAR.get(grid[r][c])
                    if ch in NEW and ch not in seen:
                        seen[ch] = (c, r)
            for ch, (c, r) in sorted(seen.items()):
                x0, y0 = (c + a["off"]) * CELL, (r + a["row"]) * CELL
                crop.crop((x0 - 8, y0 - 8, x0 + CELL + 8, y0 + CELL + 8)) \
                    .resize((64, 64), Image.NEAREST) \
                    .save(os.path.join(out, "%s_%s.png" % (level, NEW[ch])))
            print(level, sorted(NEW[c] for c in seen))
        return

    # --write: js/art2.js
    arts, srcs = {}, {}
    for level in PREFERRED:
        for name, (pref, rows) in cache[level]["arts"].items():
            arts.setdefault(name, rows)
            srcs.setdefault(name, pref)
    pals = {}
    for level, a in cache.items():
        over = {}
        for i, col in a["apal"].items():
            if dist(col, PAL_RGB[i]) > 0x28:
                over[i] = col
        if over:
            pals.setdefault(KIND[level], over)

    lines = [
        "// ---------------------------------------------------------------------------",
        "// The metatiles World 1-2, 1-3 and 1-4 draw that World 1-1 never shows, and",
        "// what each kind of area draws the shared tiles in.",
        "//",
        "// GENERATED FILE - do not hand edit.  Run:",
        "//     python3 tools/extract_tiles.py",
        "// Lifted out of the reference maps in .smb_research the way js/tiles.js was:",
        "// every instance of a metatile in a strip is sampled and its pixels voted on,",
        "// and the colours are matched against js/tiles.js's SMB.PAL, so a brick in",
        "// 1-3 uses exactly the palette entries a brick in 1-1 uses.  SMB.PALS lists",
        "// the entries an area kind draws differently - the NES really does use the",
        "// same tile graphics with a different palette row underground and in a castle",
        "// - and SMB.TILE_BG is the colour that kind fills the screen with.",
        "// ---------------------------------------------------------------------------",
        "window.SMB = window.SMB || {};",
        "",
        "// Colours js/tiles.js has no entry for: the castle's grey blocks and its",
        "// lava.  SMB.PAL is extended with these before any art is built.",
        "SMB.PAL_EXTRA = [%s];" % ", ".join('"%s"' % hexof(c) for c in EXTRA),
        "",
        "// Background colour per area kind.",
        "SMB.TILE_BG = {",
    ]
    for level, a in cache.items():
        pals.setdefault(KIND[level], {})
    seen_kind = []
    for level in MAPS:
        k = KIND[level]
        if k in seen_kind:
            continue
        seen_kind.append(k)
        lines.append('  "%s": "%s",' % (k, PAL[0] if k == "ground" else hexof(cache[level]["bg"])))
    lines.append("}")
    lines.append("")
    lines.append("// Palette entries an area kind draws in its own colours, by index.")
    lines.append("SMB.PALS = {")
    for k in ("ground", "underground", "castle"):
        over = pals.get(k, {})
        body = ", ".join('%d: "%s"' % (i, hexof(c)) for i, c in sorted(over.items()))
        lines.append('  "%s": {%s},' % (k, body))
    lines.append("}")
    lines.append("")
    lines.append("// Terrain character -> art name, for the tiles 1-1 has no art for.")
    lines.append("SMB.TILE_OF2 = {")
    for ch, name in sorted(NEW.items(), key=lambda kv: kv[1]):
        if name in arts:
            lines.append('  "%s": "%s",' % (ch, name))
    lines.append("}")
    lines.append("")
    lines.append("SMB.TILE_ART2 = {")
    for name in sorted(arts):
        rows = arts[name]
        lines.append("    // from the %s map" % srcs[name])
        lines.append("    %s: [" % name)
        for r in rows:
            lines.append("      \"%s\"," % r)
        lines.append("    ],")
    lines.append("}")
    lines.append("")

    text = "\n".join(lines)
    if "--stdout" in sys.argv:
        sys.stdout.write(text)
        return
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    print("wrote %s (%d lines, %d tiles, %d new colours, %d recoloured indices)"
          % (OUT, text.count("\n"), len(arts), len(EXTRA),
             sum(len(v) for v in pals.values())))


if __name__ == "__main__":
    main()
