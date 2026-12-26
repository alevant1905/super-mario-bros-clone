#!/usr/bin/env python3
"""Print a window of columns from js/areas.js, with column rulers."""
import os
import re
import sys

AREAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "js", "areas.js")
src = open(AREAS, encoding="utf-8").read()


def rows(area):
    m = re.search(r'SMB\.AREAS\["%s"\] = \{.*?terrain: \[(.*?)\n  \],'
                  % re.escape(area), src, re.S)
    return re.findall(r'"([^"]*)"', m.group(1))


def main():
    for spec in sys.argv[1:]:
        area, a, b = spec.split(":")
        a, b = int(a), int(b)
        r = rows(area)
        print("== %s cols %d..%d (width %d)" % (area, a, b, len(r[0])))
        print("    " + "".join(str((c // 10) % 10) if c % 10 == 0 else " " for c in range(a, b)))
        print("    " + "".join(str(c % 10) for c in range(a, b)))
        for n, row in enumerate(r):
            print("%2d  %s" % (n, row[a:b]))


if __name__ == "__main__":
    main()
