(function (global) {
  'use strict';

  var data = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
    ? require('./morse-data.js')
    : (global.CWMachine && global.CWMachine.data);

  function computeFarnsworthTiming(charWpm, effectiveWpm) {
    var c = Math.max(5, Math.min(60, Number(charWpm) || 25));
    var s = Math.max(5, Math.min(c, Number(effectiveWpm) || c));
    var dit = 1.2 / c;
    // ARRL PARIS Farnsworth timing: ta = (60*c - 37.2*s) / (c*s), tc = (3/19)*ta, tw = (7/19)*ta
    var ta = (60 * c - 37.2 * s) / (c * s);
    var tc = (3 / 19) * ta;
    var tw = (7 / 19) * ta;
    return {
      dit: dit,
      interCharSec: tc,
      interWordSec: tw,
      wordGapSec: tw,
      interCharMs: Math.round(tc * 1000),
      wordGapMs: Math.round(tw * 1000)
    };
  }

  function buildSequenceSchedule(text, options) {
    var opts = options || {};
    var charWpm = typeof opts.wpm === 'number' ? opts.wpm : 25;
    var effectiveWpm = typeof opts.effectiveWpm === 'number' ? opts.effectiveWpm : charWpm;
    var riseTimeMs = typeof opts.riseTimeMs === 'number' ? opts.riseTimeMs : 5;

    var timing = computeFarnsworthTiming(charWpm, effectiveWpm);
    var dit = timing.dit;
    var dah = 3 * dit;
    var intraGap = dit;
    var rise = Math.min(Math.max(0, riseTimeMs) / 1000, dit * 0.4);

    var normalized = String(text == null ? '' : text).toUpperCase().trim().replace(/\s+/g, ' ');
    var words = normalized ? normalized.split(' ') : [];
    var elements = [];
    var cursor = 0;

    for (var w = 0; w < words.length; w += 1) {
      var word = words[w];
      var emittedInWord = false;
      for (var c = 0; c < word.length; c += 1) {
        var ch = word[c];
        var pattern = data && data.MORSE_CODE ? data.MORSE_CODE[ch] : null;
        if (!pattern) continue;
        if (emittedInWord) {
          cursor += timing.interCharSec;
        }
        for (var s = 0; s < pattern.length; s += 1) {
          var sym = pattern[s];
          var dur = sym === '.' ? dit : dah;
          elements.push({
            start: cursor,
            end: cursor + dur,
            symbol: sym
          });
          cursor += dur;
          if (s < pattern.length - 1) {
            cursor += intraGap;
          }
        }
        emittedInWord = true;
      }
      if (emittedInWord && w < words.length - 1) {
        cursor += timing.wordGapSec;
      }
    }

    return {
      totalDuration: cursor,
      totalDurationMs: Math.round(cursor * 1000),
      dit: dit,
      rise: rise,
      timing: timing,
      elements: elements
    };
  }

  var SILENT_WAV_URI = 'data:audio/wav;base64,UklGRuwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YcgAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

  function isIosDevice() {
    if (typeof navigator === 'undefined') return false;
    var ua = navigator.userAgent || '';
    return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  }

  function MorseAudioSynth() {
    this.ctx = null;
    this.activeOscs = [];
    this.activeGain = null;
    this.endTimer = null;
    this.playGen = 0;
    this.bufferUnlocked = false;
    this.htmlAudioUnlocked = false;
    this.silentAudioEl = null;
  }

  MorseAudioSynth.prototype.resetUnlockFlags = function () {
    this.htmlAudioUnlocked = false;
  };

  MorseAudioSynth.prototype.ensureContext = function () {
    if (!this.ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  };

  MorseAudioSynth.prototype.unlock = function () {
    if (typeof navigator !== 'undefined' && navigator.audioSession) {
      try {
        navigator.audioSession.type = 'playback';
      } catch (_sessionErr) {
        // Ignore read-only or unsupported audioSession
      }
    }

    var ctx = this.ensureContext();
    if (!ctx) return;

    var needsWake = !this.bufferUnlocked || ctx.state !== 'running';

    if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
      try {
        var resumeRes = ctx.resume();
        if (resumeRes && typeof resumeRes.catch === 'function') {
          resumeRes.catch(function () {});
        }
      } catch (_err) {
        // Ignore resume errors on restricted platforms
      }
    }

    if (needsWake && typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function') {
      try {
        var buf = ctx.createBuffer(1, 1, 22050);
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        if (typeof src.start === 'function') {
          src.start(0);
        }
        this.bufferUnlocked = true;
      } catch (_bufErr) {
        // Ignore silent buffer errors
      }
    }

    if (isIosDevice() && !this.htmlAudioUnlocked && typeof global.Audio === 'function') {
      try {
        if (!this.silentAudioEl) {
          var audioEl = new global.Audio(SILENT_WAV_URI);
          audioEl.playsInline = true;
          if (typeof audioEl.setAttribute === 'function') {
            audioEl.setAttribute('playsinline', '');
          }
          this.silentAudioEl = audioEl;
        }
        var self = this;
        var playPromise = this.silentAudioEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(function () {
            self.htmlAudioUnlocked = true;
          }, function () {
            // Will retry on next user gesture
          });
        } else {
          this.htmlAudioUnlocked = true;
        }
      } catch (_audioErr) {
        // Ignore HTML audio unlock errors
      }
    }
  };

  MorseAudioSynth.prototype.stop = function () {
    this.playGen += 1;

    if (this.endTimer !== null) {
      clearTimeout(this.endTimer);
      this.endTimer = null;
    }

    var oscs = this.activeOscs;
    var gain = this.activeGain;
    this.activeOscs = [];
    this.activeGain = null;

    if (this.ctx && oscs.length > 0 && gain) {
      var now = this.ctx.currentTime;
      try {
        if (typeof gain.gain.cancelAndHoldAtTime === 'function') {
          gain.gain.cancelAndHoldAtTime(now);
        } else {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(Math.max(0, gain.gain.value), now);
        }
        gain.gain.linearRampToValueAtTime(0, now + 0.005);
      } catch (_err) {
        // Ignore ramp errors
      }
      for (var i = 0; i < oscs.length; i += 1) {
        try {
          oscs[i].stop(now + 0.008);
        } catch (_err2) {
          try {
            oscs[i].stop();
          } catch (_err3) {
            // Oscillator already stopped
          }
        }
      }
    }
  };

  MorseAudioSynth.prototype.scheduleElements = function (schedule, frequency, volume, leadInSec, onEnded) {
    var leadIn = Math.max(0.015, Number(leadInSec) || 0.015);
    var audioDurationMs = schedule.totalDurationMs;
    var startDelayMs = Math.round(leadIn * 1000);
    var totalMs = Math.round((leadIn + schedule.totalDuration) * 1000);

    this.stop();
    var gen = this.playGen;

    if (schedule.elements.length === 0) {
      if (typeof onEnded === 'function') onEnded();
      return { totalDurationMs: 0, audioDurationMs: 0, startDelayMs: 0 };
    }

    var ctx = this.ensureContext();
    if (!ctx) {
      var selfNoCtx = this;
      this.endTimer = setTimeout(function () {
        selfNoCtx.endTimer = null;
        if (typeof onEnded === 'function') onEnded();
      }, totalMs);
      return { totalDurationMs: totalMs, audioDurationMs: audioDurationMs, startDelayMs: startDelayMs };
    }

    var self = this;

    function startNodes() {
      if (self.playGen !== gen) return;

      var now = ctx.currentTime;
      var startAt = now + leadIn;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, now);

      gain.gain.setValueAtTime(0, now);
      osc.connect(gain);
      gain.connect(ctx.destination);

      var peak = volume * 0.45;
      var rise = schedule.rise;

      for (var i = 0; i < schedule.elements.length; i += 1) {
        var el = schedule.elements[i];
        var tStart = startAt + el.start;
        var tEnd = startAt + el.end;
        var elDur = tEnd - tStart;
        var segRise = Math.max(0.001, Math.min(rise, elDur * 0.4));
        var tAttackEnd = tStart + segRise;
        var tDecayStart = Math.max(tAttackEnd, tEnd - segRise);
        var segDecay = Math.max(0.001, tEnd - tDecayStart);

        // Piecewise raised-cosine envelope using linear ramps (avoids WebKit setValueCurveAtTime overlap crash)
        gain.gain.setValueAtTime(0, tStart);
        gain.gain.linearRampToValueAtTime(peak * 0.1464, tStart + segRise * 0.25);
        gain.gain.linearRampToValueAtTime(peak * 0.5, tStart + segRise * 0.5);
        gain.gain.linearRampToValueAtTime(peak * 0.8536, tStart + segRise * 0.75);
        gain.gain.linearRampToValueAtTime(peak, tAttackEnd);
        gain.gain.setValueAtTime(peak, tDecayStart);
        gain.gain.linearRampToValueAtTime(peak * 0.8536, tDecayStart + segDecay * 0.25);
        gain.gain.linearRampToValueAtTime(peak * 0.5, tDecayStart + segDecay * 0.5);
        gain.gain.linearRampToValueAtTime(peak * 0.1464, tDecayStart + segDecay * 0.75);
        gain.gain.linearRampToValueAtTime(0, tEnd);
      }

      var stopAt = startAt + schedule.totalDuration + 0.02;
      self.activeOscs = [osc];
      self.activeGain = gain;

      osc.start(startAt);
      osc.stop(stopAt);

      self.endTimer = setTimeout(function () {
        self.endTimer = null;
        if (self.activeOscs[0] === osc) {
          self.activeOscs = [];
          self.activeGain = null;
        }
        if (typeof onEnded === 'function') {
          onEnded();
        }
      }, totalMs);
    }

    if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
      try {
        var resumeRes = ctx.resume();
        if (resumeRes && typeof resumeRes.then === 'function') {
          resumeRes.then(startNodes, startNodes);
        } else {
          startNodes();
        }
      } catch (_err) {
        startNodes();
      }
    } else {
      startNodes();
    }

    return { totalDurationMs: totalMs, audioDurationMs: audioDurationMs, startDelayMs: startDelayMs };
  };

  MorseAudioSynth.prototype.playErrorBuzz = function (options) {
    var opts = options || {};
    var volume = Math.max(0, Math.min(1, typeof opts.volume === 'number' ? opts.volume : 0.7));
    var leadIn = 0.006;
    var dur = 0.13;
    var totalMs = 140;

    this.stop();
    var gen = this.playGen;

    var ctx = this.ensureContext();
    if (!ctx) {
      return { totalDurationMs: totalMs };
    }

    var self = this;

    function startBuzz() {
      if (self.playGen !== gen) return;

      var now = ctx.currentTime;
      var tStart = now + leadIn;
      var tEnd = tStart + dur;
      var osc1 = ctx.createOscillator();
      var osc2 = ctx.createOscillator();
      var gain = ctx.createGain();

      // Crisp flat-pitch triangle tritone dyad (C4 + F#4)
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(262, now);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(370, now);

      var peak = volume * 0.28;
      gain.gain.setValueAtTime(0, now);
      gain.gain.setValueAtTime(0, tStart);
      gain.gain.linearRampToValueAtTime(peak, tStart + 0.004);
      gain.gain.setValueAtTime(peak, tStart + 0.114);
      gain.gain.linearRampToValueAtTime(0, tEnd);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      self.activeOscs = [osc1, osc2];
      self.activeGain = gain;

      osc1.start(tStart);
      osc2.start(tStart);
      osc1.stop(tStart + 0.145);
      osc2.stop(tStart + 0.145);

      self.endTimer = setTimeout(function () {
        self.endTimer = null;
        if (self.activeOscs[0] === osc1) {
          self.activeOscs = [];
          self.activeGain = null;
        }
      }, totalMs);
    }

    if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
      try {
        var resumeRes = ctx.resume();
        if (resumeRes && typeof resumeRes.then === 'function') {
          resumeRes.then(startBuzz, startBuzz);
        } else {
          startBuzz();
        }
      } catch (_err) {
        startBuzz();
      }
    } else {
      startBuzz();
    }

    return { totalDurationMs: totalMs };
  };

  MorseAudioSynth.prototype.playCharacter = function (char, options, onEnded) {
    var key = String(char == null ? '' : char).toUpperCase();
    var pattern = data && data.MORSE_CODE ? data.MORSE_CODE[key] : null;
    if (!pattern) {
      if (typeof onEnded === 'function') onEnded();
      return { totalDurationMs: 0 };
    }

    var opts = options || {};
    var wpm = typeof opts.wpm === 'number' ? opts.wpm : 25;
    var frequency = typeof opts.frequency === 'number' ? opts.frequency : 600;
    var riseTimeMs = typeof opts.riseTimeMs === 'number' ? opts.riseTimeMs : 5;
    var volume = Math.max(0, Math.min(1, typeof opts.volume === 'number' ? opts.volume : 0.7));

    var schedule = buildSequenceSchedule(key, {
      wpm: wpm,
      effectiveWpm: wpm,
      riseTimeMs: riseTimeMs
    });
    return this.scheduleElements(schedule, frequency, volume, 0.015, onEnded);
  };

  MorseAudioSynth.prototype.playSequence = function (text, options, onEnded) {
    var opts = options || {};
    var frequency = typeof opts.frequency === 'number' ? opts.frequency : 600;
    var volume = Math.max(0, Math.min(1, typeof opts.volume === 'number' ? opts.volume : 0.7));
    var startDelaySec = Math.max(0.015, Number(opts.startDelaySec) || 0.015);

    var schedule = buildSequenceSchedule(text, opts);
    return this.scheduleElements(schedule, frequency, volume, startDelaySec, onEnded);
  };

  const api = {
    computeFarnsworthTiming: computeFarnsworthTiming,
    buildSequenceSchedule: buildSequenceSchedule,
    MorseAudioSynth: MorseAudioSynth
  };

  global.CWMachine = global.CWMachine || {};
  global.CWMachine.audio = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
