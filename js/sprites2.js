// ---------------------------------------------------------------------------
// The sprites World 1-2, 1-3 and 1-4 add to World 1-1: the red koopa and its
// winged paratroopa, the moving platforms, one firebar segment (js/render.js
// rotates it into a bar), Bowser, Bowser's flame and a retainer.
//
// GENERATED FILE - do not hand edit.  Run:
//     python3 tools/extract_sprites2.py write
// Lifted out of the reference maps in .smb_research at the position each
// enemy's own record names, following tools/extract_sprites2.py.  The palette
// below is js/sprites.js's SMB.SPR_PAL with the NES colours those maps use
// appended, so an index here means the same colour there.
// SMB.SPR_SWAP borrows art js/sprites.js already has with a different
// palette, which is exactly what the NES does with a red koopa: the same
// CHR tiles, a different palette row (InitRedKoopa -> RedKoopa $03).
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

SMB.SPR_PAL2 = ["#f83800", "#ac7c00", "#ffa440", "#000000", "#ffcec5", "#9c4a00", "#994e00", "#ffccc5", "#994b0c", "#ffc8b8", "#ea9e22", "#0d9300", "#b53120", "#e69c21", "#5c94fc", "#ffffff", "#63adff", "#8cd600", "#109400", "#fffeff", "#0c9300", "#feccc5", "#cea480", "#f3cd90", "#807f80", "#e89d21", "#546f00", "#799810", "#c37411", "#064a00", "#754f11", "#976d7f", "#c08550", "#bc9690", "#d39a59", "#649548", "#49487f", "#51803f", "#997350", "#2a6e3f", "#decac8", "#cbb5bf", "#a4a3bf", "#f4b673", "#a93e10", "#5b1910", "#d82800", "#fc9838", "#fcfcfc", "#f8d8a8", "#80d010", "#00a800", "#e45c10", "#007c8d", "#b5ebf2", "#666666", "#fcbcb0", "#b8b8b8", "#0061a4", "#0000bc", "#3cbcfc", "#00b800", "#f8f8f8"],

SMB.SPR_ART2 = {
  // KOOPA_R1, map pixels (480, 58, 494, 75), from the record of KOOPA_R1 at x=480 y=64
  KOOPA_R1: [
    "...m...........",
    "..mmm..........",
    "..mmml.........",
    ".lkmmll........",
    ".lkmmll........",
    ".lkmmll........",
    ".lmmmll........",
    "lllmlll........",
    "lklllll........",
    "llllll..kkkkk..",
    "lll.ll.klkkklk.",
    "ll..ll.kklklkkk",
    "ll.llmkkkklkmmk",
    ".l.llmkkklklkmk",
    "...llmlklkkklkl",
    "..llmmklkkkkklk",
    "...lmklklkkklkl",
    "...lmlkkklklkkk",
  ],
  // KOOPA_R2, map pixels (1760, 90, 1774, 107), from the record of KOOPA_R2 at x=1760 y=96
  KOOPA_R2: [
    "...m...........",
    "..mmm..........",
    "..mmml.........",
    ".lkmmll........",
    ".lkmmll........",
    ".lkmmll........",
    ".lmmmll........",
    "lllmlll........",
    "lklllll........",
    "llllll..kkkkk..",
    "lll.ll.klkkklk.",
    "ll..ll.kklklkkk",
    "ll.llmkkkklkmmk",
    ".l.llmkkklklkmk",
    "...llmlklkkklkl",
    "..llmmklkkkkklk",
    "...lmklklkkklkl",
    "...lmlkkklklkkk",
  ],
  // PTROOPA1, map pixels (1184, 57, 1199, 75), from the record of PTROOPA1 at x=1184 y=64
  PTROOPA1: [
    "...m.........mm.",
    "..mmm.......mmmm",
    "..mmml.....mmmmm",
    ".lkmmll...mmmmm.",
    ".lkmmll..mmlmm..",
    ".lkmmll..mlmmmm.",
    ".lmmmll.mmlmmmm.",
    "lllmlll.mlmmmm..",
    "lklllll.mlmmm.m.",
    "llllll..mlmmmmm.",
    "lll.ll.kkmlmmm..",
    "ll..ll.kkmmmkkk.",
    "ll.llmkkklklkkk.",
    ".l.llmkklkkklkl.",
    "...llmlkkkkkklk.",
    "..llmmklkkkkklk.",
    "...lmklklkkklkl.",
    "...lmlkkklklkkk.",
    "....mkkkkklkkkk.",
  ],
  // PTROOPA2, map pixels (1824, 73, 1839, 91), from the record of PTROOPA2 at x=1824 y=80
  PTROOPA2: [
    "...m.........mm.",
    "..mmm.......mmmm",
    "..mmml.....mmmmm",
    ".lkmmll...mmmmm.",
    ".lkmmll..mmlmm..",
    ".lkmmll..mlmmmm.",
    ".lmmmll.mmlmmmm.",
    "lllmlll.mlmmmm..",
    "lklllll.mlmmm.m.",
    "llllll..mlmmmmm.",
    "lll.ll.kkmlmmm..",
    "ll..ll.kkmmmkkk.",
    "ll.llmkkklklkkk.",
    ".l.llmkklkkklkl.",
    "...llmlkkkkkklk.",
    "..llmmklkkkkklk.",
    "...lmklklkkklkl.",
    "...lmlkkklklkkk.",
    "....mkkkkklkkkk.",
  ],
  // PLAT_SIDE, map pixels (1376, 128, 1423, 135), from the record of PLAT_SIDE at x=1376 y=144
  PLAT_SIDE: [
    "mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm",
    "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk",
    "ll....llll....llll....llll....llll....llll....ll",
    "l.....kll.....kll.....kll.....kll.....kll.....kl",
    "l.....kll.....kll.....kll.....kll.....kll.....kl",
    "llkkkkllllkkkkllllkkkkllllkkkkllllkkkkllllkkkkll",
    "llllllllllllllllllllllllllllllllllllllllllllllll",
    "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk",
  ],
  // PLAT_VERT, map pixels (880, 96, 927, 103), from the record of PLAT_VERT at x=880 y=112
  PLAT_VERT: [
    "mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm",
    "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk",
    "ll....llll....llll....llll....llll....llll....ll",
    "l.....kll.....kll.....kll.....kll.....kll.....kl",
    "l.....kll.....kll.....kll.....kll.....kll.....kl",
    "llkkkkllllkkkkllllkkkkllllkkkkllllkkkkllllkkkkll",
    "llllllllllllllllllllllllllllllllllllllllllllllll",
    "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk",
  ],
  // BOWSER, map pixels (2161, 130, 2191, 160), from the record of BOWSER at x=2160 y=144
  BOWSER: [
    "........pp...l.................",
    ".......ppp..ll.................",
    ".......ppppllp.................",
    ".l..p..ppppppp.................",
    "l.lpp..pppppppp................",
    "lll...ppplppppp................",
    "llll.ppplllpppp................",
    ".lllppll.plpppp................",
    "...llllppplpppp................",
    ".....p.pp.lpppp................",
    "........pllppp.................",
    ".........llpp..................",
    "........llpp...................",
    ".......lllpp...................",
    ".......ll..pp..................",
    ".............pplll.............",
    ".........lll....lll............",
    "........ll..lll..llp...........",
    "........ll..llll..pp...........",
    "........l..llllll.pp...........",
    "........l..lllllpppp...........",
    "...........lllllpppp...........",
    "............lll.ppppp..........",
    "................ppppp..........",
    ".................ppppp.........",
    "..................ppppp........",
    "..................lpppppp......",
    "...................llppllll....",
    "...................llllllllll..",
    "......................ll..llll.",
    "......................l...lllll",
  ],
  // FLAME, map pixels (1628, 129, 1651, 136), from the record of FLAME at x=1664 y=144
  FLAME: [
    "..........kkkkkk..k.....",
    ".....kkkkkkkkkkkkkkkk...",
    "...kkkkkllkkllllkkllllkk",
    "kkkkkkkkkkkkklllll....kk",
    ".....kkkklllllllllllll.k",
    "...kkkkkkkkkkkkklllkkkk.",
    "....kkkkkkkkk.kkkkkk....",
    ".....kk..kkk.kk..k......",
  ],
  // FIREBAR, map pixels (1221, 149, 1242, 162), from the record of FIREBAR at x=1216 y=160
  FIREBAR: [
    "k.kkk.................",
    ".k.kkk................",
    "...klkk...............",
    ".kkkllkk.kkk..........",
    "kkll.lk.k.kkk.........",
    "kll.lkk...klkk........",
    "kkllkk..kkkllkk.kkk...",
    ".kkkk..kkll.lk.k.kkk..",
    ".......kll.lkk...klkk.",
    ".......kkllkk..kkkllk.",
    "........kkkk..kkll.lk.",
    "..............kll.lkkk",
    "..............kkllkk..",
    "...............kkkk...",
  ],
};

SMB.SPR_META2 = {
  KOOPA_R1: [15, 18, 0, 0],
  KOOPA_R2: [15, 18, 0, 0],
  // The red shell of a stomped paratroopa (SPR_SWAP borrows SHELL's CHR with a
  // red palette); without a metrics row sprite() would read m[0] of undefined.
  SHELL_R: [16, 11, 0, 0],
  PTROOPA1: [16, 19, 0, 0],
  PTROOPA2: [16, 19, 0, 0],
  PLAT_SIDE: [48, 8, 0, 0],
  PLAT_VERT: [48, 8, 0, 0],
  BOWSER: [31, 31, 0, 0],
  FLAME: [24, 8, 0, 0],
  FIREBAR: [22, 14, 0, 0],
};

// Same CHR data as the green koopa, another palette.
SMB.SPR_SWAP = {
  KOOPA_R1: { art: 'KOOPA1', pal: { B: '#d82800' } },
  KOOPA_R2: { art: 'KOOPA2', pal: { B: '#d82800' } },
  SHELL_R:  { art: 'SHELL',  pal: { B: '#d82800' } },
};

