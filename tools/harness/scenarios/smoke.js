// Smoke test: build every asset, load every World 1 area, and report anything
// the loader or the art tables cannot resolve.
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

say('AREAS', SMB.AREA_ORDER.join(','));
say('MISSING-ART', (SMB.AREA_MISSING || []).join(', ') || 'none');
say('SPR_IMG', (function () {
  var n = 0, k;
  for (k in SMB.SPR_IMG) n++;
  for (k in SMB.SPR_IMG2) n++;
  return n;
})());

var ids = SMB.AREA_ORDER.slice();
for (var extra in SMB.AREAS) if (ids.indexOf(extra) < 0) ids.push(extra);

for (var i = 0; i < ids.length; i++) {
  var a = SMB.loadArea(ids[i]);
  say('AREA', a.id, a.kind, a.cols + 'x' + a.rows, 'name=' + a.name, 'next=' + a.next,
      'halfway=' + a.halfwayPage, 'time=' + a.timeLimit, 'startY=' + a.startY,
      'entranceCtrl=' + a.entranceCtrl, 'autoWalk=' + a.autoWalk,
      'flag=' + a.flagpoleCol, 'castle=' + a.castleCol + '/' + a.castleDoorCol + '/' + a.castleStopCol,
      'bridge=' + a.bridge + '..' + a.bridgeEnd, 'axe=' + a.axeCol, 'chain=' + a.chainCol,
      'enterPipes=' + a.enterPipes.length, 'sidePipes=' + a.sidePipes.length,
      'holes=' + a.holes.length, 'enemies=' + a.enemies.length,
      'warps=' + a.warps.length, 'locks=' + JSON.stringify(a.scrollLocks),
      'labels=' + JSON.stringify(a.warpLabels || []));
}

SMB.showTitle();
shot('00-title');
SMB.startGame();
reportState('card');
runSteps([[160, IN(0, 0, 0, 0, 0)]]);
reportState('after-card');
shot('01-play');
runSteps([[120, IN(0, 1, 0, 0, 1)]]);
reportState('walk-right');
shot('02-walk');
