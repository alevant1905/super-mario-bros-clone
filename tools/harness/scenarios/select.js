// ---------------------------------------------------------------------------
// select.js - the title-screen level select.
//
//     python3 tools/harness/run.py select
//
// The title screen is the selector: LEFT/RIGHT cycle SMB.SELECT_LIST (the
// keyboard arrows and the touch pad's own arrow buttons both write into the
// same input object), and ENTER, A or a tap starts whatever is selected.
// These checks drive SMB.stepGame by hand, the way every other scenario does.
// ---------------------------------------------------------------------------
'use strict';

SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var G = SMB.G;
var fails = 0;

function check(name, ok, detail) {
  say((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '   ' + detail : ''));
  if (!ok) fails++;
}

function step(n, inp) {
  for (var i = 0; i < n; i++) SMB.stepGame(inp || NOKEYS);
}

// ---------------------------------------------------------------------------
// 1. The selector list matches the progression map: all eight worlds, four
//    levels each, in order, and every entry names a real area.
// ---------------------------------------------------------------------------
var list = SMB.SELECT_LIST;
var N = 32;
check('SMB.SELECT_LIST exists', !!list && list.length === N,
      'length=' + (list ? list.length : 'none'));

var WANT = [];
for (var w = 1; w <= 8; w++) {
  for (var l = 1; l <= 4; l++) WANT.push([w + '-' + l, w, l]);
}
var okList = !!list && list.length === WANT.length;
for (var i = 0; okList && i < WANT.length; i++) {
  if (list[i].name !== WANT[i][0]) okList = false;
  if (list[i].world !== WANT[i][1]) okList = false;
  if (list[i].level !== WANT[i][2]) okList = false;
  if (!SMB.AREAS[list[i].area]) okList = false;
}
check('the selector lists the 32 levels in order', okList,
      list ? list.map(function (s) { return s.name; }).join(',') : '-');

// ---------------------------------------------------------------------------
// 2. Title screen: LEFT/RIGHT cycle the selection, wrapping both ways.  Each
//    press is an edge: holding a key for many frames moves the selection once.
// ---------------------------------------------------------------------------
SMB.showTitle();
G.selIndex = 0;
step(1, IN(1, 0, 0, 0, 0));
check('LEFT wraps to the last level', G.selIndex === N - 1, 'sel=' + G.selIndex);
step(30, IN(1, 0, 0, 0, 0));
check('holding LEFT moves once, not per frame', G.selIndex === N - 1,
      'sel=' + G.selIndex);
step(1, IN(0, 1, 0, 0, 0));
step(30, IN(0, 1, 0, 0, 0));
check('RIGHT wraps back to the first level', G.selIndex === 0,
      'sel=' + G.selIndex);
for (var r = 0; r < N; r++) step(1, IN(0, 1, 0, 0, 0));
check('32 RIGHT presses cycle back to the start', G.selIndex === 0,
      'sel=' + G.selIndex);

// A tap of the A button (Z/X/Space, or the pad's A) starts the game, and
// holding it must not re-trigger once the game has left the title screen.
SMB.showTitle();
G.selIndex = 0;
step(1, IN(0, 0, 0, 1, 0));
check('A starts the game from the title', G.mode === 'card',
      'mode=' + G.mode);
step(60, IN(0, 0, 0, 1, 0));
check('holding A does not restart the game', G.mode === 'card',
      'mode=' + G.mode);

// ---------------------------------------------------------------------------
// 3. Starting a selected level loads its area and sets world/level, so the
//    normal progression carries on from wherever the player chose to start.
// ---------------------------------------------------------------------------
for (var c = 0; c < N; c++) {
  SMB.showTitle();
  G.selIndex = c;
  SMB.startGame();
  check('selecting ' + WANT[c][0] + ' shows its card',
        G.mode === 'card' && G.cardArea === list[c].area,
        'card=' + G.cardArea);
  runSteps([[160, NOKEYS]]);
  check('  play begins in ' + list[c].area,
        G.areaId === list[c].area && G.mode === 'play',
        'area=' + G.areaId + ' mode=' + G.mode);
  check('  world/level follow the selection',
        G.world === WANT[c][1] && G.level === WANT[c][2],
        'world=' + G.world + ' level=' + G.level);
}

// ---------------------------------------------------------------------------
// 4. Progression from a selected level: beating a selected 1-3 must go to 1-4,
//    and a selected 2-1 to its world's level 2 (the pipe-intro area, carded as
//    "2-2") - the levelClear() hand-over reads G.world and G.level, which
//    startGame now sets from the selection.
// ---------------------------------------------------------------------------
function placeAtFlagpole() {
  var a = G.area, p = G.player;
  var col = a.flagpoleCol, row = a.rows - 1;
  for (var r = 0; r < a.rows; r++) if (SMB.SOLID[a.grid[r][col]]) { row = r; break; }
  p.x = (col - 2) * 16;
  p.y = 32 + row * 16 - SMB.playerH(p);
  p.xSpeed = 0; p.xMF = 0; p.xAbs = 0;
  G.camX = Math.max(0, Math.min(G.camMax, p.x - 112));
}

var RIGHT = IN(0, 1, 0, 0, 1);

SMB.showTitle();
G.selIndex = 2;                              // 1-3
SMB.startGame();
runSteps([[160, NOKEYS]]);
check('selected 1-3 is playing', G.areaId === '1-3' && G.mode === 'play',
      'area=' + G.areaId);
placeAtFlagpole();
var f = 0;
while (f < 6000 && G.areaId === '1-3' && G.mode !== 'over') { SMB.stepGame(RIGHT); f++; }
check('beating a selected 1-3 goes to 1-4', G.areaId === '1-4',
      'area=' + G.areaId + ' level=' + G.level);

SMB.showTitle();
G.selIndex = 4;                              // 2-1
SMB.startGame();
runSteps([[160, NOKEYS]]);
check('selected 2-1 is playing', G.areaId === '2-1' && G.mode === 'play',
      'area=' + G.areaId);
placeAtFlagpole();
f = 0;
while (f < 6000 && G.areaId === '2-1' && G.mode !== 'over') { SMB.stepGame(RIGHT); f++; }
check('beating a selected 2-1 goes to its world level 2', G.areaId === '2-2intro',
      'area=' + G.areaId + ' world=' + G.world);

// ---------------------------------------------------------------------------
// 5. The title screen draws the selection: arrows around the level name.
// ---------------------------------------------------------------------------
SMB.showTitle();
G.selIndex = 8;                                // 3-1
shot('00-title-select-3-1');
G.selIndex = 0;
shot('01-title-select-1-1');

if (fails) throw new Error('select: ' + fails + ' check(s) failed');
say('SELECT: all checks passed');
