'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const data = require('../js/morse-data.js');
const engine = require('../js/morse-engine.js');
const audio = require('../js/audio-synth.js');
const words = require('../js/word-sets.js');
const storage = require('../js/storage.js');

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('ALL_CHARS contains 47 unique valid ITU Morse characters including all 7 prosigns', () => {
  assert.equal(data.ALL_CHARS.length, 47);
  assert.equal(new Set(data.ALL_CHARS).size, 47);
  for (const ps of ['=', '+', '%', '(', '&', '*', '<']) {
    assert.ok(data.ALL_CHARS.includes(ps), `Missing prosign ${ps}`);
    assert.ok(data.getProsignInfo(ps), `Missing prosign info for ${ps}`);
  }
  for (const ch of data.ALL_CHARS) {
    const pattern = data.MORSE_CODE[ch];
    assert.ok(typeof pattern === 'string' && pattern.length > 0, `Missing pattern for ${ch}`);
    assert.match(pattern, /^[.-]+$/, `Invalid symbols in pattern for ${ch}: ${pattern}`);
  }
});

test('parseCharacterSet deduplicates, uppercases, filters invalid chars, and expands prosign tokens', () => {
  assert.deepEqual(data.parseCharacterSet('k m r k! @ z ? ='), ['K', 'M', 'R', 'Z', '?', '=']);
  assert.deepEqual(data.parseCharacterSet('<ar> <SK> <bt> <kn> <as> <bk> <ka> + %'), ['+', '%', '=', '(', '&', '*', '<']);
});

test('computeIcrTargetMs computes PARIS character slot from unified effectiveWpm', () => {
  assert.equal(engine.computeIcrTargetMs(15), 800);
  assert.equal(engine.computeIcrTargetMs(20), 600);
  assert.equal(engine.computeIcrTargetMs(25), 480);
  assert.equal(engine.computeIcrTargetMs(30), 400);
});

test('computeFarnsworthTiming and buildSequenceSchedule follow ARRL PARIS Farnsworth timing', () => {
  const t20 = audio.computeFarnsworthTiming(20, 20, 0);
  assert.equal(t20.interCharMs, 180);
  assert.equal(t20.wordGapMs, 420);

  const t20_15 = audio.computeFarnsworthTiming(20, 15, 0);
  assert.equal(t20_15.interCharMs, 338);
  assert.equal(audio.computeFarnsworthDelayMs(20, 15), 338);

  const tEws = audio.computeFarnsworthTiming(20, 15, 2);
  assert.ok(Math.abs(tEws.wordGapSec - t20_15.interWordSec * 3) < 1e-9);

  // Clamps effectiveWpm <= charWpm
  assert.equal(audio.computeFarnsworthDelayMs(15, 25), 240);

  // Sequence schedule adds word gap cleanly between groups
  const oneWord = audio.buildSequenceSchedule('KM', { wpm: 20, effectiveWpm: 20, extraWordSpaces: 0 });
  const twoWords = audio.buildSequenceSchedule('KM KM', { wpm: 20, effectiveWpm: 20, extraWordSpaces: 0 });
  assert.ok(twoWords.totalDuration > oneWord.totalDuration * 2);
  assert.ok(Math.abs((twoWords.totalDuration - oneWord.totalDuration * 2) - 0.42) < 1e-9);
});

test('WORD_SETS has 50 unique US states, POTA/QSO sets, custom parsing, and maxLength filtering', () => {
  assert.equal(words.WORD_SETS.states.length, 50);
  assert.equal(new Set(words.WORD_SETS.states).size, 50);
  assert.ok(words.WORD_SETS.pota.length >= 40);
  assert.ok(words.WORD_SETS.qso.length >= 80);

  const max3 = words.getWordPool({ enabledSets: ['states', 'pota', 'qso'], maxLength: 3 });
  assert.ok(max3.length > 50);
  for (const w of max3) assert.ok(w.length <= 3, `Expected <=3 chars: ${w}`);

  const custom = words.getWordPool({ enabledSets: ['custom'], customWords: 'cq, test, bad!word, k7abc cq', maxLength: 0 });
  assert.deepEqual(custom, ['CQ', 'TEST', 'K7ABC']);

  assert.match(words.generatePotaParkId(makeRng(7)), /^US\d{4}$/);
});

test('generateUsCallsign produces only FCC-valid US callsign formats', () => {
  const rng = makeRng(99);
  const validAll = /^(?:[KNW]\d[A-Z]{2,3}|(?:A[A-L]|[KNW][A-Z])\d[A-Z]{1,2}|[KNW][A-Z]\d[A-Z]{3})$/;
  const validShort = /^(?:[KNW]\d[A-Z]{2}|(?:A[A-L]|[KNW][A-Z])\d[A-Z]{1,2})$/;

  for (let i = 0; i < 500; i += 1) {
    const c = words.generateUsCallsign(rng, 'all');
    assert.match(c, validAll, `Invalid US callsign: ${c}`);
    // Ensure no invalid AA..AL 2x3 callsign is ever generated
    assert.ok(!/^A[A-Z]\d[A-Z]{3}$/.test(c), `Invalid A* 2x3 callsign: ${c}`);
  }

  for (let i = 0; i < 200; i += 1) {
    const c = words.generateUsCallsign(rng, 'short');
    assert.match(c, validShort, `Invalid short US callsign: ${c}`);
  }
});

test('generateCodeGroups and gradeCopy handle multi-char and 1-char continuous copy', () => {
  const rng = makeRng(42);
  const cg = words.generateCodeGroups({
    chars: ['K', 'M', 'U', 'R'],
    groupLength: 2,
    durationSec: 10,
    charWpm: 25,
    effectiveWpm: 15,
    extraWordSpaces: 0,
    rng
  });
  assert.ok(cg.groups.length >= 2);
  assert.ok(cg.groups.every((g) => g.length === 2));

  const perfect = words.gradeCopy(cg.groups, cg.text);
  assert.equal(perfect.accuracyPct, 100);
  assert.equal(perfect.errorChars, 0);
  assert.equal(perfect.passed90, true);

  const partial = words.gradeCopy(['KM', 'UR'], 'KX UR');
  assert.equal(partial.errorChars, 1);
  assert.equal(partial.accuracyPct, 75);
  assert.equal(partial.passed90, false);

  // 1-char groups copied without spaces
  const singles = words.gradeCopy(['K', 'M', 'U'], 'KMU');
  assert.equal(singles.accuracyPct, 100);
  assert.equal(singles.passed90, true);
});

test('generateSingleCodeGroup creates exact-length group and avoids immediate repeat', () => {
  const rng = makeRng(7);
  const g1 = words.generateSingleCodeGroup({ chars: ['K', 'M'], groupLength: 3 }, rng);
  assert.equal(g1.length, 3);
  assert.match(g1, /^[KM]{3}$/);

  const g2 = words.generateSingleCodeGroup({ chars: ['K', 'M'], groupLength: 1, lastGroup: 'K' }, () => 0);
  assert.equal(g2, 'M');
});

test('recordGradedChar updates 5-point accuracy scale cleanly', () => {
  const state = engine.createDefaultState('KM');
  assert.equal(state.charStats.K.accScore, 3);
  engine.recordGradedChar(state, 'k', true);
  assert.equal(state.charStats.K.accScore, 4);
  engine.recordGradedChar(state, 'K', false);
  assert.equal(state.charStats.K.accScore, 2);
  engine.recordGradedChar(state, 'K', false);
  assert.equal(state.charStats.K.accScore, 0);
  assert.equal(engine.recordGradedChar(state, ' ', true), false);
});

test('5-point accuracy scale, skip penalty, and rolling average RT window', () => {
  const state = engine.createDefaultState('KM');
  state.currentChar = 'K';
  const r1 = engine.submitAnswer(state, 'k', { rtMs: 320, icrTargetMs: 800 });
  assert.equal(r1.isIcr, true);
  assert.equal(state.charStats.K.accScore, 4);

  state.currentChar = 'K';
  engine.submitAnswer(state, ';', { rtMs: 200, icrTargetMs: 800 });
  assert.equal(state.charStats.K.accScore, 2);
  // Second wrong on same prompt doesn't double-deduct
  engine.submitAnswer(state, 'Z', { rtMs: 200, icrTargetMs: 800 });
  assert.equal(state.charStats.K.accScore, 2);

  // Skip after miss doesn't double-deduct
  engine.skipCurrent(state);
  assert.equal(state.charStats.K.accScore, 2);

  // Fresh skip deducts -2
  state.currentChar = 'M';
  engine.skipCurrent(state);
  assert.equal(state.charStats.M.accScore, 1);

  // Rolling average keeps last 10 clean RTs
  state.currentChar = 'M';
  engine.submitAnswer(state, 'M', { rtMs: 1200, icrTargetMs: 800 });
  for (let i = 0; i < 10; i += 1) {
    state.currentChar = 'M';
    engine.submitAnswer(state, 'M', { rtMs: 400, icrTargetMs: 800 });
  }
  assert.equal(state.charStats.M.recentRts.length, 10);
  assert.equal(state.charStats.M.avgRtMs, 400);
});

test('selectNextChar prioritizes lower accuracy over slow, and slow over fast', () => {
  const state = engine.createDefaultState('ABCDE');
  state.charStats.A.accScore = 1;
  state.charStats.A.avgRtMs = 500;
  state.charStats.B.accScore = 5;
  state.charStats.B.avgRtMs = 1500;
  for (const ch of ['C', 'D', 'E']) {
    state.charStats[ch].accScore = 5;
    state.charStats[ch].avgRtMs = 350;
  }

  const rng = makeRng(12345);
  const counts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  for (let i = 0; i < 2000; i += 1) {
    counts[engine.selectNextChar(state, { rng, icrTargetMs: 800 })] += 1;
  }

  assert.ok(counts.A > counts.B * 2.0, `Expected low-acc (${counts.A}) >> slow (${counts.B})`);
  assert.ok(counts.B > counts.C * 2.5, `Expected slow (${counts.B}) >> fast (${counts.C})`);
});

test('getCharacterRankings builds separate non-overlapping Accuracy and Timing rankings', () => {
  const state = engine.createDefaultState('ABCDEF');
  Object.assign(state.charStats.A, { attempts: 4, correct: 4, accScore: 5, recentRts: [1100], avgRtMs: 1100, bestRtMs: 1100 });
  Object.assign(state.charStats.B, { attempts: 4, correct: 1, misses: 3, accScore: 1, recentRts: [280], avgRtMs: 280, bestRtMs: 280 });
  Object.assign(state.charStats.C, { attempts: 4, correct: 3, misses: 1, accScore: 4, recentRts: [400], avgRtMs: 400, bestRtMs: 400 });
  Object.assign(state.charStats.D, { attempts: 4, correct: 2, misses: 2, accScore: 2, recentRts: [900], avgRtMs: 900, bestRtMs: 900 });

  const r = engine.getCharacterRankings(state, 5, 800);
  assert.equal(r.untestedCount, 2);
  assert.deepEqual(r.accuracy.best.map((x) => x.char), ['A', 'C']);
  assert.deepEqual(r.accuracy.worst.map((x) => x.char), ['B', 'D']);
  assert.deepEqual(r.timing.best.map((x) => x.char), ['B', 'C']);
  assert.deepEqual(r.timing.worst.map((x) => x.char), ['A', 'D']);
});

test('validateImportPayload migrates legacy speed keys into effectiveWpm and sanitizes new mode settings', () => {
  assert.equal(storage.validateImportPayload('{bad json').ok, false);

  const valid = storage.validateImportPayload(JSON.stringify({
    app: 'cwmobile-icr',
    version: 2,
    settings: {
      wpm: 30,
      effectiveWpm: 99,
      extraWordSpaces: 9,
      practiceMode: 'words',
      wordSets: ['states', 'bogus', 'pota'],
      wordMaxLength: 3,
      callsignFormat: 'short'
    },
    progress: {
      activeChars: ['K', 'M'],
      recentGroupRuns: [{ pct: 95, errors: 1, groupLength: 2, effectiveWpm: 15, charset: 'letters' }]
    }
  }));

  assert.equal(valid.ok, true);
  assert.equal(valid.settings.wpm, 30);
  assert.equal(valid.settings.effectiveWpm, 30);
  assert.equal(valid.settings.extraWordSpaces, 5);
  assert.equal(valid.settings.practiceMode, 'words');
  assert.deepEqual(valid.settings.wordSets, ['states', 'pota']);
  assert.equal(valid.settings.wordMaxLength, 3);
  assert.equal(valid.settings.callsignFormat, 'short');
  assert.equal(valid.progress.recentGroupRuns.length, 1);

  const migratedFarn = storage.validateImportPayload(JSON.stringify({
    settings: { wpm: 20, farnsworthWpm: 12 },
    progress: { activeChars: ['K', 'M'] }
  }));
  assert.equal(migratedFarn.settings.effectiveWpm, 12);

  const migratedMs = storage.validateImportPayload(JSON.stringify({
    settings: { wpm: 25, icrTargetMs: 600 },
    progress: { activeChars: ['K', 'M'] }
  }));
  assert.equal(migratedMs.settings.effectiveWpm, 20);
});

test('playErrorBuzz runs safely in headless env and errorBuzzOnMiss defaults true', () => {
  const synth = new audio.MorseAudioSynth();
  assert.equal(synth.playErrorBuzz({ volume: 0.7 }).totalDurationMs, 140);
  assert.equal(storage.sanitizeSettings({}).errorBuzzOnMiss, true);
  assert.equal(storage.sanitizeSettings({ errorBuzzOnMiss: false }).errorBuzzOnMiss, false);
});
