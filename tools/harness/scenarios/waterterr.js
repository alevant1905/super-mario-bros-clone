SMB.buildArt();
var a = SMB.AREAS['2-2'];
say('2-2 terrain (' + a.cols + ' cols):');
for (var r = 0; r < a.rows; r++) say('  ' + String(r).padStart(2) + ' |' + a.terrain[r] + '|');
// character histogram
var hist = {};
for (r = 0; r < a.rows; r++) for (var c = 0; c < a.cols; c++) { var ch = a.terrain[r][c]; hist[ch] = (hist[ch]||0)+1; }
say('chars: ' + JSON.stringify(hist));
say('DONE');
