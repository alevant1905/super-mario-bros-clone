#!/usr/bin/env python3
"""Diff js/level.js against the layout produced by tools/decode_level.py.

Everything the clone draws for World 1-1 has to come from the original game's
own level loader, so this compares the hand-written level file with the layout
the transliterated NES routine builds from the real level data.
"""

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import decode_level as D

LEVEL_JS = os.path.join(D.ROOT, "js", "level.js")
AREAS_JS = os.path.join(D.ROOT, "js", "areas.js")

# Metatile -> the character js/level.js uses for it (see SMB.TILE_OF in js/render.js).
CHAR = {
    0x00: ".", 0x54: "#", 0x51: "B", 0x52: "k", 0x55: "B", 0x56: "B", 0x57: "B",
    0x58: "B", 0x59: "B", 0x5F: "Q", 0xC0: "Q", 0xC1: "Q",
    # $60 is the hidden 1-up block: nothing is drawn there, but it is solid.
    0x60: "H",
    # $c4 "empty block" is what the game writes back in place of a block that
    # has given up its content (js/game.js headBump); it never appears in the
    # level data itself, so nothing in js/level.js uses "u".
    0xC4: "u",
    0x61: "S", 0x24: "o", 0x25: "|",
    0x10: "p", 0x11: "P", 0x12: "p", 0x13: "P", 0x14: "l", 0x15: "r",
    0x45: "a", 0x46: "b", 0x47: "c", 0x48: "d", 0x49: "e", 0x4A: "f", 0x4B: "X",
}
SCENERY_MT = set([0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A,
                  0x80, 0x81, 0x82, 0x83, 0x84, 0x85])

# Scenery metatile -> the art name js/level.js uses (see SMB.TILE_ART in js/tiles.js).
# Hills are built from the three "mountain" groups in BackSceneryMetatiles:
#   left ($00,$05,$06)  middle ($07,$06,$0a)  right ($00,$08,$09)
SCENERY_NAME = {
    0x02: "BUSH1", 0x03: "BUSH2", 0x04: "BUSH3",
    0x05: "HILL1", 0x06: "HILL2", 0x07: "HILLTOP", 0x08: "HILL3",
    0x09: "HILL5", 0x0A: "HILL4",
    0x80: "CLOUD1", 0x81: "CLOUD2", 0x82: "CLOUD3",
    0x83: "CLOUD4", 0x84: "CLOUD5", 0x85: "CLOUD6",
}


def area_record(src, name):
    """The text of one `SMB.AREAS["name"] = { ... };` record."""
    m = re.search(r'SMB\.AREAS\["' + re.escape(name) + r'"\]\s*=\s*\{(.*?)\n\};',
                  src, re.S)
    if not m:
        raise SystemExit("no area " + name + " in js/areas.js")
    return m.group(1)


def read_level_js():
    # js/level.js used to hold 1-1 itself; the level data now lives in the
    # generated js/areas.js.  Slice the 1-1 record back out of it so this check
    # keeps working - and so the summary below reports 1-1's own numbers rather
    # than a mixture of every area in the file.
    src = open(LEVEL_JS, "r", encoding="utf-8").read()
    if "terrain:" not in src:
        src = area_record(open(AREAS_JS, "r", encoding="utf-8").read(), "1-1")
    block = re.search(r"terrain:\s*\[(.*?)\],", src, re.S).group(1)
    terrain = re.findall(r'"([^"]*)"', block)
    cblock = re.search(r"content:\s*\{(.*?)\}", src, re.S).group(1)
    content = {}
    for col, row, val in re.findall(r'"(\d+),(\d+)":\s*"(\w+)"', cblock):
        content[(int(col), int(row))] = val
    # js/areas.js keeps each scenery list on one line; the old js/level.js
    # spread it over several, so match the whole line rather than to a newline.
    sc = re.search(r"scenery:\s*(\[.*\])", src).group(1)
    scenery = [(int(a), int(b), c) for a, b, c in
               re.findall(r"\[\s*(\d+)\s*,\s*(\d+)\s*,\s*\"([A-Z_0-9]+)\"\s*\]", sc)]
    nums = dict((k, int(v)) for k, v in re.findall(r"(\w+):\s*(\d+)", src))
    return terrain, content, scenery, nums


def main():
    # js/level.js declares a couple of empty columns past the castle; the
    # original only ever draws as far as its own level data reaches, so compare
    # over the wider of the two.
    cols = int(sys.argv[1]) if len(sys.argv) > 1 else 211
    recs, b0, b1 = D.area_records(D.AREA_DATA_LABEL)
    parser = D.AreaParser(recs, D.Header(b0, b1), area_type=1)
    grid, solid = parser.run(cols)

    clone_terr, clone_content, clone_scenery, clone_nums = read_level_js()

    bad = 0
    for r in range(D.ROWS):
        # Scenery lives in its own list in the clone, so compare terrain only.
        want = "".join("." if m in SCENERY_MT else CHAR.get(m, "?") for m in grid[r])
        got = clone_terr[r] if r < len(clone_terr) else ""
        if want != got:
            for c, (a, b) in enumerate(zip(want, got)):
                if a != b:
                    bad += 1
                    print("terrain  row %2d col %3d  ROM '%s'($%02x)  file '%s'"
                          % (r, c, a, grid[r][c], b))
            if len(want) != len(got):
                print("terrain  row %2d length ROM %d file %d" % (r, len(want), len(got)))
    rom_content = {(c, r): what for (c, r, what) in parser.events.get("blocks", [])}
    for key in sorted(set(rom_content) | set(clone_content)):
        a, b = rom_content.get(key), clone_content.get(key)
        if a == b:
            continue
        # A ? block with no listed content is a coin block in the clone as well.
        if a == "coin" and b is None and CHAR.get(grid[key[1]][key[0]]) == "Q":
            continue
        bad += 1
        print("content  %s  ROM %s  file %s" % (str(key), a, b))

    # js/areas.js writes sceneryPeriod 0 for every area (the generator does not
    # carry the ROM's per-level value across); 1-1's scenery repeats every three
    # pages, i.e. 48 columns.
    per = clone_nums.get("sceneryPeriod") or 48
    want_scenery = {}
    for col in range(cols):
        buf = [0] * D.ROWS
        # only scenery, on a clean buffer
        p, cc = col >> 4, col & 15
        if parser.hdr.BackgroundScenery:
            idx = ((p % 3) << 4) + D.BSceneDataOffsets[parser.hdr.BackgroundScenery - 1] + cc
            byte = D.BackSceneryData[idx]
            if byte:
                row, x = byte >> 4, ((byte & 0x0F) - 1) * 3
                for i in range(3):
                    mt = D.BackSceneryMetatiles[x + i]
                    if mt:
                        want_scenery[(col, row)] = mt
                    row += 1
                    if row == 11:
                        break
    # The original only renders scenery on every third page, so the pattern is
    # identical for every 48 columns; compare one period.
    have_scenery = {(c % per, r): name for (c, r, name) in clone_scenery}
    want_named = {}
    for (c, r), mt in want_scenery.items():
        want_named[(c % per, r)] = SCENERY_NAME.get(mt, "$%02x" % mt)
    for key in sorted(set(want_named) | set(have_scenery)):
        a, b = want_named.get(key), have_scenery.get(key)
        if a != b:
            bad += 1
            print("scenery  %s  ROM %s  file %s" % (str(key), a, b))

    for key in ("cols", "enterPipe", "flagpoleCol", "castleCol", "castleDoorCol"):
        print("%-14s file %s" % (key, clone_nums.get(key)))
    ev = parser.events
    print("ROM flagpole      :", ev.get("flagpole"))
    print("ROM castle        :", ev.get("castle"), "stop", ev.get("castleStop"),
          "star flag", ev.get("starFlag"))
    print("ROM enter pipes   :", [p for p in ev.get("pipes", []) if p[0] == "enter"])
    print("ROM holes         :", ev.get("holes"))
    print("ROM unhandled     :", ev.get("unhandled"))
    print("differences       :", bad)


if __name__ == "__main__":
    main()
