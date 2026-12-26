#!/usr/bin/env python3
"""Print one World 1 area exactly as js/areas.js stores it.

    python3 tools/show_area.py 1-4
    python3 tools/show_area.py 1-2 150 175      # columns 150..175 only

The grid comes with a column ruler every 16 columns (one screen page), which is
how the original loader chops a level into pages, and the object records
(enemies, pipes, warps, scroll locks, holes) are listed underneath with their
column for each x, so a record can be read straight off the grid.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AREAS = os.path.join(ROOT, "js", "areas.js")

ROWS = " terrain content scenery enemies coins pipes holes sidePipes stairs "
KEYS = ROWS.split()


def area_block(src, area):
    start = src.index('SMB.AREAS["%s"] = {' % area)
    end = src.index("\n};", start)
    return src[start:end]


def scalar(block, key):
    m = re.search(r"\n  %s: (.*?)," % key, block)
    return m.group(1) if m else None


def rows_of(block):
    m = re.search(r"\n  terrain: \[\n((?:    \".*\",\n)+)", block)
    return [r for r in re.findall(r'"([^"]*)"', m.group(1))]


def list_of(block, key):
    m = re.search(r"\n  %s: (\[.*?\]),\n" % key, block, re.S)
    if not m:
        return []
    return re.findall(r"\{[^{}]*\}|\[[^\[\]]*\]", m.group(1))


def main():
    area = sys.argv[1] if len(sys.argv) > 1 else "1-1"
    lo = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    src = open(AREAS, encoding="utf-8").read()
    try:
        block = area_block(src, area)
    except ValueError:
        print("no area %s" % area)
        return
    grid = rows_of(block)
    cols = len(grid[0])
    hi = int(sys.argv[3]) if len(sys.argv) > 3 else cols - 1
    hi = min(hi, cols - 1)

    print("== %s  %d columns x %d rows  kind=%s  next=%s  time=%s  entrance=%s y=%s"
          % (area, cols, len(grid), scalar(block, "kind"), scalar(block, "next"),
             scalar(block, "timeLimit"), scalar(block, "entranceCtrl"),
             scalar(block, "startY")))
    print("   flagpole=%s castle=%s door=%s stop=%s bridge=%s..%s chain=%s axe=%s"
          % tuple(scalar(block, k) for k in
                  ("flagpoleCol", "castleCol", "castleDoorCol", "castleStopCol",
                   "bridge", "bridgeEnd", "chainCol", "axeCol")))

    tens = range(lo // 10 * 10, hi + 1, 10)
    ruler0 = "".join(str(c // 100 % 10).rjust(10) for c in tens)
    ruler1 = "".join(str(c // 10 % 10).rjust(10) for c in tens)
    ruler2 = "".join(str(c % 10).rjust(10) for c in tens)
    page = "".join("|" if c % 16 == 0 else " " for c in range(lo, hi + 1))
    print("   " + ruler0)
    print("   " + ruler1)
    print("   " + ruler2)
    print("   " + page)
    for r, row in enumerate(grid):
        print("r%-2d %s" % (r, row[lo:hi + 1]))

    for key in ("pipes", "sidePipes", "holes", "stairs", "warps", "enemies",
                "content", "coins", "scrollLocks", "warpLabels"):
        v = list_of(block, key)
        if not v:
            v = [scalar(block, key)] if scalar(block, key) not in (None, "null") else []
        if not v:
            continue
        print("-- %s (%d)" % (key, len(v)))
        for item in v:
            item = " ".join(item.split())
            m = re.search(r"x: (\d+), y: (\d+)", item)
            if m:
                x, y = int(m.group(1)), int(m.group(2))
                print("   col %-4d row %-3d  %s" % (x // 16, (y - 32) // 16, item))
            elif re.match(r"^\[?\d+, \d+\]?$", item):
                n, r = re.findall(r"\d+", item)
                print("   %-14s %s" % (item, "col %s row %s" % (n, r)))
            else:
                print("   %s" % item)


if __name__ == "__main__":
    main()
