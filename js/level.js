// ---------------------------------------------------------------------------
// Area loading: js/areas.js holds every World 1 area exactly as the original
// level loader (ProcessAreaData and its object renderers, transliterated in
// tools/decode_level.py) writes it into the nametable buffer.  This file turns
// one of those areas into the mutable level the engine plays, and builds the
// tile and sprite art each kind of area draws with.
//
// The playfield is a 13-row x N-column tile buffer.  Buffer row r covers
// screen y = 32 + 16r .. 47 + 16r (rows 0..12); the 0..31 band is the status
// bar.  Ground therefore sits in rows 11 and 12.
//
// Terrain characters (the same characters tools/compare_level.py maps ROM
// metatiles to):
//   . empty        # ground ($54)          B brick ($51)          Q ? block
//   S solid block  H hidden 1-up (drawn blank)
//   u used block ($c4): what a ? block, a hidden block or a brick that holds
//                        an item turns into after being bonked - still solid
//   k brick without the top seam ($52), the block CastleObject writes at the
//     end of a level to stop Mario; K castle block ($62)
//   p/P pipe top left/right    l/r pipe shaft left/right
//   7 8 9 / 4 5 6 sideways pipe top/bottom left-right-centre
//   o flagpole ball   | flagpole shaft
//   a..f castle wall tiles     X castle door
//   $ coin metatile ($c2): not solid; collected the moment Mario's box
//                          overlaps it (CheckForCoinMTiles -> HandleCoinMetatile)
//   [ = ] mushroom/tree ledge, : its trunk (the trunk is *not* solid)
//   M Bowser's bridge   y the chain   A the axe   / ~ lava
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

(function () {
  // The solidity of every metatile, taken from tools/decode_level.py's own
  // `solid` grid, which is what its transliteration of ChkFootMTile/ChkPBtm
  // produces for the real level data.  Note that the flagpole shaft and ball
  // are *not* in it (Mario climbs the pole instead of colliding with it) and
  // neither is a tree trunk, lava, or the chain on Bowser's bridge.
  //
  // '$' (the coin metatile $c2) and 'A' (the axe $c5) are deliberately *not*
  // solid: the original collects a coin the moment Mario's box touches it
  // (CheckForCoinMTiles -> HandleCoinMetatile, SMBDIS 12371/12122 - see
  // checkCoinTiles in js/game.js) and fires the axe through its foot check
  // (ChkFootMTile compares the metatile under Mario's feet with $c5), so in
  // both cases Mario passes through instead of bumping.  Making them solid
  // here would turn every free-standing coin into an invisible wall and would
  // make 1-4 impossible to finish: checkAxe's box overlap could then never
  // happen, because collision resolution always pushes Mario out of a solid.
  // 'G' (the water levels' terrain metatile), 'm' (the 2-3/7-3 bridge) and
  // '{'/'}' (the 4-3 mushroom ledges) are solid too; the ROM's block buffer
  // has them all in it.
  var SOLIDCH = '#BQSpPrulkHKM=[]456789Gm{}';
  var SOLID = SMB.SOLID = {};
  for (var i = 0; i < SOLIDCH.length; i++) SOLID[SOLIDCH.charAt(i)] = 1;

  // What a bonk does to each kind of block.  'A' is the axe, which is not a
  // block at all: standing on it starts the bridge collapse (HandleAxeMetatile).
  SMB.COINCH = '$';

  var art = {}, ofs = {};
  for (var n in SMB.TILE_ART) art[n] = SMB.TILE_ART[n];
  for (var n2 in SMB.TILE_ART2) art[n2] = SMB.TILE_ART2[n2];
  if (SMB.TILE_ART3) for (var n3 in SMB.TILE_ART3) art[n3] = SMB.TILE_ART3[n3];
  for (var c in SMB.TILE_OF) ofs[c] = SMB.TILE_OF[c];
  for (var c2 in SMB.TILE_OF2) ofs[c2] = SMB.TILE_OF2[c2];
  if (SMB.TILE_OF3) for (var c3 in SMB.TILE_OF3) ofs[c3] = SMB.TILE_OF3[c3];
  SMB.TILE_ALL = art;
  SMB.TILE_OF_ALL = ofs;

  // The NES draws the *same* tile graphics with a different palette row
  // underground and in a castle, which is exactly what SMB.PALS records.
  SMB.buildAreaArt = function () {
    SMB.TILE_K = {};
    for (var kind in SMB.PALS) {
      var pal = SMB.PAL.slice();
      for (var idx in SMB.PALS[kind]) pal[+idx] = SMB.PALS[kind][idx];
      var set = SMB.TILE_K[kind] = {};
      for (var name in art) set[name] = SMB.artCanvas(art[name], 16, pal);
    }
    // Per-kind terrain-character remaps (js/art3.js's TILE_OF_KIND3): the
    // water kind draws the surface tile as open-water wave crests instead of
    // the lava-top tile, which the per-index palette override cannot express.
    SMB.TILE_OF_KIND = {};
    if (SMB.TILE_OF_KIND3) {
      for (var kind3 in SMB.TILE_OF_KIND3) {
        var t3 = {};
        for (var c4 in ofs) t3[c4] = ofs[c4];
        for (var c5 in SMB.TILE_OF_KIND3[kind3]) t3[c5] = SMB.TILE_OF_KIND3[kind3][c5];
        SMB.TILE_OF_KIND[kind3] = t3;
      }
    }
    // Guard against a terrain character with no art or no solidity entry.
    // 'H' is the hidden 1-up block: the original writes it as a blank
    // metatile (ChkInvisibleMTiles finds it in the block buffer, the screen
    // shows nothing), so having no art for it is correct.
    var miss = {};
    for (var id in SMB.AREAS) {
      var a = SMB.AREAS[id];
      for (var r = 0; r < a.rows; r++) {
        for (var col = 0; col < a.cols; col++) {
          var ch = a.terrain[r].charAt(col);
          if (ch === '.' || ch === 'H') continue;
          if (!ofs[ch]) miss['art ' + ch + ' in ' + id] = 1;
          if (!SOLID[ch] && !OPEN_OK[ch]) miss['solid? ' + ch + ' in ' + id] = 1;
        }
      }
    }
    SMB.AREA_MISSING = Object.keys(miss).sort();
  };

  // The sprites World 1-2, 1-3 and 1-4 add.  Art rows are the same base-62
  // palette indices js/sprites.js uses, so SMB.SPR_PAL2 (which is SMB.SPR_PAL
  // with the extra NES colours those maps need appended) is their palette.
  //
  // SMB.SPR_SWAP borrows art js/sprites.js already has with one palette slot
  // recoloured, which is what the NES does with a red koopa: the very same
  // CHR tiles with another palette row (InitRedKoopa, enemy id $03).
  var CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

  SMB.buildSprites2 = function () {
    SMB.SPR_IMG2 = {};
    // The renderer looks sprite metadata up by name, so the extra kinds live in
    // the same table as the World 1-1 ones.
    for (var m in SMB.SPR_META2) SMB.SPR_META[m] = SMB.SPR_META2[m];
    for (var name in SMB.SPR_ART2) {
      var pal = SMB.SPR_PAL2.slice();
      SMB.SPR_IMG2[name] = SMB.artCanvas(SMB.SPR_ART2[name], SMB.SPR_META2[name][0], pal);
    }
    for (var sw in SMB.SPR_SWAP) {
      var s = SMB.SPR_SWAP[sw];
      var base = SMB.SPR_ART[s.art];
      if (!base) continue;
      var pal2 = SMB.SPR_PAL.slice();
      for (var ch in s.pal) {
        var slot = CHARS.indexOf(ch);            // 'B' -> palette slot 11
        if (slot >= 0) pal2[slot] = s.pal[ch];
      }
      SMB.SPR_IMG2[sw] = SMB.artCanvas(base,
                                       (SMB.SPR_META[s.art] || [16, 16])[0], pal2);
    }
  };

  // Characters that are deliberately not solid: background decoration and the
  // flagpole, which HandleClimbing deals with rather than the collision code.
  var OPEN_OK = { '|': 1, 'o': 1, ':': 1, '/': 1, '~': 1, 'y': 1, 'H': 1,
                  'a': 1, 'b': 1, 'c': 1, 'd': 1, 'e': 1, 'f': 1, 'X': 1,
                  '$': 1, 'A': 1,
                  // Decoration only: the ropes and pulleys of the balance
                  // platform levels, the fences, trees and treetops, the 4-3
                  // stems and the 2-3/7-3 handrails, and the water levels'
                  // seaweed.  None of them collides with Mario.
                  '!': 1, '"': 1, '(': 1, ')': 1, '-': 1, 'N': 1, 'Y': 1,
                  't': 1, 'i': 1, 'n': 1, 'v': 1 };

  // A fresh, mutable copy of one decoded area.
  SMB.loadArea = function (id) {
    var src = SMB.AREAS[id], a = {}, k;
    if (!src) throw new Error('no such area: ' + id);
    for (k in src) if (k !== 'terrain') a[k] = src[k];
    a.id = id;
    a.bonus = id.indexOf('bonus') >= 0;
    a.grid = [];
    for (var r = 0; r < src.rows; r++) a.grid.push(src.terrain[r].split(''));
    a.content = {};
    for (k in src.content) a.content[k] = src.content[k];
    a.tiles = SMB.TILE_K[a.kind];
    a.bg = SMB.TILE_BG[a.kind] || SMB.PAL[0];

    // The water levels end at the exit pipe standing at their right edge
    // (WaterArea2 in the ROM): swimming into it hands the level on, the way
    // the original does.  Record the pipe's column once, at load time.
    a.waterExitCol = -1;
    if (a.kind === 'water') {
      for (var wr = 0; wr < a.rows; wr++) {
        for (var wc2 = a.cols - 1; wc2 >= 0; wc2--) {
          if (a.grid[wr][wc2] === 'p' && wc2 > a.waterExitCol) a.waterExitCol = wc2;
        }
      }
    }

    // Scenery in js/areas.js is keyed by the absolute column the original
    // writes it in, so no period is needed; the 1-1-only copy of this data
    // (js/level.js before it became a loader) stored one page of it and let
    // the period repeat it.
    a.sceneryMap = {};
    for (var i = 0; i < a.scenery.length; i++) {
      var s = a.scenery[i];
      a.sceneryMap[(a.sceneryPeriod ? s[0] % a.sceneryPeriod : s[0]) + ',' + s[1]] = s[2];
    }

    // Enterable pipes, keyed "col,row" of the pipe top, for HandlePipeEntry.
    a.enter = {};
    for (var p = 0; p < a.enterPipes.length; p++) {
      var e = a.enterPipes[p];
      a.enter[e[0] + ',' + e[1]] = 1;
    }

    // Warp-zone pipes: the pipes that stand in the locked-off alcove at the
    // end of 1-2 (js/areas.js gives the columns in `warpCols` when the area
    // has `warpLabels`).  HandlePipeEntry only takes its warp branch for these,
    // and the number printed above a pipe is what picks the destination world:
    // WarpZoneNumbers (SMBDIS 8021) holds 4/3/2 for World 1, and the pipe Mario
    // stands in front of decides which of the three he gets.
    a.warpCols = {};
    a.warpPipeLabels = {};
    a.warpLabelSpots = null;
    if (a.warpLabels) {
      var cols = [];
      for (var w = 0; w < a.enterPipes.length; w++) {
        var wc = a.enterPipes[w];
        if (wc[0] >= a.scrollLocks[0] && cols.indexOf(wc[0]) < 0) cols.push(wc[0]);
      }
      cols.sort(function (m, n) { return m - n; });
      // A warp pipe is two tiles wide, so its two columns share one label: fold
      // each (c, c+1) pair into a single pipe before matching it to a number.
      var pipes = [];
      for (var ci = 0; ci < cols.length; ci++) {
        if (pipes.length && cols[ci] === pipes[pipes.length - 1] + 1) continue;
        pipes.push(cols[ci]);
      }
      a.warpLabelSpots = [];
      for (var pi = 0; pi < pipes.length; pi++) {
        var lab = a.warpLabels[pi] || 0;
        a.warpCols[pipes[pi]] = 1;
        a.warpCols[pipes[pi] + 1] = 1;
        a.warpPipeLabels[pipes[pi]] = lab;
        a.warpPipeLabels[pipes[pi] + 1] = lab;
        a.warpLabelSpots.push([pipes[pi], lab]);
      }
    }

    // Side pipes (IntroPipe/ExitPipe): the mouth Mario walks *into* from the
    // left, keyed by the column of its leftmost tile.  js/areas.js lists every
    // tile of a pipe with `offset` counting down to 0, so offset 3 is the
    // mouth tile ('7' over '4').
    a.sideExit = {};
    a.side = [];
    for (var q = 0; q < a.sidePipes.length; q++) {
      var sp = a.sidePipes[q];
      a.sideExit[sp.col] = sp;
      if (sp.offset !== 3) continue;
      var row = -1;
      for (var rr = 0; rr < a.rows; rr++) {
        if (a.grid[rr][sp.col] === '7') { row = rr; break; }
      }
      if (row >= 0) a.side.push({ col: sp.col, row: row, name: sp.name });
    }

    // Bowser's bridge: the axe metatile HandleAxeMetatile looks for, and the
    // chain that goes with it.
    a.axeRow = -1;
    if (a.axeCol >= 0) {
      for (var ar = 0; ar < a.rows; ar++) {
        if (a.grid[ar][a.axeCol] === 'A') { a.axeRow = ar; break; }
      }
    }
    a.chainRow = -1;
    if (a.chainCol >= 0) {
      for (var cr = 0; cr < a.rows; cr++) {
        if (a.grid[cr][a.chainCol] === 'y') { a.chainRow = cr; break; }
      }
    }

    // Bowser's bridge: the row the 'M' tiles sit in, which is what the axe
    // collapse erases one tile at a time.
    a.bridgeRow = -1;
    if (a.bridge >= 0) {
      for (var br = 0; br < a.rows; br++) {
        if (a.grid[br][a.bridge] === 'M') { a.bridgeRow = br; break; }
      }
    }
    return a;
  };
})();
