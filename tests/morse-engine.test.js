'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const data = require('../js/morse-data.js');
const engine = require('../js/morse-engine.js');
const audio = require('../js/audio-synth.js');
const storage = require('../js/storage.js');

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
  const parsed = data.parseCharacterSet('k m r k! @ z ? =');
  assert.deepEqual(parsed, ['K', 'M', 'R', 'Z', '?', '=']);

  const prosigns = data.parseCharacterSet('<ar> <SK> <bt> <kn> <as> <bk> <ka> + %');
  assert.deepEqual(prosigns, ['+', '%', '=', '(', '&', '*', '<']);
});

test('computeIcrTargetMs computes independent PARIS character slot from ICR WPM target', () => {
  assert.equal(engine.computeIcrTargetMs(20), 600);
  assert.equal(engine.computeIcrTargetMs(25), 480);
  assert.equal(engine.computeIcrTargetMs(30), 400);
});

test('computeFarnsworthDelayMs follows ARRL PARIS Farnsworth formula and clamps to charWpm', () => {
  assert.equal(audio.computeFarnsworthDelayMs(20, 20), 180);
  assert.equal(audio.computeFarnsworthDelayMs(20, 15), 338);
  assert.equal(audio.computeFarnsworthDelayMs(20, 10), 654);
  assert.equal(audio.computeFarnsworthDelayMs(15, 25), 240);
});

test('normalizeAnswerChar accepts any single non-whitespace printable char and rejects whitespace/empty', () => {
  assert.equal(data.normalizeAnswerChar('k'), 'K');
  assert.equal(data.normalizeAnswerChar(';'), ';');
  assert.equal(data.normalizeAnswerChar('5'), '5');
  assert.equal(data.normalizeAnswerChar(' '), null);
  assert.equal(data.normalizeAnswerChar('\n'), null);
  assert.equal(data.normalizeAnswerChar(''), null);
  assert.equal(data.normalizeAnswerChar('ab'), null);
});

test('buildMorseSchedule follows PARIS standard timing at 20 WPM', () => {
  const sched = audio.buildMorseSchedule(data.MORSE_CODE.K, 20, 5);
  assert.ok(Math.abs(sched.dit - 0.06) < 1e-9);
  assert.ok(Math.abs(sched.totalDuration - 0.54) < 1e-9);
  assert.equal(sched.elements.length, 3);
  assert.equal(sched.totalDurationMs, 540);
});

test('5-point accuracy scale: starts at 3, right +1 (max 5), wrong -2 (min 0)', () => {
  const state = engine.createDefaultState('KM');
  assert.equal(state.charStats.K.accScore, 3);

  // Fast right: +1 -> 4
  state.currentChar = 'K';
  const r1 = engine.submitAnswer(state, 'k', { rtMs: 320, icrTargetMs: 600 });
  assert.equal(r1.correct, true);
  assert.equal(r1.isIcr, true);
  assert.equal(state.charStats.K.accScore, 4);

  // Slow right: still +1 -> 5 (capped at 5)
  state.currentChar = 'K';
  const r2 = engine.submitAnswer(state, 'K', { rtMs: 900, icrTargetMs: 600 });
  assert.equal(r2.correct, true);
  assert.equal(r2.isIcr, false);
  assert.equal(state.charStats.K.accScore, 5);

  // Another right stays capped at 5
  state.currentChar = 'K';
  engine.submitAnswer(state, 'K', { rtMs: 250, icrTargetMs: 600 });
  assert.equal(state.charStats.K.accScore, 5);

  // Wrong deducts -2 -> 3
  state.currentChar = 'K';
  const m1 = engine.submitAnswer(state, ';', { rtMs: 200, icrTargetMs: 600 });
  assert.equal(m1.correct, false);
  assert.equal(state.charStats.K.accScore, 3);
  assert.equal(state.currentChar, 'K');

  // Repeated wrong on same prompt does not double-deduct
  engine.submitAnswer(state, 'Z', { rtMs: 200, icrTargetMs: 600 });
  assert.equal(state.charStats.K.accScore, 3);

  // Recovery hit after miss advances without adding +1 or clean RT
  const rec = engine.submitAnswer(state, 'k', { rtMs: 120, icrTargetMs: 600 });
  assert.equal(rec.afterMiss, true);
  assert.equal(state.charStats.K.accScore, 3);
  assert.equal(state.charStats.K.recentRts.length, 3);

  // Wrong floors at 0
  state.charStats.M.accScore = 1;
  state.currentChar = 'M';
  engine.submitAnswer(state, 'K', { rtMs: 200, icrTargetMs: 600 });
  assert.equal(state.charStats.M.accScore, 0);
});

test('skipCurrent deducts -2 once, reveals target, resets streak, and advances', () => {
  const state = engine.createDefaultState('KM');
  state.currentChar = 'M';
  state.session.streak = 3;

  const res = engine.skipCurrent(state);
  assert.equal(res.skipped, true);
  assert.equal(res.target, 'M');
  assert.equal(state.currentChar, null);
  assert.equal(state.session.streak, 0);
  assert.equal(state.charStats.M.misses, 1);
  assert.equal(state.charStats.M.accScore, 1);

  assert.equal(engine.skipCurrent(state).ignored, true);

  // Skip after prior miss does not double-deduct
  state.currentChar = 'K';
  engine.submitAnswer(state, 'X', { rtMs: 250, icrTargetMs: 600 });
  assert.equal(state.charStats.K.accScore, 1);
  engine.skipCurrent(state);
  assert.equal(state.charStats.K.accScore, 1);
  assert.equal(state.charStats.K.misses, 1);
});

test('rolling average RT keeps only last RT_WINDOW_SIZE (10) clean copies', () => {
  const state = engine.createDefaultState('KM');
  // First RT is 1000ms, followed by 10 RTs of 400ms
  state.currentChar = 'K';
  engine.submitAnswer(state, 'K', { rtMs: 1000, icrTargetMs: 600 });
  assert.equal(state.charStats.K.avgRtMs, 1000);

  for (let i = 0; i < 10; i += 1) {
    state.currentChar = 'K';
    engine.submitAnswer(state, 'K', { rtMs: 400, icrTargetMs: 600 });
  }

  assert.equal(state.charStats.K.recentRts.length, 10);
  assert.equal(state.charStats.K.avgRtMs, 400);
});

test('selectNextChar gives worse accuracy chars much more often, and slower chars more than fast', () => {
  const state = engine.createDefaultState('ABCDE');
  // A: low accuracy (1/5)
  state.charStats.A.accScore = 1;
  state.charStats.A.avgRtMs = 500;
  // B: perfect accuracy (5/5) but slow (1200ms vs 600ms target)
  state.charStats.B.accScore = 5;
  state.charStats.B.avgRtMs = 1200;
  // C, D, E: perfect accuracy (5/5) and fast (350ms)
  for (const ch of ['C', 'D', 'E']) {
    state.charStats[ch].accScore = 5;
    state.charStats[ch].avgRtMs = 350;
  }

  let seed = 12345;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  const counts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  for (let i = 0; i < 2000; i += 1) {
    counts[engine.selectNextChar(state, { rng, icrTargetMs: 600 })] += 1;
  }

  // Even with anti-repeat damping capping back-to-back picks of dominant A in a 5-char pool,
  // low-accuracy A (>55% of draws) appears >2x more than slow B, and slow B >2.5x more than fast C.
  assert.ok(counts.A > counts.B * 2.0, `Expected low-acc (${counts.A}) >> slow (${counts.B})`);
  assert.ok(counts.B > counts.C * 2.5, `Expected slow (${counts.B}) >> fast (${counts.C})`);
});

test('getCharacterRankings builds separate non-overlapping Accuracy and Timing rankings', () => {
  const state = engine.createDefaultState('ABCDEF');
  // A: high accuracy (5/5) but slowest (1100ms)
  Object.assign(state.charStats.A, { attempts: 4, correct: 4, accScore: 5, recentRts: [1100], avgRtMs: 1100, bestRtMs: 1100 });
  // B: low accuracy (1/5) but fastest (280ms)
  Object.assign(state.charStats.B, { attempts: 4, correct: 1, misses: 3, accScore: 1, recentRts: [280], avgRtMs: 280, bestRtMs: 280 });
  // C: mid accuracy (4/5), fast (400ms)
  Object.assign(state.charStats.C, { attempts: 4, correct: 3, misses: 1, accScore: 4, recentRts: [400], avgRtMs: 400, bestRtMs: 400 });
  // D: poor accuracy (2/5), slow (900ms)
  Object.assign(state.charStats.D, { attempts: 4, correct: 2, misses: 2, accScore: 2, recentRts: [900], avgRtMs: 900, bestRtMs: 900 });
  // E, F: untested

  const r = engine.getCharacterRankings(state, 5, 600);
  assert.equal(r.untestedCount, 2);
  assert.equal(r.accuracy.totalPracticed, 4);
  assert.deepEqual(r.accuracy.best.map((x) => x.char), ['A', 'C']);
  assert.deepEqual(r.accuracy.worst.map((x) => x.char), ['B', 'D']);

  assert.equal(r.timing.totalTimed, 4);
  assert.deepEqual(r.timing.best.map((x) => x.char), ['B', 'C']);
  assert.deepEqual(r.timing.worst.map((x) => x.char), ['A', 'D']);
});

test('setActiveChars rejects fewer than 2 valid chars and preserves prior stats', () => {
  const state = engine.createDefaultState('KM');
  state.charStats.K.attempts = 7;
  state.charStats.K.accScore = 5;

  const bad = engine.setActiveChars(state, 'Z!');
  assert.equal(bad.ok, false);
  assert.deepEqual(state.activeChars, ['K', 'M']);

  const ok = engine.setActiveChars(state, 'kmrs');
  assert.equal(ok.ok, true);
  assert.deepEqual(state.activeChars, ['K', 'M', 'R', 'S']);
  assert.equal(state.charStats.K.attempts, 7);
  assert.equal(state.charStats.K.accScore, 5);
});

test('validateImportPayload clamps accScore/recentRts, migrates legacy emaRtMs/icrTargetDits/icrTargetMs, rejects bad JSON', () => {
  assert.equal(storage.validateImportPayload('{bad json').ok, false);
  assert.equal(storage.validateImportPayload(JSON.stringify({ app: 'cwmobile-icr' })).ok, false);

  const valid = storage.validateImportPayload(JSON.stringify({
    app: 'cwmobile-icr',
    version: 1,
    settings: {
      wpm: 999,
      farnsworthWpm: 999,
      frequency: 50,
      riseTimeMs: 40,
      volume: 2.5,
      icrTargetWpm: 99,
      statsSort: 'timing'
    },
    progress: {
      activeChars: ['k', 'm', 'r'],
      charStats: {
        K: { attempts: 12, correct: 11, accScore: 9, recentRts: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200] },
        M: { attempts: 2, correct: 1, accScore: -3, emaRtMs: 420 }
      },
      lifetime: { attempts: 14, correct: 12, icrHits: 8, misses: 2, bestStreak: 5 }
    }
  }));

  assert.equal(valid.ok, true);
  assert.equal(valid.settings.wpm, 45);
  assert.equal(valid.settings.farnsworthWpm, 45);
  assert.equal(valid.settings.frequency, 350);
  assert.equal(valid.settings.riseTimeMs, 15);
  assert.equal(valid.settings.volume, 1);
  assert.equal(valid.settings.icrTargetWpm, 45);
  assert.equal(valid.settings.statsSort, 'timing');
  assert.equal(valid.progress.charStats.K.accScore, 5);
  assert.equal(valid.progress.charStats.K.recentRts.length, 10);
  assert.equal(valid.progress.charStats.K.avgRtMs, 750); // avg of 300..1200
  assert.equal(valid.progress.charStats.M.accScore, 0);
  assert.deepEqual(valid.progress.charStats.M.recentRts, [420]);
  assert.equal(valid.progress.charStats.M.avgRtMs, 420);

  const migratedDits = storage.validateImportPayload(JSON.stringify({
    app: 'cwmobile-icr',
    version: 1,
    settings: { wpm: 20, icrTargetDits: 8 },
    progress: { activeChars: ['K', 'M'] }
  }));
  assert.equal(migratedDits.ok, true);
  assert.equal(migratedDits.settings.icrTargetWpm, 25);

  const migratedMs = storage.validateImportPayload(JSON.stringify({
    app: 'cwmobile-icr',
    version: 1,
    settings: { wpm: 20, icrTargetMs: 480 },
    progress: { activeChars: ['K', 'M'] }
  }));
  assert.equal(migratedMs.ok, true);
  assert.equal(migratedMs.settings.icrTargetWpm, 25);
});

test('playErrorBuzz runs safely in headless env and errorBuzzOnMiss defaults true', () => {
  const synth = new audio.MorseAudioSynth();
  const info = synth.playErrorBuzz({ volume: 0.7 });
  assert.equal(info.totalDurationMs, 140);

  assert.equal(storage.sanitizeSettings({}).errorBuzzOnMiss, true);
  assert.equal(storage.sanitizeSettings({ errorBuzzOnMiss: false }).errorBuzzOnMiss, false);
});
