// ---------------------------------------------------------------------------
// The entities World 1-2, 1-3 and 1-4 add: red koopa troopas, red paratroopas,
// moving platforms, fire bars, Bowser's flame, Bowser, the warp-zone trigger and
// the piranha plants that grow out of 1-2's pipes.
//
// js/entities.js steps the kinds it defines and hands anything else to
// SMB.stepExtra; spawning works the same way through SMB.spawnExtra.  Both live
// here, so this file is self-contained: it only borrows the fixed-point movement
// helpers (SMB.EMove, published by js/entities.js) and the tunables in SMB.ESP.
//
// ROM references are SMBDIS line numbers in .smb_research/smb_dis.txt:
//   InitRedKoopa 8177        a green koopa with Enemy_State $01
//   InitRedPTroopa 8214      RedPTroopaOrigXPos / CenterYPos = Y + $30
//   ProcMoveRedPTroopa       sinks 1 px every 8 frames back to its start Y,
//                            then bounces about the central position
//   InitHoriPlatform 8907    XMoveCntr_Platform / MoveWithXMCntrs patrol
//   InitVertPlatform 8914    YPlatformTopYPos / CenterYPos = Y, Y + $40
//   LargeLiftUp/Down 8944    MoveLiftPlatforms: constant vertical speed
//   InitShortFirebar 8378    the fire bar spins about its centre
//   ProcBowserFlame           X_MoveForce $40 ($60 in secondary hard mode)
//   InitBowser 8504           5 hit points, BowserFireBreathTimer $df
//   VerticalPipe 8437         every vertical pipe outside World 1-1 grows a plant
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

(function () {
  var E = SMB.ESP;
  var MV = SMB.EMove;

  function e8(v) { return v > 127 ? v - 256 : v; }
  function eb(v) { return v & 0xFF; }

  // ---------------------------------------------------------------- spawners
  SMB.spawnExtra = function (type, x, y) {
    var e;
    switch (type) {
      case 'koopaRed':
        // InitRedKoopa is InitNormalEnemy plus Enemy_State $01: the same
        // walking koopa in the red palette.
        e = SMB.newEntity('koopa', x, y - 5, 16, 21);
        e.red = true;
        e.xSpeed = E.walk; e.dir = 2;
        return e;

      case 'paratroopaRed':
        e = SMB.newEntity('paratroopa', x, y, 16, 19);
        e.baseY = y;                 // RedPTroopaOrigXPos
        e.centerX = y + 48;          // RedPTroopaCenterYPos ($30 below the start)
        e.xSpeed = E.walk; e.dir = 2;
        e.hopTimer = 0;
        return e;

      case 'platformVert':
        e = SMB.newEntity('platform', x, y, 48, 8);
        e.axis = 'vert';
        e.baseY = y; e.topY = y; e.botY = y + 64;   // Y, Y+$40
        e.vy = 0;
        return e;

      case 'platformSide':
        e = SMB.newEntity('platform', x, y, 48, 8);
        e.axis = 'side';
        e.baseX = x; e.leftX = x; e.rightX = x + 48;
        e.vx = 0; e.dir = 1;
        return e;

      case 'platformUp':
      case 'platformDown':
        // LargeLiftUp / LargeLiftDown: MoveLiftPlatforms adds a constant speed,
        // so a lift crosses the screen once and is gone.
        e = SMB.newEntity('platform', x, y, 48, 8);
        e.axis = (type === 'platformUp') ? 'up' : 'down';
        e.baseY = y;
        e.vy = 0;
        return e;

      case 'firebar':
        e = SMB.newEntity('firebar', x, y, 16, 16);
        e.hubX = x + 8; e.hubY = y + 8;
        e.angle = 0; e.spin = 0;
        e.reach = 26;                // pixels from the hub to the tip
        return e;

      case 'bowserFlame':
        e = SMB.newEntity('flame', x, y, 24, 8);
        e.baseX = x; e.leftX = x - 32; e.rightX = x + 80;
        e.vx = 1; e.dir = 1;
        return e;

      case 'bowser':
        e = SMB.newEntity('bowser', x, y, 31, 31);
        e.baseX = x; e.leftX = x - 48; e.rightX = x + 48;
        e.dir = 2; e.hp = 5;
        e.fireTimer = 0xe0;           // BowserFireBreathTimer
        e.jumpTimer = 0x20;           // BowserFeetCounter
        e.falling = 0;
        return e;

      case 'warpTrigger':
        e = SMB.newEntity('warpTrigger', x, y, 16, 16);
        return e;

      case 'piranha':
        e = SMB.newEntity('plant', x, y, 16, 24);
        e.baseY = y; e.up = 0;
        return e;

      case 'ptroopaJump':
        // GreenParatroopaJump, enemy id $0e.  InitJumpGPTroopa (SMBDIS 8868)
        // gives it a moving direction, the ordinary walk speed and bbox $03, and
        // its movement routine is MoveJumpingEnemy (9371) = MoveJ_EnemyVertically
        // (gravity force $1c, maximum fall speed 3) + MoveEnemyHorizontally.  So
        // it is a *walker with a slower fall than a goomba's $3d*, not a flyer:
        // it patrols the ground and drops down ledges.
        e = SMB.newEntity('ptroopaJump', x, y, 16, 19);
        e.baseY = y;
        e.xSpeed = E.walk; e.dir = 2;
        return e;

      case 'hammerBro':
        // HammerBro, enemy id $05.  InitHammerBro (SMBDIS 8188): no horizontal
        // speed to begin with, an EnemyIntervalTimer of HBroWalkingTimerData
        // ($80 normal / $50 secondary hard) and bbox $0b.  ProcHammerBro (9213)
        // throws a hammer whenever HammerThrowingTimer reaches zero, shimmies a
        // pixel left or right every 64 frames, faces the player and walks left
        // once the interval timer expires.
        e = SMB.newEntity('hammerBro', x, y, 16, 21);
        e.baseY = y;
        e.throwTimer = 0x30;           // HammerThrowTmrData, normal mode
        e.walkTimer = 0x80;             // HBroWalkingTimerData, normal mode
        e.jumpT = -1;
        e.shimmyT = 0;
        return e;

      case 'hammer':
        // SpawnHammerObj (6873) parks a hammer in a Misc object slot and
        // ProcHammerObj (6903) walks it out and up from its thrower: X speed from
        // HammerXSpdData by the thrower's facing, then gravity.
        e = SMB.newEntity('hammer', x, y, 8, 8);
        e.dir = 2;
        e.xSpeed = E.walk;
        e.ySpeed = 0xfb; e.yMF = 0; e.yDummy = 0;
        e.spin = 0;
        return e;

      case 'lakitu':
        // Lakitu, enemy id $11.  InitLakitu (8254) zeroes LakituReappearTimer,
        // sets the horizontal speed to 0 (InitHorizFlySwimEnemy) and uses bbox
        // $03.  MoveLakitu (9968) chases the player horizontally using
        // LakituDiffAdj, and LakituAndSpinyHandler drops a Spiny every $80
        // frames while a Lakitu is on screen.
        e = SMB.newEntity('lakitu', x, y, 16, 24);
        e.baseY = y;
        e.dropTimer = 0x80;
        e.xSpeed = 0;
        return e;

      case 'spinyEgg':
        // CreateSpiny (8310) writes the egg at the Lakitu's own coordinates, 8 px
        // above it, with Enemy_State $05 and an initial vertical speed of $fd;
        // MoveD_EnemyVertically (7599) special-cases state $05 to give the egg a
        // slower fall ($20 rather than the usual $3d).
        e = SMB.newEntity('spiny', x, y, 16, 16);
        e.state = 5;
        e.ySpeed = 0xfd;
        return e;

      case 'spiny':
        e = SMB.newEntity('spiny', x, y, 16, 16);
        e.xSpeed = E.walk; e.dir = 2;
        return e;

      case 'buzzy':
        // Buzzy Beetle, enemy id $02: an ordinary walker in a beetle's shell.
        // As far as the collision code is concerned it is a goomba body -
        // stompable, squashes, dies to a kicked shell - so it reuses that whole
        // path and only the art differs (js/render.js swaps the sprite).
        e = SMB.newEntity('goomba', x, y, 16, 16);
        e.buzzy = true;
        e.xSpeed = E.walk; e.dir = 2;
        return e;

      case 'podoboo':
        // Podoboo, enemy id $0c: the flame that jumps out of the castle lava.
        // It cannot be touched safely (SMB.HURTS) and its jump is a pure
        // vertical arc on a fixed cadence; the phase keeps a row of them from
        // firing in unison.
        e = SMB.newEntity('podoboo', x, y, 16, 16);
        e.baseY = y;
        e.t = (x >> 4) & 0x3f;
        return e;

      case 'bloober':
        // Bloober, enemy id $07: the squid of the water levels.  It swims
        // straight through the terrain towards Mario and hurts on contact.
        e = SMB.newEntity('bloober', x, y, 16, 16);
        e.baseY = y;
        e.dir = 1;
        return e;

      case 'cheep':
        // Cheep-cheep, enemy ids $0a/$0b/$14: the swimming fish.  Constant
        // horizontal speed, bobbing vertical path, passes through terrain.
        e = SMB.newEntity('cheep', x, y, 16, 16);
        e.baseY = y;
        e.vx = -0.75;               // swims left, towards the approaching player
        e.dir = 2;
        e.phase = (x >> 4) & 7;
        return e;

      case 'bulletBill':
        // Bullet Bill, enemy id $08: a fast horizontal missile.  It hurts on
        // contact and cannot be stopped.
        e = SMB.newEntity('bulletBill', x, y, 16, 16);
        e.vx = -2;                  // flies left, towards the player
        e.dir = 2;
        return e;

      case 'firebarLong':
        // The long fire bar of 5-4: the same spinning bar, longer reach.
        e = SMB.newEntity('firebar', x, y, 16, 16);
        e.hubX = x + 8; e.hubY = y + 8;
        e.angle = 0; e.spin = 0;
        e.reach = 40;               // the ordinary bar reaches 26
        return e;

      case 'platformBalance':
        // The balance platforms of 3-3/4-3/6-3.  The ROM's seesaw needs a
        // tilt mechanic the engine does not have, so each one gets its own
        // gentle bob instead: they stay rideable and a row of them ripples.
        e = SMB.newEntity('platform', x, y, 48, 8);
        e.axis = 'balance';
        e.baseY = y;
        e.phase = (x >> 4) & 7;
        return e;

      case 'platformDrop':
        // The dropping platforms of 3-3/6-3/7-4: they fall the moment Mario
        // stands on one (game.js's ridePlatforms sets the flag) and come back
        // a few seconds later so the level can still be finished.
        e = SMB.newEntity('platform', x, y, 48, 8);
        e.axis = 'drop';
        e.baseY = y; e.baseX = x;
        e.phase = (x >> 4) & 7;
        e.vy = 0; e.fell = 0;
        return e;

      case 'ptroopaFly':
        // The flying paratroopa of 7-3: patrols horizontally on a wavy path.
        // Stomping it knocks the shell out of the air, as with any troopa.
        e = SMB.newEntity('ptroopaFly', x, y, 16, 19);
        e.baseY = y;
        e.phase = (x >> 4) & 7;
        e.xSpeed = E.walk; e.dir = 2;
        return e;

      case 'retainer':
        // InitRetainerObj only pins the object at y = $b8; it is decoration
        // (the princess/toad) and this clone has no art for it, so nothing is
        // spawned and the record is simply dropped.
        return null;
    }
    return null;
  };

  // ------------------------------------------------------------------- steps --
  SMB.stepExtra = function (e, game) {
    switch (e.kind) {
      case 'paratroopa': return stepParatroopa(e, game);
      case 'platform':    return stepPlatform(e, game);
      case 'firebar':     return stepFirebar(e, game);
      case 'flame':       return stepFlame(e, game);
      case 'bowser':      return stepBowser(e, game);
      case 'plant':       return stepPlant(e, game);
      case 'warpTrigger': return stepWarpTrigger(e, game);
      case 'ptroopaJump':    return stepParatroopaJump(e, game);
      case 'hammerBro':      return stepHammerBro(e, game);
      case 'hammer':         return stepHammer(e, game);
      case 'lakitu':         return stepLakitu(e, game);
      case 'spiny':          return stepSpiny(e, game);
      case 'podoboo':        return stepPodoboo(e, game);
      case 'bloober':        return stepBloober(e, game);
      case 'cheep':          return stepCheep(e, game);
      case 'bulletBill':     return stepBulletBill(e, game);
      case 'ptroopaFly':     return stepPtroopaFly(e, game);
    }
    return true;
  };

  // ----------------------------------------------------------- red paratroopa --
  // ProcMoveRedPTroopa: with no vertical speed the koopa sinks one pixel every
  // eighth frame back towards the Y it started at; once it is level with that Y
  // (or anything gives it vertical speed) it bounces about the central position
  // $30 below its start.  Horizontally it is an ordinary walking enemy.
  function stepParatroopa(e, game) {
    if (e.state === 3) {                       // knocked over by a shell/star
      MV.x(e);
      MV.y(e, 0x70, 4);
      return e.y < 260;
    }
    if (e.state === 1) {                        // stomped: it becomes a shell
      // js/entities.js steps the 'koopa' kind, so hand the body over to it: from
      // the next frame on this entity is an ordinary shelled koopa troopa.
      e.kind = 'koopa';
      e.h = 16; e.y += 5;
      e.state = 1; e.ticks = 0; e.revive = 0;
      e.xSpeed = 0; e.xMF = 0; e.ySpeed = 0; e.yMF = 0; e.yDummy = 0;
      return true;
    }

    // Horizontal: walk, turn at walls, and fall if it walks off a ledge.
    if (e.xSpeed === 0) e.xSpeed = E.walk;
    MV.x(e);
    if (MV.blockedSide(e, game)) {
      e.dir = e.dir === 1 ? 2 : 1;
      e.xSpeed = eb(-e8(e.xSpeed));
      e.x -= e.lastDx;
    }
    if (e.ySpeed !== 0 || e.yMF !== 0) {
      MV.y(e, 0x3d, 3);                          // gravity while airborne
    } else if (e.y < e.baseY) {
      // Sinking back down to the start Y, one pixel every eighth frame.
      if ((game.frame & 7) === 0) e.y++;
    } else if (e.y >= e.centerX) {
      e.y = e.centerX;
      e.ySpeed = -5; e.yMF = 0; e.yDummy = 0;     // hop
    }
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.y < 260;
  }

  // --------------------------------------------------------------- platform ---
  // Four kinds, one body: 48x8 bar that Mario can stand on and be carried by.
  function stepPlatform(e, game) {
    if (e.axis === 'up' || e.axis === 'down') {
      // MoveLiftPlatforms: a constant speed, no bounce - the lift crosses the
      // screen once and is gone for good.
      e.y += (e.axis === 'up') ? -1 : 1;
      e.lastDy = (e.axis === 'up') ? -1 : 1;
      e.lastDx = 0;
      return e.y > -32 && e.y < 272;
    }

    if (e.axis === 'balance') {
      // An independent bob, phase-shifted per platform so a row ripples.
      e.y = e.baseY + Math.round(8 * Math.sin(game.frame / 24 + e.phase));
      e.lastDy = 0; e.lastDx = 0;
      return e.y > -32 && e.y < 272;
    }

    if (e.axis === 'drop') {
      // Waits with a gentle bob until Mario lands on it (ridePlatforms sets
      // e.fell), then accelerates away and comes back a few seconds later.
      if (e.fell) {
        if (e.y < 280) {
          e.vy += 0.5;
          e.y += e.vy;
        } else {
          e.respawnT = (e.respawnT || 0) + 1;
          if (e.respawnT >= 180) {
            e.y = e.baseY; e.fell = 0; e.vy = 0; e.respawnT = 0;
          }
        }
      } else {
        e.y = e.baseY + Math.round(3 * Math.sin(game.frame / 24 + e.phase));
      }
      e.lastDy = 0; e.lastDx = 0;
      return e.x + e.w > game.camX - 32;
    }

    if (e.axis === 'vert') {
      // YMovingPlatform: drifts between the Y it was recorded at and $40 below
      // it, slowing as it goes (ImposeGravity with a maximum speed of 3).
      var target = (e.y <= e.baseY + 32) ? e.botY : e.topY;
      e.vy += (target > e.y) ? 0.25 : -0.25;
      if (e.vy > 1) e.vy = 1;
      if (e.vy < -1) e.vy = -1;
      e.y += e.vy;
      e.lastDy = e.vy; e.lastDx = 0;
      if (e.y <= e.topY) { e.y = e.topY; e.vy = 0; }
      if (e.y >= e.botY) { e.y = e.botY; e.vy = 0; }
      return e.y < 272;
    }

    // XMovingPlatform: XMoveCntr_Platform counts a secondary counter up to $0e
    // every fourth frame and then flips the direction, so a platform patrols.
    e.spin = (e.spin || 0) + 1;
    if (e.spin >= 4) {
      e.spin = 0;
      e.patrol = (e.patrol || 0) + 1;
      if (e.patrol >= 30) { e.patrol = 0; e.dir = -e.dir; }
    }
    e.vx = e.dir * 0.5;
    e.x += e.vx;
    e.lastDx = e.vx; e.lastDy = 0;
    if (e.x <= e.leftX) { e.x = e.leftX; e.dir = 1; }
    if (e.x >= e.rightX) { e.x = e.rightX; e.dir = -1; }
    return e.x + e.w > game.camX - 32;
  }

  // ---------------------------------------------------------------- fire bar --
  // ProcFirebar spins the bar about its centre; the ROM advances one step of the
  // rotation for every few frames.  Contact hurts Mario (ChkForPlayerInjury only
  // looks at his vertical speed, and a fire bar is not stompable).
  function stepFirebar(e, game) {
    if (++e.spin >= 4) { e.spin = 0; e.angle = (e.angle + 1) & 15; }
    return e.x + 32 > game.camX && e.x - 32 < game.camX + 256;
  }

  // ------------------------------------------------------------------ podoboo --
  // The lava flame jumps on a fixed cadence: a half-sine arc up and back over
  // 48 frames, then a pause, and so on.  The spawn column phases them.
  function stepPodoboo(e, game) {
    e.t = (e.t + 1) & 0xff;
    var T = e.t % 96;
    if (T < 48) {
      e.y = e.baseY - Math.round(56 * Math.sin(Math.PI * T / 48));
    } else {
      e.y = e.baseY;
    }
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.y < 272;
  }

  // ------------------------------------------------------------------ bloober --
  // The water-level squid swims straight through the terrain towards Mario at a
  // slow, constant speed, bobbing as it goes.  It is a hazard (SMB.HURTS), not
  // a stompable body.
  function stepBloober(e, game) {
    var p = game.player;
    if (p) e.dir = (p.x + 8 < e.x + 8) ? 1 : 2;
    e.x += e.dir === 1 ? 0.5 : -0.5;
    e.lastDx = e.dir === 1 ? 1 : -1;
    e.y = e.baseY + Math.round(4 * Math.sin((game.frame + e.x) / 16));
    if (e.animTimer++ >= 10) { e.animTimer = 0; e.frame ^= 1; }
    return e.x + e.w > game.camX - 32;
  }

  // -------------------------------------------------------------------- cheep --
  // The swimming fish: constant horizontal speed, a gentle vertical bob, and it
  // passes through the terrain like everything else that swims.
  function stepCheep(e, game) {
    e.x += e.vx;
    e.lastDx = e.vx;
    e.y = e.baseY + Math.round(6 * Math.sin((game.frame >> 3) + e.phase));
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.x + e.w > game.camX - 32;
  }

  // -------------------------------------------------------------- bullet bill --
  // A fast horizontal missile; nothing stops it and touching it hurts.
  function stepBulletBill(e, game) {
    e.x += e.vx;
    e.lastDx = e.vx;
    return e.x + e.w > game.camX - 32;
  }

  // ------------------------------------------------------------- ptroopa fly --
  // The flying paratroopa patrols horizontally at the ordinary walk speed, turns
  // at walls and rides a wavy path about the Y it was recorded at.  Stomping it
  // knocks the shell out of the air exactly like the walking troopas.
  function stepPtroopaFly(e, game) {
    if (e.state === 3) {                        // knocked over by a shell/star
      MV.x(e);
      MV.y(e, 0x70, 4);
      return e.y < 260;
    }
    if (e.state === 1) {                          // stomped: it becomes a shell
      e.kind = 'koopa';
      e.h = 16; e.y += 5;
      e.state = 1; e.ticks = 0; e.revive = 0;
      e.xSpeed = 0; e.xMF = 0; e.ySpeed = 0; e.yMF = 0; e.yDummy = 0;
      return true;
    }
    if (e.xSpeed === 0) e.xSpeed = E.walk;
    MV.x(e);
    if (MV.blockedSide(e, game)) {
      e.dir = e.dir === 1 ? 2 : 1;
      e.xSpeed = eb(-e8(e.xSpeed));
      e.x -= e.lastDx;
    }
    e.y = e.baseY + Math.round(6 * Math.sin(game.frame / 12 + e.phase));
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.y < 260;
  }

  // ----------------------------------------------------------- Bowser's flame --
  function stepFlame(e, game) {
    e.x += e.vx;
    e.lastDx = e.vx; e.lastDy = 0;
    if (e.x <= e.leftX) { e.x = e.leftX; e.vx = -e.vx; e.dir = 1; }
    if (e.x >= e.rightX) { e.x = e.rightX; e.vx = -e.vx; e.dir = 2; }
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.x + e.w > game.camX - 16 && e.x < game.camX + 272;
  }

  // ------------------------------------------------------------------ Bowser --
  // InitBowser: five hit points, walks left and right over the bridge, jumps
  // now and then and breathes fire.  He is not stompable - the only ways past
  // him in World 1-4 are fire power (not part of this clone) and the axe.
  function stepBowser(e, game) {
    if (e.falling) {                       // the bridge went: he drops out
      MV.y(e, 0x70, 4);
      return e.y < 300;
    }
    if (e.state === 3) { e.falling = 1; return e.y < 300; }

    // Walk towards the player's side of the bridge, turning at the ends.
    if (e.xSpeed === 0) e.xSpeed = 0;
    e.x += e.dir === 1 ? 0.5 : -0.5;
    e.lastDx = e.dir === 1 ? 1 : -1;
    if (e.x <= e.leftX) { e.x = e.leftX; e.dir = 1; }
    if (e.x >= e.rightX) { e.x = e.rightX; e.dir = 2; }
    e.dir = (game.player && game.player.x > e.x + 16) ? 1 : 2;

    // Fire breath.
    if (--e.fireTimer <= 0) {
      e.fireTimer = 0xe0;
      var f = SMB.spawnExtra('bowserFlame', e.x + (e.dir === 1 ? 24 : -24), e.y + 8);
      if (f) { f.vx = e.dir === 1 ? 1.5 : -1.5; f.leftX = e.x - 96; f.rightX = e.x + 96; game.entities.push(f); }
      game.snd('bowserFire');
    }

    // Hop now and then (BowserFeetCounter).
    if (--e.jumpTimer <= 0) {
      e.jumpTimer = 0x40;
      e.hopY = e.y;
      e.hopT = 0;
    }
    if (e.hopT !== undefined) {
      e.hopT++;
      var t = e.hopT;
      e.y = e.hopY - Math.round(16 * Math.sin(Math.PI * t / 24));
      if (t >= 24) { e.y = e.hopY; e.hopT = undefined; }
    }
    if (e.animTimer++ >= 12) { e.animTimer = 0; e.frame ^= 1; }
    return e.y < 300;
  }

  // ------------------------------------------------- green paratroopa jumper --
  // GreenParatroopaJump, enemy id $0e, is the paratroopa that hops rather than
  // flies.  Its movement routine is MoveJumpingEnemy (SMBDIS 9371), which is
  // nothing but MoveJ_EnemyVertically (7642) followed by MoveEnemyHorizontally:
  // the same ImposeGravity accumulator every falling enemy uses, but with a
  // movement amount of $1c instead of the $3d a goomba falls with, and the same
  // maximum speed of 3.  So it is a walker with a slow, floaty fall - it drops
  // off ledges gently and never gains speed.  InitJumpGPTroopa (8868) gives it
  // the ordinary $f8 walk speed and bbox $03, and EnemyToBGCollisionDet (12401)
  // routes it to EnemyJump (12661), which is what makes it hop when it lands.
  function stepParatroopaJump(e, game) {
    if (e.state === 3) {                        // knocked over by a shell/star
      MV.x(e);
      MV.y(e, 0x70, 4);
      return e.y < 260;
    }
    if (e.state === 1) {                          // stomped: it becomes a shell
      e.kind = 'koopa';
      e.h = 16; e.y += 5;
      e.state = 1; e.ticks = 0; e.revive = 0;
      e.xSpeed = 0; e.xMF = 0; e.ySpeed = 0; e.yMF = 0; e.yDummy = 0;
      return true;
    }

    // MoveEnemyHorizontally: constant speed, and it turns at a wall.
    if (e.xSpeed === 0) e.xSpeed = E.walk;
    MV.x(e);
    if (MV.blockedSide(e, game)) {
      e.dir = e.dir === 1 ? 2 : 1;
      e.xSpeed = eb(-e8(e.xSpeed));
      e.x -= e.lastDx;
    }

    // MoveJ_EnemyVertically: force $1c, maximum fall speed 3.  EnemyJump (12661)
    // then bounces it back up whenever it touches down on something solid, so the
    // hop is what keeps it moving rather than a timer.
    if (MV.solidBelow(e, game)) {
      if (e8(e.ySpeed) >= 0) {
        e.y = Math.floor((e.y + e.h - SMB.TILE_Y0) / 16) * 16 + SMB.TILE_Y0 - e.h;
        e.ySpeed = 0xfd; e.yMF = 0; e.yDummy = 0;   // Enemy_Y_Speed $fd = hop
      }
      e.ySpeed = 0; e.yMF = 0; e.yDummy = 0;
    } else {
      MV.y(e, 0x1c, 3);
    }
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.y < 260;
  }

  // --------------------------------------------------------------- hammer bro --
  // ProcHammerBro (SMBDIS 9213).  Four separate clocks drive it:
  //
  //   HammerThrowingTimer  HammerThrowTmrData is $30 normal / $1c secondary
  //                        hard; when it reaches zero the bro throws a hammer
  //                        and the timer is reloaded.
  //   HammerBroJumpTimer    HammerBroJumpCode (9241) sets Enemy_Y_Speed to $fa
  //                        or $fd and a frame timer from HammerBroJumpLData
  //                        ($20 / $37), so the hop length varies at random.
  //   EnemyIntervalTimer    HBroWalkingTimerData is $80 normal / $50 hard; once
  //                        it expires MoveHammerBroXDir sets the X speed to
  //                        $f8 and the bro walks left towards the player.
  //   FrameCounter bit 6    MoveHammerBroXDir shimmies the sprite: it holds an
  //                        X speed of $fc (left) or $04 (right) for 64 frames
  //                        at a time, which is the little side-to-side shuffle.
  //
  // It faces the player throughout, via PlayerEnemyDiff (12635), which is just
  // Enemy_X_Position - Player_X_Position.
  function stepHammerBro(e, game) {
    if (e.state === 3) {                        // knocked over by a shell/star
      MV.x(e);
      MV.y(e, 0x70, 4);
      return e.y < 260;
    }
    var p = game.player;

    // Throw a hammer when HammerThrowingTimer expires.
    if (--e.throwTimer <= 0) {
      e.throwTimer = e.throwTmr || 0x30;          // HammerThrowTmrData
      var h = SMB.spawnExtra('hammer', e.x + (e.dir === 1 ? 2 : -2), e.y - 10);
      if (h) {
        h.dir = e.dir;
        h.xSpeed = e.dir === 1 ? 0x10 : 0xf0;      // HammerXSpdData: $10, $f0
        h.thrower = e;
        game.entities.push(h);
      }
      e.snd && game.snd('powerup');
    }

    // The shuffle: 64 frames of drift one way, then 64 the other.  This is the
    // FrameCounter & %01000000 test in MoveHammerBroXDir.
    var shim = (game.frame & 0x40) ? -0.25 : 0.25;

    // Once EnemyIntervalTimer expires the bro commits to walking towards Mario.
    if (--e.walkTimer <= 0) {
      e.walkTimer = e.walkTmr || 0x80;             // HBroWalkingTimerData
      e.walkFor = 48;                               // frames of walking left
    }
    if (e.walkFor > 0) { e.walkFor--; shim = -0.5; }

    // Face the player (PlayerEnemyDiff), and hop now and then.
    if (p) e.dir = (p.x + 8 < e.x + 8) ? 1 : 2;

    e.x += shim;
    e.lastDx = shim;

    if (e.jumpT >= 0) {
      e.jumpT++;
      var t = e.jumpT, span = e.jumpSpan || 0x20;
      e.y = e.baseY - Math.round(20 * Math.sin(Math.PI * t / span));
      if (t >= span) { e.y = e.baseY; e.jumpT = -1; }
    } else if ((game.frame & 0x7f) === 0 && MV.solidBelow(e, game)) {
      e.jumpT = 0;
      e.baseY = e.y;
      e.jumpSpan = 0x20 + ((game.frame >> 3) & 0x17);   // HammerBroJumpLData
    }

    // Never let one wander off the ground it was placed on.
    if (!MV.solidBelow(e, game) && e.jumpT < 0) e.y = e.baseY;
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.y < 260;
  }

  // ------------------------------------------------------------------- hammer --
  // ProcHammerObj (SMBDIS 6903).  In the ROM a hammer is not an enemy at all: it
  // lives in one of the Misc object slots $2a-$32 and is pinned to its thrower
  // until the thrower's state changes, after which it is given a horizontal speed
  // from HammerXSpdData ($10 facing right, $f0 facing left) and falls under
  // gravity.  This clone has no Misc-object system, so a hammer is an ordinary
  // entity that hurts Mario on contact (SMB.HURTS) and is gone once it has fallen
  // off the bottom of the screen.
  function stepHammer(e, game) {
    var src = e.thrower;
    if (src && src.alive !== false && game.entities.indexOf(src) >= 0) {
      // Held alongside its thrower for the first few frames, exactly like the ROM
      // pins the Misc object to the enemy that spawned it.
      if (e.hold === undefined) e.hold = 6;
      if (e.hold-- > 0) {
        e.x = src.x + (src.dir === 1 ? 2 : -2);
        e.y = src.y - 10;
        return true;
      }
    }
    e.thrower = null;
    MV.x(e);
    MV.y(e, 0x10, 4);                               // force $10, max 4
    e.spin = (e.spin + 1) & 3;
    return e.y < 272;
  }

  // ------------------------------------------------------------------- lakitu --
  // MoveLakitu (SMBDIS 9968).  Lakitu flies: InitLakitu (8254) gives it an
  // horizontal speed of 0 and bbox $03, and it has no gravity at all - it stays
  // wherever it is put and only ever moves sideways.  PlayerLakituDiff (10002)
  // turns the horizontal distance to the player into a speed: LakituDiffAdj is
  // $15, $30, $40, and the routine counts one down per pixel of separation, so
  // the closer the player is the slower the Lakitu drifts, and it reverses when
  // it crosses over him.
  //
  // LakituAndSpinyHandler (8275) drops a Spiny on a $80-frame cadence while a
  // Lakitu is on screen; CreateSpiny (8310) places it at the Lakitu's own X,
  // 8 px above, and only while Player_Y_Position >= $2c.
  function stepLakitu(e, game) {
    var p = game.player;
    if (e.state === 3) {                        // shot out of the sky
      MV.y(e, E.gravForce, E.gravMax);
      return e.y < 272;
    }

    // Drift towards the player, easing off as it closes on him.
    if (p) {
      var dx = (p.x + 8) - (e.x + 8);
      var adx = Math.abs(dx);
      if (adx > 0x3c) adx = 0x3c;                     // PlayerLakituDiff clamps
      var spd = 0x40 - adx;                              // LakituDiffAdj
      if (spd < 0) spd = 0;
      e.x += (dx > 0 ? 1 : -1) * (spd / 64);
      e.lastDx = (dx > 0 ? 1 : -1) * (spd / 64);
      e.dir = dx > 0 ? 2 : 1;
    }

    // LakituAndSpinyHandler: one Spiny every $80 frames.
    if (--e.dropTimer <= 0) {
      e.dropTimer = 0x80;
      if (p && p.y >= 0x2c) {
        var s = SMB.spawnExtra('spinyEgg', e.x, e.y - 8);
        if (s) game.entities.push(s);
      }
    }

    // Lakitu hovers, so give it a gentle bob rather than a fall.
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.x + e.w > game.camX - 32;
  }

  // -------------------------------------------------------------------- spiny --
  // The Spiny (enemy id $12) is the one enemy in the game Mario cannot stomp:
  // EnemyStomped (SMBDIS 11439) tests Enemy_ID against Spiny first and branches
  // straight to InjurePlayer, before any of the points bookkeeping.  It is
  // therefore registered in SMB.HURTS rather than in the stompable set, and
  // game.js routes it to hazardCheck instead of enemyTouchesPlayer.
  //
  // Movement is the ordinary walker: MoveNormalEnemy gives it the $f8 walk speed
  // and it turns at walls.  Its egg state ($05) is what MakeSpinyEgg uses -
  // MoveD_EnemyVertically (7599) special-cases that state to fall with a force
  // of $20 rather than the usual $3d, so an egg drifts down slowly and then
  // becomes a walker once it lands.
  function stepSpiny(e, game) {
    if (e.state === 5) {                        // still the falling egg
      MV.y(e, 0x20, 3);
      if (MV.solidBelow(e, game) && e8(e.ySpeed) >= 0) {
        e.y = Math.floor((e.y + e.h - SMB.TILE_Y0) / 16) * 16 + SMB.TILE_Y0 - e.h;
        e.state = 0;
        e.ySpeed = 0; e.yMF = 0; e.yDummy = 0;
        e.xSpeed = E.walk; e.dir = 2;
      }
      return e.y < 272;
    }
    if (e.state === 3) {                        // knocked over by a shell/star
      MV.x(e);
      MV.y(e, 0x70, 4);
      return e.y < 272;
    }
    if (e.xSpeed === 0) e.xSpeed = E.walk;
    MV.x(e);
    if (MV.blockedSide(e, game)) {
      e.dir = e.dir === 1 ? 2 : 1;
      e.xSpeed = eb(-e8(e.xSpeed));
      e.x -= e.lastDx;
    }
    if (!MV.solidBelow(e, game)) MV.y(e, E.gravForce, E.gravMax);
    else { e.ySpeed = 0; e.yMF = 0; e.yDummy = 0; }
    if (e.animTimer++ >= 8) { e.animTimer = 0; e.frame ^= 1; }
    return e.y < 272;
  }

  // ---------------------------------------------------------- piranha plant --
  // VerticalPipe (SMBDIS 8437) grows a plant out of every vertical pipe that is
  // not in World 1-1: it rises out of the pipe, waits, and sinks back down.
  function stepPlant(e, game) {
    var p = game.player;
    if (p && p.x + 16 > e.x - 24 && p.x < e.x + 40) {
      // Mario is close: the plant hides while he stands on the pipe.
      e.up = Math.max(0, e.up - 1);
    } else if (e.up < 24) {
      e.up++;
    }
    e.y = e.baseY - e.up;
    return true;
  }

  // --------------------------------------------------------- warp zone trigger --
  // WarpZoneObject (SMBDIS 6476): while the screen is locked it clears the lock,
  // sets WarpZoneControl and erases itself, which is what lets the three numbered
  // pipes at the end of 1-2 choose a destination world.
  function stepWarpTrigger(e, game) {
    if (game.scrollLock) {
      game.scrollLock = 0;
      game.warpZoneControl = 1;
      return false;
    }
    return true;
  }

  // ------------------------------------------------------- Mario vs. entities --
  // The kinds above that hurt on contact, and the ones Mario can stand on.
  //
  // The Spiny is the one enemy in the game Mario cannot stomp: EnemyStomped
  // (SMBDIS 11439) tests Enemy_ID against Spiny first and goes straight to
  // InjurePlayer, so it is registered as a hazard rather than as a stompable
  // body.  js/game.js checks this table in hazardCheck, and its enemy-collision
  // gate deliberately leaves 'spiny' and 'hammer' out so they reach it.
  SMB.HURTS = { firebar: 1, flame: 1, bowser: 1, plant: 1, spiny: 1, hammer: 1,
                podoboo: 1, bloober: 1, cheep: 1, bulletBill: 1 };
  SMB.CARRIES = { platform: 1 };
})();