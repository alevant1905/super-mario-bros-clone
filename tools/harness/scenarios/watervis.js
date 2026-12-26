// watervis.js - render the water levels so the palette can be checked by eye.
//     python3 tools/harness/run.py watervis
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var G = SMB.G;
var area = ARGS[0] || '2-2';
var page = parseInt(ARGS[1] || '0', 10);
SMB.debugLoad(area, page);

// Step a while so the level settles, then dump a few frames.
var inp = { left: false, right: true, down: false, a: false, b: false };
for (var f = 0; f < 200; f++) {
  SMB.stepGame(f === 100 ? { left: false, right: false, down: false, a: true, b: false } : inp);
  if (f === 60) shot(area + '-start');
}
shot(area + '-end');
say('area=' + area + ' mode=' + G.mode + ' phase=' + (G.phase !== undefined ? G.phase : '?') +
    ' x=' + (G.player ? G.player.x : '?') + ' y=' + (G.player ? G.player.y : '?'));
print('WATERVIS DONE');
