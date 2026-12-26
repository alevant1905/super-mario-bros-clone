// ---------------------------------------------------------------------------
// A check that runs inside a real browser engine, injected into the built single
// file by tools/harness/browser_check.py.
//
// The jsc harness (tools/harness/run.py) proves the game logic.  This proves the
// thing jsc cannot: that the shipped .html boots in Chrome, that the touch pad
// appears only on a device with a touch screen, and that synthetic pointer events
// really drive Mario.
//
// Headless Chrome does not run requestAnimationFrame — it ticks timers but never
// composites a frame — so the simulation is stepped by hand through
// SMB.stepGame(SMB.__input), the same call the page's own loop makes.  That keeps
// the test honest about the input path without needing a compositor.
// ---------------------------------------------------------------------------
(function () {
  'use strict';

  var out = [];
  function ok(name, cond, extra) {
    out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '   [' + extra + ']' : ''));
  }
  function guard(fn) { try { fn(); } catch (e) { out.push('FAIL threw: ' + (e && e.message)); } }

  function key(code, type) {
    document.dispatchEvent(new KeyboardEvent(type, { code: code, bubbles: true, cancelable: true }));
  }
  function pointer(el, type, id) {
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id }));
  }
  function btn(keyName) {
    var pad = document.getElementById('smb-pad');
    if (!pad) return null;
    var all = pad.querySelectorAll('button');
    for (var i = 0; i < all.length; i++) {
      if (all[i].getAttribute('data-key') === keyName) return all[i];
    }
    return null;
  }
  function frames(n) { for (var i = 0; i < n; i++) SMB.stepGame(SMB.__input); }

  // dir is +1 for a rightward control and -1 for a leftward one, so the check
  // knows which way the button is supposed to send Mario.  Each check starts from
  // a fresh 1-1: one control walking Mario into a Goomba must not poison the
  // next one.
  function walk(label, dir, down, up) {
    SMB.debugLoad('1-1', 0);
    frames(30);
    var a = SMB.G.player ? SMB.G.player.x : -1;
    guard(down);
    frames(90);
    var b = SMB.G.player ? SMB.G.player.x : -1;
    guard(up);
    frames(30);
    var c = SMB.G.player ? SMB.G.player.x : -1;
    ok(label + ' moves Mario ' + (dir > 0 ? 'right' : 'left'),
       dir > 0 ? (b > a + 4) : (b < a - 4),
       'x ' + Math.round(a) + ' -> ' + Math.round(b));
    ok(label + ' stops when released', Math.abs(c - b) < 48,
       'x ' + Math.round(b) + ' -> ' + Math.round(c));
  }

  window.addEventListener('load', function () {
    var hasTouch = location.hash.indexOf('touch') >= 0;

    guard(function () {
      ok('SMB namespace', typeof SMB === 'object');
      ok('boots to the title screen', SMB.G && SMB.G.mode === 'title', 'mode=' + (SMB.G && SMB.G.mode));
      ok('input object is reachable', !!SMB.__input);
    });

    guard(function () {
      var pad = document.getElementById('smb-pad');
      if (hasTouch) {
        ok('pad built on a touch screen', !!pad);
        ok('pad has 7 buttons', !!pad && pad.querySelectorAll('button').length === 7);
      } else {
        ok('no pad on a keyboard-only device', !pad);
      }
    });

    guard(function () {
      key('Enter', 'keydown'); key('Enter', 'keyup');
      ok('ENTER starts the game', SMB.G.mode === 'card', 'mode=' + SMB.G.mode);
    });

    frames(200);                        // step past the 150-frame level card
    guard(function () { ok('reaches play', SMB.G.mode === 'play', 'mode=' + SMB.G.mode); });

    if (hasTouch) {
      walk('touch RIGHT', 1,
           function () { pointer(btn('right'), 'pointerdown', 1); },
           function () { pointer(btn('right'), 'pointerup', 1); });
      walk('touch LEFT', -1,
           function () { pointer(btn('left'), 'pointerdown', 2); },
           function () { pointer(btn('left'), 'pointerup', 2); });
      guard(function () {
        pointer(btn('a'), 'pointerdown', 3);
        frames(20);
        var jumped = SMB.G.player ? !SMB.G.player.grounded : false;
        pointer(btn('a'), 'pointerup', 3);
        ok('touch A jumps', jumped);
      });
    } else {
      walk('ArrowRight', 1,
           function () { key('ArrowRight', 'keydown'); },
           function () { key('ArrowRight', 'keyup'); });
      walk('KeyD', 1,
           function () { key('KeyD', 'keydown'); },
           function () { key('KeyD', 'keyup'); });
      walk('ArrowLeft', -1,
           function () { key('ArrowLeft', 'keydown'); },
           function () { key('ArrowLeft', 'keyup'); });
      guard(function () {
        key('Space', 'keydown');
        frames(20);
        var jumped = SMB.G.player ? !SMB.G.player.grounded : false;
        key('Space', 'keyup');
        ok('Space jumps', jumped);
      });
    }

    guard(function () {
      ok('game still running', SMB.G.mode === 'play' || SMB.G.mode === 'card',
         'mode=' + SMB.G.mode);
      ok('life counter consistent', SMB.G.lives >= 0 && SMB.G.lives <= 3,
         'lives=' + SMB.G.lives);
    });

    var fails = out.filter(function (l) { return l.indexOf('FAIL') === 0; });
    var el = document.createElement('pre');
    el.id = 'results';
    el.textContent = out.join('\n') + '\n' +
      (fails.length ? 'BROWSER: ' + fails.length + ' FAILURE(S)' : 'BROWSER: all checks passed');
    document.body.appendChild(el);
    document.title = fails.length ? 'FAIL' : 'PASS';
  });
})();