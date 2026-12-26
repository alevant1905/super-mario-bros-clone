SMB.buildArt();
SMB.buildSprites();
if (SMB.buildSprites2) SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);
var G = SMB.G;
var RIGHT = {left:false,right:true,down:false,a:false,b:false};
G.world = 8; G.level = 1;
SMB.debugLoad('8-1', 0);
var a = G.area, p = G.player;
say('8-1: cols=' + a.cols + ' rows=' + a.rows + ' flagpoleCol=' + a.flagpoleCol + ' axeCol=' + a.axeCol + ' next=' + JSON.stringify(a.next));
if (a.flagpoleCol > 0) {
  var col = a.flagpoleCol, row = a.rows-1;
  for (var r=0;r<a.rows;r++) if (SMB.SOLID[a.grid[r][col]]) { row=r; break; }
  p.x = (col-2)*16; p.y = 32 + row*16 - SMB.playerH(p);
  say('standing at x=' + p.x + ' y=' + p.y + ' row=' + row);
}
var f=0;
while (f<6000 && G.areaId==='8-1' && G.mode!=='over') { SMB.stepGame(RIGHT); f++; }
say('after ' + f + ' frames: area=' + G.areaId + ' mode=' + G.mode + ' x=' + Math.round(p.x) + ' y=' + Math.round(p.y) + ' phase=' + G.phase + ' lives=' + G.lives);
say('lines=' + JSON.stringify(G.lines));
