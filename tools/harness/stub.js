// ---------------------------------------------------------------------------
// A DOM stub good enough to run the game's js/ files inside jsc (JavaScriptCore),
// which is the only JavaScript engine on this machine that we can drive from a
// script.  Nothing here pretends to be a browser beyond what js/ actually uses:
//
//   document.createElement('canvas') / .getElementById('screen')
//   getContext('2d'): fillRect, drawImage, translate, scale, save, restore,
//                     createImageData, putImageData, fillStyle
//   window.AudioContext (absent -> js/audio.js stays silent), requestAnimationFrame
//
// Every canvas owns an RGBA byte buffer, so after SMB.R.draw() the frame can be
// read straight out of the canvas and written as a PNG.  That is what makes the
// levels verifiable without a browser: run a level, dump a frame, look at it.
// ---------------------------------------------------------------------------
'use strict';

function parseColour(s) {
  if (typeof s !== 'string') return [0, 0, 0, 255];
  if (s.charAt(0) === '#') {
    return [parseInt(s.substr(1, 2), 16), parseInt(s.substr(3, 2), 16),
            parseInt(s.substr(5, 2), 16), 255];
  }
  if (s === 'transparent') return [0, 0, 0, 0];
  return [255, 255, 255, 255];
}

function StubCanvas(w, h) {
  this.style = {};
  this._ctx = null;
  this._w = 0; this._h = 0;
  this.buf = new Uint8ClampedArray(0);
  this.handlers = {};
  // A real canvas reallocates its backing store when width/height are assigned,
  // and js/tiles.js does exactly that after creating an empty canvas.
  this.width = w | 0;
  this.height = h | 0;
}
// The real canvas is an event target too: js/touch.js listens for a tap on it.
StubCanvas.prototype.addEventListener = function (type, fn) {
  recordListener(this, type, fn, false);
};
StubCanvas.prototype.removeEventListener = function () {};
Object.defineProperty(StubCanvas.prototype, 'width', {
  get: function () { return this._w; },
  set: function (v) { this._w = v | 0; this._grow(); }
});
Object.defineProperty(StubCanvas.prototype, 'height', {
  get: function () { return this._h; },
  set: function (v) { this._h = v | 0; this._grow(); }
});
StubCanvas.prototype._grow = function () {
  var n = this._w * this._h * 4;
  if (this.buf.length >= n) return;
  var b = new Uint8ClampedArray(n);
  for (var i = 0; i < this.buf.length; i++) b[i] = this.buf[i];
  this.buf = b;
};
StubCanvas.prototype.getContext = function () {
  if (!this._ctx) this._ctx = new StubCtx(this);
  return this._ctx;
};

function StubCtx(c) {
  this.c = c;
  this.fillStyle = '#000000';
  this.tx = 0; this.ty = 0; this.sx = 1; this.sy = 1;
  this.stack = [];
  this.imageSmoothingEnabled = false;
}
StubCtx.prototype.save = function () {
  this.stack.push([this.fillStyle, this.tx, this.ty, this.sx, this.sy]);
};
StubCtx.prototype.restore = function () {
  var s = this.stack.pop();
  if (!s) return;
  this.fillStyle = s[0]; this.tx = s[1]; this.ty = s[2]; this.sx = s[3]; this.sy = s[4];
};
StubCtx.prototype.translate = function (x, y) { this.tx += x; this.ty += y; };
StubCtx.prototype.scale = function (x, y) { this.sx *= x; this.sy *= y; };

StubCtx.prototype.fillRect = function (x, y, w, h) {
  var col = parseColour(this.fillStyle), c = this.c;
  var ax = x * this.sx + this.tx, ay = y * this.sy + this.ty;
  var bx = ax + w * this.sx, by = ay + h * this.sy;
  var x0 = Math.max(0, Math.floor(Math.min(ax, bx))), x1 = Math.min(c.width, Math.ceil(Math.max(ax, bx)));
  var y0 = Math.max(0, Math.floor(Math.min(ay, by))), y1 = Math.min(c.height, Math.ceil(Math.max(ay, by)));
  for (var py = y0; py < y1; py++) {
    for (var px = x0; px < x1; px++) {
      var o = (py * c.width + px) * 4;
      c.buf[o] = col[0]; c.buf[o + 1] = col[1]; c.buf[o + 2] = col[2]; c.buf[o + 3] = col[3];
    }
  }
};

StubCtx.prototype.drawImage = function (img, x, y) {
  var c = this.c, src = img.buf || img.data;
  var w = img.width, h = img.height;
  if (!src || !src.length) return;          // an empty canvas draws nothing
  for (var sy = 0; sy < h; sy++) {
    var py = Math.round(y * this.sy + this.ty + sy * this.sy);
    if (py < 0 || py >= c.height) continue;
    for (var sx2 = 0; sx2 < w; sx2++) {
      var px = Math.round(x * this.sx + this.tx + sx2 * this.sx);
      if (px < 0 || px >= c.width) continue;
      var s = (sy * w + sx2) * 4, a = src[s + 3];
      if (a === 0) continue;
      var d = (py * c.width + px) * 4;
      if (a === 255) {
        c.buf[d] = src[s]; c.buf[d + 1] = src[s + 1]; c.buf[d + 2] = src[s + 2]; c.buf[d + 3] = 255;
      } else {
        c.buf[d] = (src[s] * a + c.buf[d] * (255 - a)) / 255;
        c.buf[d + 1] = (src[s + 1] * a + c.buf[d + 1] * (255 - a)) / 255;
        c.buf[d + 2] = (src[s + 2] * a + c.buf[d + 2] * (255 - a)) / 255;
        c.buf[d + 3] = 255;
      }
    }
  }
};

StubCtx.prototype.createImageData = function (w, h) {
  return { width: w | 0, height: h | 0, data: new Uint8ClampedArray((w | 0) * (h | 0) * 4) };
};

// js/render.js samples a sprite's pixels to pre-render the sixteen angles of the
// fire bar; the browser has getImageData, the stub has to fake it.
StubCtx.prototype.getImageData = function (x, y, w, h) {
  var c = this.c;
  var out = new Uint8ClampedArray((w | 0) * (h | 0) * 4);
  for (var row = 0; row < h; row++) {
    for (var col = 0; col < w; col++) {
      var s = ((y + row) * c.width + (x + col)) * 4, d = (row * w + col) * 4;
      out[d] = c.buf[s]; out[d + 1] = c.buf[s + 1];
      out[d + 2] = c.buf[s + 2]; out[d + 3] = c.buf[s + 3];
    }
  }
  return { width: w | 0, height: h | 0, data: out };
};
StubCtx.prototype.putImageData = function (d, x, y) {
  var c = this.c, src = d.data;
  for (var sy = 0; sy < d.height; sy++) {
    var py = y + sy;
    if (py < 0 || py >= c.height) continue;
    for (var sx2 = 0; sx2 < d.width; sx2++) {
      var px = x + sx2;
      if (px < 0 || px >= c.width) continue;
      var s = (sy * d.width + sx2) * 4, o = (py * c.width + px) * 4;
      c.buf[o] = src[s]; c.buf[o + 1] = src[s + 1]; c.buf[o + 2] = src[s + 2]; c.buf[o + 3] = src[s + 3];
    }
  }
};

// ------------------------------------------------------- stub DOM elements ---
// js/touch.js builds real elements and listens for pointer events, so the stub
// needs enough of a DOM for that code to run and for a scenario to drive it.
// Anything not modelled here is deliberately absent: if touch.js leans on a DOM
// feature the stub does not have, this throws instead of silently passing.

// The canvas every scenario draws into and reads back as a PNG.
var SCREEN = new StubCanvas(256, 240);

function StubClassList(el) { this.el = el; this.set = {}; }
StubClassList.prototype.add = function (c) { this.set[c] = 1; this.sync(); };
StubClassList.prototype.remove = function (c) { delete this.set[c]; this.sync(); };
StubClassList.prototype.contains = function (c) { return !!this.set[c]; };
StubClassList.prototype.sync = function () {
  var out = [];
  for (var k in this.set) out.push(k);
  this.el._className = out.join(' ');
};

function StubElement(tag) {
  this.tagName = String(tag || 'div').toUpperCase();
  this.style = {};
  this.childNodes = [];
  this.textContent = '';
  this.attrs = {};
  this._className = '';
  this.offsetHeight = 0;
  this.clientWidth = 0;
  this.clientHeight = 0;
  this.parentNode = null;
  this.classList = new StubClassList(this);
}
StubElement.prototype.appendChild = function (c) {
  this.childNodes.push(c);
  // A real appendChild links the child into the tree; the touch code relies on
  // events bubbling from a button up to document, so the link has to exist.
  if (c && typeof c === 'object') c.parentNode = this;
  return c;
};
StubElement.prototype.setAttribute = function (k, v) { this.attrs[k] = v; };
StubElement.prototype.getAttribute = function (k) { return this.attrs[k]; };
// Bubbles nowhere: a handler registered on the element fires when a scenario
// dispatches to it directly, which is all the touch tests need.
StubElement.prototype.addEventListener = function (type, fn) {
  recordListener(this, type, fn, false);
};
StubElement.prototype.removeEventListener = function () {};
StubElement.prototype.setPointerCapture = function () {};
StubElement.prototype.releasePointerCapture = function () {};
Object.defineProperty(StubElement.prototype, 'className', {
  get: function () { return this._className; },
  set: function (v) { this._className = v; }
});
// Assigning .id makes the element findable, so getElementById behaves.
Object.defineProperty(StubElement.prototype, 'id', {
  get: function () { return this._id || ''; },
  set: function (v) { this._id = v; BY_ID[v] = this; }
});
// Collect every listener registered on any stub element or on document/window,
// so a scenario can fire a synthetic pointer event the way a browser would.
var LISTENERS = [];
function recordListener(target, type, fn, capture) {
  LISTENERS.push({ target: target, type: type, fn: fn, capture: !!capture });
}
// The propagation path a browser would use for `target`: the element itself,
// then its ancestors up to <body>, then document, then window.
function eventPath(target) {
  var path = [];
  var node = target;
  while (node && node !== document && node !== window) {
    path.push(node);
    node = node.parentNode;
  }
  path.push(document);
  path.push(window);
  return path;
}

// Fire a synthetic event with real DOM semantics: capture phase down the tree,
// the target's own listeners, then bubble phase back up.  js/touch.js registers
// its release handler in the capture phase on document, so a stub that skipped
// propagation would let a stuck key pass the tests.
function dispatch(target, type, ev) {
  ev = ev || {};
  if (ev.preventDefault === undefined) ev.preventDefault = function () {};
  var path = eventPath(target);
  var hits = 0;

  function fire(phase) {
    for (var i = 0; i < path.length; i++) {
      for (var j = 0; j < LISTENERS.length; j++) {
        if (LISTENERS[j].target !== path[i] || LISTENERS[j].type !== type) continue;
        if (!!LISTENERS[j].capture !== phase) continue;
        LISTENERS[j].fn(ev);
        hits++;
      }
    }
  }

  fire(true);    // capture: window -> document -> ... -> target
  fire(false);   // bubble:   target -> ... -> document -> window
  return hits;
}

var BY_ID = {};
var BODY = new StubElement('body');
BODY.clientWidth = 256;
BODY.clientHeight = 240;
var HEAD = new StubElement('head');

var document = {
  createElement: function (tag) {
    if (String(tag).toLowerCase() === 'canvas') return new StubCanvas(0, 0);
    return new StubElement(tag);
  },
  getElementById: function (id) {
    if (id === 'screen') return SCREEN;
    return BY_ID[id] || null;
  },
  addEventListener: function (type, fn, cap) { recordListener(document, type, fn, cap); },
  removeEventListener: function () {},
  body: BODY,
  head: HEAD,
  visibilityState: 'visible'
};

var window = {
  SMB: {},
  innerWidth: 256,
  innerHeight: 240,
  addEventListener: function (type, fn) { recordListener(window, type, fn, false); },
  removeEventListener: function () {},
  requestAnimationFrame: function () {},
  AudioContext: undefined,          // no audio in a headless run
  webkitAudioContext: undefined
};

// js/touch.js feature-detects a touch screen through navigator.  A scenario sets
// TOUCH_POINTS to decide whether the pad is built; 0 keeps it inert, which is
// the default every other scenario runs under.
var TOUCH_POINTS = 0;
var navigator = {
  get maxTouchPoints() { return TOUCH_POINTS; }
};
var location = { hash: '' };

// In a browser these are properties of window *and* globals, because window is
// the global object.  index.html's boot block calls requestAnimationFrame bare,
// so the stub has to expose it the same way or the bundle will not run here.
var RAF_CALLS = 0;
var requestAnimationFrame = function () { RAF_CALLS++; };
var SMB = window.SMB;               // js/ files write through SMB, not window.SMB

// ------------------------------------------------------------- diagnostics ---
var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function canvasToB64(c) {
  // RGB (the stub always leaves alpha at 0 or 255 for anything visible)
  var out = [], n = c.width * c.height;
  for (var i = 0; i < n; i += 64) {
    var chunk = '';
    for (var j = i; j < Math.min(i + 64, n); j++) {
      var o = j * 4;
      chunk += String.fromCharCode(c.buf[o], c.buf[o + 1], c.buf[o + 2]);
    }
    for (var k = 0; k < chunk.length; k += 3) {
      var b1 = chunk.charCodeAt(k), b2 = chunk.charCodeAt(k + 1), b3 = chunk.charCodeAt(k + 2);
      var has2 = k + 1 < chunk.length, has3 = k + 2 < chunk.length;
      out.push(B64.charAt(b1 >> 2));
      out.push(B64.charAt(((b1 & 3) << 4) | (has2 ? b2 >> 4 : 0)));
      out.push(has2 ? B64.charAt(((b2 & 15) << 2) | (has3 ? b3 >> 6 : 0)) : '=');
      out.push(has3 ? B64.charAt(b3 & 63) : '=');
    }
  }
  return out.join('');
}

function dump(name, c) {
  print('IMG\t' + name + '\t' + c.width + '\t' + c.height + '\t' + canvasToB64(c));
}
// Draw the current frame before copying it out.  SMB.R.draw() is what paints the
// SCREEN canvas; a scenario that only steps the simulation never draws, and the
// dump comes out 100% black.
function shot(name) { if (SMB.R && SMB.R.draw) SMB.R.draw(SMB.G); dump(name, SCREEN); }
function clearShot() {
  var c = SCREEN;
  for (var i = 0; i < c.buf.length; i++) c.buf[i] = 0;
}
function say() {
  var s = '';
  for (var i = 0; i < arguments.length; i++) s += (i ? ' ' : '') + arguments[i];
  print('LOG\t' + s);
}
function fail(msg) { print('ERR\t' + msg); throw new Error(msg); }

// A second canvas that a scenario can paint several screens into, so a whole
// level can be inspected in one image.
function WideCanvas(w, h) { return new StubCanvas(w, h); }

// Blit the current 256x240 frame into a wide canvas at an x offset.
function grabInto(wide, offset) {
  var src = SCREEN;
  for (var y = 0; y < src.height; y++) {
    for (var x = 0; x < src.width; x++) {
      var s = (y * src.width + x) * 4, d = (y * wide.width + offset + x) * 4;
      wide.buf[d] = src.buf[s]; wide.buf[d + 1] = src.buf[s + 1];
      wide.buf[d + 2] = src.buf[s + 2]; wide.buf[d + 3] = 255;
    }
  }
}

// ----------------------------------------------------------------- inputs ----
function IN(left, right, down, a, b) {
  return { left: !!left, right: !!right, down: !!down, a: !!a, b: !!b };
}
var NOKEYS = IN(0, 0, 0, 0, 0);

// steps: array of [frames, input].  Lets a scenario say "run right for 90
// frames, then jump", which is how a level is walked through here.
function runSteps(steps) {
  for (var i = 0; i < steps.length; i++) {
    var n = steps[i][0], inp = steps[i][1] || NOKEYS;
    for (var f = 0; f < n; f++) SMB.stepGame(inp);
  }
}

function reportState(tag) {
  var G = SMB.G, p = G.player;
  say(tag, 'mode=' + G.mode, 'phase=' + G.phase, 'area=' + (G.areaId || '-'),
      'level=' + (G.levelId || '-'), 'camX=' + G.camX, 'sub=' + G.subroutine,
      'task=' + G.taskTimer,
      p ? ('x=' + Math.round(p.x) + ' y=' + Math.round(p.y) + ' size=' + p.size +
           ' state=' + p.state + ' star=' + p.starTimer) : 'no player',
      'ents=' + G.entities.length, 'timer=' + G.timer, 'score=' + G.score,
      'lives=' + G.lives, 'coins=' + G.coins);
}
