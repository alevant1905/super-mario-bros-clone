// The water levels must play as water: Mario sinks when he does nothing, bobs
// up when the A button is tapped, and swimming right to the exit pipe hands the
// level on.  This drives 2-2 and 7-2 three ways and reports what happened.
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);
var G = SMB.G;

function fresh(id) {
  SMB.debugLoad(id, 0);
  G.world = 2; G.level = 2;
}

function run(id, frames, inp, label) {
  fresh(id);
  var f = 0, maxX = -1, minY = 999;
  while (f < frames && G.areaId === id && G.mode === 'play') {
    SMB.stepGame(typeof inp === 'function' ? inp(f) : inp);
    if (G.player) {
      if (G.player.x > maxX) maxX = G.player.x;
      if (G.player.y < minY) minY = G.player.y;
    }
    f++;
  }
  say(label + ': frames=' + f + ' area=' + G.areaId + ' mode=' + G.mode +
      ' maxX=' + Math.round(maxX) + ' minY=' + Math.round(minY) +
      ' lives=' + G.lives + ' y=' + (G.player ? Math.round(G.player.y) : -1));
  return { frames: f, area: G.areaId, maxX: maxX };
}

var RIGHT = { left: false, right: true, down: false, a: false, b: false };
// tap A every 6 frames while holding right: the swim stroke rhythm
function tapRight(f) {
  return { left: false, right: true, down: false, a: (f % 6 === 0), b: false };
}

// 1. no input: Mario must sink to the sea floor and stay there
var sink = run('2-2', 240, RIGHT, '2-2 sink(right,no A)');
if (sink.maxX < 100) say('FAIL: right button does not move Mario in water');

// 2. tapping A while holding right: he must swim right and leave the level
var swim = run('2-2', 4000, tapRight, '2-2 swim tap A + right');
if (swim.area === '2-2' && swim.maxX < 2000) say('FAIL: swimming right made no progress');

// 3. holding A forever must not lift him above the surface (the y < $14 clamp)
fresh('2-2');
var holdA = 0, minY = 999;
for (var f = 0; f < 600 && G.areaId === '2-2' && G.mode === 'play'; f++) {
  SMB.stepGame({ left: false, right: false, down: false, a: true, b: false });
  if (G.player && G.player.y < minY) minY = G.player.y;
}
say('2-2 hold A: minY=' + Math.round(minY) + ' (must be >= 20-ish, never negative)');
if (minY < 0) say('FAIL: hold A lifted Mario off the top of the screen');

// 4. 7-2 is the same water area: swim it too
var swim7 = run('7-2', 4000, tapRight, '7-2 swim tap A + right');
if (swim7.area === '7-2' && swim7.maxX < 2000) say('FAIL: 7-2 swimming made no progress');

say('SWIMTEST DONE');