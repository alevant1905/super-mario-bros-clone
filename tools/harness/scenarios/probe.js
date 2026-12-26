// probe.js - dump the terrain grid around a column range so a stuck bot can be
// explained from the level data rather than guessed at.
//
//     python3 tools/harness/run.py probe 1-1 40 56
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var id = ARGS[0] || '1-1';
var c0 = +(ARGS[1] || 0);
var c1 = +(ARGS[2] || 32);
var a = SMB.AREAS[id];
if (!a) fail('no such area: ' + id);
say('AREA', id, a.cols + 'x' + a.rows);

// The derived tables js/level.js builds from the raw data are what the engine
// actually collides with, so print them next to the terrain.
var loaded = SMB.loadArea(id);
say('SIDE-MOUTHS', JSON.stringify(loaded.side));
say('ENTER-PIPES', JSON.stringify(Object.keys(loaded.enter)));
say('WARP-PIPES', JSON.stringify(loaded.warpPipeLabels));
say('SIDEPIPES-RAW', JSON.stringify((a.sidePipes || []).map(function (s) {
  return s.col + ':' + s.offset; })));

var hdr = '     ';
for (var c = c0; c <= c1; c++) hdr += (c % 10 === 0 ? String(Math.floor(c / 10) % 10) : '.');
say(hdr);
var hdr2 = '     ';
for (var c2 = c0; c2 <= c1; c2++) hdr2 += String(c2 % 10);
say(hdr2);
for (var r = 0; r < a.rows; r++) {
  var line = String(r < 10 ? ' ' + r : r) + ':   ';
  for (var cc = c0; cc <= c1; cc++) line += a.terrain[r].charAt(cc);
  say(line);
}