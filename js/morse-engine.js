(function (global) {
  'use strict';

  var data = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
    ? require('./morse-data.js')
    : (global.CWMachine && global.CWMachine.data);

  const MIN_ACC_SCORE = 0;
  const MAX_ACC_SCORE = 5;
  const INITIAL_ACC_SCORE = 3;
  const ACC_RIGHT_DELTA = 1;
  const ACC_WRONG_DELTA = -2;
  const RT_WINDOW_SIZE = 10;
  const DEFAULT_EFFECTIVE_WPM = 15;
  const DEFAULT_ICR_TARGET_MS = 800;
  const SESSION_LOG_DAYS = 7;
  const MAX_SESSION_LOG_ENTRIES = 500;
  const VALID_SESSION_MODES = ['machine', 'groups', 'words', 'callsigns'];

  function computeIcrTargetMs(effectiveWpm) {
    var safeWpm = Math.max(5, Math.min(60, Number(effectiveWpm) || DEFAULT_EFFECTIVE_WPM));
    return Math.round(12000 / safeWpm);
  }

  function computeRollingAvg(rts) {
    if (!Array.isArray(rts) || rts.length === 0) return null;
    var sum = 0;
    for (var i = 0; i < rts.length; i += 1) {
      sum += rts[i];
    }
    return Math.round(sum / rts.length);
  }

  function createCharStat() {
    return {
      attempts: 0,
      correct: 0,
      misses: 0,
      accScore: INITIAL_ACC_SCORE,
      recentRts: [],
      avgRtMs: null,
      bestRtMs: null
    };
  }

  function createSessionStats() {
    return {
      attempts: 0,
      correct: 0,
      icrHits: 0,
      misses: 0,
      streak: 0,
      bestStreak: 0,
      rtSumMs: 0,
      rtCount: 0
    };
  }

  function createDefaultState(initialChars) {
    var parsed = data.parseCharacterSet(
      initialChars == null ? data.CHAR_PRESETS.letters : initialChars
    );
    var activeChars = parsed.length >= 2
      ? parsed
      : data.parseCharacterSet(data.CHAR_PRESETS.letters);

    var charStats = {};
    for (var i = 0; i < data.ALL_CHARS.length; i += 1) {
      charStats[data.ALL_CHARS[i]] = createCharStat();
    }

    return {
      activeChars: activeChars,
      charStats: charStats,
      session: createSessionStats(),
      currentChar: null,
      missedCurrent: false,
      replayedCurrent: false,
      recentHistory: [],
      sessionLog: []
    };
  }

  function ensureCharEntry(state, ch) {
    if (!state.charStats[ch] || typeof state.charStats[ch] !== 'object') {
      state.charStats[ch] = createCharStat();
    } else {
      var st = state.charStats[ch];
      if (typeof st.accScore !== 'number' || !isFinite(st.accScore)) {
        st.accScore = INITIAL_ACC_SCORE;
      }
      if (!Array.isArray(st.recentRts)) {
        st.recentRts = [];
      }
    }
  }

  function setActiveChars(state, rawChars) {
    var parsed = data.parseCharacterSet(rawChars);
    if (parsed.length < 2) {
      return { ok: false, error: 'Select at least 2 valid Morse characters.' };
    }
    for (var i = 0; i < parsed.length; i += 1) {
      ensureCharEntry(state, parsed[i]);
    }
    state.activeChars = parsed;
    state.currentChar = null;
    state.missedCurrent = false;
    state.replayedCurrent = false;
    state.recentHistory = [];
    return { ok: true, activeChars: parsed.slice() };
  }

  function recordGradedChar(state, rawChar, isCorrect) {
    var ch = data.normalizeAnswerChar(rawChar);
    if (!ch || !Object.prototype.hasOwnProperty.call(data.MORSE_CODE, ch)) {
      return false;
    }
    ensureCharEntry(state, ch);
    var stat = state.charStats[ch];
    stat.attempts += 1;
    if (isCorrect) {
      stat.correct += 1;
      stat.accScore = Math.min(MAX_ACC_SCORE, stat.accScore + ACC_RIGHT_DELTA);
    } else {
      stat.misses += 1;
      stat.accScore = Math.max(MIN_ACC_SCORE, stat.accScore + ACC_WRONG_DELTA);
    }
    return true;
  }

  function markReplayed(state) {
    if (state && state.currentChar) {
      state.replayedCurrent = true;
    }
  }

  function computeSelectionWeight(stat, icrTargetMs) {
    var st = stat || createCharStat();
    var score = Math.max(MIN_ACC_SCORE, Math.min(MAX_ACC_SCORE,
      typeof st.accScore === 'number' && isFinite(st.accScore) ? st.accScore : INITIAL_ACC_SCORE
    ));
    var accDeficit = MAX_ACC_SCORE - score;
    var accWeight = 1 + accDeficit * accDeficit * 1.4;

    var speedBonus = 0;
    var target = (typeof icrTargetMs === 'number' && isFinite(icrTargetMs) && icrTargetMs > 0)
      ? icrTargetMs
      : DEFAULT_ICR_TARGET_MS;
    if (typeof st.avgRtMs === 'number' && isFinite(st.avgRtMs) && st.avgRtMs > target) {
      var slowExcess = Math.min(2.0, (st.avgRtMs - target) / target);
      speedBonus = slowExcess * 3.5;
    }

    return accWeight + speedBonus;
  }

  function selectNextChar(state, optionsOrRng) {
    var rand = Math.random;
    var icrTargetMs = DEFAULT_ICR_TARGET_MS;
    if (typeof optionsOrRng === 'function') {
      rand = optionsOrRng;
    } else if (optionsOrRng && typeof optionsOrRng === 'object') {
      if (typeof optionsOrRng.rng === 'function') rand = optionsOrRng.rng;
      if (typeof optionsOrRng.icrTargetMs === 'number' && isFinite(optionsOrRng.icrTargetMs) && optionsOrRng.icrTargetMs > 0) {
        icrTargetMs = optionsOrRng.icrTargetMs;
      }
    }

    var active = state.activeChars;
    if (!active || active.length === 0) {
      return null;
    }

    var history = Array.isArray(state.recentHistory) ? state.recentHistory : [];
    var last = history.length >= 1 ? history[history.length - 1] : null;
    var prev = history.length >= 2 ? history[history.length - 2] : null;

    var total = 0;
    var scores = new Array(active.length);
    for (var i = 0; i < active.length; i += 1) {
      var ch = active[i];
      ensureCharEntry(state, ch);
      var score = computeSelectionWeight(state.charStats[ch], icrTargetMs);

      if (active.length >= 3 && ch === last && ch === prev) {
        score *= 0.10;
      } else if (active.length >= 2 && ch === last) {
        score *= 0.35;
      }

      scores[i] = score;
      total += score;
    }

    var chosen = active[active.length - 1];
    if (total > 0) {
      var r = Math.min(Math.max(rand(), 0), 0.9999999999) * total;
      var acc = 0;
      for (var j = 0; j < active.length; j += 1) {
        acc += scores[j];
        if (r < acc) {
          chosen = active[j];
          break;
        }
      }
    }

    state.currentChar = chosen;
    state.missedCurrent = false;
    state.replayedCurrent = false;
    var nextHist = history.slice(-1);
    nextHist.push(chosen);
    state.recentHistory = nextHist;
    return chosen;
  }

  function applyMissPenalty(state, target) {
    ensureCharEntry(state, target);
    var stat = state.charStats[target];

    state.session.attempts += 1;
    state.session.misses += 1;
    state.session.streak = 0;

    stat.attempts += 1;
    stat.misses += 1;
    stat.accScore = Math.max(MIN_ACC_SCORE, stat.accScore + ACC_WRONG_DELTA);
  }

  function submitAnswer(state, rawInput, options) {
    var opts = options || {};
    var icrTargetMs = (typeof opts.icrTargetMs === 'number' && isFinite(opts.icrTargetMs) && opts.icrTargetMs > 0)
      ? opts.icrTargetMs
      : DEFAULT_ICR_TARGET_MS;
    var rtMs = Math.max(0, Math.round(Number(opts.rtMs) || 0));

    var typed = data.normalizeAnswerChar(rawInput);
    if (!typed || !state.currentChar) {
      return { ignored: true };
    }

    var target = state.currentChar;
    ensureCharEntry(state, target);
    var stat = state.charStats[target];

    if (typed === target) {
      if (!state.missedCurrent) {
        var afterReplay = !!state.replayedCurrent;

        state.session.attempts += 1;
        state.session.correct += 1;
        state.session.streak += 1;
        if (state.session.streak > state.session.bestStreak) {
          state.session.bestStreak = state.session.streak;
        }

        stat.attempts += 1;
        stat.correct += 1;
        stat.accScore = Math.min(MAX_ACC_SCORE, stat.accScore + ACC_RIGHT_DELTA);

        if (afterReplay) {
          state.currentChar = null;
          state.missedCurrent = false;
          state.replayedCurrent = false;

          return {
            ignored: false,
            correct: true,
            afterMiss: false,
            afterReplay: true,
            isIcr: false,
            rtMs: rtMs,
            avgRtMs: stat.avgRtMs,
            accScore: stat.accScore,
            icrTargetMs: icrTargetMs,
            target: target,
            typed: typed,
            shouldAdvance: true
          };
        }

        var isIcr = rtMs <= icrTargetMs;
        state.session.rtSumMs += rtMs;
        state.session.rtCount += 1;

        stat.bestRtMs = stat.bestRtMs === null ? rtMs : Math.min(stat.bestRtMs, rtMs);
        stat.recentRts.push(rtMs);
        if (stat.recentRts.length > RT_WINDOW_SIZE) {
          stat.recentRts = stat.recentRts.slice(-RT_WINDOW_SIZE);
        }
        stat.avgRtMs = computeRollingAvg(stat.recentRts);

        if (isIcr) {
          state.session.icrHits += 1;
        }

        state.currentChar = null;
        state.missedCurrent = false;
        state.replayedCurrent = false;

        return {
          ignored: false,
          correct: true,
          afterMiss: false,
          afterReplay: false,
          isIcr: isIcr,
          rtMs: rtMs,
          avgRtMs: stat.avgRtMs,
          accScore: stat.accScore,
          icrTargetMs: icrTargetMs,
          target: target,
          typed: typed,
          shouldAdvance: true
        };
      }

      state.currentChar = null;
      state.missedCurrent = false;
      state.replayedCurrent = false;
      return {
        ignored: false,
        correct: true,
        afterMiss: true,
        afterReplay: false,
        isIcr: false,
        rtMs: rtMs,
        avgRtMs: stat.avgRtMs,
        accScore: stat.accScore,
        icrTargetMs: icrTargetMs,
        target: target,
        typed: typed,
        shouldAdvance: true
      };
    }

    if (!state.missedCurrent) {
      applyMissPenalty(state, target);
      state.missedCurrent = true;
    }

    return {
      ignored: false,
      correct: false,
      target: target,
      typed: typed,
      rtMs: rtMs,
      accScore: stat.accScore,
      shouldAdvance: false,
      shouldReplay: true
    };
  }

  function skipCurrent(state) {
    if (!state.currentChar) {
      return { ignored: true };
    }
    var target = state.currentChar;
    if (!state.missedCurrent) {
      applyMissPenalty(state, target);
    }
    state.currentChar = null;
    state.missedCurrent = false;
    state.replayedCurrent = false;
    return {
      ignored: false,
      skipped: true,
      target: target,
      shouldAdvance: true
    };
  }

  function getCharacterRankings(state, limit, icrTargetMs) {
    var safeLimit = (typeof limit === 'number' && limit > 0) ? Math.floor(limit) : 5;
    var active = state.activeChars || [];
    var activeSet = new Set();
    var all = [];
    var untestedCount = 0;

    for (var i = 0; i < active.length; i += 1) {
      var ch = active[i];
      activeSet.add(ch);
      ensureCharEntry(state, ch);
      var st = state.charStats[ch];
      var accPct = st.attempts > 0 ? Math.round((st.correct / st.attempts) * 100) : null;
      if (st.attempts === 0) untestedCount += 1;
      all.push({
        char: ch,
        index: all.length,
        inActiveSet: true,
        stat: st,
        accScore: st.accScore,
        avgRtMs: st.avgRtMs,
        accPct: accPct,
        attempts: st.attempts,
        selectionWeight: computeSelectionWeight(st, icrTargetMs)
      });
    }

    for (var k = 0; k < data.ALL_CHARS.length; k += 1) {
      var extraCh = data.ALL_CHARS[k];
      if (activeSet.has(extraCh)) continue;
      var extraSt = state.charStats[extraCh];
      if (!extraSt || extraSt.attempts <= 0) continue;
      ensureCharEntry(state, extraCh);
      extraSt = state.charStats[extraCh];
      all.push({
        char: extraCh,
        index: all.length,
        inActiveSet: false,
        stat: extraSt,
        accScore: extraSt.accScore,
        avgRtMs: extraSt.avgRtMs,
        accPct: Math.round((extraSt.correct / extraSt.attempts) * 100),
        attempts: extraSt.attempts,
        selectionWeight: computeSelectionWeight(extraSt, icrTargetMs)
      });
    }

    var practiced = all.filter(function (item) { return item.attempts > 0; });
    practiced.sort(function (a, b) {
      if (b.accScore !== a.accScore) return b.accScore - a.accScore;
      var pa = a.accPct === null ? -1 : a.accPct;
      var pb = b.accPct === null ? -1 : b.accPct;
      if (pb !== pa) return pb - pa;
      var ra = a.avgRtMs === null ? Infinity : a.avgRtMs;
      var rb = b.avgRtMs === null ? Infinity : b.avgRtMs;
      if (ra !== rb) return ra - rb;
      return a.index - b.index;
    });

    var accWorstCount = practiced.length < 2 ? 0 : Math.min(safeLimit, Math.floor(practiced.length / 2));
    var accBestCount = Math.min(safeLimit, practiced.length - accWorstCount);
    var accBest = practiced.slice(0, accBestCount);
    var accWorst = accWorstCount > 0 ? practiced.slice(practiced.length - accWorstCount).reverse() : [];

    var timed = all.filter(function (item) { return item.avgRtMs !== null; });
    timed.sort(function (a, b) {
      if (a.avgRtMs !== b.avgRtMs) return a.avgRtMs - b.avgRtMs;
      var ba = a.stat.bestRtMs === null ? Infinity : a.stat.bestRtMs;
      var bb = b.stat.bestRtMs === null ? Infinity : b.stat.bestRtMs;
      if (ba !== bb) return ba - bb;
      if (b.accScore !== a.accScore) return b.accScore - a.accScore;
      return a.index - b.index;
    });

    var rtWorstCount = timed.length < 2 ? 0 : Math.min(safeLimit, Math.floor(timed.length / 2));
    var rtBestCount = Math.min(safeLimit, timed.length - rtWorstCount);
    var rtBest = timed.slice(0, rtBestCount);
    var rtWorst = rtWorstCount > 0 ? timed.slice(timed.length - rtWorstCount).reverse() : [];

    return {
      accuracy: {
        best: accBest,
        worst: accWorst,
        totalPracticed: practiced.length
      },
      timing: {
        best: rtBest,
        worst: rtWorst,
        totalTimed: timed.length
      },
      all: all,
      untestedCount: untestedCount
    };
  }

  function resetProgress(state) {
    var active = state.activeChars ? state.activeChars.slice() : data.parseCharacterSet(data.CHAR_PRESETS.letters);
    for (var i = 0; i < data.ALL_CHARS.length; i += 1) {
      state.charStats[data.ALL_CHARS[i]] = createCharStat();
    }
    state.activeChars = active;
    state.session = createSessionStats();
    state.currentChar = null;
    state.missedCurrent = false;
    state.replayedCurrent = false;
    state.recentHistory = [];
    state.sessionLog = [];
    return state;
  }

  function createSessionTimer() {
    return {
      elapsedMs: 0,
      startedAt: null
    };
  }

  function startSessionTimer(timer, nowMs) {
    if (!timer || timer.startedAt !== null) return timer;
    timer.startedAt = (typeof nowMs === 'number' && isFinite(nowMs)) ? nowMs : Date.now();
    return timer;
  }

  function pauseSessionTimer(timer, nowMs) {
    if (!timer || timer.startedAt === null) return timer;
    var now = (typeof nowMs === 'number' && isFinite(nowMs)) ? nowMs : Date.now();
    timer.elapsedMs += Math.max(0, now - timer.startedAt);
    timer.startedAt = null;
    return timer;
  }

  function resetSessionTimer(timer) {
    if (!timer) return createSessionTimer();
    timer.elapsedMs = 0;
    timer.startedAt = null;
    return timer;
  }

  function getSessionElapsedMs(timer, nowMs) {
    if (!timer) return 0;
    var total = (typeof timer.elapsedMs === 'number' && isFinite(timer.elapsedMs) && timer.elapsedMs > 0)
      ? timer.elapsedMs
      : 0;
    if (timer.startedAt !== null && typeof timer.startedAt === 'number' && isFinite(timer.startedAt)) {
      var now = (typeof nowMs === 'number' && isFinite(nowMs)) ? nowMs : Date.now();
      total += Math.max(0, now - timer.startedAt);
    }
    return total;
  }

  function formatElapsedTime(ms) {
    var safeMs = (typeof ms === 'number' && isFinite(ms) && ms > 0) ? ms : 0;
    var totalSeconds = Math.floor(safeMs / 1000);
    var hours = Math.floor(totalSeconds / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    var mm = (minutes < 10 ? '0' : '') + minutes;
    var ss = (seconds < 10 ? '0' : '') + seconds;
    if (hours > 0) {
      return hours + ':' + mm + ':' + ss;
    }
    return mm + ':' + ss;
  }

  function normalizeSessionLogEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (VALID_SESSION_MODES.indexOf(raw.mode) === -1) return null;
    if (typeof raw.accuracyPct !== 'number' || !isFinite(raw.accuracyPct)) return null;
    return {
      mode: raw.mode,
      endedAt: (typeof raw.endedAt === 'number' && isFinite(raw.endedAt) && raw.endedAt > 0)
        ? Math.floor(raw.endedAt)
        : 0,
      durationMs: (typeof raw.durationMs === 'number' && isFinite(raw.durationMs) && raw.durationMs > 0)
        ? Math.round(Math.min(raw.durationMs, 86400000))
        : 0,
      accuracyPct: Math.max(0, Math.min(100, Math.round(raw.accuracyPct)))
    };
  }

  function recordSessionLogEntry(state, rawEntry) {
    var entry = normalizeSessionLogEntry(rawEntry);
    if (!state || !entry) return null;
    if (!Array.isArray(state.sessionLog)) {
      state.sessionLog = [];
    }
    state.sessionLog.unshift(entry);
    if (state.sessionLog.length > MAX_SESSION_LOG_ENTRIES) {
      state.sessionLog = state.sessionLog.slice(0, MAX_SESSION_LOG_ENTRIES);
    }
    return entry;
  }

  function updateSessionLogEntry(state, entryRef, patch) {
    if (!state || !Array.isArray(state.sessionLog)) {
      return recordSessionLogEntry(state, patch);
    }
    var idx = entryRef ? state.sessionLog.indexOf(entryRef) : -1;
    if (idx === -1) {
      return recordSessionLogEntry(state, patch);
    }
    var p = (patch && typeof patch === 'object') ? patch : {};
    var normalized = normalizeSessionLogEntry({
      mode: p.mode !== undefined ? p.mode : entryRef.mode,
      endedAt: p.endedAt !== undefined ? p.endedAt : entryRef.endedAt,
      durationMs: p.durationMs !== undefined ? p.durationMs : entryRef.durationMs,
      accuracyPct: p.accuracyPct !== undefined ? p.accuracyPct : entryRef.accuracyPct
    });
    if (!normalized) return entryRef;
    entryRef.endedAt = normalized.endedAt;
    entryRef.durationMs = normalized.durationMs;
    entryRef.accuracyPct = normalized.accuracyPct;
    if (idx > 0) {
      state.sessionLog.splice(idx, 1);
      state.sessionLog.unshift(entryRef);
    }
    return entryRef;
  }

  function getLocalDayKey(ms) {
    if (typeof ms !== 'number' || !isFinite(ms) || ms <= 0) return null;
    var d = new Date(ms);
    if (isNaN(d.getTime())) return null;
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function groupSessionLogByDay(entries, options) {
    var list = Array.isArray(entries) ? entries : [];
    var opts = options || {};
    var days = (typeof opts.days === 'number' && isFinite(opts.days) && opts.days >= 1)
      ? Math.floor(opts.days)
      : SESSION_LOG_DAYS;
    var nowMs = (typeof opts.nowMs === 'number' && isFinite(opts.nowMs)) ? opts.nowMs : Date.now();
    var now = new Date(nowMs);
    var cutoffMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1)).getTime();
    var endOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();

    var byKey = Object.create(null);
    var totalSessions = 0;
    var totalDurationMs = 0;

    for (var i = 0; i < list.length; i += 1) {
      var entry = list[i];
      if (!entry || typeof entry !== 'object') continue;
      if (typeof entry.endedAt !== 'number' || !isFinite(entry.endedAt) || entry.endedAt <= 0) continue;
      if (entry.endedAt < cutoffMs || entry.endedAt >= endOfTodayMs) continue;
      var key = getLocalDayKey(entry.endedAt);
      if (!key) continue;

      if (!byKey[key]) {
        var ed = new Date(entry.endedAt);
        byKey[key] = {
          dayKey: key,
          dayStartMs: new Date(ed.getFullYear(), ed.getMonth(), ed.getDate()).getTime(),
          entries: [],
          sessionCount: 0,
          totalDurationMs: 0,
          weightedAccSum: 0,
          unweightedAccSum: 0
        };
      }

      var bucket = byKey[key];
      var dur = (typeof entry.durationMs === 'number' && isFinite(entry.durationMs) && entry.durationMs > 0)
        ? entry.durationMs
        : 0;
      var acc = (typeof entry.accuracyPct === 'number' && isFinite(entry.accuracyPct))
        ? Math.max(0, Math.min(100, entry.accuracyPct))
        : 0;

      bucket.entries.push(entry);
      bucket.sessionCount += 1;
      bucket.totalDurationMs += dur;
      bucket.weightedAccSum += acc * dur;
      bucket.unweightedAccSum += acc;

      totalSessions += 1;
      totalDurationMs += dur;
    }

    var groups = Object.keys(byKey).sort().reverse().map(function (key) {
      var b = byKey[key];
      b.entries.sort(function (a, c) { return c.endedAt - a.endedAt; });
      var avgAcc = b.totalDurationMs > 0
        ? Math.round(b.weightedAccSum / b.totalDurationMs)
        : Math.round(b.unweightedAccSum / b.sessionCount);
      return {
        dayKey: b.dayKey,
        dayStartMs: b.dayStartMs,
        entries: b.entries,
        sessionCount: b.sessionCount,
        totalDurationMs: b.totalDurationMs,
        accuracyPct: Math.max(0, Math.min(100, avgAcc))
      };
    });

    return {
      days: groups,
      totalSessions: totalSessions,
      totalDurationMs: totalDurationMs,
      windowDays: days
    };
  }

  const api = {
    MIN_ACC_SCORE: MIN_ACC_SCORE,
    MAX_ACC_SCORE: MAX_ACC_SCORE,
    INITIAL_ACC_SCORE: INITIAL_ACC_SCORE,
    ACC_RIGHT_DELTA: ACC_RIGHT_DELTA,
    ACC_WRONG_DELTA: ACC_WRONG_DELTA,
    RT_WINDOW_SIZE: RT_WINDOW_SIZE,
    DEFAULT_EFFECTIVE_WPM: DEFAULT_EFFECTIVE_WPM,
    DEFAULT_ICR_TARGET_MS: DEFAULT_ICR_TARGET_MS,
    SESSION_LOG_DAYS: SESSION_LOG_DAYS,
    MAX_SESSION_LOG_ENTRIES: MAX_SESSION_LOG_ENTRIES,
    computeIcrTargetMs: computeIcrTargetMs,
    computeRollingAvg: computeRollingAvg,
    computeSelectionWeight: computeSelectionWeight,
    createCharStat: createCharStat,
    createSessionStats: createSessionStats,
    createSessionTimer: createSessionTimer,
    startSessionTimer: startSessionTimer,
    pauseSessionTimer: pauseSessionTimer,
    resetSessionTimer: resetSessionTimer,
    getSessionElapsedMs: getSessionElapsedMs,
    formatElapsedTime: formatElapsedTime,
    normalizeSessionLogEntry: normalizeSessionLogEntry,
    recordSessionLogEntry: recordSessionLogEntry,
    updateSessionLogEntry: updateSessionLogEntry,
    getLocalDayKey: getLocalDayKey,
    groupSessionLogByDay: groupSessionLogByDay,
    createDefaultState: createDefaultState,
    setActiveChars: setActiveChars,
    recordGradedChar: recordGradedChar,
    markReplayed: markReplayed,
    selectNextChar: selectNextChar,
    submitAnswer: submitAnswer,
    skipCurrent: skipCurrent,
    getCharacterRankings: getCharacterRankings,
    resetProgress: resetProgress
  };

  global.CWMachine = global.CWMachine || {};
  global.CWMachine.engine = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
