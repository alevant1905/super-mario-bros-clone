// Render one whole area as a single wide strip, the way tools/compare_level.py
// compares it against the reference maps in .smb_research:
//
//     python3 tools/harness/run.py strip 1-2
//     python3 tools/harness/run.py strip 1-4 0 160
//
// The camera is walked across the level one screen at a time; every frame is
// blitted into a wide canvas, which run.py writes out as one PNG.  Nothing is
// simulated - the strip shows the level as the ROM would have drawn it at rest,
// so it can be laid next to a reference image and compared tile by tile.
SMB.buildArt();
SMB.buildSprites();
SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);
SMB.showTitle();

var id = ARGS[0] || '1-1';
var page = +(ARGS[1] || 0);
var a = SMB.AREAS[id];
if (!a) fail('no such area: ' + id);
var cols = +(ARGS[2] || 0) || a.cols;

say('AREA', id, a.cols + 'x' + a.rows, 'kind=' + a.kind, 'name=' + a.name,
    'next=' + a.next, 'time=' + a.timeLimit, 'startY=' + a.startY,
    'entranceCtrl=' + a.entranceCtrl, 'autoWalk=' + a.autoWalk,
    'flag=' + a.flagpoleCol, 'castle=' + a.castleCol + '/' + a.castleDoorCol,
    'bridge=' + a.bridge + '..' + a.bridgeEnd, 'axe=' + a.axeCol,
    'locks=' + JSON.stringify(a.scrollLocks), 'labels=' + JSON.stringify(a.warpLabels || []));
say('COUNTS', 'enemies=' + a.enemies.length, 'warps=' + a.warps.length,
    'enterPipes=' + a.enterPipes.length, 'sidePipes=' + a.sidePipes.length,
    'holes=' + a.holes.length, 'coins=' + a.coins.length,
    'scenery=' + a.scenery.length);

// A missing tile art name or an unresolvable metatile would show up here.
say('MISSING-ART', (SMB.AREA_MISSING || []).join(', ') || 'none');

SMB.debugLoad(id, page);

var wide = WideCanvas(cols * 16, 240);
var cam = 0;
while (cam <= cols * 16 - 256) {
  SMB.G.camX = cam;
  SMB.R.draw(SMB.G);
  grabInto(wide, cam);
  cam += 256;
}
dump('strip-' + id, wide);

// And the same level with the player dropped in, so the starting position, the
// first screen and the enemies that spawn are visible too.
SMB.G.camX = 0;
SMB.R.draw(SMB.G);
shot(id + '-start');
runSteps([[60, IN(0, 1, 0, 0, 1)]]);
reportState('after-walk');
shot(id + '-walk');