#!/usr/bin/env python3
"""Bundle the game into one self-contained HTML file.

The result has no external references at all: no <script src>, no image, no
audio file, no font.  That is the point.  A folder of thirteen scripts is easy
to copy half of, and one missing file makes the game silently broken on a
Chromebook whose owner cannot explain what went wrong.  A single file cannot be
broken by a partial copy, and it fits on a USB stick a few hundred times over.

    python3 tools/build_single.py                 # writes dist/Super Mario Bros.html
    python3 tools/build_single.py --out /path.html

The load order is read out of index.html, so the bundle can never disagree with
the development page about which file comes first.
"""

import argparse
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, "index.html")
DEFAULT_OUT = os.path.join(ROOT, "dist", "Super Mario Bros.html")

# <script src="js/foo.js"></script>
SCRIPT_TAG = re.compile(r'[ \t]*<script src="(js/[A-Za-z0-9_.-]+)"></script>[ \t]*\n')


def read(path):
    with open(path, "r", encoding="utf-8") as fh:
        return fh.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=DEFAULT_OUT, help="where to write the bundle")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    html = read(INDEX)

    order = SCRIPT_TAG.findall(html)
    if not order:
        sys.exit("no <script src=\"js/...\"> tags found in index.html")

    # Every source must exist, and the order must be the one index.html uses.
    missing = [p for p in order if not os.path.exists(os.path.join(ROOT, p))]
    if missing:
        sys.exit("index.html loads files that do not exist: %s" % ", ".join(missing))

    total = 0
    def inline(match):
        nonlocal total
        path = match.group(1)
        src = read(os.path.join(ROOT, path))
        # A literal </script anywhere in the source would end the element early
        # and truncate the game.  None of the js/ files contain one; if one ever
        # appears, fail loudly here rather than shipping a broken file.
        if "</script" in src.lower():
            sys.exit("%s contains a </script sequence; it cannot be inlined" % path)
        total += len(src.encode("utf-8"))
        name = os.path.basename(path)
        return ("<script>\n// ---- %s %s----\n%s\n</script>\n"
                % (name, "=" * max(0, 60 - len(name)), src.rstrip("\n")))

    out_html, n = SCRIPT_TAG.subn(inline, html)
    if n != len(order):
        sys.exit("inlined %d of %d scripts" % (n, len(order)))

    # The development page lives in a folder; the bundle is one file that may be
    # opened straight off a USB stick.  Pinch-zoom is pinned off so a child
    # cannot pinch the picture away mid-jump, and viewport-fit lets the game use
    # a display cutout instead of letterboxing around it.
    out_html = out_html.replace(
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<meta name="viewport" content="width=device-width, initial-scale=1, '
        'maximum-scale=1, user-scalable=no, viewport-fit=cover">\n'
        '<meta name="color-scheme" content="dark">\n'
        '<meta name="description" content="Super Mario Bros. Worlds 1-1 to 4-1, '
        'playable offline, no internet needed.">')

    out_dir = os.path.dirname(os.path.abspath(args.out))
    os.makedirs(out_dir, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        fh.write(out_html)

    size = os.path.getsize(args.out)
    if not args.quiet:
        print("wrote %s" % os.path.relpath(args.out, ROOT))
        print("  %d script blocks inlined (%.1f KB of JavaScript)" % (n, total / 1024.0))
        print("  file size %.1f KB" % (size / 1024.0))
        print("  load order: %s" % ", ".join(os.path.basename(p) for p in order))
    return 0


if __name__ == "__main__":
    sys.exit(main())