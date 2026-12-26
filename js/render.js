// ---------------------------------------------------------------------------
// Drawing.  Everything is rendered into a 256x240 buffer that is integer
// scaled onto the canvas, exactly like the NES frame.
//
// Screen layout (matches SMB1's nametable; nametable tiles are 8x8, the
// playfield metatiles are 16x16):
//   y  0..15  blank black rows 0-1
//   y  16..23 status-bar labels      (nametable row 2,  $2043 / $2052)
//   y  24..31 status-bar numbers     (nametable row 3,  $2062 / $206d / $207a)
//   y  32..239 playfield, 13 rows of 16-pixel metatiles (nametable row 4 on)
//   y 128     messages such as TIME UP / GAME OVER (nametable row 16, $220b)
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

SMB.SCREEN_W = 256;
SMB.SCREEN_H = 240;
SMB.HUD_H = 32;
SMB.TILE_Y0 = 32;

// Terrain character -> tile art name.
SMB.TILE_OF = {
  '#': 'GROUND', 'B': 'BRICK', 'Q': 'QBLOCK', 'S': 'SOLID',
  'p': 'PIPE_TL', 'P': 'PIPE_TR', 'l': 'PIPE_SL', 'r': 'PIPE_SR',
  'o': 'POLE_BALL', '|': 'POLE_SHAFT',
  'a': 'CASTLE_A', 'b': 'CASTLE_B', 'c': 'CASTLE_C', 'd': 'CASTLE_D',
  'e': 'CASTLE_E', 'f': 'CASTLE_F', 'X': 'CASTLE_DOOR',
  'u': 'USED',            // $c4 "empty block": a block that gave up its content
  // $52 ("breakable brick w/o line", the block CastleObject puts at the end of
  // the level) uses patterns $47 x4 - the very same CHR tiles as the castle
  // brick wall ($47 x4) - so it looks exactly like the castle.
  'k': 'CASTLE_C'
};

// Mario's colours, cycled while a star is active (SMB1 flashes through three
// sets; the exact NES colour sets are approximated here).
SMB.STAR_PALS = [
  null,
  ['#00b800', '#fcfcfc', '#ffa440'],
  ['#fcfcfc', '#0000bc', '#ffa440']
];

(function () {
  var R = SMB.R = { canvas: null, ctx: null, scale: 1, font: {}, star: {}, sky: null };

  R.init = function (canvas) {
    R.canvas = canvas;
    canvas.width = SMB.SCREEN_W;
    canvas.height = SMB.SCREEN_H;
    R.ctx = canvas.getContext('2d');
    R.ctx.imageSmoothingEnabled = false;
    R.sky = SMB.PAL[0];
    buildFont();
    buildStarSprites();
    // 1-ups look like the power-up mushroom but green, as they do in the game.
    var gp = SMB.SPR_PAL.slice();
    gp[10] = '#0d9300';
    gp[12] = '#064a00';
    SMB.SPR_IMG.MUSHROOM_1UP = SMB.artCanvas(SMB.SPR_ART.MUSHROOM, 16, gp);
    R.fit();
  };

  // Largest integer scale that fits the available area.
  R.fit = function () {
    var host = R.canvas.parentNode || document.body;
    var aw = (host.clientWidth || window.innerWidth) - 8;
    var ah = (host.clientHeight || window.innerHeight) - 8;
    var s = Math.max(1, Math.floor(Math.min(aw / SMB.SCREEN_W, ah / SMB.SCREEN_H)));
    if (s !== R.scale) {
      R.scale = s;
      R.canvas.style.width = (SMB.SCREEN_W * s) + 'px';
      R.canvas.style.height = (SMB.SCREEN_H * s) + 'px';
    }
  };

  function buildFont() {
    R.font = {};
    for (var ch in SMB.FONT) {
      var rows = SMB.FONT[ch];
      var c = document.createElement('canvas');
      c.width = SMB.FONT_PITCH; c.height = 8;
      var g = c.getContext('2d');
      g.fillStyle = SMB.PAL[6];
      for (var y = 0; y < 7; y++) {
        for (var x = 0; x < 5; x++) {
          if (rows[y] & (0x10 >> x)) g.fillRect(x, y, 1, 1);
        }
      }
      R.font[ch] = c;
    }
  }

  function buildStarSprites() {
    R.star = [{}, {}, {}];
    for (var name in SMB.SPR_ART) {
      if (name !== 'SMALL_STAND' && name.indexOf('SMALL_') !== 0 && name.indexOf('BIG_') !== 0) continue;
      var m = SMB.SPR_META[name];
      for (var v = 0; v < 3; v++) {
        var alt = SMB.STAR_PALS[v];
        if (!alt) { R.star[v][name] = SMB.SPR_IMG[name]; continue; }
        var pal = SMB.SPR_PAL.slice();
        pal[0] = alt[0]; pal[1] = alt[1]; pal[2] = alt[2];
        R.star[v][name] = SMB.artCanvas(SMB.SPR_ART[name], m[0], pal);
      }
    }
  }

  // ---- sprites ------------------------------------------------------------
  // SPR_META[name] = [w, h, dx, dy]: dx offsets the tight crop inside the
  // 16-pixel-wide logical box (measured for right-facing art).
  function drawSprite(img, m, name, x, y, flip) {
    var ctx = R.ctx;
    var w = m[0], h = m[1];
    var dx = flip ? 16 - m[2] - w : m[2];
    if (flip) {
      ctx.save();
      ctx.translate(x + dx + w, y + m[3]);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(img, x + dx, y + m[3]);
    }
  }

  function sprite(name, x, y, flip) {
    var img = SMB.SPR_IMG[name] || SMB.SPR_IMG2[name];
    if (img) drawSprite(img, SMB.SPR_META[name], name, x, y, flip);
  }
  R.sprite = sprite;

  // The fire bar is one CHR pattern spun about its hub.  Rotating it in the canvas
  // would need a transform the headless harness does not have, so the sixteen
  // angles are pre-rendered once, here, by sampling the source pixels.
  var FIREBAR_ANGLES = null;
  function firebarAngles() {
    if (FIREBAR_ANGLES) return FIREBAR_ANGLES;
    FIREBAR_ANGLES = [];
    var src = SMB.SPR_IMG2 && SMB.SPR_IMG2.FIREBAR;
    if (!src) return FIREBAR_ANGLES;
    var w = src.width, h = src.height;
    for (var i = 0; i < 16; i++) {
      var a = i * Math.PI / 8;
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var g = c.getContext('2d');
      var out = g.createImageData(w, h);
      var sd = src.getContext('2d').getImageData(0, 0, w, h).data;
      var d = out.data;
      var cos = Math.cos(a), sin = Math.sin(a);
      var cx = w / 2, cy = h / 2;
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
          var sx = Math.round(cx + cos * dx + sin * dy - 0.5);
          var sy = Math.round(cy - sin * dx + cos * dy - 0.5);
          if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          var s = (sy * w + sx) * 4, o = (y * w + x) * 4;
          d[o] = sd[s]; d[o + 1] = sd[s + 1]; d[o + 2] = sd[s + 2]; d[o + 3] = sd[s + 3];
        }
      }
      g.putImageData(out, 0, 0);
      FIREBAR_ANGLES.push(c);
    }
    return FIREBAR_ANGLES;
  }

  // The bar is drawn twice along its own axis so that it reaches as far as the
  // original's eight fireballs; the two copies are offset by the pattern's own
  // repeat, which keeps the chain unbroken.
  function drawFirebar(e, game) {
    var angles = firebarAngles();
    if (!angles.length) return;
    var img = angles[e.angle & 15];
    var w = img.width, h = img.height;
    var x = Math.round(e.hubX - game.camX - w / 2);
    var y = Math.round(e.hubY - h / 2);
    R.ctx.drawImage(img, x, y);
  }

  // ---- background ---------------------------------------------------------
  // Every area draws the same tile graphics in its own palette row: the terrain
  // images come from the area that is being played (js/level.js builds one set
  // per kind), so an underground brick and a castle brick are the same CHR data
  // in different colours, exactly as the NES does it.
  function drawScenery(game) {
    var ctx = R.ctx;
    var map = game.area.sceneryMap;
    var tiles = game.area.tiles;
    var c0 = Math.floor(game.camX / 16), c1 = c0 + 17;
    for (var c = c0; c <= c1; c++) {
      if (c < 0) continue;
      for (var r = 0; r < 11; r++) {
        var name = map[c + ',' + r];
        if (!name) continue;
        var img = tiles[name];
        if (img) ctx.drawImage(img, c * 16 - game.camX, SMB.TILE_Y0 + r * 16);
      }
    }
  }

  function drawTerrain(game) {
    var ctx = R.ctx, g = game.area.grid, tiles = game.area.tiles;
    // The water kind remaps the surface tile ('/' -> open-water wave crests);
    // every other kind uses the global character -> art table.
    var ofst = (SMB.TILE_OF_KIND && SMB.TILE_OF_KIND[game.area.kind]) || SMB.TILE_OF_ALL;
    var c0 = Math.floor(game.camX / 16), c1 = c0 + 17;
    for (var r = 0; r < game.area.rows; r++) {
      for (var c = c0; c <= c1; c++) {
        if (c < 0 || c >= game.area.cols) continue;
        var name = ofst[g[r][c]];
        if (!name) continue;
        var img = tiles[name];
        if (img) ctx.drawImage(img, c * 16 - game.camX, SMB.TILE_Y0 + r * 16);
      }
    }
  }

  // The numbers printed above the three warp-zone pipes at the end of 1-2
  // (WarpZoneNumbers): 4, 3 and 2 from left to right, each over its pipe.
  // level.js folds each pipe's two tile columns into one spot, so one number
  // is printed per pipe, centred over its 32-pixel width.
  function drawWarpLabels(game) {
    var spots = game.area.warpLabelSpots;
    if (!spots) return;
    for (var i = 0; i < spots.length; i++) {
      var c = spots[i][0];
      if (c * 16 < game.camX - 16 || c * 16 > game.camX + 256) continue;
      drawText('' + spots[i][1], c * 16 - game.camX + 12, SMB.TILE_Y0 + 5 * 16, false);
    }
  }

  // ---- entities -----------------------------------------------------------
  function entitySprite(e, game) {
    var x = e.x - game.camX, y = e.y;
    switch (e.kind) {
      case 'goomba':
        // The buzzy beetle is a goomba body in a beetle's shell: same walking,
        // stomping and shell behaviour, different art.
        if (e.buzzy) {
          if (e.state >= 1) return sprite('BUZZY_FLAT', x, y + 8, false);
          return sprite('BUZZY', x, y, false);
        }
        if (e.state === 2) return sprite('GOOMBA_FLAT', x, y + 8, false);
        if (e.state === 1) return sprite('GOOMBA_FLAT', x, y + 8, false);
        return sprite(e.frame ? 'GOOMBA2' : 'GOOMBA1', x, y, false);
      case 'koopa':
        if (e.state >= 1) return sprite(e.red ? 'SHELL_R' : 'SHELL', x, y + 5, false);
        return sprite(e.frame ? (e.red ? 'KOOPA_R2' : 'KOOPA2')
                             : (e.red ? 'KOOPA_R1' : 'KOOPA1'), x, y - 5, e.dir === 2);
      case 'paratroopa':
        if (e.state >= 1) return sprite('SHELL_R', x, y + 5, false);
        return sprite(e.frame ? 'PTROOPA2' : 'PTROOPA1', x, y, e.dir === 2);
      case 'ptroopaFly':
        // The flying paratroopa of 7-3: the same wings, wavy flight path.
        if (e.state >= 1) return sprite('SHELL_R', x, y + 5, false);
        return sprite(e.frame ? 'PTROOPA2' : 'PTROOPA1', x, y, e.dir === 2);
      case 'podoboo':
        return sprite('PODOBOO', x, y, e.dir === 2);
      case 'bloober':
        return sprite('BLOOVER', x, y, e.dir === 2);
      case 'cheep':
        return sprite('CHEEP', x, y, e.dir === 2);
      case 'bulletBill':
        return sprite('BULLETBILL', x, y, e.dir === 2);
      // The enemies Worlds 2-4 add.  The green paratroopa jumper and the hammer
      // bro stand on the ground, so their feet sit on the tile row below them;
      // Lakitu and the Spiny egg hang in the air, so they are drawn at y.
      case 'ptroopaJump':
        return sprite('PTROOPA_JUMP', x, y, e.dir === 2);
      case 'hammerBro':
        return sprite('HAMMER_BRO', x, y - 2, e.dir === 2);
      case 'hammer':
        return sprite('HAMMER', x, y, e.spin & 1);
      case 'lakitu':
        return sprite('LAKITU', x, y - 8, e.dir === 2);
      case 'spiny':
        return sprite('SPINY', x, y, e.dir === 2);
      case 'platform':
        return sprite('PLAT_SIDE', x, y, false);
      case 'firebar':
        drawFirebar(e, game);
        return;
      case 'flame':
        return sprite('FLAME', x, y, e.dir === 2);
      case 'bowser':
        return sprite('BOWSER', x, y, e.dir === 2);
      case 'shell':
        return sprite('SHELL', x, y + 5, false);
      case 'mushroom':
        return sprite(e.oneUp ? 'MUSHROOM_1UP' : 'MUSHROOM', x, y, false);
      case 'star':
        return sprite('STAR', x, y, false);
      case 'coin':
        return sprite('COIN' + (e.frame + 1), x, y, false);
      case 'debris':
        return sprite(e.piece ? 'DEBRIS2' : 'DEBRIS1', x, y, false);
      case 'firework':
        return sprite('FIREWORK' + (e.frame + 1), x, y, false);
      case 'flag':
        var img = SMB.SPR[e.starry ? 'STAR_FLAG' : 'POLE_FLAG'];
        if (img) R.ctx.drawImage(img, x, y);
        return;
      case 'floater':
        drawText(e.text, x, y, false);
        return;
    }
  }

  // ---- player -------------------------------------------------------------
  // ChangeSizeOffsetAdder (dis 14687): which of the ten grow/shrink poses is
  // drawn.  $00 is an ordinary pose, $01 and $02 are the in-between poses that
  // make Mario look like he is flicking between the two sizes.
  var CSZ_ADDER = [0, 1, 0, 1, 0, 1, 2, 0, 1, 2];

  function marioSprite(p, game) {
    var dead = p.state === 3;

    // Blink while recovering from an injury: PlayerGfxHandler simply skips the
    // player sprite on every other frame while InjuryTimer counts down.
    if (p.injuryTimer > 0 && !dead && (game.frame & 1)) return;

    var sz = p.size;
    if (p.changeSize && CSZ_ADDER[p.animCtrl] !== 0) sz = 1 - sz;
    var crouch = (sz === 0) ? p.crouch : 0;

    var name;
    if (dead) name = 'SMALL_DIE';
    else if (p.state === 1 || p.state === 2) name = (sz === 0 ? 'BIG_JUMP' : 'SMALL_JUMP');
    else if (crouch) name = 'BIG_DUCK';
    else if (p.xAbs >= SMB.PHYS.skidSpeed && p.movingDir !== p.facing) name = (sz === 0 ? 'BIG_SKID' : 'SMALL_SKID');
    else if (p.xAbs === 0) name = (sz === 0 ? 'BIG_STAND' : 'SMALL_STAND');
    else name = (sz === 0 ? 'BIG_WALK' : 'SMALL_WALK') + (p.walkFrame + 1);

    // Feet stay on the ground whatever size is being drawn.
    var x = p.x - game.camX;
    var feet = p.y + SMB.playerH(p);
    var y = crouch ? feet - SMB.SPR_META.BIG_DUCK[1] : feet - SMB.SPR_META[name][1];

    var variant = 0;
    if (!dead && p.starTimer > 0) variant = 1 + ((game.frame >> 2) % 2);
    var img = R.star[variant][name];
    var meta = SMB.SPR_META[name];
    if (!img) return;
    drawSprite(img, meta, name, x, y, p.facing === 2);
  }

  // ---- text ---------------------------------------------------------------
  function drawText(str, x, y, center) {
    var ctx = R.ctx;
    var w = str.length * SMB.FONT_PITCH;
    if (center) x -= w / 2;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      var g = R.font[ch] || R.font[' '];
      ctx.drawImage(g, x + i * SMB.FONT_PITCH, y);
    }
  }
  R.text = drawText;

  // The title-screen level selector's arrows: chunky pixel triangles drawn with
  // fillRect rows, the same 7-pixel height as the font glyphs.  `right` picks
  // which way the arrow points; the widest row is 4 pixels so the shape reads
  // as an arrowhead at any integer scale.
  function drawArrow(x, y, right) {
    var ctx = R.ctx;
    var widths = [1, 2, 3, 4, 3, 2, 1];
    ctx.fillStyle = SMB.PAL[6];
    for (var row = 0; row < 7; row++) {
      var w = widths[row];
      if (right) ctx.fillRect(x, y + row, w, 1);
      else ctx.fillRect(x + 7 - w, y + row, w, 1);
    }
  }

  // The ROM prints every status-bar number as a fixed-width field of BCD
  // digits.  UpdateNumber (dis 7113) then blanks only the single most
  // significant slot of the *last* field written; because the score is always
  // the last field printed (dis 1500 and 10516), only the score loses its
  // leading zero - the coin tally and the game timer keep theirs ("00", "099").
  function digits(n, len) {
    var s = '' + Math.min(Math.max(n, 0), 999999);
    while (s.length < len) s = '0' + s;
    return s.slice(-len);
  }

  function scoreText(n) {
    var s = digits(n, 6);
    return (s.charAt(0) === '0' ? ' ' : s.charAt(0)) + s.slice(1);
  }

  function drawHud(game) {
    var ctx = R.ctx;
    // The status band is not a separate colour on the NES: it is the area's
    // universal background showing through (sky blue overworld, black
    // underground and in a castle, light lavender in the water levels - see
    // .smb_research/tmp/ref_2-2.png).  Only the title and the level-start
    // card sit on black.
    ctx.fillStyle = (game.area && (game.mode === 'play' || game.mode === 'over'))
      ? (SMB.TILE_BG[game.area.kind] || SMB.PAL[1]) : SMB.PAL[1];
    ctx.fillRect(0, 0, SMB.SCREEN_W, SMB.HUD_H);
    if (game.mode === 'title') return;

    // Top status line: TopStatusBarLine (dis 1638) puts "MARIO" at nametable
    // $2043 (row 2, cols 3-7) and "WORLD  TIME" at $2052 (row 2, cols 18-28).
    // SMB1 has no lives counter in the status bar at all - lives are shown only
    // on the level-start card.
    drawText('MARIO', 24, 16);
    drawText('WORLD', 144, 16);
    drawText('TIME', 200, 16);

    // Bottom status line (dis 1499-1527, StatusBarData dis 2524): score at
    // $2062 (row 3, cols 2-7); the coin icon at col 11 and the 'x' at col 12
    // come from the static text at $2068; the tally itself at $206d
    // (cols 13-14); "1-1" at $2073 (cols 19-21); timer at $207a (cols 26-28).
    // WriteBottomStatusLine only prints score, coins and world, which is why
    // the TIME field is blank on the level-start card.
    drawText(scoreText(game.score), 16, 24);
    var cf = 'COIN' + (1 + ((game.frame >> 3) % 4));
    sprite(cf, 88, 23, false);
    drawText('x', 96, 24);
    drawText(digits(game.coins, 2), 104, 24);
    drawText(game.levelName || '1-1', 152, 24);
    if (game.mode !== 'card') drawText(digits(game.timer, 3), 208, 24);

    if (game.message) drawText(game.message, game.messageX, game.messageY, false);
    if (game.lines) {
      for (var li = 0; li < game.lines.length; li++) {
        if (game.lines[li]) drawText(game.lines[li], 128, game.messageY + li * 16, true);
      }
    }
  }

  // ---- frame --------------------------------------------------------------
  R.draw = function (game) {
    var ctx = R.ctx;
    if (game.mode === 'title') {
      ctx.fillStyle = SMB.PAL[1];
      ctx.fillRect(0, 0, SMB.SCREEN_W, SMB.SCREEN_H);
      drawText('SUPER MARIO BROS.', 72, 48, false);
      // Level select: LEFT/RIGHT (keyboard arrows, or the pad's own arrow
      // buttons) cycle SMB.SELECT_LIST; ENTER, A or a tap starts the selection.
      var sel = SMB.SELECT_LIST[game.selIndex] || { name: '1-1' };
      var label = 'WORLD  ' + sel.name;
      var lw = label.length * SMB.FONT_PITCH;
      var lx = Math.round((SMB.SCREEN_W - (lw + 22)) / 2);
      drawArrow(lx, 72, false);
      drawText(label, lx + 11, 72, false);
      drawArrow(lx + 11 + lw + 4, 72, true);
      if (SMB.TOUCH && SMB.TOUCH.isShowing()) {
        // The on-screen pad labels itself, so the hint only has to say where to
        // start from rather than spelling out the keyboard.
        drawText('TAP A OR PRESS START', 56, 128, false);
        drawText('TAP THE PICTURE TO PLAY', 40, 144, false);
        drawText('T = SHOW/HIDE BUTTONS', 56, 160, false);
      } else {
        drawText('ARROWS/WASD  MOVE', 64, 112, false);
        drawText('Z X SPACE   JUMP', 64, 128, false);
        drawText('C/SHIFT     RUN', 64, 144, false);
        drawText('ENTER       PAUSE', 64, 160, false);
      }
      drawText('LEFT/RIGHT CHOOSE LEVEL', 128, 176, true);
      drawText('PRESS ENTER', 88, 192, false);
      if (game.muted) drawText('M   SOUND OFF', 64, 208, false);
      else drawText('M   SOUND ON', 64, 208, false);
      drawHud(game);
      return;
    }
    if (game.mode === 'card') {
      ctx.fillStyle = SMB.PAL[1];
      ctx.fillRect(0, 0, SMB.SCREEN_W, SMB.SCREEN_H);
    } else if (game.fade > 0) {
      // ChangeArea blanks the screen while the next area is loaded.
      ctx.fillStyle = SMB.PAL[1];
      ctx.fillRect(0, 0, SMB.SCREEN_W, SMB.SCREEN_H);
      drawHud(game);
      return;
    } else {
      ctx.fillStyle = (game.area && SMB.TILE_BG[game.area.kind]) || R.sky;
      ctx.fillRect(0, 0, SMB.SCREEN_W, SMB.SCREEN_H);
      drawScenery(game);
      drawWarpLabels(game);
      // Player_SprAttrib d5 (set by InCastle) gives Mario the background
      // priority bit, which is what makes him look like he is walking inside
      // the castle: the terrain is drawn over him instead of under him.
      var inside = game.player && game.player.inCastle;
      if (inside && !game.playerGone) marioSprite(game.player, game);
      drawTerrain(game);
      for (var i = 0; i < game.entities.length; i++) entitySprite(game.entities[i], game);
      if (!game.playerGone && !inside) marioSprite(game.player, game);
    }
    drawHud(game);
    if (game.mode === 'card') {
      // WorldLivesDisplay (dis 1646-1652).  "WORLD  - " is written to $214b
      // (nametable row 10, cols 11-19) and the numbers overwrite the blanks
      // around the dash - world at col 17, level at col 19 (dis 1732-1737) -
      // giving "WORLD 1-1" from x = 88.  The lives line comes from $21cd
      // (row 14, cols 13-19): the 'x' sits at col 15 and NumberofLives + 1 at
      // col 18 (dis 1723-1731; 10+ lives swap in a crown tile at col 17).
      // DrawPlayer_Intermediate (dis 14536) draws small Mario at x = $60,
      // y = $58, i.e. x = 96, y = 88.
      drawText('WORLD', 88, 80, false);
      drawText(game.levelName || '1-1', 136, 80, false);
      sprite('SMALL_STAND', 96, 88, false);
      drawText('x', 120, 112, false);
      drawText('' + Math.min(game.lives, 9), 144, 112, false);
    }
  };
})();
