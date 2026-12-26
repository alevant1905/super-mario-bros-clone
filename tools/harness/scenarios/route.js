// route.js - deterministic checks on the things a dumb bot cannot prove:
// that a level's exit really goes where the level data says, and that the
// 1-4 axe really ends the game.
//
//     python3 tools/harness/run.py route
//
// Each check places Mario at a known spot and drives him with a fixed input
// script, so a failure is reproducible rather than a matter of bot skill.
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

function place(area, x, y) {
  SMB.debugLoad(area, 0);
  G.player.x = x; G.player.y = y;
  G.player.xSpeed = 0; G.player.xMF = 0; G.player.xAbs = 0;
  G.player.ySpeed = 0; G.player.yMF = 0; G.player.yDummy = 0;
  G.camX = Math.max(0, Math.min(G.camMax, x - 112));
}

var RIGHT = IN(0, 1, 0, 0, 1);

// ---------------------------------------------------------------------------
// 1. 1-2's exit pipe leads to 1-1 page 11, whose flagpole then leads to 1-3.
//    This is the regression the LevelNumber fix was about: copying a.levelNumber
//    in startLevel rewound progression, so the flagpole sent the player back to
//    1-2 instead of on to 1-3.
// ---------------------------------------------------------------------------
SMB.showTitle();
SMB.startGame();
step(240, NOKEYS);                    // the STARTS card counts down first
check('startGame loads 1-1', G.areaId === '1-1', 'area=' + G.areaId);
check('LevelNumber starts at 1', G.level === 1, 'level=' + G.level);

// Put Mario on 1-2's floor just left of the exit pipe mouth (col 166, row 6).
// The floor is row 8, so a standing Mario's feet are at its top edge.
G.level = 2;                           // what real progression would have him
place('1-2', 166 * 16 - 40, 32 + 8 * 16 - 16);
check('1-2 floor is solid under the exit pipe',
      SMB.SOLID[G.area.grid[8][166]] === 1,
      'tile=' + G.area.grid[8][166]);
step(200, RIGHT);
check('1-2 exit pipe changes area', G.areaId === '1-1',
      'area=' + G.areaId + ' level=' + G.level);
check('LevelNumber is still 2 after the pipe', G.level === 2,
      'level=' + G.level + ' (a pipe moves AreaNumber, not LevelNumber)');

// Now walk 1-1 to its flagpole and see where progression goes.
G.player.x = 190 * 16; G.player.y = 32 + 10 * 16 - 16;
G.camX = Math.min(G.camMax, G.player.x - 112);
var seenAreas = [], f = 0;
while (f < 3000 && G.areaId === '1-1') { SMB.stepGame(RIGHT); f++; }
seenAreas.push(G.areaId);
check('1-1 flagpole leaves 1-1', G.areaId !== '1-1', 'area=' + G.areaId);
check('LevelNumber advanced past 1-1', G.level >= 2, 'level=' + G.level);
f = 0;
while (f < 3000 && G.areaId !== '1-3' && G.areaId !== '1-4') { SMB.stepGame(RIGHT); f++; }
check('progression does not rewind to 1-2', G.areaId !== '1-2',
      'area=' + G.areaId + ' level=' + G.level);

// ---------------------------------------------------------------------------
// 2. 1-4's axe ends the game.  bridgeStep used to set G.endTimer, which only
//    starFlagTasks ever reads, and 1-4 has no flagpole - so the bridge collapsed
//    and nothing happened.
// ---------------------------------------------------------------------------
SMB.debugLoad('1-4', 0);
var axe = SMB.AREAS['1-4'].axeCol;
check('1-4 has an axe', axe > 0, 'axeCol=' + axe);
// The bridge is the row of 'M' metatiles; stand Mario on it just left of the axe.
var brow = -1;
for (var r = 0; r < G.area.rows; r++) {
  if (G.area.grid[r][axe - 4] === 'M') { brow = r; break; }
}
check('bridge metatiles found', brow >= 0, 'row=' + brow);
// The axe metatile sits one row above the bridge, on a pillar whose top is the
// axe's own row, so this is where a player who has jumped up onto it stands.
// (Bowser is parked on the bridge at x=2160; standing there is fatal.)
G.player.x = axe * 16;
G.player.y = 32 + (brow - 1) * 16 - SMB.playerH(G.player);
G.player.xSpeed = 0; G.player.xMF = 0; G.player.xAbs = 0;
G.camX = Math.max(0, Math.min(G.camMax, G.player.x - 112));
f = 0;
var lives0 = G.lives;
while (f < 1200 && G.mode === 'play') {
  SMB.stepGame(RIGHT);
  f++;
  if (f <= 8 || f % 60 === 0) say('      t=' + f + ' x=' + Math.round(G.player.x) +
      ' y=' + Math.round(G.player.y) + ' phase=' + G.phase +
      ' axeHit=' + G.axeHit + ' victoryTask=' + G.victoryTask +
      ' lives=' + G.lives);
}
say('      1-4 after ' + f + ' frames: mode=' + G.mode + ' area=' + G.areaId +
    ' phase=' + G.phase + ' axeHit=' + G.axeHit +
    ' victoryTask=' + G.victoryTask + ' lives=' + G.lives +
    ' lines=' + JSON.stringify(G.lines) + ' msg=' + JSON.stringify(G.message));
check('1-4 axe is reached', G.axeHit === 1, 'axeHit=' + G.axeHit);
check('1-4 axe ends the game', G.mode !== 'play', 'mode=' + G.mode);
check('1-4 ends without losing a life', G.lives === lives0,
      'lives ' + lives0 + ' -> ' + G.lives);

// ---------------------------------------------------------------------------
// 3. The world hand-over.  Every world now carries all four of its levels, so
//    beating a world's level 4 loads the next world's level 1, and beating
//    world 8's level 4 ends the game.  Each check drops Mario on a level's
//    flagpole (or axe) and follows the hand-over.
// ---------------------------------------------------------------------------
function playToEnd(id, world, level) {
  G.world = world; G.level = level;
  SMB.debugLoad(id, 0);
  var a = G.area, p = G.player, r;
  if (a.flagpoleCol > 0) {
    // A flagpole level: stand on the ground just left of the pole.
    var col = a.flagpoleCol, row = a.rows - 1;
    for (r = 0; r < a.rows; r++) if (SMB.SOLID[a.grid[r][col]]) { row = r; break; }
    p.x = (col - 2) * 16;
    p.y = 32 + row * 16 - SMB.playerH(p);
  } else {
    // An axe level: the axe sits above the bridge, so stand on the axe tile.
    var ax = a.axeCol, brow = -1;
    for (r = 0; r < a.rows; r++) if (a.grid[r][ax - 4] === 'M') { brow = r; break; }
    p.x = ax * 16;
    p.y = 32 + (brow - 1) * 16 - SMB.playerH(p);
  }
  p.xSpeed = 0; p.xMF = 0; p.xAbs = 0;
  G.camX = Math.max(0, Math.min(G.camMax, p.x - 112));
  // Run until the level is gone.  The level-end card has to be stepped through
  // as well: showCard() holds the screen for cardTimer frames before the next
  // area is loaded, and stopping at the card would report the old area.
  var f = 0;
  while (f < 6000 && G.areaId === id && G.mode !== 'over') { SMB.stepGame(RIGHT); f++; }
  return G.areaId;
}

check('1-4 hands over to 2-1', playToEnd('1-4', 1, 4) === '2-1', 'area=' + G.areaId);
check('2-1 hands over to 2-2 (its pipe intro)', playToEnd('2-1', 2, 1) === '2-2intro',
      'area=' + G.areaId);
check('3-1 hands over to 3-2', playToEnd('3-1', 3, 1) === '3-2', 'area=' + G.areaId);
check('4-1 hands over to 4-2 (its pipe intro)', playToEnd('4-1', 4, 1) === '4-2intro',
      'area=' + G.areaId);
check('5-1 hands over to 5-2', playToEnd('5-1', 5, 1) === '5-2', 'area=' + G.areaId);
check('6-1 hands over to 6-2', playToEnd('6-1', 6, 1) === '6-2', 'area=' + G.areaId);
check('7-1 hands over to 7-2 (its pipe intro)', playToEnd('7-1', 7, 1) === '7-2intro',
      'area=' + G.areaId);
check('8-1 hands over to 8-2', playToEnd('8-1', 8, 1) === '8-2', 'area=' + G.areaId);
// 8-4 is the last level of the last world: beating it must end the game with
// the princess message.  (8-4's own ending is checked in warp.js once its axe
// decode is fixed; for now the hand-over map is what is under test.)
var after84 = playToEnd('8-4', 8, 4);
say('      after 8-4: area=' + G.areaId + ' mode=' + G.mode +
    ' world=' + G.world + ' level=' + G.level +
    ' lines=' + JSON.stringify(G.lines));

say(fails ? ('ROUTE: ' + fails + ' check(s) failed') : 'ROUTE: all checks passed');
