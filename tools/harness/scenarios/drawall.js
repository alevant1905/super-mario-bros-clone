// The hidden-item freeze was a draw-path TypeError: sprite() found the image
// for a name but no SPR_META row, and drawSprite read m[0] of undefined.  In a
// browser that throw killed the RAF loop and froze the game.  This scenario is
// the dynamic guard: it force-spawns every entity type the game knows in every
// area, draws every frame, and fails on any throw.  The static twin is
// metaaudit.js (image/meta table consistency + font coverage).
SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
if (SMB.buildSprites3) SMB.buildSprites3();
SMB.buildAreaArt();
SMB.R.init(SCREEN);
var G = SMB.G;
var fails = 0, throws = 0;

var ENEMY_TYPES = ['goomba', 'koopa', 'koopaRed', 'paratroopa', 'paratroopaRed',
  'ptroopaJump', 'ptroopaFly', 'hammerBro', 'hammer', 'lakitu', 'spinyEgg',
  'spiny', 'buzzy', 'podoboo', 'bloober', 'cheep', 'bulletBill', 'firebar',
  'firebarLong', 'platformVert', 'platformSide', 'platformUp', 'platformDown',
  'platformBalance', 'platformDrop', 'bowser', 'bowserFlame', 'warpTrigger',
  'piranha', 'retainer'];
var ITEM_TYPES = ['mushroom', 'star'];

function spawnAll(id) {
  SMB.debugLoad(id, 0);
  var p = G.player;
  var x0 = p.x, y0 = p.y;
  var errs = 0;
  // Every enemy type, stacked in a column beside Mario so each gets drawn.
  for (var i = 0; i < ENEMY_TYPES.length; i++) {
    try {
      var e = SMB.spawnEnemy(ENEMY_TYPES[i], x0 + 32 + (i % 4) * 24, y0 - 16 - Math.floor(i / 4) * 24);
      if (e) G.entities.push(e);
    } catch (err) { errs++; say('FAIL ' + id + ' spawn ' + ENEMY_TYPES[i] + ': ' + err.message); }
  }
  // Items: a normal mushroom, a 1-up mushroom, a star, plus the pop/spawn
  // effects (coin, debris, floater, firework) and the flagpole flag.
  try {
    var m = SMB.spawnItem('mushroom', 0, 0); G.entities.push(m);
    var u = SMB.spawnItem('mushroom', 0, 0); u.oneUp = true; G.entities.push(u);
    var s = SMB.spawnItem('star', 0, 0); G.entities.push(s);
    G.entities.push(SMB.spawnCoinPop(0, 0));
    SMB.spawnDebris(0, 0, G.entities);
    G.entities.push(SMB.spawnFloater(x0, y0 - 32, '1-UP'));
    G.entities.push(SMB.spawnFloater(x0, y0 - 48, '1000'));
    G.entities.push(SMB.spawnFirework(x0 + 64, y0 - 64));
    var fl = SMB.newEntity('flag', x0 + 96, y0 - 32, 16, 16); G.entities.push(fl);
  } catch (err) { errs++; say('FAIL ' + id + ' items: ' + err.message); }

  // Run and draw.  Mario is parked so the level logic stays quiet; the point
  // is that every draw call survives.
  var idle = { left: false, right: false, down: false, a: false, b: false };
  for (var f = 0; f < 90; f++) {
    try {
      SMB.stepGame(idle);
      SMB.R.draw(G);
    } catch (err) {
      errs++; throws++;
      if (errs < 4) say('FAIL ' + id + ' frame ' + f + ': ' + err.message);
      break;
    }
  }
  fails += errs;
}

var ids = SMB.SELECT_LIST.map(function (s) { return s.area; });
for (var i = 0; i < ids.length; i++) spawnAll(ids[i]);
say(fails === 0 ? 'DRAWALL: all ' + ids.length + ' areas drew every entity type clean'
                : 'DRAWALL: ' + fails + ' throws (' + throws + ' frames)');
