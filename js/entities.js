// ---------------------------------------------------------------------------
// Enemies and items: goombas, koopa troopas (walk / shell / kicked shell),
// power-ups popped out of blocks, coin pops, brick debris, floating score
// numbers, fireworks and the flagpole flag.
//
// Movement uses the same fixed-point arithmetic as the player: X speed is a
// 4.4 byte (pixels . sixteenths) and Y speed is a signed whole-pixel byte with
// a 1/256 px accumulator.  Values come from SMBDIS:
//   NormalXSpdData  $f8      goomba/koopa walk speed (-0.5 px/frame)
//   KickedShellXSpdData $30  kicked shell (+/-3 px/frame)
//   RevivedXSpeed   $08,$f8  koopa that hops back out of a shell
//   MoveD_EnemyVertically: downward force $3d, max vertical speed 3
//   MoveNormalEnemy / ReviveStunned timers (interval timers tick every 21 frames)
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

function e8(v) { return v > 127 ? v - 256 : v; }
function eb(v) { return v & 0xFF; }

SMB.ESP = {
  walk: 0xf8,             // -0.5 px/frame
  shellSpd: 0x30,         // +3 px/frame (negated for left)
  revived: [0x08, 0xf8],  // 0.5 px/frame either way
  reviveTicks: 0x10,      // EnemyIntervalTimer for a stomped shell
  tickFrames: 21,         // interval-timer period
  goombaFlatTicks: 1,     // frames of flattened pose before it drops through
  gravForce: 0x3d,        // enemy falling force
  gravMax: 3,             // enemy max falling speed
  shellStompBounce: 0xfc, // player bounce after stomping ($fc = -4)
  mushroomSpd: 0x10,      // power-up slide speed (1 px/frame)
  starSpd: 0x20,          // star slide speed (2 px/frame)
  starBounce: 0xfc,
  emergePx: 16,           // items rise 16 px out of the block, 1 px/frame
  coinFrames: 4,          // coin spin frames
  coinFrameTicks: 6,
  debrisV: 0xfc,          // brick chunk initial vertical speed (-4)
  debrisH: 0x18,          // brick chunk horizontal speed (+/-1.5)
  floaterTicks: 0x30,     // FloateyNum_Timer
  fireworkTicks: 8
};

// ---------------------------------------------------------------------------
// Generic entity movement
// ---------------------------------------------------------------------------
function entityMoveX(e) {
  var frac = (e.xSpeed & 0x0f) << 4;
  var hi = (e.xSpeed >> 4) & 0x0f;
  var add = hi >= 8 ? eb(0xf0 | hi) : hi;
  var s = e.xMF + frac;
  e.xMF = s & 0xFF;
  var d = e8(add) + (s >> 8);
  e.x += d;
  e.lastDx = d;
  return d;
}

function entityMoveY(e, force, maxDown) {
  var s = e.yDummy + e.yMF;
  e.yDummy = s & 0xFF;
  var d = e8(e.ySpeed) + (s >> 8);
  e.y += d;
  e.lastDy = d;
  var s2 = e.yMF + force;
  e.yMF = s2 & 0xFF;
  e.ySpeed = eb(e.ySpeed + (s2 >> 8));
  if (e8(e.ySpeed) >= maxDown && e.yMF >= 0x80) { e.ySpeed = maxDown; e.yMF = 0; }
  return d;
}

function solidBelow(e, game) {
  var row = Math.floor((e.y + e.h - SMB.TILE_Y0) / 16);
  var c0 = Math.floor(e.x / 16), c1 = Math.floor((e.x + e.w - 1) / 16);
  for (var c = c0; c <= c1; c++) if (game.solid(c, row)) return true;
  return false;
}

function blockedSide(e, game) {
  var row0 = Math.floor((e.y - SMB.TILE_Y0) / 16), row1 = Math.floor((e.y + e.h - 1 - SMB.TILE_Y0) / 16);
  var col = e.lastDx > 0 ? Math.floor((e.x + e.w - 1) / 16) : Math.floor(e.x / 16);
  for (var r = row0; r <= row1; r++) if (game.solid(col, r)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Spawners
// ---------------------------------------------------------------------------
SMB.newEntity = function (kind, x, y, w, h) {
  return {
    kind: kind, x: x, y: y, w: w, h: h,
    xSpeed: 0, xMF: 0, ySpeed: 0, yMF: 0, yDummy: 0,
    dir: 2, state: 0, timer: 0, ticks: 0, frame: 0, animTimer: 0,
    spr: null, alive: true, gravity: false, emerge: 0, lastDx: 0, lastDy: 0,
    collided: 0                                  // Enemy_CollisionBits d0
  };
};

SMB.spawnEnemy = function (type, x, y) {
  // js/entities2.js owns the kinds World 1-2, 1-3 and 1-4 add; anything it does
  // not know about falls through to the two kinds defined here.
  var extra = SMB.spawnExtra && SMB.spawnExtra(type, x, y);
  if (extra) return extra;
  var e;
  if (type === 'goomba') {
    e = SMB.newEntity('goomba', x, y, 16, 16);
  } else {
    e = SMB.newEntity('koopa', x, y - 5, 16, 21);   // koopas stand 5 px tall-er
  }
  e.xSpeed = SMB.ESP.walk;
  e.dir = 2;
  return e;
};

SMB.spawnItem = function (what, col, row) {
  var x = col * 16, y = SMB.TILE_Y0 + row * 16;
  var e = SMB.newEntity(what, x, y, 16, 16);
  e.emerge = SMB.ESP.emergePx;
  e.y = y;                     // starts inside the block, slides up
  e.xSpeed = (what === 'star') ? SMB.ESP.starSpd : SMB.ESP.mushroomSpd;
  e.dir = 1;
  if (what === 'star') { e.gravity = true; }
  return e;
};

SMB.spawnCoinPop = function (col, row) {
  var e = SMB.newEntity('coin', col * 16 + 3, SMB.TILE_Y0 + row * 16 - 16, 10, 14);
  e.timer = SMB.ESP.coinFrames * SMB.ESP.coinFrameTicks;
  e.animTimer = SMB.ESP.coinFrameTicks;
  return e;
};

SMB.spawnDebris = function (col, row, list) {
  var halves = [[0, -1], [8, 1]];
  for (var i = 0; i < 2; i++) {
    for (var j = 0; j < 2; j++) {
      var d = SMB.newEntity('debris', col * 16 + halves[i][0] + j * 4 - 1,
                            SMB.TILE_Y0 + row * 16 + (j === 0 ? 0 : 8), 6, 6);
      d.xSpeed = halves[i][1] === 1 ? SMB.ESP.debrisH : eb(-SMB.ESP.debrisH);
      d.ySpeed = SMB.ESP.debrisV;
      d.piece = (i + j) % 2;
      d.gravity = true;
      list.push(d);
    }
  }
};

SMB.spawnFloater = function (x, y, label) {
  var f = SMB.newEntity('floater', x, y, 8, 8);
  f.text = label;
  f.timer = SMB.ESP.floaterTicks;
  return f;
};

SMB.spawnFirework = function (x, y) {
  var f = SMB.newEntity('firework', x, y, 16, 16);
  f.timer = SMB.ESP.fireworkTicks * 3;
  f.animTimer = SMB.ESP.fireworkTicks;
  return f;
};

// ---------------------------------------------------------------------------
// One frame for every entity.  game supplies tiles, scoring and sound.
// ---------------------------------------------------------------------------
SMB.stepEntities = function (list, game) {
  var E = SMB.ESP;
  for (var i = list.length - 1; i >= 0; i--) {
    var e = list[i];
    if (!stepOne(e, game, E)) { list.splice(i, 1); continue; }
    // Anything that has scrolled fully off the left of the screen is gone,
    // exactly like the NES object buffer does when its offscreen bits are set.
    if (e.kind !== 'flag' && e.kind !== 'floater' && e.x + e.w < game.camX - 16) {
      list.splice(i, 1);
    }
  }
};

function stepOne(e, game, E) {
  switch (e.kind) {
    case 'goomba': return stepGoomba(e, game, E);
    case 'koopa':  return stepKoopa(e, game, E);
    case 'shell':  return stepShell(e, game, E);
    case 'mushroom':
    case 'star':   return stepItem(e, game, E);
    case 'coin':   return stepCoin(e, game, E);
    case 'debris': return stepDebris(e, game, E);
    case 'floater': return stepFloater(e, game, E);
    case 'firework': return stepFirework(e, game, E);
    case 'flag':   return stepFlag(e, game, E);
    default:        return SMB.stepExtra ? SMB.stepExtra(e, game, E) : true;
  }
}

function stepGoomba(e, game, E) {
  if (e.state === 3) {                      // smacked by a shell or a star Mario:
    entityMoveX(e);                         // keeps its old horizontal speed, flips
    entityMoveY(e, 0x70, 4);                // over and drops out of the level
    return e.y < 260 && e.y > -40;
  }
  if (e.state === 1) {                      // flattened: pauses, then falls out
    e.timer++;
    if (e.timer > 4) {
      e.state = 2;
      e.y -= 2;                             // SetStun nudges the sprite up 2 px
      entityMoveY(e, E.gravForce, E.gravMax);
    }
    e.animTimer = 0;
    return e.y < 260;
  }
  walkStep(e, game, E);
  if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
  return e.y < 260;
}

function stepKoopa(e, game, E) {
  if (e.state === 1) {                      // shelled and still
    e.ticks++;
    if (e.ticks >= E.tickFrames) {
      e.ticks = 0; e.revive = (e.revive || 0) + 1;
      if (e.revive >= E.reviveTicks) {
        e.kind = 'koopa'; e.state = 0; e.h = 21; e.y -= 5;
        e.dir = (e.revive & 1) ? 1 : 2;
        e.xSpeed = e.dir === 1 ? E.revived[0] : E.revived[1];
        e.frame = 0;
        return true;
      }
    }
    return true;
  }
  if (e.state === 2) {                      // shelled and sliding
    entityMoveX(e);
    if (blockedSide(e, game)) {
      e.dir = e.dir === 1 ? 2 : 1;
      e.xSpeed = eb(-e8(e.xSpeed));
    }
    if (!solidBelow(e, game)) entityMoveY(e, E.gravForce, E.gravMax);
    return e.y < 260;
  }
  if (e.state === 3) {                      // knocked over by a shell
    entityMoveX(e);
    entityMoveY(e, E.gravForce, E.gravMax);
    return e.y < 260;
  }
  walkStep(e, game, E);
  if (e.animTimer++ >= 10) { e.animTimer = 0; e.frame ^= 1; }
  return e.y < 260;
}

function stepShell(e, game, E) {
  if (e.state === 1) {                      // still shell
    e.ticks++;
    if (e.ticks >= E.tickFrames) {
      e.ticks = 0; e.revive = (e.revive || 0) + 1;
      if (e.revive >= E.reviveTicks) {
        e.kind = 'koopa'; e.state = 0; e.h = 21; e.y -= 5;
        e.dir = (e.revive & 1) ? 1 : 2;
        e.xSpeed = e.dir === 1 ? E.revived[0] : E.revived[1];
        e.frame = 0;
        return true;
      }
    }
    return true;
  }
  entityMoveX(e);
  if (blockedSide(e, game)) {
    e.dir = e.dir === 1 ? 2 : 1;
    e.xSpeed = eb(-e8(e.xSpeed));
  }
  if (!solidBelow(e, game)) entityMoveY(e, E.gravForce, E.gravMax);
  return e.y < 260;
}

// Goombas and walking koopas: constant speed, fall off ledges, turn at walls.
function walkStep(e, game, E) {
  if (!solidBelow(e, game)) {
    entityMoveY(e, E.gravForce, E.gravMax);
    return;
  }
  if (e.ySpeed !== 0) { e.ySpeed = 0; e.yMF = 0; e.yDummy = 0; }
  entityMoveX(e);
  if (blockedSide(e, game)) {
    e.dir = e.dir === 1 ? 2 : 1;
    e.xSpeed = eb(-e8(e.xSpeed));
    e.x -= e.lastDx;
  }
}

function stepItem(e, game, E) {
  if (e.emerge > 0) { e.y -= 1; e.emerge--; return true; }
  if (e.kind === 'star') {
    entityMoveX(e);
    if (blockedSide(e, game)) { e.xSpeed = eb(-e8(e.xSpeed)); e.dir = e.dir === 1 ? 2 : 1; }
    if (solidBelow(e, game) && e8(e.ySpeed) >= 0) {
      e.y = Math.floor((e.y + e.h) / 16) * 16 - e.h;
      e.ySpeed = E.starBounce; e.yMF = 0; e.yDummy = 0;
    }
    entityMoveY(e, 0x70, 4);
    if (e.animTimer++ >= 6) { e.animTimer = 0; e.frame ^= 1; }
  } else {
    entityMoveX(e);
    if (blockedSide(e, game)) {
      e.xSpeed = eb(-e8(e.xSpeed));
      e.dir = e.dir === 1 ? 2 : 1;
      e.x -= e.lastDx;
    }
    if (!solidBelow(e, game)) entityMoveY(e, E.gravForce, E.gravMax);
  }
  return e.y < 260;
}

function stepCoin(e, game, E) {
  if (--e.timer <= 0) return false;
  if (--e.animTimer <= 0) { e.animTimer = E.coinFrameTicks; e.frame = (e.frame + 1) % 4; }
  return true;
}

function stepDebris(e, game, E) {
  entityMoveX(e);
  entityMoveY(e, 0x70, 4);
  return e.y < 264;
}

function stepFloater(e, game, E) {
  if (--e.timer <= 0) return false;
  e.y -= 1;
  return true;
}

function stepFirework(e, game, E) {
  if (--e.timer <= 0) return false;
  if (--e.animTimer <= 0) { e.animTimer = E.fireworkTicks; e.frame = (e.frame + 1) % 3; }
  return true;
}

function stepFlag(e, game, E) {
  if (e.state) return true;   // frozen at the top of the pole until Mario arrives
  e.y += 1;                   // FlagpoleRoutine: the flag slides down 1 px/frame
  return true;
}

// ---------------------------------------------------------------------------
// Mario touching an enemy.  This mirrors PlayerEnemyCollision (SMBDIS 11293)
// and the two branches it can take.  The important thing to get right is that
// the ROM does NOT use the geometry of the overlap to choose between a stomp
// and an injury - it only looks at Player_Y_Speed:
//
//   ChkForPlayerInjury (dis 11376) - any downward speed at all is a stomp.
//     Rising, or standing (speed 0), falls through to ChkETmrs: a live stomp
//     chain also stomps, the post-injury immunity shrugs the enemy off, and
//     otherwise Mario is hurt - the enemy is turned around first when it was
//     walking away from him (ChkEnemyFaceRight/LInj, dis 11514).
//
//   HandlePECollisions (dis 11328) - reached instead for enemies whose state is
//     $02 or higher, i.e. an already defeated goomba (left alone) or a shell.
//     A shell that is merely stunned ($04) is kicked away whatever Mario was
//     doing; a shell already sliding (state d7 set) takes the injury route, so
//     Mario can stop it by landing on it but is hurt by walking into it.
//
// The other gates PlayerEnemyCollision applies - every other frame, player above
// y $d0, player control routine active, enemy on screen - live in game.js.
// ---------------------------------------------------------------------------
function overlapEnemyPlayer(e, p) {
  var ph = SMB.playerH(p);
  if (e.x + e.w <= p.x || e.x >= p.x + 16) return false;
  if (e.y + e.h <= p.y || e.y >= p.y + ph) return false;
  return true;
}

// The kinds Mario can bounce on.  Every one of these is a normal enemy as far as
// the ROM is concerned: PlayerEnemyCollision (SMBDIS 11293) gates only on
// Enemy_State d5 and the bounding boxes, and ChkForPlayerInjury then looks at
// nothing but Player_Y_Speed.  The Spiny is the exception - EnemyStomped (11439)
// tests it by id before anything else and goes straight to InjurePlayer - so it
// is deliberately absent and is handled by SMB.HURTS in hazardCheck instead.
var STOMPABLE = { goomba: 1, koopa: 1, paratroopa: 1, ptroopaJump: 1,
                  hammerBro: 1, lakitu: 1, ptroopaFly: 1 };
SMB.STOMPABLE = STOMPABLE;

function enemyCollState(e) {
  if (e.kind === 'goomba' || e.kind === 'paratroopa') return e.state === 0 ? 'walk' : 'inert';
  // The green paratroopa jumper, the hammer bro and Lakitu are all stompable in
  // the original; a stomped one is knocked over and falls away (Enemy_State 3).
  if (STOMPABLE[e.kind]) return e.state === 0 ? 'walk' : 'inert';
  if (e.kind !== 'koopa' && e.kind !== 'shell') return 'inert';
  if (e.state === 0) return 'walk';        // $00 walking
  if (e.state === 1) return 'idleShell';   // $04 stunned shell
  if (e.state === 2) return 'slideShell';  // d7 set: shell in motion
  return 'inert';                          // d5 set: knocked over, ignored
}

SMB.enemyTouchesPlayer = function (e, p, game) {
  var cls = enemyCollState(e);
  if (cls === 'inert') { e.collided = 0; return false; }

  if (!overlapEnemyPlayer(e, p)) { e.collided = 0; return false; }
  if (e.collided) return true;      // d0 of Enemy_CollisionBits latches while overlapping
  e.collided = 1;

  // Star Mario kills everything he touches (ShellOrBlockDefeat).
  if (p.starTimer > 0) { game.starKill(e); return true; }

  // Underwater no enemy can be stomped: the ROM's swimming levels give every
  // enemy contact the injury route (there is no fire flower here to do more),
  // so in a water area any enemy touch hurts.
  if (game.area && game.area.kind === 'water') { game.hurtPlayer(); return true; }

  // A stunned shell is kicked regardless of Mario's vertical speed.
  if (cls === 'idleShell') { game.kickShell(e, p); return true; }

  // ChkForPlayerInjury: downward speed, of any amount, is a stomp.
  if (e8(p.ySpeed) > 0) { game.stompEnemy(e, p); return true; }

  // ChkETmrs
  if (game.stompTimer > 0) { game.stompEnemy(e, p); return true; }
  if (p.injuryTimer > 0) return true;      // InjuryTimer: collisions shrugged off

  // Where Mario hit the enemy, plus which way it was facing, decides whether it
  // turns to face him before hurting him.
  var walkingAway = (e.x > p.x) ? (e.dir === 1) : (e.dir === 2);
  if (walkingAway) game.turnEnemy(e);
  game.hurtPlayer();
  return true;
};

// EnemyTurnAround: invert both the speed and the facing of a goomba or koopa.
SMB.turnEnemy = function (e) {
  e.xSpeed = eb(-e8(e.xSpeed));
  e.dir = e.dir === 1 ? 2 : 1;
};

// The fixed-point movement helpers, published for js/entities2.js.
SMB.EMove = {
  x: entityMoveX, y: entityMoveY,
  solidBelow: solidBelow, blockedSide: blockedSide,
  walkStep: walkStep
};

// A moving shell destroys the enemies it runs into.
SMB.shellHitsEnemy = function (shell, e) {
  if (e === shell) return false;
  if (!STOMPABLE[e.kind] && e.kind !== 'shell') return false;
  if (e.state === 3) return false;
  return Math.abs(shell.x - e.x) < 14 && Math.abs(shell.y + e.h - (e.y + e.h)) < 20;
};
