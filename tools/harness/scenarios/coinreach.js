// The user reported not being able to eat some coins on some levels.  Coins are
// the '$' metatiles: this walks every level's terrain and checks the three ways
// a coin can go missing - a row shorter than the level, a coin list that
// disagrees with the map, or a coin walled in on all four sides so Mario can
// never overlap it.
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

var ids = SMB.AREA_ORDER;
var problems = 0;
for (var i = 0; i < ids.length; i++) {
  var id = ids[i];
  var a = SMB.AREAS[id];
  var t = a.terrain;
  for (var r = 0; r < t.length; r++) {
    if (t[r].length !== a.cols) { say('FAIL ' + id + ' row ' + r + ' len ' + t[r].length + ' != ' + a.cols); problems++; }
  }
  // the coin list must agree with the map
  var n = 0;
  for (r = 0; r < t.length; r++) for (var c = 0; c < a.cols; c++) if (t[r].charAt(c) === '$') n++;
  if (!a.coins || a.coins.length !== n) { say('FAIL ' + id + ' coin list ' + (a.coins ? a.coins.length : 0) + ' != map $ ' + n); problems++; }
  // every '$' must be open and must not be sealed in on all four sides
  for (r = 0; r < t.length; r++) {
    for (c = 0; c < a.cols; c++) {
      if (t[r].charAt(c) !== '$') continue;
      if (SMB.SOLID['$']) { say('FAIL ' + id + ' $ solid at ' + c + ',' + r); problems++; }
      var solid = 0;
      var nb = [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]];
      for (var k = 0; k < 4; k++) {
        var cc = nb[k][0], rr = nb[k][1];
        if (cc < 0 || cc >= a.cols || rr < 0 || rr >= t.length) continue;   // open edge
        if (SMB.SOLID[t[rr].charAt(cc)]) solid++;
      }
      if (solid === 4) { say('FAIL ' + id + ' sealed coin at ' + c + ',' + r); problems++; }
    }
  }
}
say(problems === 0 ? 'COINREACH: all ' + ids.length + ' levels clean' : 'COINREACH: ' + problems + ' problems');