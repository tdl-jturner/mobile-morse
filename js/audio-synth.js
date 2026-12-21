(function (global) {
  'use strict';

  var data = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
    ? require('./morse-data.js')
    : (global.CWMachine && global.CWMachine.data);

  function computeFarnsworthDelayMs(charWpm, farnsworthWpm) {
    var c = Math.max(5, Math.min(60, Number(charWpm) || 20));
    var s = Math.max(5, Math.min(c, Number(farnsworthWpm) || c));
    // ARRL PARIS Farnsworth timing: ta = (60*c - 37.2*s) / (c*s), tc = (3/19)*ta
    var ta = (60 * c - 37.2 * s) / (c * s);
    var tc = (3 / 19) * ta;
    return Math.round(tc * 1000);
  }

  function buildMorseSchedule(pattern, wpm, riseTimeMs) {
    var safeWpm = Math.max(5, Math.min(60, Number(wpm) || 20));
    var safeRiseMs = Math.max(0, Number(riseTimeMs) || 5);
    var dit = 1.2 / safeWpm;
    var dah = 3 * dit;
    var gap = dit;
    var rise = Math.min(safeRiseMs / 1000, dit * 0.4);

    var str = String(pattern || '');
    var elements = [];
    var cursor = 0;

    for (var i = 0; i < str.length; i += 1) {
      var sym = str[i];
      if (sym !== '.' && sym !== '-') continue;
      var dur = sym === '.' ? dit : dah;
      elements.push({
        start: cursor,
        end: cursor + dur,
        symbol: sym
      });
      cursor += dur;
      if (i < str.length - 1) {
        cursor += gap;
      }
    }

    return {
      totalDuration: cursor,
      totalDurationMs: Math.round(cursor * 1000),
      dit: dit,
      rise: rise,
      elements: elements
    };
  }

  function makeAttackCurve(peak, samples) {
    var curve = new Float32Array(samples);
    for (var i = 0; i < samples; i += 1) {
      var x = i / (samples - 1);
      curve[i] = peak * 0.5 * (1 - Math.cos(Math.PI * x));
    }
    return curve;
  }

  function makeDecayCurve(peak, samples) {
    var curve = new Float32Array(samples);
    for (var i = 0; i < samples; i += 1) {
      var x = i / (samples - 1);
      curve[i] = peak * 0.5 * (1 + Math.cos(Math.PI * x));
    }
    return curve;
  }

  function MorseAudioSynth() {
    this.ctx = null;
    this.activeOscs = [];
    this.activeGain = null;
    this.endTimer = null;
  }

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
    var ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        ctx.resume();
      } catch (_err) {
        // Ignore resume errors on restricted platforms
      }
    }
  };

  MorseAudioSynth.prototype.stop = function () {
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
        gain.gain.cancelScheduledValues(now);
        var currentVal = Math.max(0, gain.gain.value);
        gain.gain.setValueAtTime(currentVal, now);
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

  MorseAudioSynth.prototype.playErrorBuzz = function (options) {
    var opts = options || {};
    var volume = Math.max(0, Math.min(1, typeof opts.volume === 'number' ? opts.volume : 0.7));
    var leadIn = 0.006;
    var dur = 0.13;
    var totalMs = 140;

    this.stop();

    var ctx = this.ensureContext();
    if (!ctx) {
      return { totalDurationMs: totalMs };
    }

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        ctx.resume();
      } catch (_err) {
        // Ignore resume failure
      }
    }

    var tStart = ctx.currentTime + leadIn;
    var tEnd = tStart + dur;
    var osc1 = ctx.createOscillator();
    var osc2 = ctx.createOscillator();
    var gain = ctx.createGain();

    // Crisp flat-pitch triangle tritone dyad (C4 + F#4)
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(262, tStart);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(370, tStart);

    var peak = volume * 0.28;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.setValueAtTime(0, tStart);
    gain.gain.linearRampToValueAtTime(peak, tStart + 0.004);
    gain.gain.setValueAtTime(peak, tStart + 0.114);
    gain.gain.linearRampToValueAtTime(0, tEnd);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    this.activeOscs = [osc1, osc2];
    this.activeGain = gain;

    osc1.start(tStart);
    osc2.start(tStart);
    osc1.stop(tStart + 0.145);
    osc2.stop(tStart + 0.145);

    var self = this;
    this.endTimer = setTimeout(function () {
      self.endTimer = null;
      if (self.activeOscs[0] === osc1) {
        self.activeOscs = [];
        self.activeGain = null;
      }
    }, totalMs);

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
    var wpm = typeof opts.wpm === 'number' ? opts.wpm : 20;
    var frequency = typeof opts.frequency === 'number' ? opts.frequency : 600;
    var riseTimeMs = typeof opts.riseTimeMs === 'number' ? opts.riseTimeMs : 5;
    var volume = Math.max(0, Math.min(1, typeof opts.volume === 'number' ? opts.volume : 0.7));

    var schedule = buildMorseSchedule(pattern, wpm, riseTimeMs);
    var leadIn = 0.015;
    var totalMs = Math.round((leadIn + schedule.totalDuration) * 1000);

    this.stop();

    var ctx = this.ensureContext();
    if (!ctx) {
      this.endTimer = setTimeout(function () {
        this.endTimer = null;
        if (typeof onEnded === 'function') onEnded();
      }.bind(this), totalMs);
      return { totalDurationMs: totalMs };
    }

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        ctx.resume();
      } catch (_err) {
        // Ignore resume failure
      }
    }

    var startAt = ctx.currentTime + leadIn;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, startAt);

    gain.gain.setValueAtTime(0, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);

    var peak = volume * 0.45;
    var attackCurve = makeAttackCurve(peak, 32);
    var decayCurve = makeDecayCurve(peak, 32);
    var rise = schedule.rise;
    var eps = 0.0005;

    for (var i = 0; i < schedule.elements.length; i += 1) {
      var el = schedule.elements[i];
      var tStart = startAt + el.start;
      var tEnd = startAt + el.end;
      var elDur = tEnd - tStart;
      var segRise = Math.min(rise, elDur * 0.4);
      var tAttackEnd = tStart + segRise;
      var tDecayStart = Math.max(tAttackEnd + eps, tEnd - segRise);
      var segDecay = Math.max(0.001, tEnd - tDecayStart);

      try {
        if (segRise >= 0.001 && tDecayStart > tAttackEnd) {
          gain.gain.setValueAtTime(0, tStart);
          gain.gain.setValueCurveAtTime(attackCurve, tStart, segRise);
          gain.gain.setValueAtTime(peak, tAttackEnd);
          gain.gain.setValueAtTime(peak, tDecayStart);
          gain.gain.setValueCurveAtTime(decayCurve, tDecayStart, segDecay);
          gain.gain.setValueAtTime(0, tEnd);
        } else {
          gain.gain.setValueAtTime(0, tStart);
          gain.gain.linearRampToValueAtTime(peak, tStart + Math.max(0.001, segRise));
          gain.gain.setValueAtTime(peak, Math.max(tStart + 0.001, tEnd - Math.max(0.001, segRise)));
          gain.gain.linearRampToValueAtTime(0, tEnd);
        }
      } catch (_err) {
        gain.gain.setValueAtTime(0, tStart);
        gain.gain.linearRampToValueAtTime(peak, tStart + Math.max(0.001, segRise));
        gain.gain.setValueAtTime(peak, Math.max(tStart + 0.001, tEnd - Math.max(0.001, segRise)));
        gain.gain.linearRampToValueAtTime(0, tEnd);
      }
    }

    var stopAt = startAt + schedule.totalDuration + 0.02;
    this.activeOscs = [osc];
    this.activeGain = gain;

    osc.start(startAt);
    osc.stop(stopAt);

    var self = this;
    this.endTimer = setTimeout(function () {
      self.endTimer = null;
      if (self.activeOscs[0] === osc) {
        self.activeOscs = [];
        self.activeGain = null;
      }
      if (typeof onEnded === 'function') {
        onEnded();
      }
    }, totalMs);

    return { totalDurationMs: totalMs };
  };

  const api = {
    computeFarnsworthDelayMs: computeFarnsworthDelayMs,
    buildMorseSchedule: buildMorseSchedule,
    MorseAudioSynth: MorseAudioSynth
  };

  global.CWMachine = global.CWMachine || {};
  global.CWMachine.audio = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
