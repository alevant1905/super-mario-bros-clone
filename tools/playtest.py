#!/usr/bin/env python3
# ---------------------------------------------------------------------------
# Headless playtest harness.
#
# Drives the game in headless Chrome through a JSON script, so a playthrough
# can be checked without a human at the keyboard: it prints the console errors
# (which is how a broken js/ file shows up), a state line after every action,
# and writes a PNG per action for eyeballing.
#
#   python3 tools/playtest.py boot
#   python3 tools/playtest.py run tools/scripts/walk11.json
#
# Script = list of actions:
#   {"act":"start"}                      call SMB.startGame()
#   {"act":"hold","keys":"rb","frames":120,"shot":"run"}   hold buttons
#   {"act":"tap","keys":"ad","frames":3} release every other frame
#   {"act":"goto","area":"1-3","page":0,"lives":5}         jump straight to an area
#   {"act":"state"}                      print the state line
#   {"act":"shot","name":"thing"}        write shots/thing.png
#   {"act":"js","code":"SMB.G.timer=10"} run raw JavaScript
# keys: l left, r right, u up, d down, a jump, b run.
# ---------------------------------------------------------------------------
import json
import os
import sys

from selenium import webdriver
from selenium.webdriver.chrome.options import Options

URL = os.environ.get('SMB_URL', 'http://127.0.0.1:8765/index.html')
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.environ.get('SMB_SHOTS', os.path.join(HERE, 'shots'))

KEYMAP = {'l': 'left', 'r': 'right', 'u': 'up', 'd': 'down', 'a': 'a', 'b': 'b'}

# SMB.stepGame takes the pad object directly, which is far more reliable than
# synthesising key events: no browser defaults, no repeat handling, exact frames.
HOLD_JS = """
var keys = arguments[0], frames = arguments[1], tap = arguments[2];
var inp = {left:false,right:false,down:false,a:false,b:false};
for (var i = 0; i < keys.length; i++) {
  var k = %s[keys.charAt(i)];
  if (!k) continue;
  inp[k] = true;
}
var p = SMB.G.player;
for (var f = 0; f < frames; f++) {
  if (tap && p) {                       // alternate A so jumps re-trigger
    inp.a = (f % 4) < 2;
  }
  SMB.stepGame(inp);
  SMB.R.draw(SMB.G);
}
return 1;
""" % json.dumps(KEYMAP)

STATE_JS = """
var G = SMB.G, p = G.player;
var kinds = {}, n = 0;
for (var i = 0; i < G.entities.length; i++) {
  var e = G.entities[i];
  kinds[e.kind] = (kinds[e.kind] || 0) + 1;
  n++;
}
return {
  mode: G.mode, phase: G.phase, area: G.area && G.area.id, level: G.levelName,
  page: Math.floor(G.camX / 256), camX: G.camX,
  x: p ? Math.round(p.x) : null, y: p ? Math.round(p.y) : null,
  size: p ? p.size : null, state: p ? p.state : null,
  timer: G.timer, lives: G.lives, score: G.score, coins: G.coins,
  entities: n, kinds: kinds, task: G.subroutine, error: window.__smbError || null
};
"""

ERROR_HOOK = """
window.__smbError = null;
window.addEventListener('error', function (e) {
  window.__smbError = String(e.message) + ' @ ' + (e.filename || '') + ':' + e.lineno;
});
"""


def open_browser():
    o = Options()
    o.add_argument('--headless=new')
    o.add_argument('--no-sandbox')
    o.add_argument('--disable-gpu')
    o.add_argument('--mute-audio')
    o.add_argument('--window-size=1024,980')
    o.set_capability('goog:loggingPrefs', {'browser': 'ALL'})
    d = webdriver.Chrome(options=o)
    d.set_page_load_timeout(30)
    d.get(URL)
    d.execute_script(ERROR_HOOK)
    return d


def report_logs(d, seen):
    for e in d.get_log('browser'):
        msg = e['message']
        if 'favicon' in msg:
            continue
        if msg in seen:
            continue
        seen.add(msg)
        print('  [%s] %s' % (e['level'], msg[:400]))


def state(d):
    s = d.execute_script(STATE_JS)
    print('  state: mode=%s phase=%s area=%s level=%s page=%s x=%s y=%s '
          'size=%s pstate=%s timer=%s lives=%s score=%s coins=%s ent=%d %s%s' % (
              s['mode'], s['phase'], s['area'], s['level'], s['page'], s['x'], s['y'],
              s['size'], s['state'], s['timer'], s['lives'], s['score'], s['coins'],
              s['entities'], json.dumps(s['kinds']), ''))
    if s['error']:
        print('  !! page error:', s['error'])
    return s


def shot(d, name):
    if not os.path.isdir(SHOTS):
        os.makedirs(SHOTS)
    path = os.path.join(SHOTS, name + '.png')
    d.save_screenshot(path)
    print('  shot -> %s' % path)


def run_script(d, actions):
    seen = set()
    for i, a in enumerate(actions):
        act = a.get('act', 'state')
        print('action %d: %s' % (i, json.dumps(a)))
        try:
            if act == 'start':
                d.execute_script('SMB.startGame();')
            elif act == 'goto':
                d.execute_script(
                    'SMB.gotoArea(arguments[0], arguments[1]);',
                    a['area'], a.get('page', 0))
                if 'lives' in a:
                    d.execute_script('SMB.G.lives = arguments[0];', a['lives'])
            elif act in ('hold', 'tap'):
                d.execute_script(HOLD_JS, a.get('keys', ''), int(a.get('frames', 60)),
                                 act == 'tap')
            elif act == 'js':
                out = d.execute_script(a['code'])
                if out is not None:
                    print('  js ->', json.dumps(out))
            if act in ('start', 'goto', 'hold', 'tap', 'state', 'js'):
                state(d)
            report_logs(d, seen)
            if a.get('shot'):
                shot(d, a['shot'])
        except Exception as exc:                     # noqa: BLE001
            print('  ACTION FAILED:', exc)
            report_logs(d, seen)
            if a.get('shot'):
                try:
                    shot(d, a['shot'])
                except Exception:                     # noqa: BLE001
                    pass
    return seen


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'boot'
    d = open_browser()
    try:
        seen = set()
        print('page:', d.title)
        state(d)
        report_logs(d, seen)
        if cmd == 'boot':
            shot(d, 'boot')
            return
        if cmd == 'run':
            with open(sys.argv[2]) as fh:
                actions = json.load(fh)
            run_script(d, actions)
            if not actions:
                shot(d, 'end')
        else:
            print('unknown command', cmd)
    finally:
        d.quit()


if __name__ == '__main__':
    main()
