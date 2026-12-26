#!/usr/bin/env python3
"""Which terrain characters are solid, straight from the ROM's BlockBuffer.

BlockBuffer (SMBDIS 3189) keeps a metatile in the block buffer - the grid the
collision code looks at - only if it is at or above BlockBuffLowBounds for its
class (bits 6-7).  Anything below is cleared to $00 and Mario walks through it.
Running the real level loader over every World 1 area therefore tells us exactly
which of js/areas.js's characters stop Mario, which he walks through, and which
are collected.
"""

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import decode_level as D

AREAS_JS = os.path.join(D.ROOT, "js", "areas.js")

# js/areas.js id -> decode_level.py level id
LEVEL_OF = {"1-1": "1-1", "1-2intro": "1-2intro", "1-2": "1-2",
            "1-2bonus": "1-2bonus", "1-3": "1-3", "1-4": "1-4"}


def area_terrain(js_id):
    src = open(AREAS_JS).read()
    m = re.search(r'SMB\.AREAS\["%s"\] = \{.*?terrain: \[(.*?)\n  \],'
                  % re.escape(js_id), src, re.S)
    return re.findall(r'"([^"]*)"', m.group(1))


def main():
    bounds = D.BlockBuffLowBounds
    print("BlockBuffLowBounds: %s" % " ".join("$%02x" % b for b in bounds))

    solid_of, mt_of, where = {}, {}, {}
    for js_id, level in LEVEL_OF.items():
        recs, hdr, parser, _ = D.load(level)
        cols = len(area_terrain(js_id)[0])
        grid, solid = parser.run(cols)
        rows = area_terrain(js_id)
        for r in range(D.ROWS):
            for c in range(cols):
                mt = grid[r][c]
                ch = rows[r][c]
                s = bool(solid[r][c])
                if ch == '.':
                    continue
                key = ch
                if key in solid_of and solid_of[key] != s:
                    where.setdefault((key, s), []).append("%s %d,%d mt=$%02x"
                                                          % (js_id, c, r, mt))
                solid_of[key] = s
                mt_of.setdefault(key, set()).add(mt)
    # Report anything that a single character means two different things.
    conflict = {}
    for key, _ in solid_of.items():
        for (k, s), w in where.items():
            if k == key:
                conflict.setdefault(k, []).append((s, w[:6], len(w)))
    for key in sorted(solid_of):
        mts = sorted(mt_of[key])
        print("  %-3s solid=%-5s metatiles=%s"
              % (key, solid_of[key], " ".join("$%02x" % m for m in mts)))
    print("\nconflicts (character used for both a solid and a non-solid metatile):")
    for k, v in sorted(conflict.items()):
        for s, w, n in v:
            print("  %s solid=%s  %d cells e.g. %s" % (k, s, n, "; ".join(w)))
    out = {k: int(v) for k, v in sorted(solid_of.items())}
    print("\nSMB.SOLID = {%s}"
          % ", ".join('"%s": %d' % (k, out[k]) for k in out if out[k]))


if __name__ == "__main__":
    main()
