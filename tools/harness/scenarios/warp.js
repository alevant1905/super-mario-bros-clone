// ---------------------------------------------------------------------------
// warp.js - the 1-2 warp zone, end to end.
//
// The three pipes at the end of 1-2 are labelled 4, 3 and 2 (the ROM's
// WarpZoneNumbers, SMBDIS 1682), and in the original game pressing Down on one
// warps to that world.  This clone carries all eight worlds, so the pipes must
// lead to level 1 of whichever world they name:
//
//   pipe 4 -> 4-1     pipe 3 -> 3-1     pipe 2 -> 2-1
//
// and the progression counters (G.world/G.level) must follow, so beating a
// warped-to level hands over the way the title-screen selector does:
// 2-1 -> 2-2intro -> 2-2 (water) -> ...
//
// The natural flow is what is tested: the scroll lock at column 178 freezes the
// camera as Mario arrives, the ROM's WarpZoneObject (SMBDIS 6476) clears it and
// sets WarpZoneControl, and only then does Down enter a pipe (HandlePipeEntry,
// SMBDIS 12288).
//
//     python3 tools/harness/run.py warp
// ---------------------------------------------------------------------------
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var G = SMB.G;
var IN = function (l, r, d, a, b) { return { left: !!l, right: !!r, down: !!d, a: !!a, b: !!b }; };
var NOKEYS = IN(false, false, false, false, false);
var RIGHT = IN(false, true, false, false, false);
var DOWN = IN(false, false, true, false, false);
var fails = 0;

function check(name, ok, detail) {
  say((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '   ' + detail : ''));
  if (!ok) fails++;
}
function step(n, inp) { for (var i = 0; i < n; i++) SMB.stepGame(inp || NOKEYS); }

// The six warp-zone pipe columns of 1-2, left to right: each pipe is two tiles
// wide and the two columns share one label - 4, 4, 3, 3, 2, 2.
var PIPES = [[178, 4, '4-1'], [179, 4, '4-1'],
             [182, 3, '3-1'], [183, 3, '3-1'],
             [186, 2, '2-1'], [187, 2, '2-1']];

// Stand Mario on top of a numbered pipe the way a player does, let the scroll
// lock fire and the warp trigger set WarpZoneControl, then hold Down until the
// game leaves 1-2.
function enterPipe(col) {
  SMB.debugLoad('1-2', 0);
  G.world = 1; G.level = 2;               // what real progression would have him
  var q = G.player;
  q.x = col * 16; q.y = 32 + 8 * 16 - 16;   // the pipe tops are row 8
  q.state = 0; q.grounded = true; q.ySpeed = 0; q.yMF = 0;
  G.camX = Math.max(0, Math.min(G.camMax, q.x - 112));
  step(3, NOKEYS);                          // the lock fires, the trigger arms
  check('warp trigger sets WarpZoneControl at col ' + col,
        G.warpZoneControl === 1, 'wzc=' + G.warpZoneControl);
  var f = 0;
  while (f < 240 && G.areaId === '1-2') { SMB.stepGame(DOWN); f++; }
  step(40, NOKEYS);                          // the fade lands, the level settles
}

// 1. Every numbered pipe leads to the world its label names.
for (var i = 0; i < PIPES.length; i++) {
  var col = PIPES[i][0], label = PIPES[i][1], want = PIPES[i][2];
  enterPipe(col);
  check('pipe ' + label + ' (col ' + col + ') leads to ' + want,
        G.areaId === want, 'area=' + G.areaId);
  check('pipe ' + label + ' sets the progression counters',
        G.world === label && G.level === 1,
        'world=' + G.world + ' level=' + G.level);
  check('pipe ' + label + ' arrives in a playable level',
        G.mode === 'play' && G.phase === 'play',
        'mode=' + G.mode + ' phase=' + G.phase);
  check('pipe ' + label + ' HUD shows ' + want, G.levelName === want,
        'levelName=' + G.levelName);
}

// Stand Mario on the ground just left of the current level's flagpole and hold
// right until the level is gone - route.js's playToEnd, without the reload, so
// the progression counters the warp set are the ones levelClear reads.
function walkToFlagpole(id) {
  var a = G.area, p = G.player;
  var col = a.flagpoleCol, row = a.rows - 1;
  for (var r = 0; r < a.rows; r++) if (SMB.SOLID[a.grid[r][col]]) { row = r; break; }
  p.x = (col - 2) * 16;
  p.y = 32 + row * 16 - SMB.playerH(p);
  p.xSpeed = 0; p.xMF = 0; p.xAbs = 0;
  p.ySpeed = 0; p.yMF = 0; p.yDummy = 0;
  G.camX = Math.max(0, Math.min(G.camMax, p.x - 112));
  var f = 0;
  while (f < 6000 && G.areaId === id && G.mode !== 'over') { SMB.stepGame(RIGHT); f++; }
}

// 2. The progression chain from a warp start.  Pipe 2 loads World 2's level 1;
//    beating it must hand over the way the title-screen selector does.  World 2
//    carries the auto-walk pipe intro, so the chain runs
//    2-1 -> 2-2intro -> (the intro's own pipe) -> 2-2 (water).
enterPipe(186);
check('pipe 2 starts on World 2', G.world === 2 && G.level === 1,
      'world=' + G.world + ' level=' + G.level);

walkToFlagpole('2-1');
check('2-1 hands over to 2-2 (its pipe intro)', G.areaId === '2-2intro',
      'area=' + G.areaId + ' world=' + G.world + ' level=' + G.level);
check('the hand-over sets World 2 level 2', G.world === 2 && G.level === 2,
      'world=' + G.world + ' level=' + G.level);

// The intro walks Mario right on its own and drops him into the pipe; no input
// is needed, the way the original's auto-walk intro works.
var fIntro = 0;
while (fIntro < 3600 && G.areaId === '2-2intro') { SMB.stepGame(NOKEYS); fIntro++; }
check('the intro pipe drops Mario into 2-2', G.areaId === '2-2',
      'area=' + G.areaId + ' after ' + fIntro + ' frames');
check('2-2 keeps the World 2 counters', G.world === 2 && G.level === 2,
      'world=' + G.world + ' level=' + G.level);

// 3. The defensive fallback: a pipe whose label names a world this clone does
//    not carry shows the "NOT PART OF THIS CLONE" card, naming the world the
//    ROM's display would have shown.  World 1's row (4/3/2) never reaches it;
//    simulate one by relabelling 1-2's first pipe on the fly, then restoring.
//    loadArea rebuilds warpPipeLabels from the shared warpLabels array on
//    every load, so changing the array is enough.
var labels = SMB.AREAS['1-2'].warpLabels;      // [4, 3, 2], by reference
var keep = labels[0];
labels[0] = 9;                                   // world 9 does not exist
SMB.debugLoad('1-2', 0);
G.world = 1; G.level = 2;
G.player.x = 178 * 16; G.player.y = 32 + 8 * 16 - 16;
G.player.state = 0; G.player.grounded = true;
G.player.ySpeed = 0; G.player.yMF = 0;
G.camX = Math.max(0, Math.min(G.camMax, G.player.x - 112));
step(3, NOKEYS);                                // the lock fires, the trigger arms
var f8 = 0;
while (f8 < 240 && G.mode === 'play') { SMB.stepGame(DOWN); f8++; }
check('an unknown world ends the game', G.mode !== 'play',
      'mode=' + G.mode + ' lines=' + JSON.stringify(G.lines));
check('the card names the world the ROM would have shown',
      G.lines && G.lines.join(' ').indexOf('WORLD 9-1') >= 0,
      JSON.stringify(G.lines));
labels[0] = keep;                                // restore the generated data

print(fails === 0 ? 'WARP ALL PASS' : 'WARP FAILURES: ' + fails);
if (fails) throw new Error('warp: ' + fails + ' failure(s)');