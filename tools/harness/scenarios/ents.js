// ents.js - watch the entity list around a player x-window and report what the
// engine thinks is there, frame by frame, so a death can be attributed.
//
//     python3 tools/harness/run.py ents 1-2 800 1000
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var G = SMB.G;
var id = ARGS[0] || '1-1';
var x0 = +(ARGS[1] || 0);
var x1 = +(ARGS[2] || 100000);
var limit = +(ARGS[3] || 4000);

SMB.debugLoad(id, 0);
say('WATCH', id, 'x in [' + x0 + ',' + x1 + ']');
say('SPAWNS', JSON.stringify((SMB.AREAS[id].enemies || []).map(function (e) {
  return e.kind + '@' + Math.round(e.x) + ',' + Math.round(e.y); })));

var bot = { frames: 0, deaths: 0, lives: G.lives, hold: 0, cd: 0, wait: 0 };
var HOLD_A = 40;

function tileAt(col, row) {
  var a = G.area;
  if (!a || row < 0 || row >= a.rows || col < 0) return '.';
  if (col >= a.cols) return '#';
  return a.grid[row][col];
}
function solid(col, row) { return !!SMB.SOLID[tileAt(col, row)]; }

function botInput() {
  var p = G.player;
  var inp = IN(0, 1, 0, 0, 1);
  if (!p || G.phase !== 'play') return inp;
  if (bot.cd > 0) bot.cd--;
  if (bot.hold > 0) { bot.hold--; inp.a = true; }
  if (bot.wait > 0) { bot.wait--; inp.right = false; inp.b = false; }
  var sup = Math.floor((p.y + SMB.playerH(p) - SMB.TILE_Y0) / 16);
  var front = Math.floor((p.x + 15) / 16);
  var jump = false;
  if (p.state === 0) {
    for (var d = 1; d <= 2 && !jump; d++) {
      if (solid(front + d, sup - 1) && solid(front + d, sup)) jump = true;
    }
    for (var g = 1; g <= 3 && !jump; g++) {
      if (!solid(front + g, sup) && !solid(front + g, sup - 1)) jump = true;
    }
    for (var i = 0; i < G.entities.length; i++) {
      var e = G.entities[i];
      var dx = e.x - p.x;
      if (dx < -8 || dx > 56) continue;
      if (Math.abs(e.y - p.y) > 32) continue;
      if (SMB.HURTS[e.kind] || e.kind === 'goomba' || e.kind === 'koopa' ||
          e.kind === 'shell' || e.kind === 'paratroopa') jump = true;
    }
    // A fire bar sweeps a circle, so its blocks may be far from the hub: log
    // the actual block positions instead of trusting e.reach.
    if (bot.wait > 0) { /* already waiting */ }
  }
  if (jump && bot.cd <= 0) { bot.hold = HOLD_A; bot.cd = HOLD_A + 3; }
  return inp;
}

function dumpNear(p, why) {
  say(why, 'x=' + Math.round(p.x), 'y=' + Math.round(p.y),
      'state=' + p.state, 'lives=' + G.lives);
  for (var i = 0; i < G.entities.length; i++) {
    var e = G.entities[i];
    if (e.x < p.x - 64 || e.x > p.x + 128) continue;
    say('   ENT', e.kind, 'x=' + Math.round(e.x), 'y=' + Math.round(e.y),
        'w=' + e.w, 'h=' + e.h, 'state=' + e.state,
        e.hubX !== undefined ? ('hub=' + Math.round(e.hubX) + ',' + Math.round(e.hubY) +
            ' reach=' + e.reach) : '',
        e.blocks ? ('blocks=' + JSON.stringify(e.blocks)) : '');
  }
}

while (bot.frames < limit) {
  SMB.stepGame(botInput());
  bot.frames++;
  var p = G.player;
  if (!p) continue;
  if (p.x >= x0 && p.x <= x1 && bot.frames % 4 === 0) dumpNear(p, 't=' + bot.frames);
  if (G.lives < bot.lives) {
    bot.lives = G.lives; bot.deaths++;
    dumpNear(p, 'DEATH#' + bot.deaths + ' phase=' + G.phase);
    var sup = Math.floor((p.y + SMB.playerH(p) - SMB.TILE_Y0) / 16);
    var col = Math.floor((p.x + 15) / 16);
    for (var r = Math.max(0, sup - 3); r <= Math.min(G.area.rows - 1, sup + 1); r++) {
      var line = '  r' + r + ' ';
      for (var c = col - 6; c <= col + 10; c++) line += tileAt(c, r);
      say(line);
    }
  }
  if (G.mode === 'over' && G.overTimer <= 0) break;
}
say('END frames=' + bot.frames, 'mode=' + G.mode, 'lives=' + G.lives,
    'deaths=' + bot.deaths, 'x=' + (G.player ? Math.round(G.player.x) : '-'));
