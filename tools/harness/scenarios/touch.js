// ---------------------------------------------------------------------------
// The on-screen pad (js/touch.js).  Everything here drives the DOM stub the way
// a browser would -- dispatch() fires the real listeners the module registered,
// so a bug in the pointer bookkeeping shows up as a wrong input flag rather
// than being waved through.
//
// The thing worth proving is that the pad cannot get stuck: a child presses
// RIGHT, lifts a finger, and the game must not keep running right forever.
// ---------------------------------------------------------------------------
'use strict';

function pressButton(label, pointerId) {
  var el = findButton(label);
  if (!el) fail('no button labelled ' + label);
  dispatch(el, 'pointerdown', { pointerId: pointerId, preventDefault: function () {} });
  return el;
}

function releaseButton(label, pointerId) {
  var el = findButton(label);
  if (!el) fail('no button labelled ' + label);
  dispatch(el, 'pointerup', { pointerId: pointerId, preventDefault: function () {} });
}

// Buttons are named by their data-key / data-act attribute, which touch.js sets
// on every control.  Looking them up by visible glyph would tie this test to the
// arrow characters instead of to what the button does.
function findButton(name) {
  var pad = BY_ID['smb-pad'];
  if (!pad) return null;
  for (var g = 0; g < pad.childNodes.length; g++) {
    var group = pad.childNodes[g];
    for (var i = 0; i < group.childNodes.length; i++) {
      var b = group.childNodes[i];
      if (b.attrs['data-key'] === name || b.attrs['data-act'] === name) return b;
    }
  }
  return null;
}

function buttonFace(name) {
  var b = findButton(name);
  if (!b) return null;
  var s = '';
  for (var c = 0; c < b.childNodes.length; c++) s += b.childNodes[c].textContent;
  return s;
}

function countButtons() {
  var pad = BY_ID['smb-pad'];
  if (!pad) return 0;
  var n = 0;
  for (var g = 0; g < pad.childNodes.length; g++) n += pad.childNodes[g].childNodes.length;
  return n;
}

function checkFlags(tag, want) {
  var inp = SMB.__touchInput;
  for (var k in want) {
    if (inp[k] !== want[k]) {
      fail(tag + ': inp.' + k + ' = ' + inp[k] + ', wanted ' + want[k]);
    }
  }
  say('ok  ' + tag, JSON.stringify(want));
}

// ---------------------------------------------------------------- the tests ---
// The same start-up index.html performs, so the scenario meets the pad in the
// configuration a child would actually find.
SMB.buildArt();
SMB.buildSprites();
SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

TOUCH_POINTS = 5;
location.hash = '';

// 1. Nothing is built on a machine with no touch screen.
TOUCH_POINTS = 0;
var built = SMB.TOUCH.init({
  input: (SMB.__touchInput = { left: false, right: false, down: false, a: false, b: false }),
  hooks: { onStart: function () { SMB.__started = (SMB.__started || 0) + 1; } }
});
if (built) fail('the pad was built on a keyboard-only machine');
if (countButtons() !== 0) fail('a pad exists on a keyboard-only machine');
say('ok  no pad without a touch screen');

// 2. On a touch screen the whole pad appears: 3 directions, B, A, plus START
//    and SOUND.
TOUCH_POINTS = 5;

// The same two hooks index.html passes, so the test drives the game through the
// pad exactly the way a child does.
function startOrPause() {
  SMB.__started = (SMB.__started || 0) + 1;
  if (SMB.G.mode === 'title' || SMB.G.mode === 'over') SMB.startGame();
  else SMB.togglePause();
}
function toggleMute() {
  var m = !SMB.G.muted;
  SMB.AUD.setMuted(m);
  SMB.G.muted = m;
}

built = SMB.TOUCH.init({
  input: SMB.__touchInput,
  hooks: { onStart: startOrPause, onMute: toggleMute }
});
if (!built) fail('the pad was not built on a touch screen');
if (countButtons() !== 7) fail('expected 7 buttons, found ' + countButtons());
say('ok  pad built with ' + countButtons() + ' buttons');

if (!SMB.TOUCH.isShowing()) fail('the pad reports itself hidden');

// 3. Each direction button sets exactly the flag it is named for, and clears it
//    on release.  This is the stuck-key test.
var DIRS = [['left', 'left'], ['down', 'down'], ['right', 'right']];
for (var d = 0; d < DIRS.length; d++) {
  var name = DIRS[d][0], flag = DIRS[d][1];
  pressButton(name, 1);
  checkFlags('press ' + name, (function () { var o = {}; o[flag] = true; return o; })());
  releaseButton(name, 1);
  checkFlags('release ' + name, (function () { var o = {}; o[flag] = false; return o; })());
}

// 4. Multi-touch: RIGHT held on one finger while A is tapped on another.  A
//    single-finger model would clear right when A went down.
pressButton('right', 1);                      // hold RIGHT on one finger
pressButton('a', 2);                            // tap A with another finger
checkFlags('multi-touch hold', { right: true, a: true });
releaseButton('a', 2);
checkFlags('multi-touch A up', { right: true, a: false });
releaseButton('right', 1);
checkFlags('multi-touch right up', { right: false, a: false });

// 5. A pointer that ends somewhere else entirely (a finger sliding off the
//    button) must still release it.
pressButton('right', 9);
dispatch(BODY, 'pointerup', { pointerId: 9, preventDefault: function () {} });
checkFlags('slid off the button', { right: false });

// 6. Losing focus mid-press must not leave Mario running into a pipe forever.
pressButton('right', 7);
pressButton('a', 8);
dispatch(window, 'blur', {});
checkFlags('window blur', { right: false, a: false });

// 7. The A button really jumps.  1-1 starts Mario above the floor, so let him
//    settle first or the measurement is taken mid-fall.
SMB.debugLoad('1-1', 0);
runSteps([[30, IN(0, 0, 0, 0, 0)]]);
var grounded = SMB.G.player ? SMB.G.player.grounded : null;
pressButton('a', 20);
// The pad sets the flag; step the simulation with the pad's own input object so
// this proves the wiring end to end, not just the button in isolation.
for (var f = 0; f < 20; f++) SMB.stepGame(SMB.__touchInput);
var jumped = SMB.G.player ? !SMB.G.player.grounded : false;
releaseButton('a', 20);
if (grounded !== true) fail('Mario was not standing on the ground in 1-1');
if (!jumped) fail('holding the on-screen A button did not make Mario jump');
say('ok  the A button jumps (grounded ' + grounded + ' -> ' + jumped + ')');

// 8. START starts the game from the title screen, and pauses once playing.
SMB.showTitle();
SMB.__started = 0;
var startBtn = findButton('start');
if (!startBtn) fail('no START button');
dispatch(startBtn, 'pointerdown', { pointerId: 30, preventDefault: function () {} });
if (!SMB.__started) fail('START did not reach its hook');
if (SMB.G.mode !== 'card') fail('START left the game in mode ' + SMB.G.mode);
say('ok  START starts the game (mode=' + SMB.G.mode + ')');

// Past the card, START pauses and un-pauses.
runSteps([[180, IN(0, 0, 0, 0, 0)]]);
if (SMB.G.mode !== 'play') fail('the game did not reach play (mode=' + SMB.G.mode + ')');
var wasPaused = SMB.G.paused;
dispatch(startBtn, 'pointerdown', { pointerId: 31, preventDefault: function () {} });
if (SMB.G.paused === wasPaused) fail('START did not change the pause state');
say('ok  START pauses (paused ' + wasPaused + ' -> ' + SMB.G.paused + ')');

// 8b. The SOUND button mutes and un-mutes.
var muteBtn = findButton('mute');
if (!muteBtn) fail('no SOUND button');
var wasMuted = SMB.G.muted;
dispatch(muteBtn, 'pointerdown', { pointerId: 32, preventDefault: function () {} });
if (SMB.G.muted === wasMuted) fail('SOUND did not change the mute state');
dispatch(muteBtn, 'pointerdown', { pointerId: 33, preventDefault: function () {} });
if (SMB.G.muted !== wasMuted) fail('SOUND did not mute back');
say('ok  SOUND toggles the mute state');

// 8c. The pad's arrow buttons move the title-screen level selection, the same
// way the keyboard arrows do: they write into the same input object, and the
// title screen edge-detects it.  This is the path a touchscreen Chromebook
// child uses to pick a world and level.
SMB.showTitle();
var selBefore = SMB.G.selIndex;
pressButton('left', 61);
for (var fa = 0; fa < 3; fa++) SMB.stepGame(SMB.__touchInput);
releaseButton('left', 61);
if (SMB.G.selIndex === selBefore) fail('the pad arrows did not move the level selection');
say('ok  the pad arrows move the level selection (' + selBefore + ' -> ' + SMB.G.selIndex + ')');
// Pressing A on the pad starts the selected level, like ENTER does.
pressButton('a', 62);
SMB.stepGame(SMB.__touchInput);
if (SMB.G.mode !== 'card') fail('the pad A button did not start the game');
releaseButton('a', 62);
SMB.showTitle();

// 9. Toggling the pad off hides it and clears anything held.
pressButton('right', 40);
SMB.TOUCH.toggle();
if (SMB.TOUCH.isShowing()) fail('the pad is still showing after toggle');
checkFlags('toggled off', { right: false });
SMB.TOUCH.toggle();
if (!SMB.TOUCH.isShowing()) fail('the pad did not come back after toggle');
say('ok  T toggles the pad');

// 10. A tap on the picture starts the game from the title screen, exactly like
//     Enter does on a keyboard.
SMB.showTitle();
SMB.__started = 0;
dispatch(SCREEN, 'pointerdown', { pointerId: 50, preventDefault: function () {} });
if (!SMB.__started) fail('tapping the picture did not start the game');
say('ok  tapping the picture starts the game');

// 11. Every control the pad offers is reachable, and the glyphs are the ones a
//      child will recognise.
var EXPECTED = ['left', 'down', 'right', 'start', 'mute', 'b', 'a'];
for (var e = 0; e < EXPECTED.length; e++) {
  if (!findButton(EXPECTED[e])) fail('the pad has no ' + EXPECTED[e] + ' button');
}
say('ok  all ' + EXPECTED.length + ' controls present: ' + EXPECTED.join(', '));
if (buttonFace('left') !== '\u25c0' || buttonFace('right') !== '\u25b6') {
  fail('the direction glyphs are wrong');
}
say('ok  glyphs: ' + buttonFace('left') + ' ' + buttonFace('down') + ' ' + buttonFace('right'));

// 12. The game still plays correctly with the pad up -- the pad must not have
//     disturbed the simulation.  Test 8 left the game paused, so resume it the
//     way a player would and check Mario actually walks.
if (SMB.G.paused) dispatch(startBtn, 'pointerdown', { pointerId: 60, preventDefault: function () {} });
SMB.debugLoad('1-1', 0);
// IN() is (left, right, down, a, b): holding RIGHT is the second argument.
runSteps([[200, IN(0, 1, 0, 0, 0)]]);
var px = SMB.G.player ? Math.round(SMB.G.player.x) : -1;
if (px <= 40) fail('holding RIGHT did not move Mario (x=' + px + ')');
say('ok  the level still plays with the pad up (x=' + px + ')');

// 13. The B button runs.  Both measurements hold RIGHT on the pad; the only
//     difference is whether B is also down, which is exactly what a child would
//     do to make Mario go faster.
function runDistance(withB) {
  SMB.debugLoad('1-1', 0);
  var start = SMB.G.player.x;
  pressButton('right', 70);
  if (withB) pressButton('b', 71);
  for (var i = 0; i < 90; i++) SMB.stepGame(SMB.__touchInput);
  releaseButton('right', 70);
  if (withB) releaseButton('b', 71);
  return Math.round(SMB.G.player.x - start);
}
var walked = runDistance(false);
var ran = runDistance(true);
if (walked <= 0) fail('holding RIGHT on the pad did not move Mario');
if (ran <= walked) fail('the B button did not make Mario run faster (' + walked + ' vs ' + ran + ')');
say('ok  the B button runs (' + walked + ' px walking vs ' + ran + ' px running)');
shot('touch-play');

say('TOUCH: all checks passed');