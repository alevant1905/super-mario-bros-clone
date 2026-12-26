// jump.js - measure how high Mario can actually jump, so a bot that fails can be
// told apart from a level that cannot be beaten.
//
//     python3 tools/harness/run.py jump
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var G = SMB.G;

// Drop Mario onto flat ground, let him settle, and only then jump: the level's
// startY is above the floor, so measuring from it would under-report the apex by
// however far he falls first.
function measure(areaId, startX, runUp, hold, run) {
  SMB.debugLoad(areaId, 0);
  var p = G.player;
  p.x = startX; p.y = G.area.startY;
  for (var f = 0; f < 30; f++) SMB.stepGame(IN(0, 1, 0, 0, 0));   // settle
  var groundY = p.y, apex = 0, spd = 0;
  for (var g = 0; g < 300; g++) {
    SMB.stepGame(IN(0, 1, 0, g >= runUp && g < runUp + hold, !!run));
    if (p.y < groundY) apex = Math.max(apex, groundY - p.y);
    if (g === runUp + hold) spd = p.xSpeed;
    if (g > runUp + hold + 10 && p.state === 0 && p.y >= groundY - 1) break;
  }
  say('JUMP', areaId, 'runUp=' + runUp, 'holdA=' + hold, run ? 'RUN' : 'walk',
      'apex=' + apex + 'px = ' + (apex / 16).toFixed(2) + ' tiles',
      'xspd=$' + (spd < 0 ? (spd + 256).toString(16) : spd.toString(16)));
  return apex;
}

// The four speed bands JumpMForceData is indexed by: walking, then running.
measure('1-1', 40, 0, 14, 0);
measure('1-1', 40, 0, 40, 0);
measure('1-1', 40, 40, 14, 1);
measure('1-1', 40, 40, 40, 1);
measure('1-3', 40, 40, 40, 1);