// ---------------------------------------------------------------------------
// The game: fixed 60 Hz engine, camera, scoring, deaths, area changes and the
// end-of-level sequences for every area of World 1.
//
// Everything here follows SMBDIS: the screen scrolls exactly like ScrollHandler
// ($C922 / dis 5378), the clock ticks like RunGameTimer (dis 6436, one unit
// every $18 = 24 frames, hurry-up music at 100), points use the ROM's own
// floater table (FloateyNumTileData / ScoreUpdateData, dis 1258), the flagpole
// sequence follows HandleClimbing -> FlagpoleSlide -> PlayerEndLevel ->
// RunStarFlagObj (tasks: fireworks count, timer->points, raise flag, delay),
// pipe entry follows HandlePipeEntry (dis 12270: Down on a warp-pair, task $03,
// ChangeAreaTimer $30) and the castle finish follows HandleAxeMetatile ->
// BridgeRetainer -> BowserFall (dis 13636-13647, 10074).
//
// The level itself is whatever js/level.js loaded from js/areas.js: G.area holds
// the terrain, contents, enemy records, pipes, holes, warps and entrance data
// for the area being played, and G.grid is its mutable copy.
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

(function () {
  var P = SMB.PHYS, A = SMB.AUD;

  function s8(v) { return v > 127 ? v - 256 : v; }
  function b8(v) { return v & 0xFF; }

  // Floater control values -> points, in the ROM's order ($01..$0a); $0b is a 1-UP.
  var PTS = [0, 100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000];
  var ONEUP = 11;
  var KICK_PTS = [0x0a, 0x06, 0x04];   // KickedShellPtsData, by shell timer left

  // Solid terrain, from js/level.js - the same table the level loader uses, so
  // what the engine collides with is what the original level data wrote.
  // (Flagpole shaft/ball, castle walls, tree trunks, lava and the chain are not
  // solid; coin metatiles $c2 are not solid either - checkCoinTiles below is
  // the clone's CheckForCoinMTiles: it awards the coin and erases the tile the
  // moment Mario's box overlaps it, exactly as the ROM's foot/side/head checks
  // do.)
  var SOLID = SMB.SOLID;

  var NO_INPUT = { left: false, right: false, down: false, a: false, b: false };

  var G = SMB.G = {
    mode: 'title',            // 'title' | 'card' | 'play' | 'over' | 'clear'
    area: null, areaId: null, cameFrom: null,
    frame: 0, camX: 0,
    score: 0, coins: 0, timer: 400, lives: 3,
    entities: [], player: null, playerGone: false,
    message: '', messageX: 0, messageY: 128, muted: false,
    lines: null,              // multi-line message (the 1-4 ending text)
    fade: 0,                  // frames of black screen while an area changes

    // Level bookkeeping.  The ROM keeps LevelNumber and AreaNumber side by side:
    // the level number decides which card is shown and which level's first area
    // loads next, while the area pointer decides where a pipe actually goes.
    level: 1, world: 1, levelName: '1-1',
    selIndex: 0,              // title-screen level select: index into SMB.SELECT_LIST
    scrollLock: 0, warpZoneControl: 0,
    warpArea: null, warpPage: 0, warpWorld: 0,
    autoWalk: false, entranceCtrl: 0,

    // The 1-4 finish runs the ROM's VictoryMode tasks (see victoryStep).
    victoryTask: 0, victoryTimer: 0,
    // used by the callbacks that player.js / entities.js call
    grid: [], solid: solid, headBump: headBump, snd: snd, starOff: starOff,
    stompEnemy: stompEnemy, kickShell: kickShell, hurtPlayer: hurtPlayer,
    starKill: starKill, turnEnemy: SMB.turnEnemy,
    noScroll: false,

    // TimerControl ($0747) and GameEngineSubroutine ($0e).  While TimerControl
    // is nonzero every frame and interval timer in the game is frozen and no
    // enemy moves at all; PlayerInjuryBlink, PlayerChangeSize and PlayerDeath
    // only hand control back at specific TimerControl values.
    taskTimer: 0, subroutine: 8
  };

  var flagObj = null, starFlag = null;

  // The area each level starts in, keyed by world then by the ROM's LevelNumber.
  // Worlds 1, 2, 4 and 7 carry the ROM's auto-walk pipe intro (L_GroundArea10,
  // area byte $29) as their level-2 area: Mario walks right on his own and jumps
  // into the intro pipe, which drops him into the real X-2 (underground in
  // worlds 1 and 4, water in worlds 2 and 7).  Worlds 3, 5, 6 and 8 have no
  // intro area, so their X-1 hands straight over to X-2.  levelClear() below is
  // where the chain runs.
  var LEVEL_FIRST = {
    1: { 1: '1-1', 2: '1-2intro', 3: '1-3', 4: '1-4' },
    2: { 1: '2-1', 2: '2-2intro', 3: '2-3', 4: '2-4' },
    3: { 1: '3-1', 2: '3-2', 3: '3-3', 4: '3-4' },
    4: { 1: '4-1', 2: '4-2intro', 3: '4-3', 4: '4-4' },
    5: { 1: '5-1', 2: '5-2', 3: '5-3', 4: '5-4' },
    6: { 1: '6-1', 2: '6-2', 3: '6-3', 4: '6-4' },
    7: { 1: '7-1', 2: '7-2intro', 3: '7-3', 4: '7-4' },
    8: { 1: '8-1', 2: '8-2', 3: '8-3', 4: '8-4' }
  };
  var LAST_WORLD = 8;

  // The levels the title screen can start from, in order: every world's four
  // levels, worlds 1-8.  Built from LEVEL_FIRST so the selector can never
  // disagree with the progression map.
  var SELECT_LIST = SMB.SELECT_LIST = [];
  (function () {
    for (var w = 1; w <= LAST_WORLD; w++) {
      var levels = LEVEL_FIRST[w];
      if (!levels) continue;
      for (var l = 1; ; l++) {
        var id = levels[l];
        if (!id) break;
        var area = SMB.AREAS[id];
        SELECT_LIST.push({ world: w, level: l, area: id,
                          name: area ? area.name : id });
      }
    }
  })();

  // Title-screen level select.  LEFT/RIGHT move the selection; A (Z/X/Space, or
  // the pad's A button), ENTER and a tap on the picture all start whatever is
  // selected.  The pad's own arrow buttons write into the same inp object the
  // keyboard does, so one edge-detector here serves both.
  var prevTitleInp = { left: false, right: false, a: false };

  function moveSelect(dir) {
    var n = SELECT_LIST.length;
    if (!n) return;
    G.selIndex = ((G.selIndex + dir) % n + n) % n;
    A.sfx('tick');
  }

  function titleStep(inp) {
    var i = inp || NO_INPUT;
    if (i.left && !prevTitleInp.left) moveSelect(-1);
    else if (i.right && !prevTitleInp.right) moveSelect(1);
    prevTitleInp.left = i.left;
    prevTitleInp.right = i.right;
    if (i.a && !prevTitleInp.a) {
      prevTitleInp.a = true;
      SMB.startGame();
      return;
    }
    prevTitleInp.a = i.a;
  }

  // ---------------------------------------------------- TimerControl ------
  // A task starts with TimerControl at $ff and runs until it hands control back
  // (DonePlayerTask).  Everything is frozen for as long as TimerControl counts:
  // no timers tick and no enemy moves, exactly as the ROM does.
  function startPlayerTask(sub) {
    G.subroutine = sub;
    G.taskTimer = 0xff;
  }

  function endPlayerTask() {
    G.subroutine = 8;
    G.taskTimer = 0;
  }

  // ---------------------------------------------------------------- tiles ---
  function solid(col, row) {
    if (G.phase === 'dying') return false;            // a dead Mario falls through
    var a = G.area;
    if (!a) return false;
    if (row < 0 || row >= a.rows || col < 0 || col >= a.cols) return false;
    return !!SOLID[G.grid[row][col]];
  }

  function snd(name) { A.sfx(name); }

  function addScore(n) {
    G.score += n;
    if (G.score > 999999) G.score = 999999;
  }

  function starOff() { /* maintainMusic() picks the theme back up */ }

  // ------------------------------------------------------------- floater ----
  function award(idx, x, y) {
    if (idx > ONEUP) idx = ONEUP;
    if (idx <= 0) return;
    if (idx === ONEUP) {
      G.entities.push(SMB.spawnFloater(x, y, '1-UP'));
      G.lives++;
      A.playMusic('oneUp');
      G.resumeMusic = 120;
      return;
    }
    addScore(PTS[idx]);
    G.entities.push(SMB.spawnFloater(x, y, '' + PTS[idx]));
  }

  function collectCoin() {
    G.coins++;
    addScore(200);
    if (G.coins >= 100) {                  // 100 coins = 1-UP, tally restarts
      G.coins = 0;
      G.lives++;
      A.playMusic('oneUp');
      G.resumeMusic = 120;
    }
  }

  function coinPop(col, row) {
    G.entities.push(SMB.spawnCoinPop(col, row));
    snd('coin');
    collectCoin();
  }

  // CheckForCoinMTiles (SMBDIS 12371) + HandleCoinMetatile (12122): the ROM
  // checks the metatile at Mario's feet, beside him and over his head for the
  // coin metatiles $c2/$c3, and erases each one the moment he touches it.
  // The clone folds those three checks into one box scan: every '$' tile
  // overlapping Mario's box is awarded and erased in the same frame.  Coin
  // metatiles are not solid (js/level.js keeps them out of SOLID), so Mario
  // runs and jumps straight through them, collecting as he goes.
  function checkCoinTiles(p) {
    if (G.phase !== 'play') return;
    var a = L;
    if (!a) return;
    var h = SMB.playerH(p);
    var r0 = Math.floor((p.y - SMB.TILE_Y0) / 16);
    var r1 = Math.floor((p.y + h - 1 - SMB.TILE_Y0) / 16);
    var c0 = Math.floor(p.x / 16);
    var c1 = Math.floor((p.x + 15) / 16);
    if (r0 < 0) r0 = 0;
    if (c0 < 0) c0 = 0;
    if (r1 >= a.rows) r1 = a.rows - 1;
    if (c1 >= a.cols) c1 = a.cols - 1;
    for (var r = r0; r <= r1; r++) {
      for (var c = c0; c <= c1; c++) {
        if (G.grid[r][c] === SMB.COINCH) {
          G.grid[r][c] = '.';
          coinPop(c, r);
        }
      }
    }
  }

  function giveContent(col, row, what) {
    if (what === 'coin') { coinPop(col, row); return; }
    var e = SMB.spawnItem(what === 'star' ? 'star' : 'mushroom', col, row);
    if (what === '1up') e.oneUp = true;
    G.entities.push(e);
    snd('powerUpAppear');
  }

  // -------------------------------------------------------- head bonks ------
  // BrickBumpedChk (dis 7368) looks the bonked metatile up in
  // BrickQBlockMetatiles ($c1,$c0,$5f,$60,$55,$56,$57,$58,$59,$6b).  Everything
  // found there is unbreakable (Block_State #$11 -> BumpBlock) and is replaced
  // by the empty block metatile $c4, so a ? block, a hidden block and a brick
  // that holds an item all stay solid and merely look used.  A plain brick
  // ($51/$52) is not in that table, which is why only those shatter.
  // A brick with coins ($58/$5d) is the one exception: it keeps its brick
  // metatile for as long as BrickCoinTimer counts (dis 7243-7262) and hands out
  // another coin on every bonk in that window.
  // Bricks are solid, so bumping the $52 block at the end of the level shatters
  // it exactly like any other plain brick ($52 is not in the table either).
  var COIN_BRICK_TIME = 0x0b;                   // BrickCoinTimer ($079d)
  var INTERVAL_TICK = 0x15;                     // DecTimers: interval timers tick every $15 frames

  function headBump(col, row, p) {
    var key = col + ',' + row;
    var ch = G.grid[row][col], c = G.area.content[key];

    if ((ch === 'B' || ch === 'k') && !c) {    // plain brick ($51/$52) -> BrickShatter
      G.grid[row][col] = '.';
      SMB.spawnDebris(col, row, G.entities);
      addScore(50);                           // a broken brick is worth 50
      snd('breakBlock');
    } else if ((ch === 'B' || ch === 'k') && c === 'coin') {  // BrickWithCoins ($58/$5d)
      coinPop(col, row);
      if (G.coinBrick[key] === undefined) {     // BrickCoinTimerFlag: arm only once
        G.coinBrick[key] = COIN_BRICK_TIME;
        G.coinBrickCtrl[key] = INTERVAL_TICK;
      }
    } else if (ch === 'B' || ch === 'Q' || ch === 'H') {
      G.grid[row][col] = 'u';                   // $c4: used, and still solid
      giveContent(col, row, c || (ch === 'H' ? '1up' : 'coin'));
    } else {
      snd('bump');
    }

    // Enemies standing on the bonked block are flipped over.
    for (var i = 0; i < G.entities.length; i++) {
      var e = G.entities[i];
      if ((e.kind !== 'goomba' && e.kind !== 'koopa') || e.state !== 0) continue;
      var rowUnder = Math.floor((e.y + e.h - SMB.TILE_Y0) / 16);
      if (rowUnder === row && e.x <= col * 16 + 15 && e.x + e.w >= col * 16) {
        e.state = 3; e.y -= 2; e.ySpeed = 0xfc; e.yMF = 0; e.yDummy = 0;
      }
    }
  }

  // BrickCoinTimer is an interval timer (DecTimers, dis 789): it only ticks once
  // every $15 frames, and once it runs out the coin brick is a used block.
  function tickCoinBricks() {
    for (var key in G.coinBrick) {
      if (--G.coinBrickCtrl[key] > 0) continue;
      G.coinBrickCtrl[key] = INTERVAL_TICK;
      if (--G.coinBrick[key] <= 0) {
        var p = key.split(',');
        G.grid[+p[1]][+p[0]] = 'u';
        delete G.coinBrick[key];
        delete G.coinBrickCtrl[key];
      }
    }
  }

  // --------------------------------------------------- player <-> enemies ---
  // HandleStompedShellE: state $04, stomp counter++, points = counter + timer.
  function stompEnemy(e, p) {
    snd('stomp');
    if (e.kind === 'goomba') {
      e.state = 1; e.timer = 0; e.animTimer = 0;
    } else if (e.kind === 'paratroopa') {
      // js/entities2.js turns a stomped paratroopa into a shelled koopa troopa.
      e.state = 1;
    } else if (e.kind === 'koopa') {
      if (e.state === 0) { e.y += 5; e.h = 16; }     // troopa -> shell, feet stay put
      e.state = 1; e.xSpeed = 0; e.xMF = 0; e.ticks = 0; e.revive = 0;
    }
    // ROM: points = StompChainCounter + StompTimer, both after being bumped.
    award(++G.stompChain + G.stompTimer, e.x, e.y);
    G.stompTimer++;
    // ROM: stomping a goomba/koopa (HandleStompedShellE) bounces Mario with $fc.
    p.ySpeed = 0xfc;
    p.yMF = 0; p.yDummy = 0;
    p.state = 2;
  }

  function kickShell(e, p) {
    if (e.state !== 2) {
      if (e.h === 21) { e.h = 16; e.y += 5; }
      e.state = 2; e.ticks = 0;
    }
    var dir = (p.x + 8 < e.x + e.w / 2) ? 1 : 2;    // EnemyFacePlayer
    e.dir = dir;
    e.xSpeed = dir === 1 ? SMB.ESP.shellSpd : b8(-SMB.ESP.shellSpd);
    // KickedShellPtsData is used when the shell is about to hop back out; the
    // normal case is the stomp counter plus three.
    var left = SMB.ESP.reviveTicks - (e.revive || 0);
    award(left < 3 ? KICK_PTS[left] : G.stompChain + 3, e.x, e.y);
    snd('kickShell');
  }

  // ForceInjury: big Mario shrinks and gets 8 interval timers (168 frames) of
  // immunity; small Mario is killed outright.
  function hurtPlayer() {
    var p = G.player;
    if (G.phase !== 'play' || p.injuryTimer > 0) return;
    if (p.size === 1) { killPlayer(); return; }
    p.injuryTimer = P.injuryTimer;                   // InjuryTimer = $08 intervals
    startPlayerTask(0x0a);                           // shrink happens 15 frames in
    snd('injury');
  }

  function starKill(e) {
    e.state = 3; e.y -= 2; e.ySpeed = 0xfc; e.yMF = 0; e.yDummy = 0;
    award(e.kind === 'goomba' ? 1 : 2, e.x, e.y);   // 100 for a goomba, 200 else
    snd('smack');
  }

  function shellCollisions() {
    for (var i = 0; i < G.entities.length; i++) {
      var s = G.entities[i];
      if ((s.kind !== 'koopa' && s.kind !== 'shell') || s.state !== 2) continue;
      for (var j = G.entities.length - 1; j >= 0; j--) {
        var e = G.entities[j];
        if (!SMB.shellHitsEnemy(s, e)) continue;
        e.state = 3; e.y -= 2; e.ySpeed = 0xfc; e.yMF = 0; e.yDummy = 0;
        award(4 + G.shellChain, e.x, e.y);          // 500, 800, 1000, 2000...
        G.shellChain++;
        snd('smack');
      }
    }
  }

  function grabItem(e, i) {
    G.entities.splice(i, 1);
    if (e.oneUp) { award(ONEUP, e.x, e.y); return; }
    award(6, e.x, e.y);                             // power-ups are worth 1000
    if (e.kind === 'star') {
      G.player.starTimer = 35 * 21;                 // StarInvincibleTimer (interval)
      A.playMusic('star');
      G.resumeMusic = 0;
      return;
    }
    // A mushroom only does something to small Mario; big Mario just banks the
    // 1000 points (there is no fire power in World 1-1).
    if (G.player.size === 1) startPlayerTask(0x09); // PlayerChangeSize (growing)
    snd('powerUpGrab');
  }

  function touchItems(p) {
    var ph = SMB.playerH(p);
    for (var i = G.entities.length - 1; i >= 0; i--) {
      var e = G.entities[i];
      if (e.kind !== 'mushroom' && e.kind !== 'star') continue;
      if (e.x + e.w <= p.x || e.x >= p.x + 16) continue;
      if (e.y + e.h <= p.y || e.y >= p.y + ph) continue;
      grabItem(e, i);
    }
  }

  // ------------------------------------------------------------- spawning ---
  function spawnEnemies() {
    var list = G.area.enemies;
    for (var i = 0; i < list.length; i++) {
      if (G.spawned[i]) continue;
      var en = list[i];
      if (G.camX + 256 >= en.x - 48) {
        G.spawned[i] = 1;
        G.entities.push(SMB.spawnEnemy(en.type, en.x, en.y));
      }
    }
  }

  // ------------------------------------------------------------- scrolling --
  // ScrollHandler: no scroll while locked, while Mario is in the left 80 px of
  // the screen, or right after a side collision.  A 1 px move scrolls 1 px; a
  // faster move scrolls one pixel less until Mario passes 112 px on screen.
  function scrollHandler() {
    var p = G.player;
    if (!G.scrollLock) {
      var rel = p.x - G.camX;
      if (rel >= 0x50 && p.sideTimer === 0) {
        var s = p.lastDx;
        if (s - 1 >= 0) {
          var amt = (s >= 2 && rel >= 0x70) ? s : (s >= 2 ? s - 1 : 1);
          G.camX += amt;
        }
      }
    }

    // ChkPOffscr: keep Mario on the screen, locked screen or not; speed is cleared
    // only when he is pushing into the edge he was clamped against.
    if (p.x < G.camX) {
      p.x = G.camX;
      if (G.lastInp.right) { p.xSpeed = 0; p.xMF = 0; p.xAbs = 0; }
    } else if (p.x > G.camX + 239) {
      p.x = G.camX + 239;
      if (G.lastInp.left) { p.xSpeed = 0; p.xMF = 0; p.xAbs = 0; }
    }

    // An area is a fixed number of 16-column pages wide, and the screen stops at
    // its last page.  Without this clamp the camera keeps scrolling past the end
    // of the area data, solid() reports nothing out there, and Mario falls into
    // the void - which is how the bot used to die at the right-hand edge of 1-2.
    if (G.camX > G.camMax) G.camX = G.camMax;
  }

  // --------------------------------------------------------------- clock ----
  function runTimer() {
    if (G.phase !== 'play') return;
    if (--G.timerCtrl > 0) return;
    G.timerCtrl = 0x18;                              // GameTimerCtrlTimer
    if (G.timer <= 0) { killPlayer(); return; }      // 000 -> ForceInjury
    G.timer--;
    if (G.timer === 100 && !G.timeWarned) {
      G.timeWarned = true;
      A.playMusic('timeWarn');
    }
  }

  // ---------------------------------------------------------- death flow ----
  function killPlayer() {
    var p = G.player;
    if (G.phase === 'dying') return;
    G.phase = 'dying'; G.dieTimer = 0;
    startPlayerTask(0x0b);                          // PlayerDeath
    p.state = 3;
    p.xSpeed = 0; p.xMF = 0; p.xAbs = 0;
    p.ySpeed = 0xfc; p.yMF = 0; p.yDummy = 0;        // the death hop
    p.vForce = 0x70; p.vForceDown = 0x70;
    p.starTimer = 0; p.injuryTimer = 0;
    G.resumeMusic = 0;
    A.stopMusic();
    A.playMusic('death');
  }

  function pitFall() {
    var p = G.player;
    G.phase = 'dying'; G.dieTimer = 0;
    startPlayerTask(0x0b);
    p.state = 3;
    G.resumeMusic = 0;
    A.stopMusic();
    A.playMusic('death');
  }

  function deathStep() {
    var p = G.player;
    SMB.playerStep(p, NO_INPUT, G);
    p.state = 3;                                     // keep the death pose
    if (++G.dieTimer > 240 || p.y > 320) loseLife();
  }

  function loseLife() {
    // PrimaryGameSetup (dis 2720) loads #$02 into NumberofLives - three lives,
    // because the ROM keeps the count 0-based and prints it +1 (dis 1723).
    // Die3 (dis 2912) does dec NumberofLives / bpl StillInGame, so the game
    // ends on the third death, with the lives display reading 3, 2, 1.
    G.lives--;
    if (G.lives < 1) { gameOver(); return; }
    // HalfwayPageNybbles (SMBDIS 2896) says where each level restarts after a
    // death: 1-1 at page 5, 1-2 and 1-3 further in, 1-4 at the beginning.
    showCard(G.areaId, Math.floor(G.camX / 256) >= L.halfwayPage ? L.halfwayPage : 0);
  }

  function gameOver() {
    G.mode = 'over';
    // OnePlayerGameOver (dis 1660) writes "GAME OVER" to nametable $220b =
    // row 16, col 11 -> x = 88, y = 128, mid-screen.
    G.message = 'GAME OVER';
    G.messageX = 88;
    G.messageY = 128;
    G.overTimer = 300;
    G.resumeMusic = 0;
    A.stopMusic();
    A.playMusic('gameOver');
  }

  // ------------------------------------------------- the flagpole sequence --
  // The pole is a background metatile in the original (HandleClimbing), so the
  // trigger here is geometric: Mario's box reaches the pole column.
  function checkFlagpole() {
    var p = G.player, poleX = L.flagpoleCol * 16;
    if (G.phase !== 'play') return;
    if (p.x + 16 < poleX || p.x >= poleX + 8) return;

    // FlagpoleYPosData $18,$22,$50,$68,$90 -> 5000, 2000, 800, 400, 100
    var bands = [24, 34, 80, 104, 144], pts = [5000, 2000, 800, 400, 100];
    var k = 0;
    for (var i = 4; i >= 0; i--) if (p.y >= bands[i]) { k = i; break; }

    p.x = poleX - 7;                                  // ClimbXPosAdder ($f9)
    p.facing = 1; p.movingDir = 1;
    p.xSpeed = 0; p.xMF = 0; p.xAbs = 0;
    p.ySpeed = 0; p.yMF = 0; p.yDummy = 0;
    p.state = 2; p.starTimer = 0;

    G.scrollLock = 1;
    flagObj.state = 0;                                // now the flag slides down
    addScore(pts[k]);
    G.entities.push(SMB.spawnFloater(p.x, p.y, '' + pts[k]));
    A.stopMusic();
    snd('flagpole');
    G.phase = 'flag';

    // GameTimerFireworks: how many fireworks go off, from the last timer digit.
    var last = G.timer % 10;
    G.fireworks = (last === 1) ? 5 : (last === 3) ? 3 : (last === 6) ? 1 : -1;
  }

  // FlagpoleSlide: 1 pixel per frame until Mario reaches y $9e.
  function flagSlide() {
    var p = G.player;
    p.y += 1;
    if (p.y >= 0x9e || (flagObj && flagObj.y >= 0xaa)) {
      G.phase = 'walk';
      G.starTask = 1;
      p.vForce = 0x70; p.vForceDown = 0x70;
    }
  }

  // PlayerEndLevel: Mario is forced to walk right, off the pole and towards
  // the castle, while the clock is turned into points.
  function endWalk() {
    var p = G.player;
    if (!p || G.playerGone) return;
    if (G.scrollLock && p.y >= 0xae) {
      G.scrollLock = 0;
      A.playMusic('clear');
      G.resumeMusic = 0;
    }
    // PlayerEndLevel forces the right button only - a walk, never a run.
    SMB.playerStep(p, { left: false, right: true, down: false, a: false, b: false }, G);
    if (p.x + 16 >= L.castleCol * 16) p.inCastle = 1;   // InCastle: SprAttrib d5
    if (p.x >= L.castleDoorCol * 16) G.playerGone = 1;  // out of sight behind it
  }

  var FWORKS_X = [0x00, 0x30, 0x60, 0x60, 0x00, 0x20];
  var FWORKS_Y = [0x60, 0x40, 0x70, 0x40, 0x60, 0x30];

  // RunStarFlagObj: task 2 converts the clock, task 3 raises the flag and fires
  // the fireworks, task 4 waits before the next area.
  function starFlagTasks() {
    if (G.starTask === 1) { G.starTask = 2; return; }

    if (G.starTask === 2) {
      if (G.timer <= 0) { G.starTask = 3; G.fireworkTimer = 0; return; }
      if (G.frame & 0x04) snd('tick');               // AwardGameTimerPoints
      G.timer--;
      addScore(50);
      return;
    }

    if (G.starTask === 3) {
      if (starFlag && starFlag.y >= 0x72) { starFlag.y -= 1; return; }
      if (G.fireworks <= 0) { G.starTask = 4; G.endTimer = 6 * 21; return; }
      if (++G.fireworkTimer >= 32) {
        G.fireworkTimer = 0;
        var k = G.fireworks - 1;
        if (k > 5) k = 5;
        var bx = starFlag ? starFlag.x - 48 : L.castleCol * 16;
        G.entities.push(SMB.spawnFirework(bx + FWORKS_X[k], FWORKS_Y[k]));
        G.fireworks--;
        snd('fireworks');
      }
      return;
    }

    if (G.starTask === 4) {
      if (G.endTimer > 0) { G.endTimer--; return; }
      if (A.musicPlaying()) return;                  // DelayToAreaEnd waits for music
      levelClear();                                  // TerminateLevel
    }
  }

  // HandleChangeSize (dis 14691): the grow/shrink animation runs ten poses of
  // four frames, then the flag clears.  ChangeSizeOffsetAdder decides which
  // pose is drawn - 0 is the ordinary one and 1-2 are the in-between poses,
  // which is what makes Mario look like he is flickering between sizes.
  function handleChangeSize(p) {
    if (!p.changeSize) return;
    if ((G.frame & 3) !== 0) return;
    if (++p.animCtrl >= 10) { p.changeSize = 0; p.animCtrl = 0; }
  }

  // ------------------------------------------------------------- music ------
  function maintainMusic() {
    if (G.resumeMusic > 0) {
      G.resumeMusic--;
      if (G.resumeMusic === 0 && G.phase === 'play' && !A.musicPlaying()) restartMusic();
      return;
    }
    if (G.phase !== 'play') return;
    if (A.musicPlaying()) return;
    restartMusic();
  }

  function restartMusic() {
    var p = G.player;
    A.playMusic(p && p.starTimer > 0 ? 'star' : (G.timeWarned ? 'timeWarn' : 'ground'));
  }

  // ------------------------------------------------------------- lifecycle --
  // L is the area being played.  startLevel loads one of the areas js/areas.js
  // decoded out of the ROM, so every number the engine uses - the time limit, the
  // starting Y, the entrance control, the halfway page, the flagpole and the
  // castle - comes from the level data rather than from 1-1 alone.
  var L = null;

  function startLevel(id, page) {
    var a = L = G.area = SMB.loadArea(id);
    G.areaId = id;
    G.levelName = a.name;
    // NB: G.level is the level-progression counter - the ROM's LevelNumber - and
    // is *not* a property of the area being loaded.  The ROM increments it only
    // in TerminateLevel (SMBDIS 5854); changing area through a pipe moves
    // AreaNumber and leaves LevelNumber alone.  Copying a.levelNumber in here
    // rewinds progression whenever a pipe loads an area from an earlier level:
    // 1-2's exit pipe loads 1-1, whose levelNumber is 1, which would send the
    // player back to 1-2 instead of on to 1-3.
    G.autoWalk = !!a.autoWalk;
    G.entranceCtrl = a.entranceCtrl;

    G.grid = a.grid;
    G.entities = [];
    G.spawned = [];
    G.coinBrick = {}; G.coinBrickCtrl = {};
    for (var i = 0; i < a.enemies.length; i++) G.spawned.push(0);

    G.camX = (page | 0) * 256;
    // The screen stops at the area's last page (see scrollHandler).
    G.camMax = Math.max(0, a.cols - 16) * 16;
    G.timer = a.timeLimit; G.timerCtrl = 0x18; G.timeWarned = false;
    G.phase = 'play'; G.scrollLock = 0; G.warpZoneControl = 0;
    G.locked = [];                                // per-area: which scroll-lock objects have appeared
    G.stompChain = 0; G.stompTimer = 0; G.shellChain = 0;
    G.starTask = 0; G.fireworks = 0; G.fireworkTimer = 0; G.endTimer = 0;
    G.playerGone = false; G.message = ''; G.lines = null;
    G.warpArea = null; G.warpPage = 0; G.warpWorld = 0;
    G.axeHit = 0; G.collapseTimer = 0;
    G.victoryTask = 0; G.victoryTimer = 0;
    endPlayerTask();
    G.paused = false; G.pauseDelay = 0;

    var p = G.player = SMB.makePlayer();
    p.x = G.camX + a.startX;              // PlayerStarting_X_Pos ($28)
    p.y = a.startY;                        // PlayerStarting_Y_Pos
    p.facing = 1; p.movingDir = 1;

    flagObj = starFlag = null;
    if (a.flagpoleCol >= 0) {
      flagObj = SMB.newEntity('flag', a.flagpoleCol * 16 - 8, 0x30, 16, 16);
      flagObj.state = 1;                 // stays at the top until Mario arrives
      G.entities.push(flagObj);

      starFlag = SMB.newEntity('flag', (a.castleCol + 2) * 16, 128, 16, 16);
      starFlag.starry = true;            // the little star flag on top of the castle
      starFlag.state = 1;                // frozen until RunStarFlagObj task 3 raises it
      G.entities.push(starFlag);
    }

    G.mode = 'play';
    A.playMusic('ground');
  }

  // The level-start card.  WorldLivesDisplay (dis 1646) prints "WORLD n-m" and
  // the number of lives left; the area's own name is what the m and n are.
  function showCard(id, page) {
    var a = SMB.AREAS[id];
    G.mode = 'card';
    G.cardArea = id;
    G.cardPage = page | 0;
    G.levelName = a ? a.name : id;
    G.cardTimer = 150;
    G.playerGone = true;
    G.resumeMusic = 0;
    A.stopMusic();
  }

  // TerminateLevel: the level number goes up and the next level's first area is
  // loaded.  When a world runs out the next world's level 1 is loaded, and after
  // the last world the game ends with the princess message.
  function levelClear() {
    // TerminateLevel (SMBDIS 5854) does `inc LevelNumber`; when that runs past
    // the last level of a world the ROM loads the next world's first level.
    var w = G.world, l = G.level + 1;
    if (!(LEVEL_FIRST[w] && LEVEL_FIRST[w][l])) { w++; l = 1; }
    if (w > LAST_WORLD) { worldEnd(); return; }
    G.world = w; G.level = l;
    var id = LEVEL_FIRST[w][l];
    if (!id) { worldEnd(); return; }
    showCard(id, 0);
  }

  // PlayerEndWorld (dis 1231): after World 8 the ROM shows the ending; after
  // World 1 there is no World 2 here, so the princess message ends the game.
  function worldEnd() {
    G.mode = 'over';
    // The ROM's own words (MarioThanksMessage / MushroomRetainerSaved,
    // SMBDIS 2305-2330): "THANK YOU MARIO! BUT OUR PRINCESS IS IN ANOTHER
    // CASTLE!".  World 2-1 would follow in the original; it is not here.
    G.lines = ['THANK YOU MARIO!',
               'BUT OUR PRINCESS IS IN',
               'ANOTHER CASTLE!'];
    G.messageX = 0; G.messageY = 88;
    G.overTimer = 600;
    G.resumeMusic = 0;
    A.stopMusic();
    A.playMusic('clear');
  }

  SMB.showTitle = function () {
    G.mode = 'title';
    G.message = '';
    G.playerGone = true;
    G.entities = [];
    G.camX = 0;
    flagObj = null; starFlag = null;
    prevTitleInp.left = prevTitleInp.right = prevTitleInp.a = false;
    A.stopMusic();
  };

  // Starts whatever level the title screen has selected.  G.world/G.level are
  // set from the selection so the normal progression (levelClear) carries on
  // from there: beating a selected 1-3 goes to 1-4, a selected 2-1 goes to
  // 3-1, and so on.
  SMB.startGame = function () {
    var sel = SELECT_LIST[G.selIndex] || SELECT_LIST[0];
    G.score = 0; G.coins = 0; G.lives = 3;
    G.world = sel.world; G.level = sel.level;
    showCard(sel.area, 0);
  };

  // Harness hook (tools/harness/scenarios/strip.js and play.js): drop straight
  // into one area, the way the ROM's ChangeArea does when it loads an area pointer.
  SMB.debugLoad = function (id, page) { startLevel(id, page | 0); };

  SMB.togglePause = function () {
    if (G.mode !== 'play') return;
    G.paused = !G.paused;
    G.pauseDelay = 0x2b;               // GamePauseTimer: no instant un-pause
    snd('pause');
  };

  // ------------------------------------------------- pipes, warps, locks ----
  // ParseRow0e (SMBDIS 8021): a row-$0e record is consumed when the scroll
  // boundary reaches its x, and from then on it is the area pointer and entrance
  // page the next pipe Mario enters uses.  Several records can be armed at once;
  // the one furthest right wins, exactly as the ROM leaves AreaPointer holding
  // the value of the last record it parsed.
  function armWarps() {
    var w = L.warps;
    for (var i = 0; i < w.length; i++) {
      if (G.camX + 256 + 48 >= w[i].x) {
        G.warpArea = w[i].area;
        G.warpPage = w[i].entrancePage;
        G.warpWorld = w[i].world;
      }
    }
  }

  // Where a pipe leads.  The numbered warp-zone pipes choose their destination
  // world from the number printed above them (WarpZoneNumbers); every other pipe
  // uses the armed record, or - when the level has none, as 1-2's intro area
  // does - the next area in the chain.
  function pipeDestination(col) {
    var lab = L.warpPipeLabels ? L.warpPipeLabels[col] : 0;
    if (lab) return { world: lab, area: null, page: 0 };
    if (G.warpArea) return { world: G.warpWorld, area: G.warpArea, page: G.warpPage };
    return { world: 0, area: L.next, page: 0 };
  }

  // ScrollLockObject (SMBDIS 3581) toggles the screen lock when it appears:
  // `lda ScrollLock / eor #%00000001 / sta ScrollLock`.  ScrollHandler then
  // skips the camera scroll while the lock is set (SMBDIS 5377), and
  // ChkPOffscr keeps Mario inside [camX, camX+239] whether the screen is
  // locked or not (SMBDIS 5429) - so a locked screen confines him to it, and
  // every level that carries a scroll lock puts its exit inside that screen:
  // 1-2intro's lock freezes the camera at the IntroPipe, 1-2's at the exit
  // pipe, and 1-4's at the axe.  The clone mirrors the ROM: each lock object
  // toggles G.scrollLock once, the first time the camera reaches it.
  function checkScrollLocks() {
    var locks = L.scrollLocks;
    if (!locks || !locks.length) return;
    for (var i = 0; i < locks.length; i++) {
      if (G.locked && G.locked[i]) continue;
      if (G.camX + 256 + 48 >= locks[i] * 16) {
        if (!G.locked) G.locked = [];
        G.locked[i] = 1;
        G.scrollLock ^= 1;                           // eor #%00000001
      }
    }
  }

  var PIPE_TOP = { p: 1, P: 1 };

  // HandlePipeEntry (SMBDIS 12270): Down while standing on a pipe top, with both
  // foot metatiles being pipe tops ($10/$11), starts the vertical pipe entry.
  //
  // The ROM gates this on WarpZoneControl: `lda WarpZoneControl / beq ExPipeE`
  // (dis 12288) leaves without doing anything when the flag is clear, and the
  // flag is only ever set by WarpZoneObject (dis 6483) at the 1-2 warp zone.
  // Without that gate every decorative pipe in every level becomes enterable,
  // which is not what the original does - pressing Down on a pipe in 1-1 does
  // nothing at all.
  function checkPipeEntry() {
    var p = G.player, a = L;
    if (G.phase !== 'play' || p.state !== 0 || !G.lastInp.down) return;
    if (!G.warpZoneControl) return;
    var feet = p.y + SMB.playerH(p);
    var row = Math.floor((feet - SMB.TILE_Y0) / 16);
    if (row < 0 || row >= a.rows) return;
    var c0 = Math.floor(p.x / 16), c1 = Math.floor((p.x + 15) / 16);
    if (c0 < 0 || c1 >= a.cols) return;
    if (!PIPE_TOP[G.grid[row][c0]] || !PIPE_TOP[G.grid[row][c1]]) return;
    var col = (G.grid[row][c0] === 'p') ? c0 : c1;
    startPipe('down', pipeDestination(col));
  }

  // The water levels (2-2, 7-2) carry no flagpole and no axe: in the ROM,
  // WaterArea2 ends at the exit pipe standing on its right edge (every
  // walkthrough says "swim right until you encounter the end pipe").  Reaching
  // that pipe's column runs the pipe animation and then hands the level on,
  // so the progression counters advance the way TerminateLevel does.
  function checkWaterEnd() {
    var p = G.player;
    if (p.x + 16 < L.waterExitCol * 16) return;
    G.phase = 'pipe';
    G.pipeMode = 'side';
    G.pipeTimer = 0x34;
    G.pipeDest = { waterEnd: 1 };
    G.player.inPipe = 1;
    snd('pipe');
  }

  // CheckSideMTiles -> PipeDwnS (SMBDIS ~12086): an ordinary, right-facing Mario
  // who walks into the mouth of a sideways pipe is pulled into it.
  function checkSidePipe() {
    var p = G.player, sides = L.side;
    if (G.phase !== 'play' || p.state !== 0 || p.facing !== 1) return;
    var top = p.y, bot = p.y + SMB.playerH(p) - 1;
    var r0 = Math.floor((top - SMB.TILE_Y0) / 16);
    var r1 = Math.floor((bot - SMB.TILE_Y0) / 16);
    for (var i = 0; i < sides.length; i++) {
      var s = sides[i], x0 = s.col * 16;
      // resolveX clamps Mario to exactly col*16 - 16 when he is blocked by the
      // pipe, so the flush position (p.x + 16 === x0) is where he actually
      // stands when he walks into the mouth.  It has to count as overlapping,
      // or a right-facing Mario can never enter a side pipe.
      if (p.x + 16 < x0 || p.x >= x0 + 16) continue;
      if (r1 < s.row || r0 > s.row + 1) continue;
      startPipe('side', pipeDestination(s.col));
      return;
    }
  }

  function startPipe(mode, dest) {
    G.phase = 'pipe';
    G.pipeMode = mode;
    // ChangeAreaTimer $30 for a vertical pipe; AreaChangeTimerData is $a0 on the
    // first page of a level and $34 anywhere else for a side pipe.
    G.pipeTimer = (mode === 'side') ? (G.camX < 256 ? 0xa0 : 0x34) : 0x30;
    G.pipeDest = dest;
    G.player.inPipe = 1;
    snd('pipe');
  }

  function pipeStep() {
    var p = G.player;
    if (G.pipeMode === 'down') {
      p.y += 1;                                   // sinks into the pipe
      if (p.y > 256) p.y = 256;
    } else {
      // EnterSidePipe forces Player_X_Speed $08 and the right button.
      p.xAcc = (p.xAcc || 0) + 1;
      if (p.xAcc >= 2) { p.xAcc = 0; p.x += 1; }
    }
    if (--G.pipeTimer <= 0) {
      // The water levels end at their exit pipe: there is no flagpole or axe
      // behind it, so the pipe hands the level on through levelClear() (the
      // TerminateLevel progression) instead of changing area.
      if (G.pipeDest && G.pipeDest.waterEnd) levelClear();
      else changeArea(G.pipeDest);
    }
  }

  function changeArea(dest) {
    if (!dest) return;
    var id = dest.area;
    if (id === null || id === undefined) {
      // A numbered warp-zone pipe chooses its destination world from the number
      // printed above it: WarpZoneNumbers (SMBDIS 1682) row 1 is $04/$03/$02,
      // and GetWNum (SMBDIS 12295) sets WorldNumber = label - 1 because the
      // ROM's WorldNumber is 0-based - so the label *is* the world: pipe 4
      // leads to World 4, pipe 3 to World 3 and pipe 2 to World 2, exactly as
      // in the original.  This clone carries level 1 of each of those worlds, so
      // the pipe loads it, the progression counters follow, and beating the
      // warped-to level hands over the way the title-screen selector does.
      id = LEVEL_FIRST[dest.world] && LEVEL_FIRST[dest.world][1];
      if (!id) { warpToOtherWorld(dest.world); return; }
      G.world = dest.world; G.level = 1;
    }
    G.fade = 24;                                    // the screen blanks
    startLevel(id, dest.page | 0);
  }

  // Defensive fallback for a pipe whose label names a world this clone does not
  // carry.  Only World 1's WarpZoneNumbers row (4/3/2) feeds a pipe here, and
  // changeArea resolves all three of those through LEVEL_FIRST, so this should
  // never be reached; if it ever is, the card shows the label as the world
  // number, the way the ROM's own display does (WorldNumber + 1 == label).
  function warpToOtherWorld(world) {
    G.mode = 'over';
    G.lines = ['WORLD ' + world + '-1',
               '',
               'NOT PART OF THIS CLONE'];
    G.messageX = 0; G.messageY = 88;
    G.overTimer = 420;
    G.resumeMusic = 0;
    A.stopMusic();
  }

  // ------------------------------------------------------- Bowser's bridge ---
  // HandleAxeMetatile (SMBDIS 13636): touching the axe takes the bridge away tile
  // by tile, Bowser goes down with it and the level is over.
  function checkAxe() {
    if (L.axeCol < 0 || G.axeHit) return;
    var p = G.player;
    var ax = L.axeCol * 16, ay = SMB.TILE_Y0 + L.axeRow * 16;
    if (p.x + 16 <= ax || p.x >= ax + 16) return;
    if (p.y + SMB.playerH(p) <= ay || p.y >= ay + 16) return;
    G.axeHit = 1;
    G.collapseCol = L.bridgeEnd;
    G.collapseTimer = 0;
    snd('breakBlock');
  }

  function bridgeStep() {
    if (!G.axeHit) return;
    if (++G.collapseTimer % 4) return;
    if (G.collapseCol >= L.bridge) {
      G.grid[L.bridgeRow][G.collapseCol] = '.';
      snd('breakBlock');
      G.collapseCol--;
      if (G.collapseCol < L.bridge) {
        // Bowser goes with the bridge, and the chain goes with him.
        for (var i = 0; i < G.entities.length; i++) {
          if (G.entities[i].kind === 'bowser') G.entities[i].state = 3;
        }
        if (L.chainRow >= 0) G.grid[L.chainRow][L.chainCol] = '.';
        // The bridge is gone and Bowser has gone with it, so the level is over.
        // Nothing else consumes G.endTimer on an area with no flagpole: the
        // flagpole levels end through starFlagTasks, and that only runs while
        // G.starTask is set, which 1-4 never sets.  Hand over to victoryStep.
        G.victoryTask = 1;
      }
    }
  }

  // The 1-4 finish.  The ROM does not use the flagpole sequence for the axe
  // level: HandleAxeMetatile (dis 13636) puts the game into VictoryMode
  // (SMBDIS 1112), whose five tasks are BridgeCollapse, SetupVictoryMode,
  // PlayerVictoryWalk, PrintVictoryMessages and PlayerEndWorld.  bridgeStep()
  // is the first of them; this runs the rest.  PlayerEndWorld would load
  // World 2-1, which is outside this clone, so it ends on worldEnd().
  function victoryStep() {
    if (G.victoryTask === 1) {                    // SetupVictoryMode
      G.victoryTask = 2;
      G.victoryTimer = 6 * 21;                     // the ROM's WorldEndTimer
      G.resumeMusic = 0;
      A.stopMusic();
      A.playMusic('clear');                         // EndOfCastleMusic
      return;
    }
    if (--G.victoryTimer <= 0) { G.victoryTask = 0; levelClear(); }
  }

  // ---------------------------------------------------- platforms and hazards --
  // SmallPlatformCollision / LargePlatformCollision: a platform is solid from
  // above only, and it carries Mario along with it.
  function ridePlatforms(p) {
    if (G.phase !== 'play') return;
    var ph = SMB.playerH(p);
    var feet = p.y + ph;
    for (var i = 0; i < G.entities.length; i++) {
      var e = G.entities[i];
      if (!SMB.CARRIES[e.kind]) continue;
      if (e8(p.ySpeed) < 0) continue;                    // rising: jump through
      if (p.x + 16 <= e.x || p.x >= e.x + e.w) continue;
      if (feet < e.y - 1 || feet > e.y + e.h + 8) continue;
      p.y = e.y - ph;
      p.ySpeed = 0; p.yMF = 0; p.yDummy = 0;
      p.state = 0; p.grounded = true;
      if (e.lastDx) { p.x += e.lastDx; p.xMF = 0; }
    }
  }

  // Fire bars, Bowser's flame, Bowser and the plants hurt on contact; a star makes
  // Mario immune to all of them.
  function hazardCheck(p) {
    if (G.phase !== 'play' || p.starTimer > 0 || p.injuryTimer > 0) return;
    if (G.subroutine !== 8) return;
    for (var i = 0; i < G.entities.length; i++) {
      var e = G.entities[i];
      if (!SMB.HURTS[e.kind]) continue;
      if (!touchesHazard(e, p)) continue;
      hurtPlayer();
      return;
    }
  }

  function touchesHazard(e, p) {
    if (e.kind === 'firebar') return fireBarHits(e, p);
    var ph = SMB.playerH(p);
    return !(e.x + e.w <= p.x || e.x >= p.x + 16 ||
             e.y + e.h <= p.y || e.y >= p.y + ph);
  }

  // The fire bar rotates about its hub, so Mario is hurt when his box overlaps the
  // segment the bar sweeps: the closest point on that segment is compared against
  // his box, expanded by the half thickness of the bar.
  function fireBarHits(e, p) {
    var a = e.angle * Math.PI / 8;
    var dx = Math.cos(a) * e.reach, dy = Math.sin(a) * e.reach;
    var ph = SMB.playerH(p);
    var len2 = dx * dx + dy * dy;
    var t = len2 ? ((p.x + 8 - e.hubX) * dx + (p.y + ph / 2 - e.hubY) * dy) / len2 : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    var cx = e.hubX + dx * t, cy = e.hubY + dy * t;
    return cx > p.x - 8 && cx < p.x + 24 && cy > p.y - 8 && cy < p.y + ph + 8;
  }

  // ------------------------------------------------------------- one frame --
  SMB.stepGame = function (inp) {
    G.frame++;
    G.noScroll = false;
    if (G.mode === 'title') { titleStep(inp); return; }

    if (G.mode === 'card') {
      if (--G.cardTimer <= 0) startLevel(G.cardArea, G.cardPage);
      return;
    }
    if (G.mode === 'over') {
      if (--G.overTimer <= 0) SMB.showTitle();
      return;
    }

    A.tick();
    if (G.paused) { if (G.pauseDelay > 0) G.pauseDelay--; return; }

    var p = G.player;
    G.lastInp = inp || NO_INPUT;

    // The auto-walk intro of World 1-2: the ROM walks Mario right for him until
    // he reaches the pipe, and the player only gets control of the level proper.
    if (G.autoWalk && G.phase === 'play') {
      G.lastInp = { left: false, right: true, down: false, a: false, b: false };
    }

    // ---- TimerControl.  While it counts down nothing else in the game moves:
    // every frame and interval timer is halted and RunNormalEnemies skips
    // EnemyMovementSubs entirely.  Each task hands control back at its own
    // TimerControl value (SMBDIS 5732/5744/5766).
    if (G.taskTimer > 0) {
      G.taskTimer--;
      var t = G.taskTimer;
      if (G.subroutine === 0x0a) {              // PlayerInjuryBlink
        if (t > 0xf0) return;                   // $ff..$f1: dead stop
        if (t === 0xf0) SMB.beginSizeChange(p); // $f0: PlayerInjuryBlink falls
                                                //   through into InitChangeSize
        if (t === 0xc8) endPlayerTask();        // $c8: control returns
      } else if (G.subroutine === 0x09) {       // PlayerChangeSize
        if (t === 0xf8) SMB.beginSizeChange(p); // $f8: Mario grows
        if (t === 0xc4) endPlayerTask();
        else return;                            // no control at all while growing
      } else if (G.subroutine === 0x0b) {       // PlayerDeath
        if (t >= 0xf0) return;                  // pause before the death hop
      }
    }

    if (G.phase === 'play') {
      runTimer();
      spawnEnemies();
      armWarps();
      checkScrollLocks();
      SMB.playerStep(p, G.lastInp, G);
      ridePlatforms(p);
      checkCoinTiles(p);
      if (p.state === 0) G.stompChain = 0;           // LandPlyr resets the chain
      if (p.y >= 256) pitFall();                     // PlayerHole
      else if (L.flagpoleCol >= 0) checkFlagpole();
      else if (L.waterExitCol >= 0) checkWaterEnd();
      checkPipeEntry();
      checkSidePipe();
      if (L.axeCol >= 0) checkAxe();
      hazardCheck(p);
    } else if (G.phase === 'pipe') {
      pipeStep();
    } else if (G.phase === 'dying') {
      deathStep();
    } else if (G.phase === 'flag') {
      flagSlide();
    } else if (G.phase === 'walk') {
      endWalk();
    }

    if (G.axeHit) bridgeStep();
    if (G.victoryTask) victoryStep();

    if (G.stompTimer > 0) G.stompTimer--;            // StompTimer is a frame timer
    tickCoinBricks();

    handleChangeSize(p);                             // HandleChangeSize (graphics side)

    scrollHandler();

    if (G.phase !== 'dying') SMB.stepEntities(G.entities, G);

    // PlayerEnemyCollision only runs every other frame, only while the player
    // control routine is the active task, and only while the player is above
    // y $d0 (CheckPlayerVertical, dis 11867).
    if (G.phase === 'play' && G.subroutine === 8 && (G.frame & 1) === 0 && p.y < 0xd0) {
      for (var i = 0; i < G.entities.length; i++) {
        var e = G.entities[i];
        // SMB.STOMPABLE (js/entities.js) is the list of enemies PlayerEnemyCollision
        // treats as a normal body.  'spiny' and 'hammer' are deliberately not on it:
        // they reach hazardCheck below instead, because EnemyStomped (SMBDIS 11439)
        // injures Mario on a Spiny whatever he does.
        if (SMB.STOMPABLE[e.kind] || e.kind === 'shell') {
          SMB.enemyTouchesPlayer(e, p, G);
        }
      }
      shellCollisions();
      touchItems(p);
    }

    if (G.starTask) starFlagTasks();
    if (G.fade > 0) G.fade--;
    maintainMusic();
  };
})();
