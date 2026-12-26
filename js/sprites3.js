// ---------------------------------------------------------------------------
// The enemies Worlds 2, 3 and 4 introduce.  There is no reference material for
// any of them -- the maps in .smb_research cover World 1 only -- so this art is
// hand-authored in the same base-62 char scheme js/sprites.js uses, rather than
// lifted from the NES the way js/sprites2.js is.  It is deliberately simple:
// readable at 1x and in the same palette family as the World 1 sprites.
//
// The five extra SMB.SPR_PAL entries these use (E, F, G, H, I) are appended to
// that palette below; appending leaves every existing index untouched.
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

SMB.SPR_PAL.push("#fcfcfc", "#00a800", "#b8b8b8", "#f8d8a8", "#0058f8");

SMB.SPR_ART = SMB.SPR_ART || {};
SMB.SPR_META = SMB.SPR_META || {};

(function () {
  var ART = {
    // PTROOPA_JUMP, 16x16
    PTROOPA_JUMP: [
    "..E..........E..",
    ".EEE........EEE.",
    ".EEEA......AEEE.",
    "..EEEAAAAAAEEE..",
    "..EE3AAAAAA3EE..",
    "...EAAAAAAAAE...",
    "...AAAAAAAAAA...",
    "..FFAFFFFAFFFF..",
    ".FFAFFFFFFAFFFF.",
    ".FAFFFFFFFFFAFF.",
    ".FFFFFFFFFFFFFF.",
    ".FFAFFFFFFAFFFF.",
    "..FAAAAAAAAAF...",
    "..AAAAAAAAAAA...",
    "...AA.....AA....",
    "..AAA.....AAA..."
  ],
    // HAMMER, 8x8
    HAMMER: [
    ".GGGGGG.",
    "GGGGGGGG",
    "GGGGGGGG",
    ".GGGGGG.",
    "...55...",
    "...55...",
    "...55...",
    "...55..."
  ],
    // SPINY, 16x12
    SPINY: [
    "...0...0...0....",
    "..000.000.000...",
    ".0000000000000..",
    "000000000000000.",
    "003000000000300.",
    "000000000000000.",
    ".0000000000000..",
    "..000000000000..",
    "...0000000000...",
    "....000000000...",
    ".....0000000....",
    "....666...666..."
  ],
    // HAMMER_BRO, 16x19
    HAMMER_BRO: [
    "....IIII........",
    "...IIIIII.......",
    "...I3II3I.......",
    "...IIIIII.......",
    "....HHHH........",
    "...H3HH3H.......",
    "...HHHHHH.......",
    "....HHHH........",
    ".....FF.........",
    "...FFFFFF.......",
    "..FFBFFFFBFF....",
    "..FBFFFFFBFF....",
    "..FFFFFFFFFF....",
    "..FFBFFFFBFF....",
    "..FBFFFFFBFF....",
    "...FFFFFF.......",
    "....FF..FF......",
    "...66....66.....",
    "..666....666...."
  ],
    // LAKITU, 16x14
    LAKITU: [
    "....HHHH........",
    "...HHHHHH.......",
    "...H3HH3H.......",
    "...HHHHHH.......",
    "....H333H.......",
    ".....FFFF.......",
    "....FFFFFF......",
    "....FF..FF......",
    "...FFFFFFF......",
    "....E....E......",
    "..EEEEEEEEE.....",
    ".EEEEEEEEEEE....",
    "EEEEEEEEEEEEE...",
    ".EEEEEEEEEEE...."
  ]
  };
  var META = {
    PTROOPA_JUMP: [16, 16, 0, 0],
    HAMMER: [8, 8, 0, 0],
    SPINY: [16, 12, 0, 0],
    HAMMER_BRO: [16, 19, 0, 0],
    LAKITU: [16, 14, 0, 0]
  };
  for (var n in ART) { SMB.SPR_ART[n] = ART[n]; SMB.SPR_META[n] = META[n]; }
})();
