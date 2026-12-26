// Audit: every sprite name the renderer might ask for must have an SPR_META
// entry, and every character the game can print must have a font glyph.
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
if (SMB.buildSprites3) SMB.buildSprites3();
SMB.buildAreaArt();
SMB.R.init(SCREEN);          // builds R.font; the font checks below need it
var fails = 0;

// 1) SPR_IMG keys without SPR_META (the MUSHROOM_1UP bug class)
var imgKeys = Object.keys(SMB.SPR_IMG || {});
for (var i = 0; i < imgKeys.length; i++) {
  var n = imgKeys[i];
  if (!SMB.SPR_META[n]) { say('FAIL SPR_IMG[' + n + '] has no SPR_META'); fails++; }
}
// also SPR_IMG2
var img2 = Object.keys(SMB.SPR_IMG2 || {});
for (var j = 0; j < img2.length; j++) {
  var m = img2[j];
  if (!SMB.SPR_META[m]) { say('FAIL SPR_IMG2[' + m + '] has no SPR_META'); fails++; }
}

// 2) names the renderer asks for by string that are missing everywhere
var wanted = ['MUSHROOM_1UP','MUSHROOM','STAR','COIN1','COIN2','COIN3','COIN4',
  'FIREWORK1','FIREWORK2','FIREWORK3','DEBRIS1','DEBRIS2','PODOBOO','BLOOVER',
  'CHEEP','BULLETBILL','PTROOPA_JUMP','HAMMER_BRO','HAMMER','LAKITU','SPINY',
  'PLAT_SIDE','FLAME','BOWSER','SHELL','SHELL_R','PTROOPA1','PTROOPA2',
  'STAR_FLAG','POLE_FLAG','FIREBAR'];
for (var k = 0; k < wanted.length; k++) {
  var w = wanted[k];
  var hasImg = !!(SMB.SPR_IMG[w] || (SMB.SPR_IMG2 && SMB.SPR_IMG2[w]));
  var hasMeta = !!SMB.SPR_META[w];
  if (hasImg !== hasMeta) { say('FAIL ' + w + ': img=' + !!hasImg + ' meta=' + hasMeta); fails++; }
}

// 3) font coverage: every char the game can actually print.  The HUD, the
//    messages and the floaters together use: digits, A-Z, space, '-', '/',
//    '=', '!', '.' and the lowercase 'x' of the lives counter.  ('?', "'" and
//    '©' are never printed by this clone, so they are not required.)
var font = SMB.R.font;
var need = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-/=!. x';
for (var c = 0; c < need.length; c++) {
  var ch = need.charAt(c);
  if (ch === ' ') continue;
  if (!font[ch]) { say('FAIL font missing glyph: ' + JSON.stringify(ch)); fails++; }
}
// the 1-UP floater text specifically
var floaterTexts = ['1-UP', '100', '200', '400', '500', '800', '1000', '2000', '4000', '5000', '8000',
                    'MARIO', 'WORLD', 'TIME', 'x', 'GAME OVER', 'THANK YOU MARIO!',
                    'BUT OUR PRINCESS IS IN', 'ANOTHER CASTLE!', 'NOT PART OF THIS CLONE',
                    'SUPER MARIO BROS.', 'TAP A OR PRESS START', 'TAP THE PICTURE TO PLAY',
                    'T = SHOW/HIDE BUTTONS', 'ARROWS/WASD  MOVE', 'Z X SPACE   JUMP'];
for (var t = 0; t < floaterTexts.length; t++) {
  var s = floaterTexts[t];
  for (var q = 0; q < s.length; q++) {
    var cc = s.charAt(q);
    if (cc === ' ') continue;
    if (!font[cc]) { say('FAIL font missing glyph for "' + s + '": ' + JSON.stringify(cc)); fails++; break; }
  }
}
say(fails === 0 ? 'META AUDIT: clean' : 'META AUDIT: ' + fails + ' failures');
