"""Print a rectangle of one of the .smb_research/mw_*.png walkthrough maps as
text, one character per distinct colour, with a legend.

    python3 tools/sprite_probe.py mw_1_4.png X Y W H

The mw maps line up 1:1 with the engine's coordinates used by js/areas.js:
map pixel (x, y) is the same point as the engine's (x, y) - the maps simply
have two spare rows along the top.  Handy when working out where an object's
art actually lives before extracting it with tools/extract_sprites.py.
"""
import os
import sys
from collections import Counter
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, ".smb_research")
ALPHA = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


def probe(png, box):
    im = Image.open(os.path.join(RES, png)).convert("RGB")
    x0, y0, w, h = box
    cols = []
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            c = im.getpixel((x, y))
            if c not in cols:
                cols.append(c)
    idx = {c: i for i, c in enumerate(cols)}
    for y in range(y0, y0 + h):
        print("".join(ALPHA[idx[im.getpixel((x, y))]] for x in range(x0, x0 + w)))
    top = Counter()
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            top[im.getpixel((x, y))] += 1
    print("legend " + " ".join("%s=#%02x%02x%02x(%d)" % (ALPHA[i], *cols[i], top[cols[i]])
                              for i in range(len(cols))))


if __name__ == "__main__":
    probe(sys.argv[1], tuple(int(v) for v in sys.argv[2].split(",")))
