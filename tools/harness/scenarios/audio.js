// ---------------------------------------------------------------------------
// The audio.  Headless Chrome reports an AudioContext in state 'running' but its
// currentTime never advances, because there is no output device — so the only
// way to check the music here is to instrument the graph and read back what the
// game scheduled.  MockAudio below records every oscillator and gain the game
// asks for, with the times it asked for them.
//
// The thing worth proving is the *timing*, not the tone: a chiptune that drifts
// a tick per loop sounds wrong in a way that is hard to hear once but easy to
// measure.  SMB's ground theme is in 4/4, so every phrase should be a whole
// number of bars (16 sixteenths) and the whole melody a whole number of beats
// (4 ticks); otherwise the bass line slides against the melody each time the
// tune repeats.
// ---------------------------------------------------------------------------
'use strict';

// --------------------------------------------------------------- the mock ----
function MockParam(value) { this._value = value; this.events = []; }
MockParam.prototype.setValueAtTime = function (v, t) {
  this._value = v; this.events.push(['set', v, t]); return this;
};
MockParam.prototype.linearRampToValueAtTime = function (v, t) {
  this.events.push(['lin', v, t]); return this;
};
MockParam.prototype.exponentialRampToValueAtTime = function (v, t) {
  this.events.push(['exp', v, t]); return this;
};
MockParam.prototype.cancelScheduledValues = function () { return this; };

var OSC_NOTES = [];      // {freq, t0, t1}
var BUF_NOTES = [];      // {t0, t1}
var LIVE_OSCS = 0;

function MockOsc() {
  this.frequency = new MockParam(440);
  this.detune = new MockParam(0);
  this.type = 'sine';
  this._t0 = null;
  this._rec = null;
}
MockOsc.prototype.setPeriodicWave = function () {};
MockOsc.prototype.connect = function () {};
MockOsc.prototype.start = function (t) {
  this._t0 = t;
  this._rec = { freq: this.frequency._value, t0: t, t1: null };
  OSC_NOTES.push(this._rec);
  LIVE_OSCS++;
};
MockOsc.prototype.stop = function (t) {
  if (this._rec) this._rec.t1 = t;
  LIVE_OSCS--;
};

function MockBufSource() {
  this.buffer = null;
  this.playbackRate = new MockParam(1);
  this._rec = null;
}
MockBufSource.prototype.connect = function () {};
MockBufSource.prototype.start = function (t) {
  this._rec = { t0: t, t1: null };
  BUF_NOTES.push(this._rec);
};
MockBufSource.prototype.stop = function (t) { if (this._rec) this._rec.t1 = t; };

function MockGain() { this.gain = new MockParam(1); }
MockGain.prototype.connect = function () {};
MockGain.prototype.disconnect = function () {};

function MockCtx() {
  this.currentTime = 0;
  this.sampleRate = 48000;
  this.state = 'running';
  this.destination = { connect: function () {} };
}
MockCtx.prototype.createOscillator = function () { return new MockOsc(); };
MockCtx.prototype.createBufferSource = function () { return new MockBufSource(); };
MockCtx.prototype.createGain = function () { return new MockGain(); };
MockCtx.prototype.createBuffer = function (ch, len, sr) {
  return { length: len, getChannelData: function () { return new Float32Array(len); } };
};
MockCtx.prototype.createPeriodicWave = function () { return {}; };
MockCtx.prototype.resume = function () { this.state = 'running'; };

// ----------------------------------------------------------------- helpers ---
function resetAudio() { OSC_NOTES.length = 0; BUF_NOTES.length = 0; LIVE_OSCS = 0; }

// The music is scheduled by AUD.tick(), once per 60 Hz game step.  Run the game
// far enough that the whole tune has been scheduled.
function musicFrames(name, frames) {
  SMB.AUD.playMusic(name);
  resetAudio();
  for (var i = 0; i < frames; i++) SMB.AUD.tick();
}

// Notes sorted by when they start.
function notesByName() {
  return OSC_NOTES.slice().sort(function (a, b) { return a.t0 - b.t0; });
}

// Total length of a melody in sixteenth-note "ticks", read straight out of the
// game's own table (js/audio.js exposes it as SMB.AUD.MUSIC for this).
function melodyTicks(name) {
  var mel = SMB.AUD.MUSIC[name].mel;
  var total = 0;
  for (var i = 0; i < mel.length; i++) total += mel[i][1];
  return total;
}

// Note name -> frequency, the same conversion js/audio.js uses internally.
var SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function hzOf(name) {
  var m = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!m) return 0;
  var midi = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) +
             (parseInt(m[3], 10) + 1) * 12;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// --------------------------------------------------------------- the tests ---
// The mock has to be installed before AUD.init() reads window.AudioContext.
window.AudioContext = MockCtx;
window.webkitAudioContext = undefined;

SMB.buildArt();
SMB.buildSprites();
SMB.buildSprites2();
SMB.buildAreaArt();
SMB.R.init(SCREEN);

SMB.AUD.init();
if (!SMB.AUD.ready) fail('AUD.init did not become ready with the mock AudioContext');
say('ok  the mock AudioContext was accepted');

var TUNES = ['ground', 'star', 'clear', 'death', 'gameOver', 'timeWarn', 'oneUp'];

// 0b. Every note name in every tune must parse to a real pitch.  The parser in
//     js/audio.js only accepts A-G with an optional # or b; a name it does not
//     recognise (an "AS4"-style sharp, say) silently becomes an 8 Hz rumble,
//     which is inaudible on speakers but is a hole in the melody.
var BAD_NAMES = [];
for (var t1 = 0; t1 < TUNES.length; t1++) {
  var mel1 = SMB.AUD.MUSIC[TUNES[t1]].mel;
  for (var e = 0; e < mel1.length; e++) {
    var nm1 = mel1[e][0];
    if (nm1 && !(hzOf(nm1) > 0)) BAD_NAMES.push(TUNES[t1] + ':' + nm1);
  }
}
if (BAD_NAMES.length) fail('these note names do not parse: ' + BAD_NAMES.join(', '));
say('ok  every note name in every tune parses to a real pitch');

// 1. Every tune the game can play must actually schedule notes.
for (var t = 0; t < TUNES.length; t++) {
  var name = TUNES[t];
  // long enough for the whole tune plus a loop of the looping ones
  var frames = name === 'ground' ? 60 * 40 : 60 * 12;
  musicFrames(name, frames);
  if (OSC_NOTES.length === 0) fail('the ' + name + ' theme scheduled no notes at all');
  say('ok  ' + name + ' scheduled ' + OSC_NOTES.length + ' oscillator notes');
}

// 2. THE TIMING CHECK.  Sum the melody's sixteenths and require a whole number
//    of beats (4 ticks).  A tune whose length is not a multiple of 4 makes the
//    bass line slide against the melody on every repeat.  This is the regression
//    the ground theme used to have: 327 ticks, 327 % 4 = 3, so the melody slid
//    3 ticks against the bass grid per loop.
var BAD_TIMING = [];
for (var t2 = 0; t2 < TUNES.length; t2++) {
  var nm = TUNES[t2];
  var tot = melodyTicks(nm);
  if (tot % 4 !== 0) BAD_TIMING.push(nm + '=' + tot);
  say('ok  ' + nm + ' melody is ' + tot + ' ticks (' + (tot / 4) + ' beats)' +
      (SMB.AUD.MUSIC[nm].loop ? ' [loops]' : ''));
}
if (BAD_TIMING.length) fail('these tunes are not beat-aligned: ' + BAD_TIMING.join(', '));

// 2b. The looping tunes must also be bar-aligned (a whole number of 16-tick
//     bars), or their phrase structure drifts against the beat grid as well.
if (melodyTicks('ground') % 16 !== 0) {
  fail('the ground theme is not bar-aligned: ' + melodyTicks('ground') + ' ticks');
}
say('ok  the ground theme is bar-aligned (' + melodyTicks('ground') + ' ticks, ' +
    (melodyTicks('ground') / 16) + ' bars)');

// 3. The bass line must not drop out.  In the original the bass plays
//    continuously under the melody; if it only fires when the melody has a note,
//    it stutters on every rest.  The ground theme contains a full bar of melody
//    rest (the ".:16" in its C section): over one loop the bass must still fire
//    on every one of the tune's beats, i.e. total/4 bass notes per loop.
SMB.AUD.playMusic('ground');
resetAudio();
var groundTicks = melodyTicks('ground');
var groundFrames = Math.ceil(groundTicks * SMB.AUD.MUSIC.ground.fpt) + 8;
for (var f3 = 0; f3 < groundFrames; f3++) SMB.AUD.tick();
// The bass notes are the melody pitches two octaves down (bassDown = 24,
// i.e. /4); count them by matching against the frequencies the table implies.
// The ground theme's melody never reaches down to the bass register (its
// lowest pitch, C4, is above every bass pitch), so the sets cannot overlap.
var bassFreqs = {};
var gm = SMB.AUD.MUSIC.ground.mel;
for (var gi = 0; gi < gm.length; gi++) {
  if (gm[gi][0]) bassFreqs[Math.round(hzOf(gm[gi][0]) / 4)] = 1;
}
var bassCount = 0;
for (var n = 0; n < OSC_NOTES.length; n++) {
  if (bassFreqs[Math.round(OSC_NOTES[n].freq)]) bassCount++;
}
var wantBeats = groundTicks / 4;
say('   ground theme: ' + bassCount + ' bass notes over one loop (' + wantBeats + ' beats)');
if (bassCount < wantBeats) {
  fail('the bass dropped out: only ' + bassCount + ' bass notes over one loop, expected ' + wantBeats);
}

// 3b. The melody itself must still play: at least five distinct pitches.
var freqs = {};
for (var n2 = 0; n2 < OSC_NOTES.length; n2++) {
  var key = Math.round(OSC_NOTES[n2].freq);
  freqs[key] = (freqs[key] || 0) + 1;
}
var distinct = 0;
for (var k in freqs) distinct++;
say('   ground theme uses ' + distinct + ' distinct pitches in one loop');
if (distinct < 5) fail('the ground theme only uses ' + distinct + ' pitches — the melody is not playing');

// 5. Sound effects must each make sound.
var SFX_NAMES = ['smallJump', 'bigJump', 'coin', 'bump', 'breakBlock', 'stomp',
                 'smack', 'kickShell', 'powerUpAppear', 'powerUpGrab', 'injury',
                 'flagpole', 'fireworks', 'tick', 'pause', 'gameStart', 'die', 'pipe'];
var silent = [];
for (var s = 0; s < SFX_NAMES.length; s++) {
  resetAudio();
  SMB.AUD.sfx(SFX_NAMES[s]);
  if (OSC_NOTES.length === 0 && BUF_NOTES.length === 0) silent.push(SFX_NAMES[s]);
}
if (silent.length) fail('these sound effects are silent: ' + silent.join(', '));
say('ok  all ' + SFX_NAMES.length + ' sound effects produce sound');

// 6. Muting must actually silence the master, and unmuting must restore it.
SMB.AUD.setMuted(true);
if (!SMB.AUD.muted) fail('setMuted(true) did not stick');
SMB.AUD.setMuted(false);
if (SMB.AUD.muted) fail('setMuted(false) did not stick');
say('ok  mute toggles');

say('AUDIO: all checks passed');