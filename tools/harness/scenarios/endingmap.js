SMB.buildArt();
var order = SMB.AREA_ORDER;
for (var i = 0; i < order.length; i++) {
  var a = SMB.AREAS[order[i]];
  say(order[i].padEnd(9) + ' kind=' + a.kind.padEnd(11) + ' cols=' + String(a.cols).padEnd(4) +
      ' flag=' + String(a.flagpoleCol).padEnd(5) + ' axe=' + String(a.axeCol).padEnd(5) +
      ' next=' + String(a.next) + ' autoWalk=' + !!a.autoWalk +
      ' sidePipes=' + (a.sidePipes||[]).length + ' warps=' + (a.warps||[]).length);
}
say('DONE');
