SMB.buildArt(); SMB.buildSprites(); if (SMB.buildSprites2) SMB.buildSprites2(); SMB.buildAreaArt();
var counts = {};
for (var id in SMB.AREAS) {
  var a = SMB.AREAS[id];
  var per = {};
  for (var i = 0; i < (a.enemies||[]).length; i++) {
    var t = a.enemies[i].type;
    per[t] = (per[t]||0)+1;
  }
  var interesting = Object.keys(per).filter(function(t){
    return ['buzzy','podoboo','bloober','cheep','bulletBill','firebarLong','platformBalance','platformDrop','ptroopaFly'].indexOf(t)>=0;
  });
  if (interesting.length) say(id + ' (' + a.kind + ', ' + a.cols + ' cols): ' + interesting.map(function(t){return t+' x'+per[t];}).join(', '));
}
say('DONE');
