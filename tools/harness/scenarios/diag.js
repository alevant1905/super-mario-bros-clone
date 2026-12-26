// diag.js - diagnostics: missing tile art/solidity, enemy type inventory,
// and per-area kind summary.
//
//     python3 tools/harness/run.py diag
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

say('AREA_MISSING', JSON.stringify(SMB.AREA_MISSING || []));

var inv = {};
var kinds = {};
for (var id in SMB.AREAS) {
  var a = SMB.AREAS[id];
  kinds[a.kind] = (kinds[a.kind] || 0) + 1;
  var en = a.enemies || [];
  for (var i = 0; i < en.length; i++) {
    var k = en[i].kind || en[i].type || '?';
    inv[k] = (inv[k] || 0) + 1;
  }
}
say('KINDS', JSON.stringify(kinds));
var names = Object.keys(inv).sort();
for (var n = 0; n < names.length; n++) say('ENEMY', names[n], inv[names[n]]);

// Which area kinds exist and what TILE_BG/PALS say about them.
say('TILE_BG', JSON.stringify(SMB.TILE_BG));
print('DIAG DONE');