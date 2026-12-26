// The hidden 1-up blocks ('H') live in every X-1.  Bumping one must give a
// 1-up mushroom, and touching it must add a life.  This bumps every one of
// them through the head-bump entry point, watches the mushroom appear, then
// brings the mushroom to Mario's hands and checks lives went up and frames kept
// ticking.
//
// NOTE: the mushroom is teleported to the player, not the player to the
// mushroom.  The engine clamps Mario to [camX, camX+239] (ChkPOffscr,
// game.js), so teleporting HIM to an off-screen block would just yank him back
// and he would never overlap the mushroom - that was a harness bug, not a game
// bug, and it made this scenario report false failures.
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);
var G = SMB.G;

function findH(id) {
  var a = SMB.AREAS[id], t = a.terrain;
  for (var r = 0; r < t.length; r++) {
    var c = t[r].indexOf('H');
    if (c >= 0) return [c, r];
  }
  return null;
}

function bumpOne(id, col, row) {
  SMB.debugLoad(id, 0);
  var lives0 = G.lives, seen = 0, got = 0, f = 0;
  var idle = { left: false, right: false, down: false, a: false, b: false };
  G.headBump(col, row, G.player);
  while (f < 400 && G.mode === 'play') {
    SMB.stepGame(idle);
    for (var i = 0; i < G.entities.length; i++) {
      if (!G.entities[i].oneUp) continue;
      seen = 1;
      // touch it: park the mushroom on Mario for a frame
      G.entities[i].x = G.player.x;
      G.entities[i].y = G.player.y;
    }
    if (G.lives > lives0) got = 1;
    f++;
  }
  say(id + ' hidden block: frames=' + f + ' mushroom seen=' + seen +
      ' lives ' + lives0 + '->' + G.lives + ' mode=' + G.mode);
  return seen && got;
}

var ids = ['1-1', '2-1', '3-1', '4-1', '5-1', '6-1', '7-1', '8-1'];
var fails = 0;
for (var i = 0; i < ids.length; i++) {
  var pos = findH(ids[i]);
  if (!pos) { say('FAIL ' + ids[i] + ' has no hidden block'); fails++; continue; }
  if (!bumpOne(ids[i], pos[0], pos[1])) { say('FAIL ' + ids[i] + ' hidden block did not give its 1-up'); fails++; }
}
say(fails === 0 ? 'HIDDEN: all 8 hidden blocks give their 1-up' : 'HIDDEN: ' + fails + ' failures');