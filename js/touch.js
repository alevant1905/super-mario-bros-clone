// ---------------------------------------------------------------------------
// On-screen controls for touch screens: a touchscreen Chromebook, a tablet,
// a phone.  A Chromebook always has a keyboard, so this is a convenience and
// never a requirement -- nothing here runs unless the device actually reports a
// touch point (see SMB.TOUCH.supported), and the keyboard path in index.html
// is left completely alone.
//
// The buttons write into the *same* flat {left,right,down,a,b} object the
// keyboard uses, so there is one source of truth for input and the simulation
// cannot tell where a press came from.
//
// Multi-touch matters: a child holds RIGHT with one thumb and taps A with the
// other.  Pointers are tracked per pointerId, and every press is released on
// pointerup, pointercancel, lostpointercapture, blur and visibilitychange, so a
// finger sliding off a button or a system gesture cannot leave one stuck down.
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

SMB.TOUCH = (function () {
  'use strict';

  var T = { visible: false, supported: false };

  var input = null;         // the shared {left,right,down,a,b} object
  var hooks = {};           // { onStart, onMute }
  var pad = null;           // the container element
  var byKey = {};           // 'left' -> element, for the stuck-key safety net
  var held = {};            // pointerId -> element
  var muteFace = null;

  // ---------------------------------------------------------------- style ---
  var CSS = [
    '#smb-pad{position:fixed;left:0;right:0;bottom:0;display:none;',
    'box-sizing:border-box;padding:6px 8px 10px;gap:8px;align-items:flex-end;',
    'justify-content:space-between;z-index:20;touch-action:none;',
    '-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;',
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;}',
    'body.smb-touch #smb-pad{display:flex;}',
    '#smb-pad .tp-group{display:flex;align-items:flex-end;gap:10px;}',
    '#smb-pad .tp-group.tp-mid{gap:6px;align-self:center;}',
    '#smb-pad button{',
    '  -webkit-appearance:none;appearance:none;margin:0;cursor:pointer;',
    '  border:2px solid rgba(255,255,255,.34);border-radius:18px;',
    '  background:rgba(20,20,28,.52);color:#fff;',
    '  width:clamp(52px,13vmin,96px);height:clamp(52px,13vmin,96px);',
    '  font-size:clamp(17px,4.4vmin,30px);font-weight:700;line-height:1;',
    '  display:flex;flex-direction:column;align-items:center;justify-content:center;',
    '  touch-action:none;transition:background .06s,border-color .06s,transform .06s;}',
    '#smb-pad button.tp-small{width:clamp(46px,9vmin,72px);height:clamp(34px,7vmin,52px);',
    '  border-radius:12px;font-size:clamp(10px,2.3vmin,14px);letter-spacing:.06em;',
    '  background:rgba(20,20,28,.38);}',
    '#smb-pad button.tp-face-a{border-color:rgba(255,120,120,.5);}',
    '#smb-pad button.tp-face-b{border-color:rgba(120,170,255,.5);}',
    '#smb-pad button.down{background:rgba(255,255,255,.3);border-color:#fff;',
    '  transform:scale(.94);}',
    '#smb-pad .tp-sub{font-size:.5em;font-weight:600;opacity:.7;margin-top:2px;',
    '  letter-spacing:.08em;}'
  ].join('');

  function injectStyle() {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById('smb-touch-css')) return;
    var s = document.createElement('style');
    s.id = 'smb-touch-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ------------------------------------------------------- feature detect ---
  // Deliberately conservative: with no navigator (the headless harness, a
  // server-side render) this is false and the whole module stays inert.
  T.supported = function () {
    if (typeof navigator === 'undefined') return false;
    try {
      if ((navigator.maxTouchPoints || 0) > 0) return true;
    } catch (e) { /* ignore */ }
    return typeof window !== 'undefined' && 'ontouchstart' in window;
  };

  function hashFlag(name) {
    if (typeof location === 'undefined' || !location.hash) return false;
    return location.hash.indexOf(name) >= 0;
  }

  // ------------------------------------------------------------ the pad ---
  var GROUPS = [
    { cls: 'tp-left', buttons: [
      { key: 'left',  face: '\u25c0', name: 'Move left' },
      { key: 'down',  face: '\u25bc', name: 'Duck' },
      { key: 'right', face: '\u25b6', name: 'Move right' }
    ] },
    { cls: 'tp-mid', buttons: [
      { act: 'start', face: 'START', name: 'Start or pause the game' },
      { act: 'mute',  face: 'SOUND', name: 'Sound on or off' }
    ] },
    { cls: 'tp-right', buttons: [
      { key: 'b', face: 'B', sub: 'RUN',  name: 'Run or hold to shoot fire' },
      { key: 'a', face: 'A', sub: 'JUMP', name: 'Jump' }
    ] }
  ];

  function clearKey(key) {
    if (input) input[key] = false;
    var el = byKey[key];
    if (el) el.classList.remove('down');
  }

  function releaseAll() {
    held = {};
    for (var k in byKey) clearKey(k);
  }

  function makeButton(spec) {
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', spec.name);
    b.className = spec.key === 'a' ? 'tp-face-a' : (spec.key === 'b' ? 'tp-face-b' : '');

    var face = document.createElement('span');
    face.className = 'tp-face';
    face.textContent = spec.face;
    b.appendChild(face);

    if (spec.sub) {
      var sub = document.createElement('span');
      sub.className = 'tp-sub';
      sub.textContent = spec.sub;
      b.appendChild(sub);
    }

    // data-key / data-act name the control for anything that needs to find it
    // again (the harness scenario does); they double as a hook for styling.
    if (spec.key) b.setAttribute('data-key', spec.key);
    else b.setAttribute('data-act', spec.act);

    if (spec.key) {
      byKey[spec.key] = b;
      b.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        try { b.setPointerCapture(ev.pointerId); } catch (e) { /* not critical */ }
        held[ev.pointerId] = b;
        input[spec.key] = true;
        b.classList.add('down');
        if (hooks.onPress) hooks.onPress();
      });
    }
    // A long press must not raise the system menu or select the label.
    b.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

    if (!spec.key) {
      b.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        if (hooks.onPress) hooks.onPress();
        if (spec.act === 'start') { if (hooks.onStart) hooks.onStart(); }
        else if (spec.act === 'mute' && hooks.onMute) hooks.onMute();
      });
    }
    return b;
  }

  function releasePointer(ev) {
    var b = held[ev.pointerId];
    if (!b) return;
    delete held[ev.pointerId];
    var key = null;
    for (var k in byKey) if (byKey[k] === b) key = k;
    if (key) clearKey(key);
  }

  // Give the pad its own strip of the window instead of floating it over the
  // bottom of the picture.  A floating pad would sit on top of the ground row,
  // which is exactly where a child is looking: Mario's feet, the goombas coming
  // in, the flagpole.  The wrap element owns the canvas's box, so shrinking it
  // is what makes room, and SMB.R.fit() then picks the largest integer scale
  // that still fits.
  function layout() {
    if (!pad || typeof document === 'undefined') return;
    var wrap = (typeof SMB !== 'undefined' && SMB.R && SMB.R.canvas)
      ? SMB.R.canvas.parentNode : null;
    if (!wrap) return;

    var h = T.visible ? (pad.offsetHeight || 0) : 0;
    wrap.style.height = h > 0 ? ('calc(100% - ' + h + 'px)') : '100%';

    if (SMB.R && SMB.R.fit) SMB.R.fit();
  }

  function setMuteLabel(muted) {
    if (muteFace) muteFace.textContent = muted ? 'MUTED' : 'SOUND';
  }

  // ---------------------------------------------------------------- build ---
  T.build = function (opts) {
    opts = opts || {};
    input = opts.input || input;
    hooks = opts.hooks || {};
    if (typeof document === 'undefined' || !document.body) return false;

    injectStyle();

    pad = document.createElement('div');
    pad.id = 'smb-pad';

    for (var g = 0; g < GROUPS.length; g++) {
      var group = document.createElement('div');
      group.className = 'tp-group ' + GROUPS[g].cls;
      for (var i = 0; i < GROUPS[g].buttons.length; i++) {
        var spec = GROUPS[g].buttons[i];
        var b = makeButton(spec);
        // Keep the label node itself rather than digging it back out with
        // firstChild, so setMuteLabel does not depend on the tree shape.
        if (spec.act === 'mute') muteFace = b.childNodes[0];
        group.appendChild(b);
      }
      pad.appendChild(group);
    }
    document.body.appendChild(pad);

    // One listener for every pointer: a press that ends anywhere -- on the
    // button, off its edge, or cancelled by the system -- clears that button.
    // Capture phase, so a press is released even when the pointer ends up
    // somewhere other than the button it started on.
    var end = function (ev) { releasePointer(ev); };
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', end, true);
    document.addEventListener('lostpointercapture', end, true);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') releaseAll();
    });
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', function () {
      setTimeout(layout, 120);
    });

    // A tap on the picture starts the game from the title and game-over
    // screens, the same job Enter does on a keyboard.
    var canvas = SMB.R && SMB.R.canvas;
    if (canvas && canvas.addEventListener) {
      canvas.addEventListener('pointerdown', function () {
        if (hooks.onPress) hooks.onPress();
        var mode = SMB.G && SMB.G.mode;
        if (mode === 'title' || mode === 'over') { if (hooks.onStart) hooks.onStart(); }
      });
    }

    T.visible = true;
    T.setActive(true);
    return true;
  };

  // Show or hide the pad without tearing it down.
  T.setActive = function (on) {
    if (!pad) return;
    if (on) document.body.classList.add('smb-touch');
    else { document.body.classList.remove('smb-touch'); releaseAll(); }
    T.visible = !!on;
    layout();
  };

  // KeyT: a keyboard-only machine can borrow the pad, a touch screen can hide
  // it.  Nothing is torn down, so toggling back is instant.
  T.toggle = function () { T.setActive(!T.visible); };

  T.isShowing = function () { return T.visible; };
  T.setMuteLabel = setMuteLabel;

  // Start-up: build the pad only when the device can actually use it, unless
  // the URL asks for one or the other (#touch / #notouch).
  T.init = function (opts) {
    opts = opts || {};
    var want = T.supported();
    if (hashFlag('notouch')) want = false;
    else if (hashFlag('touch')) want = true;
    if (!want) return false;
    return T.build(opts);
  };

  return T;
})();