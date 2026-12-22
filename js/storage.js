(function (global) {
  'use strict';

  var data = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
    ? require('./morse-data.js')
    : (global.CWMachine && global.CWMachine.data);

  var engine = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
    ? require('./morse-engine.js')
    : (global.CWMachine && global.CWMachine.engine);

  const STORAGE_KEY = 'cwmobile_icr_v1';

  const DEFAULT_SETTINGS = {
    wpm: 25,
    effectiveWpm: 15,
    extraWordSpaces: 0,
    startDelaySec: 2,
    frequency: 600,
    riseTimeMs: 5,
    volume: 0.7,
    autoReplayOnMiss: true,
    errorBuzzOnMiss: true,
    statsSort: 'set',
    practiceMode: 'machine',
    groupLength: 2,
    groupDurationSec: 60,
    groupCharset: 'letters',
    wordSets: ['states', 'pota', 'qso'],
    customWords: '',
    wordMaxLength: 0,
    callsignFormat: 'all',
    sessionLength: 25,
    copyBehindCue: false
  };

  const VALID_STATS_SORTS = ['set', 'accuracy', 'timing'];
  const VALID_MODES = ['machine', 'groups', 'words', 'callsigns'];
  const VALID_GROUP_CHARSETS = ['letters', 'numbers', 'mixed', 'custom'];
  const VALID_GROUP_DURATIONS = [30, 60, 120, 180];
  const VALID_WORD_SETS = ['states', 'pota', 'qso', 'custom'];
  const VALID_WORD_MAX_LENS = [0, 2, 3, 4, 5];
  const VALID_CALL_FORMATS = ['all', 'short'];
  const VALID_SESSION_LENS = [10, 20, 25, 50];

  function clamp(val, min, max, fallback) {
    var num = Number(val);
    if (!isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  }

  function sanitizeWordSets(raw) {
    if (!Array.isArray(raw)) return DEFAULT_SETTINGS.wordSets.slice();
    var out = [];
    for (var i = 0; i < raw.length; i += 1) {
      var k = String(raw[i]);
      if (VALID_WORD_SETS.indexOf(k) !== -1 && out.indexOf(k) === -1) {
        out.push(k);
      }
    }
    return out.length > 0 ? out : DEFAULT_SETTINGS.wordSets.slice();
  }

  function sanitizeSettings(raw) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var wpm = Math.round(clamp(src.wpm, 10, 45, DEFAULT_SETTINGS.wpm));

    var effectiveWpm = Math.min(wpm, DEFAULT_SETTINGS.effectiveWpm);
    if (typeof src.effectiveWpm === 'number' && isFinite(src.effectiveWpm)) {
      effectiveWpm = Math.round(clamp(src.effectiveWpm, 5, wpm, effectiveWpm));
    } else if (typeof src.farnsworthWpm === 'number' && isFinite(src.farnsworthWpm)) {
      effectiveWpm = Math.round(clamp(src.farnsworthWpm, 5, wpm, effectiveWpm));
    } else if (typeof src.icrTargetWpm === 'number' && isFinite(src.icrTargetWpm)) {
      effectiveWpm = Math.round(clamp(src.icrTargetWpm, 5, wpm, effectiveWpm));
    } else if (typeof src.icrTargetDits === 'number' && isFinite(src.icrTargetDits) && src.icrTargetDits > 0) {
      effectiveWpm = Math.round(clamp((wpm * 10) / src.icrTargetDits, 5, wpm, effectiveWpm));
    } else if (typeof src.icrTargetMs === 'number' && isFinite(src.icrTargetMs) && src.icrTargetMs > 0) {
      effectiveWpm = Math.round(clamp(12000 / src.icrTargetMs, 5, wpm, effectiveWpm));
    }

    var groupDurationSec = VALID_GROUP_DURATIONS.indexOf(Number(src.groupDurationSec)) !== -1
      ? Number(src.groupDurationSec)
      : DEFAULT_SETTINGS.groupDurationSec;
    var wordMaxLength = VALID_WORD_MAX_LENS.indexOf(Number(src.wordMaxLength)) !== -1
      ? Number(src.wordMaxLength)
      : DEFAULT_SETTINGS.wordMaxLength;
    var sessionLength = VALID_SESSION_LENS.indexOf(Number(src.sessionLength)) !== -1
      ? Number(src.sessionLength)
      : DEFAULT_SETTINGS.sessionLength;

    return {
      wpm: wpm,
      effectiveWpm: effectiveWpm,
      extraWordSpaces: Math.round(clamp(src.extraWordSpaces, 0, 5, DEFAULT_SETTINGS.extraWordSpaces)),
      startDelaySec: Math.round(clamp(src.startDelaySec, 0, 5, DEFAULT_SETTINGS.startDelaySec)),
      frequency: Math.round(clamp(src.frequency, 350, 1000, DEFAULT_SETTINGS.frequency)),
      riseTimeMs: Math.round(clamp(src.riseTimeMs, 2, 15, DEFAULT_SETTINGS.riseTimeMs)),
      volume: Math.round(clamp(src.volume, 0, 1, DEFAULT_SETTINGS.volume) * 100) / 100,
      autoReplayOnMiss: typeof src.autoReplayOnMiss === 'boolean' ? src.autoReplayOnMiss : DEFAULT_SETTINGS.autoReplayOnMiss,
      errorBuzzOnMiss: typeof src.errorBuzzOnMiss === 'boolean' ? src.errorBuzzOnMiss : DEFAULT_SETTINGS.errorBuzzOnMiss,
      statsSort: VALID_STATS_SORTS.indexOf(src.statsSort) !== -1 ? src.statsSort : DEFAULT_SETTINGS.statsSort,
      practiceMode: VALID_MODES.indexOf(src.practiceMode) !== -1 ? src.practiceMode : DEFAULT_SETTINGS.practiceMode,
      groupLength: Math.round(clamp(src.groupLength, 1, 5, DEFAULT_SETTINGS.groupLength)),
      groupDurationSec: groupDurationSec,
      groupCharset: VALID_GROUP_CHARSETS.indexOf(src.groupCharset) !== -1 ? src.groupCharset : DEFAULT_SETTINGS.groupCharset,
      wordSets: sanitizeWordSets(src.wordSets),
      customWords: typeof src.customWords === 'string' ? src.customWords.slice(0, 4000) : '',
      wordMaxLength: wordMaxLength,
      callsignFormat: VALID_CALL_FORMATS.indexOf(src.callsignFormat) !== -1 ? src.callsignFormat : DEFAULT_SETTINGS.callsignFormat,
      sessionLength: sessionLength,
      copyBehindCue: typeof src.copyBehindCue === 'boolean' ? src.copyBehindCue : DEFAULT_SETTINGS.copyBehindCue
    };
  }

  function sanitizeNonNegInt(val) {
    var num = Number(val);
    if (!isFinite(num) || num < 0) return 0;
    return Math.floor(num);
  }

  function sanitizeNullableMs(val) {
    if (val === null || val === undefined || val === '') return null;
    var num = Number(val);
    if (!isFinite(num) || num < 0) return null;
    return Math.round(Math.min(num, 60000));
  }

  function sanitizeRecentRts(rawRts, legacyEmaMs) {
    var rts = [];
    if (Array.isArray(rawRts)) {
      for (var i = 0; i < rawRts.length; i += 1) {
        var v = sanitizeNullableMs(rawRts[i]);
        if (v !== null) rts.push(v);
      }
      if (rts.length > engine.RT_WINDOW_SIZE) {
        rts = rts.slice(-engine.RT_WINDOW_SIZE);
      }
    } else {
      var migrated = sanitizeNullableMs(legacyEmaMs);
      if (migrated !== null) {
        rts.push(migrated);
      }
    }
    return rts;
  }

  function sanitizeGroupRuns(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length; i += 1) {
      var r = raw[i];
      if (!r || typeof r !== 'object') continue;
      out.push({
        pct: Math.round(clamp(r.pct, 0, 100, 0)),
        errors: sanitizeNonNegInt(r.errors),
        groupLength: Math.round(clamp(r.groupLength, 1, 5, 2)),
        effectiveWpm: Math.round(clamp(r.effectiveWpm, 5, 45, 15)),
        charset: VALID_GROUP_CHARSETS.indexOf(r.charset) !== -1 ? r.charset : 'letters'
      });
    }
    return out.slice(-5);
  }

  function sanitizeProgress(raw) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var parsedActive = data.parseCharacterSet(src.activeChars);
    if (parsedActive.length < 2) {
      return { ok: false, error: 'Imported character set must contain at least 2 valid Morse characters.' };
    }

    var state = engine.createDefaultState(parsedActive);

    if (src.charStats && typeof src.charStats === 'object') {
      for (var j = 0; j < data.ALL_CHARS.length; j += 1) {
        var c = data.ALL_CHARS[j];
        var st = src.charStats[c];
        if (st && typeof st === 'object') {
          var recentRts = sanitizeRecentRts(st.recentRts, st.emaRtMs);
          var accScore = (typeof st.accScore === 'number' && isFinite(st.accScore))
            ? Math.round(clamp(st.accScore, engine.MIN_ACC_SCORE, engine.MAX_ACC_SCORE, engine.INITIAL_ACC_SCORE))
            : engine.INITIAL_ACC_SCORE;
          state.charStats[c] = {
            attempts: sanitizeNonNegInt(st.attempts),
            correct: sanitizeNonNegInt(st.correct),
            icrHits: sanitizeNonNegInt(st.icrHits),
            slowHits: sanitizeNonNegInt(st.slowHits),
            misses: sanitizeNonNegInt(st.misses),
            accScore: accScore,
            recentRts: recentRts,
            avgRtMs: engine.computeRollingAvg(recentRts),
            bestRtMs: sanitizeNullableMs(st.bestRtMs),
            lastRtMs: sanitizeNullableMs(st.lastRtMs)
          };
        }
      }
    }

    if (src.lifetime && typeof src.lifetime === 'object') {
      state.lifetime = {
        attempts: sanitizeNonNegInt(src.lifetime.attempts),
        correct: sanitizeNonNegInt(src.lifetime.correct),
        icrHits: sanitizeNonNegInt(src.lifetime.icrHits),
        misses: sanitizeNonNegInt(src.lifetime.misses),
        bestStreak: sanitizeNonNegInt(src.lifetime.bestStreak)
      };
    }

    state.recentGroupRuns = sanitizeGroupRuns(src.recentGroupRuns);
    return { ok: true, progress: state };
  }

  function serializeProgress(engineState) {
    return {
      activeChars: engineState.activeChars.slice(),
      charStats: JSON.parse(JSON.stringify(engineState.charStats)),
      lifetime: Object.assign({}, engineState.lifetime),
      recentGroupRuns: Array.isArray(engineState.recentGroupRuns) ? engineState.recentGroupRuns.slice(-5) : []
    };
  }

  function serializeExport(settings, engineState) {
    return {
      app: 'cwmobile-icr',
      version: 2,
      exportedAt: new Date().toISOString(),
      settings: sanitizeSettings(settings),
      progress: serializeProgress(engineState)
    };
  }

  function validateImportPayload(rawJson) {
    var parsed;
    try {
      parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    } catch (_err) {
      return { ok: false, error: 'Invalid JSON file.' };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Backup file must contain a JSON object.' };
    }
    if (!parsed.progress || typeof parsed.progress !== 'object') {
      return { ok: false, error: 'Backup file is missing progress data.' };
    }

    var progRes = sanitizeProgress(parsed.progress);
    if (!progRes.ok) {
      return progRes;
    }

    return {
      ok: true,
      settings: sanitizeSettings(parsed.settings),
      progress: progRes.progress
    };
  }

  function loadAppData() {
    var defaults = {
      settings: Object.assign({}, DEFAULT_SETTINGS, { wordSets: DEFAULT_SETTINGS.wordSets.slice() }),
      state: engine.createDefaultState(data.CHAR_PRESETS.letters)
    };

    try {
      if (typeof localStorage === 'undefined') return defaults;
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;

      var settings = sanitizeSettings(parsed.settings);
      var progRes = sanitizeProgress(parsed.progress);
      return {
        settings: settings,
        state: progRes.ok ? progRes.progress : defaults.state
      };
    } catch (_err) {
      return defaults;
    }
  }

  function saveAppData(settings, engineState) {
    try {
      if (typeof localStorage === 'undefined') return false;
      var payload = {
        version: 2,
        settings: sanitizeSettings(settings),
        progress: serializeProgress(engineState)
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (_err) {
      return false;
    }
  }

  const api = {
    STORAGE_KEY: STORAGE_KEY,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    sanitizeSettings: sanitizeSettings,
    loadAppData: loadAppData,
    saveAppData: saveAppData,
    serializeExport: serializeExport,
    validateImportPayload: validateImportPayload
  };

  global.CWMachine = global.CWMachine || {};
  global.CWMachine.storage = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
