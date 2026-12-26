// ---------------------------------------------------------------------------
// The water levels, the decoration tiles Worlds 2-8 add and the enemies those
// worlds introduce.  js/art2.js is generated from the World 1 reference maps
// and only knows the ground / underground / castle palette rows; the NES gives
// the water levels their own background palette row (WaterPaletteData,
// SMBDIS 2238), and the rope / fence / tree / bridge tiles of the later
// worlds have no World 1 art to lift, so everything new lives here, hand
// authored in the same base-62 character scheme the rest of the art uses.
//
// Load order: after js/art2.js (it extends SMB.TILE_BG / SMB.PALS) and before
// js/level.js (whose loader merges SMB.TILE_ART3 / SMB.TILE_OF3 at load time).
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

// ---------------------------------------------------------------------------
// Water palette.
//
// The reference frame of the original 2-2 (.smb_research/tmp/ref_2-2.png)
// shows the water levels drawn with: a light-lavender universal background
// (#9290ff) behind the status bar and through every transparent tile pixel, a
// solid blue-purple water body (#4240ff), white wave crests on the surface row
// and green castle blocks for the floor and the coral.  SMB.PALS is a per-index
// colour override, so the water kind remaps the indices the water tiles use:
//
//   23 ('N')  LAVA_BODY - every pixel of the water body tile
//    2 ('2')  CASTLE_BLOCK face - the green of the water blocks
//   35 ('Z')  CASTLE_BLOCK mid - the light green highlight
//   10 ('A')  CASTLE_BLOCK outline / coin highlight - black
//
// The surface tile ('/') is the one tile the per-index scheme cannot share:
// the NES draws the same CHR pattern as the lava top but with a different
// attribute row, which would colour its pixels light lavender + white while the
// body stays blue-purple.  js/level.js therefore remaps the water kind's '/'
// character to WATER_TOP below, whose crest pixels use index 6 (#fffeff, the
// near-white the water palette leaves alone) over a transparent background, so
// the light-lavender universal background shows through exactly as it does in
// the original.
// ---------------------------------------------------------------------------
SMB.TILE_BG.water = "#9290ff";
SMB.PALS.water = {
  2: "#0d9300",
  10: "#000000",
  23: "#4240ff",
  35: "#bdf4ab"
};

SMB.TILE_ART3 = {};
SMB.TILE_OF3 = {};

// The water surface: white crests over transparency, the shape being the same
// jagged pattern the lava-top tile uses, recoloured.
SMB.TILE_ART3.WATER_TOP = [
  "....6.......6...",
  "...6.6.....6.6..",
  "..6..6....6..6..",
  "66...6..66...6..",
  "......66......66",
  ".6........6.....",
  "6.6....66.6....6",
  "..6..66...6..6..",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................"
];

// Seaweed / coral (the water levels' brick metatile, $22): a green plant that
// waves its arms.
SMB.TILE_ART3.SEAPLANT = [
  "................",
  ".......5........",
  "......55........",
  ".....5575.......",
  "....55755.......",
  "....55755.......",
  ".....5575........",
  "......555........",
  ".......55........",
  ".......55........",
  "......5575.......",
  ".....55755.......",
  "....55755.5......",
  "....5575555......",
  ".....55755.......",
  "......555........."
];

// The rope tiles of the balance-platform levels (3-3, 4-3, 6-3) and the rope
// decorations of 2-4 / 5-4: a brown line, vertical or horizontal.
SMB.TILE_ART3.ROPE_V = [
  "................",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "......88........",
  "................"
];
SMB.TILE_ART3.ROPE_H = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "8888888888888888",
  "8888888888888888",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................"
];

// The pulleys the ropes hang from: a small brown wheel.
SMB.TILE_ART3.PULLEY_L = [
  "................",
  "................",
  "................",
  "................",
  "................",
  ".....888........",
  "....88888.......",
  "....88F88.......",
  "....88F88.......",
  ".....888........",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................"
];
SMB.TILE_ART3.PULLEY_R = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "........888.....",
  ".......88888....",
  ".......88F88....",
  ".......88F88....",
  "........888.....",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................"
];

// The fence decoration of the outdoor levels: posts and rails.
SMB.TILE_ART3.FENCE = [
  "................",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  "8888888888888888",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  "8888888888888888",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  ".8..8..8..8..8.",
  "................"
];

// The tall tree and its crown (2-1, 3-1, 3-2, 5-1, 5-2, 7-1, 8-1..8-3):
// background greenery behind the playfield.
SMB.TILE_ART3.TREE = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  ".......88.......",
  ".......88.......",
  ".......88.......",
  ".......88.......",
  ".......88......."
];
SMB.TILE_ART3.TREETOP = [
  "................",
  "......555.......",
  ".....55555......",
  "....5555555.....",
  "...555555555....",
  "...555555555....",
  "....5555555.....",
  ".....55555......",
  "......555........",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................"
];

// The stem of the 4-3 mushroom platforms.
SMB.TILE_ART3.STEM = [
  "................",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  ".......55.......",
  "................"
];

// The bridge handrail of 2-3 / 7-3.
SMB.TILE_ART3.HANDRAIL = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "8888888888888888",
  "................",
  "................",
  ".8....8....8....",
  ".8....8....8....",
  ".8....8....8....",
  ".8....8....8....",
  ".8....8....8....",
  ".8....8....8....",
  ".8....8....8....",
  ".8....8....8...."
];

// Terrain character -> art name, for the tiles no World 1 map has.  'G' is the
// water levels' terrain metatile ($69): the same green block as the castle's,
// which the water palette already colours green.  'm' is the bridge of 2-3 /
// 7-3 and '{'/'}' the mushroom ledges of 4-3: both reuse the World 1 art for
// the same shapes.
SMB.TILE_OF3 = {
  "!": "ROPE_V",
  "\"": "ROPE_V",
  "(": "PULLEY_L",
  ")": "PULLEY_R",
  "-": "ROPE_H",
  "G": "CASTLE_BLOCK",
  "v": "SEAPLANT",
  "N": "FENCE",
  "Y": "TREE",
  "t": "TREETOP",
  "i": "STEM",
  "m": "BRIDGE",
  "n": "HANDRAIL",
  "{": "LEDGE_L",
  "}": "LEDGE_R"
};

// Per-kind terrain-character remaps.  The water kind draws '/' as open-water
// wave crests instead of the lava-top tile (see the palette note above).
SMB.TILE_OF_KIND3 = {
  water: { "/": "WATER_TOP" }
};

// ---------------------------------------------------------------------------
// Enemy sprite art for the kinds Worlds 2-8 add.  Every colour used here is
// already in SMB.SPR_PAL (0 red, 2 orange, 3 black, 5 brown, E white, ...),
// so no palette entries are appended.  Art faces right; js/render.js flips it
// for leftward movement the same way it does the koopa troopas.
// ---------------------------------------------------------------------------
SMB.SPR_ART = SMB.SPR_ART || {};
SMB.SPR_META = SMB.SPR_META || {};

(function () {
  var ART = {
    // BLOOVER, 16x16 - the white squid of the water levels: a domed head over
    // four trailing arms, black eyes.
    BLOOVER: [
      "................",
      ".....EEEE.......",
      "....EEEEEE......",
      "....EEEEEE......",
      "...EEEEEEEE.....",
      "...EE3EE3EE.....",
      "...EEEEEEEE.....",
      "....EEEEEE......",
      ".....EEEE.......",
      "....E.EE.E......",
      "...E.E..E.E.....",
      "...E.E..E.E.....",
      "....E....E......",
      "................",
      "................",
      "................"
    ],
    // CHEEP, 16x16 - the red fish: round body, white belly, black eye, forked
    // tail.  Faces right.
    CHEEP: [
      "................",
      "................",
      ".....00000......",
      "....0000000.....",
      "...000000000....",
      "..00000000000...",
      ".03000000000000.",
      ".00000000000000.",
      "..000EEEE000000..",
      "...00EEEEEE000...",
      "....000000000....",
      ".....0000000......",
      "................",
      "................",
      "................",
      "................"
    ],
    // BUZZY, 16x16 - the buzzy beetle: a brown domed shell over a black head
    // and feet, with the shell's highlight.
    BUZZY: [
      "................",
      "....555555......",
      "...55555555.....",
      "..5555555555....",
      "..5565555655....",
      "..5555555555....",
      "...55555555.....",
      "....555555......",
      "...33333333.....",
      "..3333333333....",
      "..33.........33..",
      "..3...........3..",
      "................",
      "................",
      "................",
      "................"
    ],
    // BUZZY_FLAT, 16x16 - the squashed beetle (drawn at y+8 like GOOMBA_FLAT).
    BUZZY_FLAT: [
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "..5555555555....",
      ".555555555555...",
      ".333333333333...",
      "................"
    ],
    // PODOBOO, 16x16 - the firebar-flame blob that jumps out of the castle
    // lava: a red-cored orange teardrop.
    PODOBOO: [
      "................",
      "......00........",
      ".....0220.......",
      "....022220......",
      "...02222220.....",
      "...02222220.....",
      "...02222220.....",
      "....022220......",
      ".....0220.......",
      "......00.........",
      ".....0..0........",
      "................",
      "................",
      "................",
      "................",
      "................"
    ],
    // BULLET_BILL, 16x16 - the black missile: a rounded body with the white
    // eye band.  Faces right.
    BULLETBILL: [
      "................",
      ".....333333.....",
      "....33333333....",
      "...3333333333...",
      "...3333333333...",
      "..333333333333..",
      "..333333333333..",
      "..333333333333..",
      "..333333333333..",
      "...3333333333...",
      "...3333333333...",
      "....33333333....",
      ".....333333.....",
      "................",
      "................",
      "................"
    ]
  };
  var META = {
    BLOOVER: [16, 16, 0, 0],
    CHEEP: [16, 16, 0, 0],
    BUZZY: [16, 16, 0, 0],
    BUZZY_FLAT: [16, 16, 0, 0],
    PODOBOO: [16, 16, 0, 0],
    BULLETBILL: [16, 16, 0, 0]
  };
  for (var n in ART) { SMB.SPR_ART[n] = ART[n]; SMB.SPR_META[n] = META[n]; }
})();