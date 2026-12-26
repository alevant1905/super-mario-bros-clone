// ---------------------------------------------------------------------------
// coinaxe.js - regression cover for the two SOLID-table bugs fixed together:
//
//   1. Free-standing coin metatiles ('$' = $c2) were listed as solid and no
//      code ever collected them, so every coin in 1-2, 1-2bonus, 1-3 and 4-1
//      was an invisible wall.  The ROM's CheckForCoinMTiles (SMBDIS 12371)
//      collects them on touch; js/game.js checkCoinTiles is the clone's version.
//   2. The axe ('A' = $c5) was solid, and checkAxe needs a box overlap with
//      the axe tile - which collision resolution made impossible, so 1-4 could
//      never be finished.  Both are non-solid now; a jumping Mario overlaps the
//      axe and the bridge-collapse -> victory -> levelClear chain runs.
//
//     python3 tools/harness/run.py coinaxe
// ---------------------------------------------------------------------------
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var G = SMB.G;
var IN = function (l, r, d, a, b) { return { left: !!l, right: !!r, down: !!d, a: !!a, b: !!b }; };
var fails = 0;
function check(name, ok, extra) {
  print((ok ? "PASS " : "FAIL ") + name + (extra ? "  " + extra : ""));
  if (!ok) fails++;
}

// ---- 1. the table itself ----
check("coin metatile is not solid", !SMB.SOLID['$']);
check("axe metatile is not solid", !SMB.SOLID['A']);

// ---- 2. every free-standing coin is collectible, level by level ----
var areas = ["1-2", "1-2bonus", "1-3", "4-1"];
for (var i = 0; i < areas.length; i++) {
  var id = areas[i];
  SMB.debugLoad(id, 0);
  var total = 0, spot = null;
  outer:
  for (var r = 0; r < G.area.rows; r++) {
    for (var c = 0; c < G.area.cols; c++) {
      if (G.grid[r][c] === '$') { total++; if (!spot) spot = [r, c]; }
    }
  }
  check(id + ": level carries coin metatiles", total > 0, "count=" + total);
  if (!spot) continue;

  var p = G.player;
  // Box top on the coin row's top edge puts the whole 16px box inside that row.
  p.x = spot[1] * 16;
  p.y = SMB.TILE_Y0 + spot[0] * 16;
  p.state = 0; p.grounded = true; p.ySpeed = 0; p.yMF = 0;
  G.camX = Math.max(0, Math.min(p.x - 128, (G.area.cols - 16) * 16));
  var coins0 = G.coins;
  SMB.stepGame(IN(false, false, false, false, false));
  check(id + ": coin collected on touch",
        G.grid[spot[0]][spot[1]] !== '$' && G.coins === coins0 + 1,
        "coins " + coins0 + "->" + G.coins + " tile now '" + G.grid[spot[0]][spot[1]] + "'");
}

// ---- 3. running through a coin row collects the whole row (1-2) ----
// 1-2 row 6 carries a 4-coin run (cols 58-61) with solid floor underneath and a
// solid wall at col 62 that stops the runner, so a running Mario sweeps the whole
// run and survives to be counted.  The run sits far left of 1-2's scroll-lock
// object (col 178), which only freezes the camera once the screen reaches the
// level's exit pipe - so it cannot interfere here.
SMB.debugLoad("1-2", 0);
var pb = G.player;
var RUN_ROW = 6, RUN_C0 = 58, RUN_LEN = 4;
var runIntact = true;
for (var c2 = RUN_C0; c2 < RUN_C0 + RUN_LEN; c2++)
  if (G.grid[RUN_ROW][c2] !== '$') runIntact = false;
check("1-2: coin run present for the sweep test", runIntact,
      "row " + RUN_ROW + " cols " + RUN_C0 + "-" + (RUN_C0 + RUN_LEN - 1));
if (runIntact) {
  pb.x = RUN_C0 * 16;
  pb.y = SMB.TILE_Y0 + RUN_ROW * 16;      // box top on the coin row, feet on the floor below
  pb.state = 0; pb.grounded = true; pb.ySpeed = 0; pb.yMF = 0;
  G.camX = Math.max(0, Math.min(pb.x - 128, (G.area.cols - 16) * 16));
  var coins1 = G.coins;
  for (var f = 0; f < 400; f++) SMB.stepGame(IN(false, true, false, false, true));
  var left = 0;
  for (var c3 = RUN_C0 - 2; c3 <= RUN_C0 + RUN_LEN + 1; c3++)
    if (G.grid[RUN_ROW][c3] === '$') left++;
  check("1-2: running collects a whole coin row", left === 0 && G.coins >= coins1 + RUN_LEN,
        "row len=" + RUN_LEN + " collected=" + (G.coins - coins1) + " left=" + left);
}

// ---- 4. 1-4 is completable: axe -> bridge -> Bowser -> victory -> 2-1 ----
G.world = 1; G.level = 4;                    // as if 1-4 was selected on the title
SMB.debugLoad("1-4", 0);
var p4 = G.player;
p4.x = 128 * 16; p4.y = 144; p4.state = 0; p4.grounded = true;
p4.ySpeed = 0; p4.yMF = 0; p4.xSpeed = 0; p4.xMF = 0;
G.camX = 128 * 16 - 128;

function hazardNear() {
  for (var i2 = 0; i2 < G.entities.length; i2++) {
    var e = G.entities[i2];
    if (!SMB.HURTS[e.kind]) continue;
    var dx = e.x - p4.x;
    if (dx < -16 || dx > 48) continue;
    if (Math.abs(e.y - p4.y) > 40) continue;
    return true;
  }
  return false;
}
function wallAhead() {
  var row = Math.floor((p4.y + SMB.playerH(p4) - SMB.TILE_Y0) / 16);
  var ahead = Math.floor((p4.x + 15) / 16);
  for (var d = 1; d <= 2; d++) {
    var cc = ahead + d;
    if (cc < G.area.cols && G.area.grid[row] &&
        SMB.SOLID[G.area.grid[row][cc]] &&
        SMB.SOLID[G.area.grid[row - 1] ? G.area.grid[row - 1][cc] : '.']) return true;
  }
  return false;
}

var jumpHold = 0, cd = 0, HOLD = 40;
var sawAxe = false, sawCollapse = false, sawVictory = false, sawClear = false;
for (var f4 = 0; f4 < 6000; f4++) {
  var inp4 = IN(false, true, false, false, true);
  if (p4.state !== 0) {
    inp4.a = true;
  } else if (cd === 0 && (wallAhead() || hazardNear())) {
    jumpHold = HOLD; cd = HOLD + 3; inp4.a = true;
  }
  if (jumpHold > 0) jumpHold--;
  if (cd > 0) cd--;
  SMB.stepGame(inp4);
  if (G.axeHit && !sawAxe) sawAxe = true;
  if (G.axeHit && G.collapseCol !== undefined && G.collapseCol < 128 && !sawCollapse) sawCollapse = true;
  if (G.victoryTask && !sawVictory) sawVictory = true;
  if (G.areaId !== "1-4") { sawClear = true; break; }
}
check("1-4: axe fires", sawAxe);
check("1-4: bridge collapses", sawCollapse);
check("1-4: victory sequence runs", sawVictory);
check("1-4: level clears", sawClear);
if (sawClear) {
  check("1-4: progression lands on 2-1 (world 2, level 1)",
        G.world === 2 && G.level === 1 && G.areaId === "2-1",
        "world=" + G.world + " level=" + G.level + " area=" + G.areaId);
  for (var f5 = 0; f5 < 400; f5++) SMB.stepGame(IN(false, false, false, false, false));
  check("1-4: 2-1 becomes playable", G.areaId === "2-1" && G.mode === "play",
        "area=" + G.areaId + " mode=" + G.mode);
}

print(fails === 0 ? "COINAXE ALL PASS" : "COINAXE FAILURES: " + fails);
if (fails) throw new Error("coinaxe: " + fails + " failure(s)");
