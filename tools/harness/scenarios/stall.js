// stall.js - reproduce one stall in isolation and print what the engine does
// frame by frame, so a bot that will not move can be diagnosed from the trace.
//
//     python3 tools/harness/run.py stall 1-1 2592
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var G = SMB.G;
var id = ARGS[0] || '1-1';
var at = +(ARGS[1] || 0);

SMB.debugLoad(id, 0);
var p = G.player;
p.x = at; p.y = G.area.startY;
for (var f = 0; f < 40; f++) SMB.stepGame(IN(0, 1, 0, 0, 0));   // settle
say('settled x=' + Math.round(p.x) + ' y=' + Math.round(p.y) + ' state=' + p.state);

// Now press A on alternate frames the way a player would: one press per jump.
var hold = 0;
for (var g = 0; g < 240; g++) {
  var wantJump = (g % 50) === 0;
  if (wantJump) hold = 40;
  if (hold > 0) hold--;
  SMB.stepGame(IN(0, 1, 0, hold > 0, 1));
  if (g % 6 === 0) {
    say('f=' + g + ' x=' + Math.round(p.x) + ' y=' + Math.round(p.y) +
        ' state=' + p.state + ' ySpd=' + p.ySpeed + ' hold=' + hold +
        ' a=' + !!G.lastInp.a + ' prevA=' + !!p.prevA + ' task=' + G.taskTimer);
  }
}