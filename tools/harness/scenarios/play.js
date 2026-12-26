// ---------------------------------------------------------------------------
// play.js - drive a level with a bot and report what the engine actually does.
//
//     python3 tools/harness/run.py play 1-2          # one area
//     python3 tools/harness/run.py play chain        # the whole of World 1
//
// The bot is deliberately dumb: it holds Right and B, jumps over whatever is in
// front of it, and presses Down when it is standing on a pipe it is told to
// enter.  Its job is not to play well, it is to answer "can this level be
// finished, and does the game then go where the level data says it should?" -
// so every area change, death and mode change is logged as it happens.
// ---------------------------------------------------------------------------
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var G = SMB.G;

// --------------------------------------------------------------- terrain ---
function tileAt(col, row) {
  var a = G.area;
  if (!a) return '.';
  if (row < 0 || row >= a.rows) return '.';
  if (col < 0) return '.';
  if (col >= a.cols) return '#';                 // past the level is solid
  return a.grid[row][col];
}
function solid(col, row) { return !!SMB.SOLID[tileAt(col, row)]; }

// The buffer row Mario's feet rest in.  Buffer row r covers screen y 32+16r, and
// a standing Mario's feet sit exactly on the top edge of that row, so this is the
// row he is standing on rather than the row his feet are inside.
function supportRow(p) {
  return Math.floor((p.y + SMB.playerH(p) - SMB.TILE_Y0) / 16);
}

// ------------------------------------------------------------------ bot -----
var bot = { jumpHold: 0, forceUp: 0, cooldown: 0, tick: 0, downHold: 0, frames: 0, deaths: 0,
             lastX: -1, stuck: 0, wait: 0 };

// When the bot has not moved for a while, dump the terrain around it so a stall
// can be read off the level data instead of guessed at.
function noteStuck() {
  var p = G.player;
  if (!p || G.mode !== 'play') { bot.lastX = -1; bot.stuck = 0; return; }
  if (Math.abs(p.x - bot.lastX) < 1) {
    if (bot.stuck === 89) bot.trace = 200;
    if (bot.trace > 0) {
      bot.trace--;
      if (bot.trace % 10 === 0) {
        say('  trace t=' + bot.frames + ' x=' + Math.round(p.x) +
            ' y=' + Math.round(p.y) + ' state=' + p.state +
            ' hold=' + bot.jumpHold + ' cd=' + bot.cooldown +
            ' a=' + (G.lastInp ? !!G.lastInp.a : '?') +
            ' prevA=' + !!p.prevA + ' ySpd=' + p.ySpeed +
            ' xspd=' + p.xSpeed + ' xAbs=' + p.xAbs);
      }
    }
    if (++bot.stuck === 90) {
      var sup = supportRow(p);
      var col = Math.floor((p.x + 15) / 16);
      say('STUCK x=' + Math.round(p.x) + ' col=' + col + ' sup=' + sup +
          ' state=' + p.state + ' phase=' + G.phase + ' camX=' + G.camX +
          ' xspd=' + p.xSpeed + ' y=' + Math.round(p.y));
      for (var r = Math.max(0, sup - 4); r <= Math.min(G.area.rows - 1, sup + 1); r++) {
        var line = '  r' + r + ' ';
        for (var c = col - 4; c <= col + 8; c++) line += tileAt(c, r);
        say(line);
      }
    }
  } else { bot.lastX = p.x; bot.stuck = 0; }
}

// SMB's jump height depends on how fast Mario was already going and on how long
// A is held: a standing tap clears 3.4 tiles, a running jump with A held clears
// 5.2.  The bot therefore always runs and holds A for a whole ascent, which is
// what makes the four-tile-high pipes in 1-1 clearable at all.
var HOLD_A = 40;

// An enemy or hazard close enough in front to be worth jumping over.
function threatAhead(p) {
  for (var i = 0; i < G.entities.length; i++) {
    var e = G.entities[i];
    if (!SMB.HURTS[e.kind] && e.kind !== 'goomba' && e.kind !== 'koopa' &&
        e.kind !== 'shell' && e.kind !== 'paratroopa') continue;
    var dx = e.x - p.x;
    if (dx < -8 || dx > 56) continue;
    if (Math.abs(e.y - p.y) > 32) continue;
    return true;
  }
  return false;
}

// A fire bar sweeps through a fixed arc about its hub, and its blocks reach
// e.reach pixels out, so the danger zone is a circle round the hub rather than
// the entity's own box.  Jumping at one is a coin toss, so the bot waits until
// nothing lethal is within reach and then runs past.
function hazardClose(p) {
  for (var i = 0; i < G.entities.length; i++) {
    var e = G.entities[i];
    if (!SMB.HURTS[e.kind]) continue;
    var cx = e.kind === 'firebar' ? e.hubX : e.x;
    var cy = e.kind === 'firebar' ? e.hubY : e.y;
    var reach = e.kind === 'firebar' ? (e.reach || 0) : 0;
    if (cx - p.x > 40 + reach || cx < p.x - 24 - reach) continue;
    if (Math.abs(cy - p.y) > 24 + reach) continue;
    return true;
  }
  return false;
}

// Optional per-frame trace of the bot's own decision, so a death can be read
// off the level data:  play 1-4 0 4000 400-500
var TR0 = -1e9, TR1 = 1e9;
if (ARGS[3] && String(ARGS[3]).indexOf('-') > 0) {
  var w = String(ARGS[3]).split('-');
  TR0 = +w[0]; TR1 = +w[1];
}

function botInput() {
  var p = G.player;
  var inp = IN(0, 1, 0, 0, 1);                  // hold Right and B: run right
  if (!p || G.phase !== 'play') return inp;
  if (p.x >= TR0 && p.x <= TR1 && bot.frames % 2 === 0) {
    var sup0 = supportRow(p);
    var fr0 = Math.floor((p.x + 15) / 16);
    var why = [];
    for (var d = 1; d <= 2; d++)
      if (solid(fr0 + d, sup0 - 1) && solid(fr0 + d, sup0)) why.push('wall@' + (fr0 + d));
    for (var g = 1; g <= 3; g++)
      if (!solid(fr0 + g, sup0) && !solid(fr0 + g, sup0 - 1)) why.push('gap@' + (fr0 + g));
    if (threatAhead(p)) why.push('threat');
    if (hazardClose(p)) why.push('hazard');
    say('  tr t=' + bot.frames + ' x=' + Math.round(p.x) + ' y=' + Math.round(p.y) +
        ' st=' + p.state + ' sup=' + sup0 + ' front=' + fr0 +
        ' hold=' + bot.jumpHold + ' cd=' + bot.cooldown + ' wait=' + bot.wait +
        ' -> [' + why.join(',') + ']');
  }

  // Stand still while a fire bar or flame is about to sweep through us.
  if (hazardClose(p) && p.state === 0) {
    bot.wait = 8;
  }
  if (bot.wait > 0) {
    bot.wait--;
    inp.right = false;
    inp.b = false;
  }

  var sup = supportRow(p);
  var front = Math.floor((p.x + 15) / 16);
  var jump = false;
  bot.wantJump = false;

  if (p.state === 0) {
    // A step, a pipe or a block sitting on the floor in front: jump it.
    for (var d = 1; d <= 2 && !jump; d++) {
      if (solid(front + d, sup - 1) && solid(front + d, sup)) jump = true;
    }
    // The floor stops: a hole, lava or the gap before a pipe.  Only the next two
    // columns count.  Looking three columns ahead makes the bot jump early and
    // land *on the lip* of the pit, which in 1-4 - where the lava pits come in
    // pairs with a three-column island between them - drops him straight back
    // into the second one.
    for (var g = 1; g <= 2 && !jump; g++) {
      if (!solid(front + g, sup) && !solid(front + g, sup - 1)) jump = true;
    }
    if (threatAhead(p)) jump = true;
  }

  // The A button policy, worked out the hard way:
  //
  //   * player.js only calls startJump on the *rising edge* of A, so A has to be
  //     released for at least one frame before every jump.
  //   * a cooldown that is shorter than the hold is not enough: it expires while
  //     A is still being held, the next jump re-arms the hold, and the button
  //     never drops - which is how the bot walked off ledges without jumping.
  //
  // So: airborne, hold A (the ascent is what sets the jump height); grounded and
  // wanting a jump with the cooldown spent, start a hold longer than the cooldown;
  // grounded and wanting nothing, keep A up.
  if (p.state !== 0) {
    inp.a = true;
  } else if (jump && bot.cooldown === 0) {
    bot.jumpHold = HOLD_A;
    bot.cooldown = HOLD_A + 3;
  } else if (bot.jumpHold > 0) {
    bot.jumpHold--;
    inp.a = true;
  } else {
    inp.a = false;
  }
  if (bot.cooldown > 0) bot.cooldown--;

  // Down while standing on a pipe top is how HandlePipeEntry (SMBDIS 12270)
  // takes Mario into a pipe, so the bot has to actually press it: without this it
  // walks straight over 1-2's exit pipe and the warp zone.
  if (p.state === 0 && onPipeTop(p)) inp.down = true;

  if (bot.downHold > 0) { bot.downHold--; inp.down = true; }
  return inp;
}

// The two metatiles under Mario's feet, as HandlePipeEntry reads them.
function onPipeTop(p) {
  var a = G.area;
  if (!a) return false;
  var row = Math.floor((p.y + SMB.playerH(p) - SMB.TILE_Y0) / 16);
  if (row < 0 || row >= a.rows) return false;
  var c0 = Math.floor(p.x / 16), c1 = Math.floor((p.x + 15) / 16);
  if (c0 < 0 || c1 >= a.cols) return false;
  var t0 = a.grid[row][c0], t1 = a.grid[row][c1];
  return (t0 === 'p' || t0 === 'P') && (t1 === 'p' || t1 === 'P');
}

// ------------------------------------------------------------- reporting ----
var seen = { area: null, mode: null, level: null, lives: null };

function noteTransitions() {
  if (seen.area !== G.areaId) {
    say('AREA-CHANGE ->', G.areaId, 'level=' + G.level, 'mode=' + G.mode,
        'x=' + (G.player ? Math.round(G.player.x) : '-'));
    seen.area = G.areaId;
  }
  if (seen.mode !== G.mode) {
    say('MODE ->', G.mode, 'area=' + G.areaId, 'level=' + G.level);
    seen.mode = G.mode;
  }
  if (seen.level !== G.level) {
    say('LEVEL ->', G.level, 'area=' + G.areaId);
    seen.level = G.level;
  }
  if (seen.lives !== null && G.lives < seen.lives) {
    bot.deaths++;
    say('DEATH #' + bot.deaths, 'lives=' + G.lives, 'area=' + G.areaId,
        'x=' + (G.player ? Math.round(G.player.x) : '-'));
  }
  seen.lives = G.lives;
}

var what = ARGS[0] || '1-1';

function progress() {
  if (G.mode !== 'play') return;
  if (bot.frames % 2400) return;
  say('  t=' + bot.frames, 'area=' + G.areaId, 'level=' + G.level,
      'x=' + (G.player ? Math.round(G.player.x) : '-'),
      'timer=' + G.timer, 'lives=' + G.lives, 'score=' + G.score);
}

if (what === 'chain') {
  // The whole of World 1, from the title screen: 1-1 -> 1-2 -> 1-3 -> 1-4.
  var limit = +(ARGS[1] || 0) || 60000;
  say('CHAIN start');
  SMB.showTitle();
  SMB.startGame();
  while (bot.frames < limit) {
    SMB.stepGame(botInput());
    bot.frames++;
    noteTransitions();
    progress();
    noteStuck();
    if (G.mode === 'over' && G.overTimer <= 0) break;
  }
  say('CHAIN end after', bot.frames, 'frames; mode=' + G.mode,
      'area=' + G.areaId, 'level=' + G.level, 'lives=' + G.lives,
      'score=' + G.score, 'coins=' + G.coins, 'deaths=' + bot.deaths);
  shot('chain-final');
} else {
  var page = +(ARGS[1] || 0);
  var limit = +(ARGS[2] || 0) || 60000;
  if (!SMB.AREAS[what]) fail('no such area: ' + what);
  SMB.debugLoad(what, page);
  say('PLAY', what, 'page=' + page);
  while (bot.frames < limit) {
    SMB.stepGame(botInput());
    bot.frames++;
    noteTransitions();
    progress();
    noteStuck();
    if (G.mode === 'over') break;
  }
  say('PLAY end after', bot.frames, 'frames; mode=' + G.mode,
      'area=' + G.areaId, 'level=' + G.level, 'lives=' + G.lives,
      'score=' + G.score, 'deaths=' + bot.deaths);
  shot('play-final');
}