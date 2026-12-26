#!/usr/bin/env python3
"""Check the built single file inside a real browser engine.

The jsc harness proves the game logic; this proves the thing jsc cannot — that
the shipped .html boots in Chrome, that the on-screen pad appears only on a
device with a touch screen, and that synthetic pointer events really drive Mario.

    python3 tools/harness/browser_check.py          # both configurations
    python3 tools/harness/browser_check.py --touch  # just the touch one

It looks for Google Chrome and skips with a clear message if it is not there,
rather than reporting a false pass.
"""

import argparse
import html
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BUNDLE = os.path.join(ROOT, "dist", "Super Mario Bros.html")
DRIVER = os.path.join(ROOT, "tools", "harness", "browser_driver.js")

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
]

RESULT = re.compile(r'<pre id="results">(.*?)</pre>', re.S)


def find_chrome():
    for path in CHROME_CANDIDATES:
        if os.path.exists(path):
            return path
    return shutil.which("google-chrome") or shutil.which("chromium")


def make_test_page():
    src = open(BUNDLE, encoding="utf-8").read()
    driver = open(DRIVER, encoding="utf-8").read()
    if src.count("</body>") != 1:
        sys.exit("the bundle does not have exactly one </body>")
    page = src.replace("</body>", "<script>\n%s\n</script>\n</body>" % driver)
    tmp = os.path.join(tempfile.gettempdir(), "smb_browser_check.html")
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(page)
    return tmp


def run(chrome, page, suffix):
    profile = tempfile.mkdtemp(prefix="smb-chrome-")
    cmd = [chrome, "--headless=new", "--disable-gpu", "--no-first-run",
           "--no-default-browser-check", "--user-data-dir=" + profile,
           "--virtual-time-budget=20000", "--window-size=900,700", "--dump-dom"]
    url = "file://" + page + suffix
    proc = subprocess.run(cmd + [url], capture_output=True, text=True, timeout=180)
    shutil.rmtree(profile, ignore_errors=True)

    m = RESULT.search(proc.stdout)
    if not m:
        return None, proc.stdout
    return html.unescape(m.group(1)), proc.stdout


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--touch", action="store_true", help="only run the touch case")
    ap.add_argument("--keyboard", action="store_true", help="only run the keyboard case")
    args = ap.parse_args()

    if not os.path.exists(BUNDLE):
        subprocess.check_call([sys.executable,
                               os.path.join(ROOT, "tools", "build_single.py"), "--quiet"])

    chrome = find_chrome()
    if not chrome:
        print("SKIP  no Chrome or Chromium found; install one to run this check.")
        print("      the jsc harness still covers the game logic:")
        print("        python3 tools/harness/run.py touch")
        return 0

    page = make_test_page()
    cases = []
    if not args.touch:
        cases.append(("keyboard only", ""))
    if not args.keyboard:
        cases.append(("touch screen", "#touch"))

    failures = 0
    for label, suffix in cases:
        text, raw = run(chrome, page, suffix)
        print("=== %s ===" % label)
        if text is None:
            print("  no results — the page did not finish.  Chrome said:")
            print("  " + raw.strip()[-600:].replace("\n", "\n  "))
            failures += 1
            continue
        lines = [l for l in text.splitlines() if l.strip()]
        for line in lines:
            print("  " + line)
        if any(l.startswith("FAIL") for l in lines):
            failures += 1

    print()
    if failures:
        print("BROWSER CHECK: %d configuration(s) failed" % failures)
        return 1
    print("BROWSER CHECK: all configurations passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())