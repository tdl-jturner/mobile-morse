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
    frequency: 600,
    riseTimeMs: 5,
    volume: 0.7,
    autoReplayOnMiss: true,
    errorBuzzOnMiss: true,
    statsSort: 'set',
    practiceMode: 'machine',
    groupLength: 2,
    wordSet: 'all',
    customWords: '',
    wordMaxLength: 0,
    callsignMaxLength: 0
  };

  const VALID_STATS_SORTS = ['set', 'accuracy', 'timing'];
  const VALID_MODES = ['machine', 'groups', 'words', 'callsigns'];
  const VALID_GROUP_LENGTHS = [0, 1, 2, 3, 4, 5];
  const VALID_WORD_SETS = ['all', 'states', 'pota', 'qso', 'custom'];
  const VALID_WORD_MAX_LENS = [0, 2, 3, 4, 5];
  const VALID_CALL_MAX_LENS = [0, 3, 4, 5, 6];

  function clamp(val, min, max, fallback) {
    var num = Number(val);
    if (!isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  }

  function sanitizeWordSet(rawSet, legacySets) {
    if (typeof rawSet === 'string' && VALID_WORD_SETS.indexOf(rawSet) !== -1) {
      return rawSet;
    }
    if (Array.isArray(legacySets)) {
      var valid = [];
      for (var i = 0; i < legacySets.length; i += 1) {
        var k = String(legacySets[i]);
        if (k !== 'all' && VALID_WORD_SETS.indexOf(k) !== -1 && valid.indexOf(k) === -1) {
          valid.push(k);
        }
      }
      if (valid.length === 1) return valid[0];
      if (valid.length > 1) return 'all';
    }
    return DEFAULT_SETTINGS.wordSet;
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

    var groupLength = (src.groupLength !== undefined && src.groupLength !== null && src.groupLength !== '' && VALID_GROUP_LENGTHS.indexOf(Number(src.groupLength)) !== -1)
      ? Number(src.groupLength)
      : DEFAULT_SETTINGS.groupLength;

    var wordMaxLength = (src.wordMaxLength !== undefined && src.wordMaxLength !== null && src.wordMaxLength !== '' && VALID_WORD_MAX_LENS.indexOf(Number(src.wordMaxLength)) !== -1)
      ? Number(src.wordMaxLength)
      : DEFAULT_SETTINGS.wordMaxLength;

    var callsignMaxLength = DEFAULT_SETTINGS.callsignMaxLength;
    if (src.callsignMaxLength !== undefined && src.callsignMaxLength !== null && src.callsignMaxLength !== '' && VALID_CALL_MAX_LENS.indexOf(Number(src.callsignMaxLength)) !== -1) {
      callsignMaxLength = Number(src.callsignMaxLength);
    } else if (src.callsignFormat === 'short') {
      callsignMaxLength = 5;
    }

    return {
      wpm: wpm,
      effectiveWpm: effectiveWpm,
      frequency: Math.round(clamp(src.frequency, 350, 1000, DEFAULT_SETTINGS.frequency)),
      riseTimeMs: Math.round(clamp(src.riseTimeMs, 2, 15, DEFAULT_SETTINGS.riseTimeMs)),
      volume: Math.round(clamp(src.volume, 0, 1, DEFAULT_SETTINGS.volume) * 100) / 100,
      autoReplayOnMiss: typeof src.autoReplayOnMiss === 'boolean' ? src.autoReplayOnMiss : DEFAULT_SETTINGS.autoReplayOnMiss,
      errorBuzzOnMiss: typeof src.errorBuzzOnMiss === 'boolean' ? src.errorBuzzOnMiss : DEFAULT_SETTINGS.errorBuzzOnMiss,
      statsSort: VALID_STATS_SORTS.indexOf(src.statsSort) !== -1 ? src.statsSort : DEFAULT_SETTINGS.statsSort,
      practiceMode: VALID_MODES.indexOf(src.practiceMode) !== -1 ? src.practiceMode : DEFAULT_SETTINGS.practiceMode,
      groupLength: groupLength,
      wordSet: sanitizeWordSet(src.wordSet, src.wordSets),
      customWords: typeof src.customWords === 'string' ? src.customWords.slice(0, 4000) : '',
      wordMaxLength: wordMaxLength,
      callsignMaxLength: callsignMaxLength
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

  function sanitizeSessionLog(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length && out.length < engine.MAX_SESSION_LOG_ENTRIES; i += 1) {
      var entry = engine.normalizeSessionLogEntry(raw[i]);
      if (entry) out.push(entry);
    }
    return out;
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
            misses: sanitizeNonNegInt(st.misses),
            accScore: accScore,
            recentRts: recentRts,
            avgRtMs: engine.computeRollingAvg(recentRts),
            bestRtMs: sanitizeNullableMs(st.bestRtMs)
          };
        }
      }
    }

    state.sessionLog = sanitizeSessionLog(src.sessionLog);

    return { ok: true, progress: state };
  }

  function serializeProgress(engineState) {
    var charStats = {};
    for (var i = 0; i < data.ALL_CHARS.length; i += 1) {
      var ch = data.ALL_CHARS[i];
      var st = engineState.charStats[ch];
      if (!st) continue;
      charStats[ch] = {
        attempts: st.attempts,
        correct: st.correct,
        misses: st.misses,
        accScore: st.accScore,
        recentRts: Array.isArray(st.recentRts) ? st.recentRts.slice() : [],
        avgRtMs: st.avgRtMs,
        bestRtMs: st.bestRtMs
      };
    }
    return {
      activeChars: engineState.activeChars.slice(),
      charStats: charStats,
      sessionLog: sanitizeSessionLog(engineState && engineState.sessionLog)
    };
  }

  function serializeExport(settings, engineState) {
    return {
      app: 'morse-mobile',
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
      settings: Object.assign({}, DEFAULT_SETTINGS),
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
