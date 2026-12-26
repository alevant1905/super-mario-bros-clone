// ---------------------------------------------------------------------------
// Sound: NES-flavoured synthesis built on Web Audio.
//
// Two pulse channels (25% duty for the melody, 12.5% duty for the bass), a
// noise channel for explosions/stomps, and a frame-driven scheduler: the game
// runs a fixed 60 Hz step, and SMB.AUD.tick() is called once per step, so the
// music advances in the same frame units the NES sound driver uses.
//
// The "Ground Theme" melody is a published transcription of Koji Kondo's tune
// (durations in 16th notes).  The bass line, the star theme and the short
// jingles are approximations - see README.md.
// ---------------------------------------------------------------------------
window.SMB = window.SMB || {};

(function () {
  var SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function midiOf(name) {
    var m = /^([A-G])(#|b)?(\d)$/.exec(name);
    if (!m) return 0;
    return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) +
           (parseInt(m[3], 10) + 1) * 12;
  }
  function hz(name) { return name ? 440 * Math.pow(2, (midiOf(name) - 69) / 12) : 0; }

  // "E5:2 .:2 A4:4" -> [["E5",2], [null,2], ["A4",4]]
  function seq(text) {
    var out = [], parts = text.split(/\s+/);
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var p = parts[i].split(':');
      out.push([p[0] === '.' ? null : p[0], parseInt(p[1], 10)]);
    }
    return out;
  }

  var AUD = SMB.AUD = { ready: false, muted: false, clock: 0 };

  var ctx = null, master = null, musicGain = null, sfxGain = null;
  var waves = {}, noiseBuf = null, track = null;

  // Duty-cycle timbres, built from the Fourier series of a pulse wave.
  function pulseWave(duty) {
    var n = 20, real = [], imag = [];
    for (var h = 0; h <= n; h++) {
      real.push(0);
      imag.push(h === 0 ? 0 : Math.sin(h * Math.PI * duty) / h);
    }
    return ctx.createPeriodicWave(new Float32Array(real), new Float32Array(imag));
  }

  function makeNoise() {
    var len = Math.floor(ctx.sampleRate * 1.2);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0), shift = 1, hold = 0, val = 1;
    for (var i = 0; i < len; i++) {
      if (hold-- <= 0) {                       // short "period" like the NES LFSR
        hold = 5;
        var bit = ((shift >> 0) ^ (shift >> 1)) & 1;   // 15-bit LFSR-ish feedback
        shift = (shift >> 1) | (bit << 14);
        val = (shift & 1) ? 0.9 : -0.9;
      }
      d[i] = val;
    }
    return buf;
  }

  AUD.init = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = AUD.muted ? 0 : 0.32;
    master.connect(ctx.destination);
    waves.d25 = pulseWave(0.25);
    waves.d12 = pulseWave(0.125);
    waves.d50 = pulseWave(0.5);
    noiseBuf = makeNoise();
    AUD.ready = true;
  };

  AUD.setMuted = function (m) {
    AUD.muted = m;
    if (master) master.gain.value = m ? 0 : 0.32;
  };

  function freshMusicGain() {
    var g = ctx.createGain();
    g.gain.value = 0.9;
    g.connect(master);
    return g;
  }

  function tone(freq, at, frames, duty, vol, dest, sweepTo) {
    if (!freq || freq <= 0) return;
    var o = ctx.createOscillator();
    if (waves[duty]) o.setPeriodicWave(waves[duty]); else o.type = 'square';
    var g = ctx.createGain();
    var dur = frames / 60, end = at + dur, rel = Math.max(at + 0.006, end - 0.018);
    if (sweepTo) {
      o.frequency.setValueAtTime(freq, at);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), end);
    } else {
      o.frequency.setValueAtTime(freq, at);
    }
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.006);
    g.gain.setValueAtTime(vol, rel);
    g.gain.linearRampToValueAtTime(0, end);
    o.connect(g); g.connect(dest || master);
    o.start(at); o.stop(end + 0.02);
  }

  function noise(at, frames, vol, dest) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    var g = ctx.createGain();
    var end = at + frames / 60;
    g.gain.setValueAtTime(vol, at);
    g.gain.linearRampToValueAtTime(0.02, end);
    s.connect(g); g.connect(dest || master);
    s.start(at); s.stop(end + 0.02);
  }

  // -----------------------------------------------------------------------
  // Music
  // -----------------------------------------------------------------------
  // Durations are 16th notes ("ticks"); fpt = frames per 16th note.
  var GROUND_MEL = seq(
    'E5:2 E5:2 .:2 E5:2 .:2 C5:2 E5:2 .:2 ' +                    // bar 1
    'G5:4 .:4 G4:2 .:4 C5:6 G4:2 .:4 E4:6 ' +                    // bars 2-3
    'A4:4 B4:4 A#4:2 A4:4 G4:3 E5:3 G5:3 A5:4 F5:2 G5:2 .:1 ' +  // bars 4-5
    'E5:4 C5:2 D5:2 B4:6 C5:6 G4:2 .:4 E4:6 ' +                  // bars 6-7
    'A4:4 B4:4 A#4:2 A4:4 G4:3 E5:3 G5:3 A5:4 F5:2 G5:2 .:1 ' +  // bars 4-5 again
    'E5:4 C5:2 D5:2 B4:6 C5:6 G4:2 .:4 E4:6 ' +
    '.:8 G5:2 F#5:2 F5:2 D#5:4 E5:2 .:6 G#4:2 A4:2 C4:2 ' +      // bridge
    'A4:2 C5:2 D5:2 .:4 D#5:4 .:2 D5:3 C5:8 .:5 ' +
    'C5:2 C5:4 C5:2 .:2 C5:2 D5:4 E5:2 C5:4 A4:2 G4:8 ' +        // the "C" section
    'C5:2 C5:4 C5:2 .:2 C5:2 D5:2 E5:2 .:16 ' +
    'C5:2 C5:4 C5:2 .:2 C5:2 D5:4 E5:2 C5:4 A4:2 G4:8'
  );

  var MUSIC = {
    ground: { mel: GROUND_MEL, fpt: 5, bassDown: 24, bassDuty: 'd12', bassVol: 0.22, loop: true },
    star: {
      mel: seq('C5:1 C5:1 C6:1 C6:1 G5:1 G5:1 G6:1 G6:1 ' +
               'D6:1 D6:1 D5:1 D5:1 A5:1 A5:1 A6:1 A6:1 ' +
               'E6:1 E6:1 E5:1 E5:1 B5:1 B5:1 B6:1 B6:1 ' +
               'F6:2 .:2 F#6:2 .:2 G6:2 .:2 G#6:2 .:2'),
      fpt: 2.4, bassDown: 24, bassDuty: 'd12', bassVol: 0.2, loop: true
    },
    clear: {   // end-of-level fanfare (approximate, triplets)
      mel: seq('G4:4 C5:4 E5:4 C5:4 E5:4 G5:4 E5:4 G5:4 C6:4 ' +
               'G5:4 C6:4 E6:4 C6:12 E6:12 G6:12 .:24'),
      fpt: 4, bassDown: 12, bassDuty: 'd25', bassVol: 0.18, loop: false
    },
    death: {
      mel: seq('B5:1 B4:1 B3:1 A4:3 C5:1 A4:2 G4:3 E4:1 C5:1 G4:2 ' +
               'G4:4 E4:2 C4:2 C3:8 .:4'),
      fpt: 4, bassDown: 24, bassDuty: 'd12', bassVol: 0.18, loop: false
    },
    gameOver: {
      mel: seq('C5:6 G4:6 E4:4 A4:3 B4:3 A4:3 G#4:3 A#4:3 G#4:3 G4:2 D4:2 E4:9 .:1'),
      fpt: 5, bassDown: 24, bassDuty: 'd12', bassVol: 0.18, loop: false
    },
    timeWarn: {
      mel: seq('E5:2 E5:2 E5:2 E5:2 C5:2 C5:2 C5:2 C5:2 .:8'),
      fpt: 3, bassDown: 24, bassDuty: 'd12', bassVol: 0.15, loop: false
    },
    oneUp: {
      mel: seq('C5:2 C6:2 G4:2 A4:2 C5:2 E5:2 G4:6 .:2'),
      fpt: 4, bassDown: 24, bassDuty: 'd12', bassVol: 0.2, loop: false
    }
  };

  // Exposed for the harness (tools/harness/scenarios/audio.js), which checks
  // the timing invariants of every tune straight off the tables.
  AUD.MUSIC = MUSIC;

  AUD.playMusic = function (name) {
    if (!ctx) return;
    AUD.stopMusic();
    var def = MUSIC[name];
    if (!def) return;
    if (musicGain) {
      try { musicGain.gain.setValueAtTime(0, ctx.currentTime); } catch (e) {}
    }
    musicGain = freshMusicGain();
    var total = 0;
    for (var i = 0; i < def.mel.length; i++) total += def.mel[i][1];
    track = {
      def: def, i: 0, start: 0, pitch: 0, total: total,
      fpt: def.fpt, done: false
    };
    AUD.clock = 0;
  };

  AUD.stopMusic = function () {
    if (musicGain && ctx) {
      var t = ctx.currentTime;
      try {
        musicGain.gain.cancelScheduledValues(t);
        musicGain.gain.setValueAtTime(musicGain.gain.value, t);
        musicGain.gain.linearRampToValueAtTime(0, t + 0.05);
      } catch (e) {}
    }
    track = null;
  };

  AUD.musicPlaying = function () { return !!track; };

  // Called once per 60 Hz game step.
  AUD.tick = function () {
    if (!ctx || !track) return;
    AUD.clock++;
    var def = track.def, fpt = track.fpt;
    var nowTick = AUD.clock / fpt;
    var ahead = nowTick + 6 / fpt + 1;          // schedule ~6 frames ahead
    var guard = 0;
    while (track.start < ahead && guard++ < 32) {
      if (track.i >= def.mel.length) {
        if (!def.loop) { track = null; return; }
        track.i = 0;
      }
      var note = def.mel[track.i];
      var at = ctx.currentTime + Math.max(0, (track.start - nowTick) * fpt) / 60;
      var frames = note[1] * fpt;
      if (note[0]) {
        tone(hz(note[0]), at, frames * 0.92, 'd25', 0.26, musicGain);
        track.pitch = hz(note[0]);          // the bass holds this through rests
      }
      // The bass plays one note per beat, continuously - including while the
      // melody rests - holding the last melody pitch, the way the NES driver's
      // second pulse channel keeps a steady pattern going under the tune.  A
      // beat belongs to the entry whose ticks contain it (ceil at the front, so
      // an entry starting mid-beat does not re-fire the previous entry's beat),
      // and so every beat fires exactly once.
      var b0 = Math.ceil(track.start / 4);
      var b1 = Math.floor((track.start + note[1] - 1) / 4);
      for (var b = b0; b <= b1; b++) {
        if (!track.pitch) continue;
        var atB = ctx.currentTime + Math.max(0, (b * 4 - nowTick) * fpt) / 60;
        tone(track.pitch / Math.pow(2, def.bassDown / 12), atB,
             4 * fpt * 0.8, def.bassDuty, def.bassVol, musicGain);
      }
      track.start += note[1];
      track.i++;
    }
  };

  // -----------------------------------------------------------------------
  // Sound effects
  // -----------------------------------------------------------------------
  function sfxPlay(def) {
    var at = ctx.currentTime + 0.001;
    if (def.noise) noise(at, def.noise, def.noiseVol || 0.3);
    if (def.notes) {
      var t = at;
      for (var i = 0; i < def.notes.length; i++) {
        var n = def.notes[i];
        tone(hz(n[0]), t, n[1], n[3] || def.duty || 'd25', n[2] || def.vol || 0.26);
        t += n[1] / 60;
      }
    }
    if (def.sweep) {
      tone(def.sweep[0], at, def.sweep[2], def.duty || 'd12', def.vol || 0.26,
           null, def.sweep[1]);
    }
  }

  function chromatic(from, count, stepFrames, dir, duty, vol) {
    var out = [], m = midiOf(from);
    for (var i = 0; i < count; i++) {
      out.push([440 * Math.pow(2, (m + dir * i - 69) / 12), stepFrames, vol, duty]);
    }
    return out;
  }

  var SFX = {
    smallJump:  { sweep: [240, 780, 12], duty: 'd12', vol: 0.24 },
    bigJump:    { sweep: [190, 640, 15], duty: 'd12', vol: 0.24 },
    coin:       { notes: [['B5', 4, 0.26], ['E6', 11, 0.26]] },
    bump:       { sweep: [170, 95, 4], duty: 'd50', vol: 0.24 },
    breakBlock: { noise: 10, noiseVol: 0.3, sweep: [320, 90, 8], duty: 'd12', vol: 0.16 },
    stomp:      { noise: 6, noiseVol: 0.22, sweep: [520, 130, 8], duty: 'd12', vol: 0.22 },
    smack:      { noise: 5, noiseVol: 0.2, sweep: [760, 160, 9], duty: 'd12', vol: 0.24 },
    kickShell:  { noise: 4, noiseVol: 0.18, sweep: [900, 220, 7], duty: 'd12', vol: 0.24 },
    powerUpAppear: { notes: chromatic('C5', 10, 3, 1, 'd25', 0.2) },
    powerUpGrab:   { notes: [['C5', 4], ['E5', 4], ['G5', 4], ['C6', 4], ['E6', 4], ['G6', 10]] },
    injury:     { sweep: [820, 210, 14], duty: 'd25', vol: 0.24 },
    flagpole:   { notes: chromatic('C7', 14, 3, -1, 'd25', 0.22) },
    fireworks:  { noise: 12, noiseVol: 0.34, sweep: [1000, 130, 12], duty: 'd12', vol: 0.18 },
    tick:       { notes: [['G6', 3, 0.14]] },
    pause:      { notes: [['C6', 5, 0.2], ['C5', 6, 0.2]] },
    gameStart:  { notes: [['C5', 4], ['E5', 4], ['G5', 4], ['C6', 10]] },
    die:        { notes: [['E5', 6, 0.24], ['B4', 6, 0.24], ['G4', 10, 0.24]] },
    // PipeDown_Injury: the falling warble played when Mario goes down a pipe.
    pipe:       { sweep: [900, 90, 20], duty: 'd50', vol: 0.24 }
  };

  AUD.sfx = function (name) {
    if (!ctx) return;
    var def = SFX[name];
    if (def) sfxPlay(def);
  };
})();
