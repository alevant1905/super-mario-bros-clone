// ---------------------------------------------------------------------------
// Mario's movement, reproduced from the SMBDIS horizontal/vertical physics.
//
// The NES stores positions in whole pixels and speeds in fixed point:
//   horizontal speed  - one byte, 4.4 format: high nybble = pixels per frame,
//                       low nybble = sixteenths of a pixel ($28 = 2.5 px/frame,
//                       $d8 = -2.5 px/frame);  Player_X_MoveForce accumulates
//                       the sub-pixel part in 1/256 px.
//   vertical speed    - one signed byte in whole pixels per frame, with the
//                       sub-pixel part in Y_MoveForce/YMF_Dummy (1/256 px).
// Everything below does the same byte arithmetic, so jump arcs, top speeds,
// acceleration and skidding match the original frame for frame.
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

function s8(v) { return v > 127 ? v - 256 : v; }   // byte -> signed
function b8(v) { return v & 0xFF; }                // -> byte

SMB.PHYS = {
  // MaxLeftXSpdData / MaxRightXSpdData, indexed by movement class
  maxLeft:  [0xd8, 0xe8, 0xf0],
  maxRight: [0x28, 0x18, 0x10, 0x0c],
  // FrictionData: acceleration while pressing a direction, and the deceleration
  // when nothing is pressed (1/256 px per frame per frame).  Doubled when
  // facing against the direction of travel, which is the skid.
  friction: [0x00e4, 0x0098, 0x00d0],
  // JumpMForceData / FallMForceData / PlayerYSpdData / InitMForceData, indexed
  // by the walking/running speed band (<$09, <$10, <$19, <$1c, >=$1c)
  jumpForce:  [0x20, 0x20, 0x1e, 0x28, 0x28],
  fallForce:  [0x70, 0x70, 0x60, 0x90, 0x90],
  jumpSpeed:  [0xfc, 0xfc, 0xfc, 0xfb, 0xfb],
  initYMF:    [0x00, 0x00, 0x00, 0x00, 0x00],
  animTimer:  [2, 4, 7],           // PlayerAnimTmrData, by speed band
  animSlow:   0x0e,                // animation speed thresholds
  animFast:   0x1c,
  skidSpeed:  0x09,                // below this, a skid just stops Mario
  runSpeedFlag: 0x1c,              // RunningSpeed set at or above this speed
  runThreshold: 0x21,              // "fast" friction class threshold
  airThreshold: 0x19,              // airborne movement class threshold
  maxDown: 4,                      // terminal falling speed, px/frame
  runTimer: 0x0a,                  // frames of "running" kept after B is let go
  sideTimer: 0x08,                 // side-collision timer (blocks screen scroll)
  jumpTimer: 0x20,                 // JumpSwimTimer
  diffToHaltJump: 0x01,            // DiffToHaltJump (the ROM always sets $01)
  injuryTimer: 8 * 21,             // InjuryTimer is an interval timer (8 x 21)
  climbSpeed: 0x01                 // unused here (no vines in 1-1)
};

// ---------------------------------------------------------------------------
// A player is created small; PlayerSize follows the ROM: 0 = big, 1 = small.
// ---------------------------------------------------------------------------
SMB.makePlayer = function () {
  return {
    x: 0, y: 0,
    xSpeed: 0, xMF: 0, xAbs: 0,
    maxLeft: 0xd8, maxRight: 0x28, fric: 0x00e4,
    ySpeed: 0, yMF: 0, yDummy: 0, vForce: 0x70, vForceDown: 0x70,
    state: 0,              // 0 on ground, 1 jumping, 2 falling
    facing: 1,             // 1 right, 2 left
    movingDir: 1,
    size: 1,               // 0 big, 1 small (as in the ROM)
    crouch: 0,
    animTimerSet: 7, animTimer: 7, walkFrame: 0,
    runningTimer: 0, runningSpeed: 0,
    jumpTimer: 0, jumpIdx: 0, jumpOrigin: 0,
    sideTimer: 0, injuryTimer: 0, starTimer: 0,
    changeSize: 0, animCtrl: 0,          // PlayerChangeSizeFlag / PlayerAnimCtrl
    inCastle: 0,               // Player_SprAttrib d5: drawn behind the castle
    prevA: false, collisionBits: 0xff,
    lastDx: 0, lastDy: 0, grounded: true
  };
};

SMB.playerH = function (p) {
  return p.size === 1 ? 16 : (p.crouch ? 16 : 32);
};

// JumpMForceData index from the current walking/running speed.
function jumpBand(v) {
  var y = 0;
  if (v >= 0x09) y++;
  if (v >= 0x10) y++;
  if (v >= 0x19) y++;
  if (v >= 0x1c) y++;
  return y;
}

// ---------------------------------------------------------------------------
// Horizontal physics: X_Physics + GetPlayerAnimSpeed + ImposeFriction +
// MovePlayerHorizontally.  Returns the number of pixels Mario moved.
// ---------------------------------------------------------------------------
function playerXPhysics(p, inp) {
  var buttons = (inp.right ? 1 : 0) | (inp.left ? 2 : 0);
  var y = 0, f = 0;

  if (p.state === 0) {
    if (buttons !== p.movingDir) { y = 1; f = 1; }
    else if (inp.b) { p.runningTimer = SMB.PHYS.runTimer; y = 0; f = 0; }
    else if (p.runningTimer !== 0) { y = 0; f = 0; }
    else {
      y = 1; f = 1;
      if (p.runningSpeed !== 0) f = 2;
      else if (p.xAbs >= 0x21) f = 2;
    }
  } else {
    if (p.xAbs >= SMB.PHYS.airThreshold) { y = 0; f = 0; }
    else { y = 1; f = 1; if (p.runningSpeed !== 0) f = 2; }
  }

  p.maxLeft = SMB.PHYS.maxLeft[y];
  p.maxRight = SMB.PHYS.maxRight[y];
  p.fric = SMB.PHYS.friction[f];
  // Facing direction against moving direction doubles the friction (a skid).
  if (p.facing !== p.movingDir) p.fric <<= 1;
  return buttons;
}

function playerAnimSpeed(p, inp) {
  var buttons = (inp.right ? 1 : 0) | (inp.left ? 2 : 0);
  var y = 2;
  if (p.xAbs >= SMB.PHYS.animFast) y = 0;
  else if (p.xAbs >= SMB.PHYS.animSlow) y = 1;

  if (buttons !== 0) {
    if (buttons === p.movingDir) {
      p.runningSpeed = (y === 0) ? p.xAbs : 0;
    } else if (p.xAbs < SMB.PHYS.skidSpeed) {
      // Too slow to skid: face the way you are going and stop dead.
      p.movingDir = p.facing;
      p.xSpeed = 0; p.xMF = 0; p.xAbs = 0;
      p.runningSpeed = 0;
    } else {
      p.runningSpeed = p.xAbs;
    }
  } else if (y === 0) {
    p.runningSpeed = p.xAbs;
  }
  p.animTimerSet = SMB.PHYS.animTimer[y];
}

// ImposeFriction: FrictionData applied to the sub-pixel accumulator.
function imposeFriction(p, buttons) {
  if (buttons === 0 || p.collisionBits === 0) {
    if (s8(p.xSpeed) === 0) { p.xAbs = 0; return; }
    if (s8(p.xSpeed) > 0) frictionSub(p); else frictionAdd(p);
    return;
  }
  if (buttons & 1) frictionAdd(p);      // right pressed
  else frictionSub(p);                  // left pressed
}

function frictionAdd(p) {
  var s = p.xMF + (p.fric & 0xff);
  p.xMF = s & 0xff;
  p.xSpeed = b8(p.xSpeed + (p.fric >> 8) + (s >> 8));
  if (s8(p.xSpeed) >= s8(p.maxRight)) p.xSpeed = p.maxRight;
  var v = s8(p.xSpeed);
  p.xAbs = v < 0 ? b8(-v) : p.xSpeed;
  if (v > 0) p.movingDir = 1; else if (v < 0) p.movingDir = 2;
}

function frictionSub(p) {
  var s = p.xMF - (p.fric & 0xff);
  p.xMF = s & 0xff;
  var borrow = s < 0 ? 1 : 0;
  p.xSpeed = b8(p.xSpeed - (p.fric >> 8) - borrow);
  if (s8(p.xSpeed) <= s8(p.maxLeft)) p.xSpeed = p.maxLeft;
  var v = s8(p.xSpeed);
  p.xAbs = v < 0 ? b8(-v) : p.xSpeed;
  if (v > 0) p.movingDir = 1; else if (v < 0) p.movingDir = 2;
}

// MovePlayerHorizontally: decode the 4.4 byte and add it to the position.
function moveHorizontally(p) {
  var frac = (p.xSpeed & 0x0f) << 4;
  var hi = (p.xSpeed >> 4) & 0x0f;
  var add = hi >= 8 ? b8(0xf0 | hi) : hi;
  var s = p.xMF + frac;
  p.xMF = s & 0xff;
  var d = s8(add) + (s >> 8);
  p.x += d;
  p.lastDx = d;
  return d;
}

// ImposeGravity as used for the player ($00 = downward force, $02 = 4).
function moveVertically(p) {
  var s = p.yDummy + p.yMF;
  p.yDummy = s & 0xff;
  var d = s8(p.ySpeed) + (s >> 8);
  p.y += d;
  p.lastDy = d;

  var s2 = p.yMF + p.vForce;
  p.yMF = s2 & 0xff;
  p.ySpeed = b8(p.ySpeed + (s2 >> 8));
  if (s8(p.ySpeed) >= SMB.PHYS.maxDown && p.yMF >= 0x80) {
    p.ySpeed = SMB.PHYS.maxDown;
    p.yMF = 0;
  }
}

// InitJS (dis 6081) with SwimmingFlag set: one swim stroke.  The ROM indexes
// the force tables at 5 (JumpMForceData $0d, FallMForceData $0a,
// InitMForceData $80, PlayerYSpdData $fe = -2 px/frame), queues Sfx_EnemyStomp
// on square 1 and zeroes the vertical speed if Mario is at the top of the
// screen, so he can never swim above the water surface.
function swimStroke(p, game) {
  p.jumpTimer = SMB.PHYS.jumpTimer;
  p.yDummy = 0;
  p.yMF = 0x80;
  p.jumpOrigin = p.y;
  p.vForce = 0x0d;
  p.vForceDown = 0x0a;
  p.ySpeed = 0xfe;                 // -2 px/frame, the stroke's kick
  p.state = 1;
  p.grounded = false;
  if (game) game.snd('stomp');      // Sfx_EnemyStomp, as the ROM does
  if (p.y < 0x14) p.ySpeed = 0;
}

function startJump(p) {
  p.jumpTimer = SMB.PHYS.jumpTimer;
  p.yDummy = 0;
  p.yMF = 0;
  p.jumpOrigin = p.y;
  p.jumpIdx = jumpBand(p.xAbs);
  p.vForce = SMB.PHYS.jumpForce[p.jumpIdx];
  p.vForceDown = SMB.PHYS.fallForce[p.jumpIdx];
  p.ySpeed = SMB.PHYS.jumpSpeed[p.jumpIdx];
  p.yMF = SMB.PHYS.initYMF[p.jumpIdx];
  p.state = 1;
  p.grounded = false;
}

// ---------------------------------------------------------------------------
// One frame of player movement.  game provides tile queries and events.
// ---------------------------------------------------------------------------
SMB.playerStep = function (p, inp, game) {
  var P = SMB.PHYS;

  // Timers only tick when the game's master timer control (TimerControl) has
  // run out - while a task such as growing or the injury blink is holding it,
  // every frame and interval timer in the game is stopped.
  var frozen = game && game.taskTimer > 0;

  if (!frozen) {
    if (p.runningTimer > 0) p.runningTimer--;
    if (p.jumpTimer > 0) p.jumpTimer--;      // JumpSwimTimer (Timers table)
    if (p.sideTimer > 0) p.sideTimer--;
    if (p.injuryTimer > 0) p.injuryTimer--;
    if (p.starTimer > 0) {
      p.starTimer--;
      if (p.starTimer === 0 && game) game.starOff();
    }
  }

  p.crouch = (p.size === 0 && p.state === 0 && inp.down) ? 1 : 0;
  p.collisionBits = 0xff;

  // --- jump initiation (CheckForJumping: A pressed this frame but not the last)
  var prevA = inp.a && p.prevA;   // the ROM's "A held" test
  // In a water area the A button is a swim stroke (CheckForJumping dis 6070:
  // with SwimmingFlag set the stroke is allowed on the ground, mid-water while
  // the JumpSwimTimer runs, or whenever Mario is not already rising).
  var water = !!(game && game.area && game.area.kind === 'water');
  var mayStroke = p.state === 0 ||
                  (water && (p.jumpTimer !== 0 || s8(p.ySpeed) >= 0));
  if (mayStroke && inp.a && !p.prevA) {
    if (water) {
      swimStroke(p, game);
    } else {
      startJump(p);
      if (game) game.snd(p.size === 0 ? 'bigJump' : 'smallJump');
    }
  }
  p.prevA = inp.a;

  // --- vertical force selection (JumpSwimSub, dis 5922)
  // Rising with A held on this frame *and* the previous one keeps using
  // JumpMForceData, which is the weaker upward deceleration - that is what a
  // held A button buys in the real game, a jump of four tiles instead of two.
  // Let go, and the fall force is dumped in as soon as the player is
  // DiffToHaltJump ($01) pixels above the point he jumped from, cutting the
  // jump short.
  if (p.state === 1) {
    if (s8(p.ySpeed) >= 0) p.state = 2;
    else if (!prevA && p.jumpOrigin - p.y >= P.diffToHaltJump) p.vForce = p.vForceDown;
  }
  if (p.state === 2) p.vForce = p.vForceDown;
  // JumpSwimSub (dis 5922): underwater the vertical force is re-chosen every
  // frame - the fall force once Mario is no longer rising, and a harder force
  // near the top of the screen so he cannot swim above the water surface.
  if (water) {
    if (s8(p.ySpeed) >= 0) p.vForce = p.vForceDown;
    else if (!prevA && p.jumpOrigin - p.y >= P.diffToHaltJump) p.vForce = p.vForceDown;
    if (p.y < 0x14) p.vForce = 0x18;
  }

  // --- horizontal
  var buttons = playerXPhysics(p, inp);
  if (p.state === 0) {
    playerAnimSpeed(p, inp);
    if (buttons !== 0) p.facing = (buttons & 1) ? 1 : 2;
  } else {
    if (buttons !== 0) p.facing = (buttons & 1) ? 1 : 2;
  }
  imposeFriction(p, buttons);
  moveHorizontally(p);
  resolveX(p, game);

  // --- vertical
  moveVertically(p);
  resolveY(p, game, inp);

  // --- animation frame advance
  if (p.state === 0 && (p.xAbs !== 0 || buttons !== 0)) {
    if (--p.animTimer <= 0) {
      p.animTimer = p.animTimerSet;
      p.walkFrame = (p.walkFrame + 1) % 3;
    }
  } else if (p.state === 0) {
    p.animTimer = p.animTimerSet;
    p.walkFrame = 0;
  }

  if (p.sideTimer > 0) game && (game.noScroll = true);
};

// ---------------------------------------------------------------------------
// Background collisions.  Mario's box is 16 px wide and 16/32 px tall; a
// ducking big Mario keeps his feet and uses a 16 px tall box.
// ---------------------------------------------------------------------------
function resolveX(p, game) {
  if (!game) return;
  var h = SMB.playerH(p);
  var top = p.y, bot = p.y + h - 1;
  var r0 = Math.floor((top - SMB.TILE_Y0) / 16), r1 = Math.floor((bot - SMB.TILE_Y0) / 16);

  if (p.lastDx > 0) {
    var col = Math.floor((p.x + 15) / 16);
    for (var r = r0; r <= r1; r++) {
      if (game.solid(col, r)) {
        p.x = col * 16 - 16;
        p.xSpeed = 0; p.xMF = 0; p.xAbs = 0;
        p.sideTimer = SMB.PHYS.sideTimer;
        p.collisionBits = 0;
        return;
      }
    }
  } else if (p.lastDx < 0) {
    var col2 = Math.floor(p.x / 16);
    for (var r2 = r0; r2 <= r1; r2++) {
      if (game.solid(col2, r2)) {
        p.x = (col2 + 1) * 16;
        p.xSpeed = 0; p.xMF = 0; p.xAbs = 0;
        p.sideTimer = SMB.PHYS.sideTimer;
        p.collisionBits = 0;
        return;
      }
    }
  }
}

function resolveY(p, game, inp) {
  if (!game) return;
  var h = SMB.playerH(p);

  if (p.lastDy > 0) {                                  // falling: feet check
    var row = Math.floor((p.y + h - 1 - SMB.TILE_Y0) / 16);
    var c0 = Math.floor(p.x / 16), c1 = Math.floor((p.x + 15) / 16);
    for (var c = c0; c <= c1; c++) {
      if (game.solid(c, row)) {
        p.y = SMB.TILE_Y0 + row * 16 - h;
        p.ySpeed = 0; p.yMF = 0; p.yDummy = 0;
        p.state = 0; p.grounded = true;
        return;
      }
    }
    p.state = p.state === 1 ? 1 : 2;
    p.grounded = false;
  } else if (p.lastDy < 0) {                           // rising: head check
    var row2 = Math.floor((p.y - SMB.TILE_Y0) / 16);
    var d0 = Math.floor(p.x / 16), d1 = Math.floor((p.x + 15) / 16);
    var mid = Math.floor((p.x + 8) / 16);
    var hit = -1;
    if (game.solid(mid, row2)) hit = mid;
    else if (game.solid(d0, row2)) hit = d0;
    else if (game.solid(d1, row2)) hit = d1;
    if (hit >= 0) {
      p.y = SMB.TILE_Y0 + (row2 + 1) * 16;
      p.ySpeed = 0; p.yMF = 0; p.yDummy = 0;
      p.state = 2; p.grounded = false;
      game.headBump(hit, row2, p);
    }
  }

  // Walking off a ledge leaves the ground state.
  if (p.state === 0) {
    var row3 = Math.floor((p.y + h - SMB.TILE_Y0) / 16);
    var e0 = Math.floor(p.x / 16), e1 = Math.floor((p.x + 15) / 16);
    var support = false;
    for (var c3 = e0; c3 <= e1; c3++) if (game.solid(c3, row3)) support = true;
    if (!support) { p.state = 2; p.grounded = false; }
  }
}

// ---------------------------------------------------------------------------
// Size changes.  Big Mario's feet stay put when he ducks or shrinks.
// ---------------------------------------------------------------------------
SMB.makeBig = function (p) {
  if (p.size === 0) return;
  var feet = p.y + SMB.playerH(p);
  p.size = 0;
  p.y = feet - SMB.playerH(p);
};

SMB.makeSmall = function (p) {
  if (p.size === 1) return;
  var feet = p.y + SMB.playerH(p);
  p.size = 1;
  p.crouch = 0;
  p.y = feet - 16;
};

// InitChangeSize (dis 5753): invert PlayerSize and start the 40-frame
// grow/shrink animation (ten poses of four frames each).
SMB.beginSizeChange = function (p) {
  if (p.size === 0) SMB.makeSmall(p); else SMB.makeBig(p);
  p.changeSize = 1;
  p.animCtrl = 0;
};

// Try to stand up from a crouch without being squeezed by the ceiling.
SMB.canStand = function (p, game) {
  if (p.size === 1) return true;
  var row = Math.floor((p.y - 16 - SMB.TILE_Y0) / 16);
  var c0 = Math.floor(p.x / 16), c1 = Math.floor((p.x + 15) / 16);
  for (var r = row; r < Math.floor((p.y - SMB.TILE_Y0) / 16); r++) {
    for (var c = c0; c <= c1; c++) if (game.solid(c, r)) return false;
  }
  return true;
};
