#!/usr/bin/env python3
"""Run the game headlessly in JavaScriptCore and save the frames a scenario dumps.

There is no Node and no headless browser on this machine, so the js/ files are
concatenated with a small DOM stub (tools/harness/stub.js) and run under jsc.
A scenario is a js file in tools/harness/scenarios/; it drives SMB.stepGame and
calls dump()/shot() to emit frames, which are written out as PNGs.

    python3 tools/harness/run.py smoke
    python3 tools/harness/run.py strip 1-2 0 208
    python3 tools/harness/run.py play 1-4 0
    python3 tools/harness/run.py play 1-4 0 shot=120
    python3 tools/harness/run.py smoke --bundle   # run it against the .html

Frames land in .smb_research/harness-shots/<scenario>/ and every LOG line is
echoed, so a playthrough can be followed frame by frame.
"""

import base64
import os
import re
import subprocess
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
JSC = ("/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current"
       "/Helpers/jsc")
GEN = os.path.join(ROOT, ".smb_research", "tmp", "harness_gen.js")
SHOTS = os.path.join(ROOT, ".smb_research", "harness-shots")

# The same load order index.html uses.  tools/build_single.py reads this list
# straight out of index.html, so the two can never drift apart.
GAME_JS = ["tiles.js", "art2.js", "art3.js", "sprites.js", "sprites2.js", "sprites3.js",
           "areas.js", "level.js", "player.js", "entities.js", "entities2.js",
           "render.js", "audio.js", "game.js", "touch.js"]


BUNDLE = os.path.join(ROOT, "dist", "Super Mario Bros.html")

# <script>\n ... \n</script> as written by tools/build_single.py.
BUNDLE_SCRIPT = re.compile(r"<script>\n(.*?)\n</script>", re.S)


def scripts_from_bundle():
    """Pull the inlined script bodies back out of the built single file.

    This is what makes the bundle itself testable: the scenario then runs against
    the bytes that would go on the USB stick rather than against js/.
    """
    if not os.path.exists(BUNDLE):
        sys.exit("%s does not exist; run tools/build_single.py first"
                 % os.path.relpath(BUNDLE, ROOT))
    html = open(BUNDLE, encoding="utf-8").read()
    bodies = BUNDLE_SCRIPT.findall(html)
    # The bundle holds the 13 game files plus index.html's own boot block.
    if len(bodies) != len(GAME_JS) + 1:
        sys.exit("the bundle has %d script blocks, expected %d"
                 % (len(bodies), len(GAME_JS) + 1))
    if re.search(r"<script[^>]+src=", html):
        sys.exit("the bundle still loads an external file")
    return bodies


def build(scenario, args, from_bundle=False):
    parts = [open(os.path.join(ROOT, "tools", "harness", "stub.js")).read()]
    if from_bundle:
        parts.extend(scripts_from_bundle())
    else:
        for name in GAME_JS:
            parts.append(open(os.path.join(ROOT, "js", name)).read())
    parts.append("var ARGS = %r;\n" % (args,))
    parts.append(open(os.path.join(ROOT, "tools", "harness", "scenarios",
                                   scenario + ".js")).read())
    os.makedirs(os.path.dirname(GEN), exist_ok=True)
    text = "\n;\n".join(parts)
    with open(GEN, "w") as fh:
        fh.write(text)
    return text


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    args = sys.argv[2:]
    # --bundle rebuilds the single file and runs the scenario against it, so the
    # artefact that gets copied to a USB stick is the thing under test.
    from_bundle = "--bundle" in args
    if from_bundle:
        args = [a for a in args if a != "--bundle"]
        rc = subprocess.call([sys.executable,
                              os.path.join(ROOT, "tools", "build_single.py"),
                              "--quiet"])
        if rc:
            return rc
    scenario = sys.argv[1]
    text = build(scenario, args, from_bundle)
    try:
        proc = subprocess.run([JSC, GEN], capture_output=True, text=True, timeout=180)
    except subprocess.TimeoutExpired:
        print("jsc timed out (180 s); generated script is", GEN)
        return 1

    outdir = os.path.join(SHOTS, scenario)
    os.makedirs(outdir, exist_ok=True)
    frames = 0
    for line in proc.stdout.splitlines():
        kind, _, rest = line.partition("\t")
        if kind == "LOG":
            print(rest)
        elif kind == "ERR":
            print("ERROR:", rest)
        elif kind == "IMG":
            name, w, h, b64 = rest.split("\t")
            raw = base64.b64decode(b64)
            img = Image.frombytes("RGB", (int(w), int(h)), raw)
            path = os.path.join(outdir, name + ".png")
            img.save(path)
            frames += 1
            print("wrote", os.path.relpath(path, ROOT), img.size)
        else:
            print(line)
    if proc.stderr.strip():
        print("--- jsc stderr ---")
        print(proc.stderr.strip()[:4000])
    if proc.returncode:
        print("jsc exit", proc.returncode)
    print("%d frame(s) in %s" % (frames, os.path.relpath(outdir, ROOT)))
    return 0 if proc.returncode == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
