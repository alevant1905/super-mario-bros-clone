SMB.buildArt();
function show(id, ch) {
  var a = SMB.AREAS[id];
  say('--- ' + id + ' char "' + ch + '" ---');
  for (var r = 0; r < a.rows; r++) {
    var row = a.terrain[r];
    var idx = [];
    for (var c = 0; c < row.length; c++) if (row[c] === ch) idx.push(c);
    if (idx.length) say('  row ' + String(r).padStart(2) + ': cols ' + idx[0] + '..' + idx[idx.length-1] + ' (n=' + idx.length + ')');
  }
}
show('2-3', 'm'); show('2-3', 'n');
show('4-3', '{'); show('4-3', '}'); show('4-3', 'i');
show('2-2', 'G'); show('2-2', 'v');
show('3-3', '!'); show('3-3', '(');
say('DONE');
