SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);
var G = SMB.G;
var RIGHT = { left:false, right:true, down:false, a:false, b:false };
function walk(id, frames, world, level) {
  SMB.debugLoad(id, 0);
  G.world = world || 1; G.level = level || 1;
  var f = 0;
  while (f < frames && G.areaId === id && G.mode === 'play') { SMB.stepGame(RIGHT); f++; }
  say(id + ': after ' + f + ' frames area=' + G.areaId + ' mode=' + G.mode + ' x=' + Math.round(G.player ? G.player.x : -1) + ' lives=' + G.lives);
}
// every X-1 and X-4: walk right and see how the level ends
var ids = ["1-1","2-1","3-1","4-1","5-1","6-1","7-1","8-1","1-4","2-4","3-4","4-4","5-4","6-4","7-4","8-4","2-2","7-2","1-2","4-2"];
for (var i = 0; i < ids.length; i++) walk(ids[i], 8000);
say('DONE');
