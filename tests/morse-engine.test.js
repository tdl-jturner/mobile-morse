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

test('parseCharacterSet deduplicates, uppercases, filters invalid chars, and expands prosign tokens for strings and arrays', () => {
  assert.deepEqual(data.parseCharacterSet('k m r k! @ z ? ='), ['K', 'M', 'R', 'Z', '?', '=']);
  assert.deepEqual(data.parseCharacterSet('<ar> <SK> <bt> <kn> <as> <bk> <ka> + %'), ['+', '%', '=', '(', '&', '*', '<']);
  assert.deepEqual(data.parseCharacterSet(['<AR>', 'k', '<bt>', 'K', 'bad']), ['+', 'K', '=']);
});

test('formatTokenDisplay leaves normal text unchanged and expands prosign labels when present', () => {
  assert.equal(data.formatTokenDisplay('W1AW'), 'W1AW');
  assert.equal(data.formatTokenDisplay('K=M'), 'K <BT> M');
  assert.equal(data.formatTokenDisplay('+'), '<AR>');
});

test('computeIcrTargetMs computes PARIS character slot from unified effectiveWpm', () => {
  assert.equal(engine.computeIcrTargetMs(15), 800);
  assert.equal(engine.computeIcrTargetMs(20), 600);
  assert.equal(engine.computeIcrTargetMs(25), 480);
  assert.equal(engine.computeIcrTargetMs(30), 400);
});

test('computeFarnsworthTiming and buildSequenceSchedule follow ARRL PARIS Farnsworth timing', () => {
  const t20 = audio.computeFarnsworthTiming(20, 20);
  assert.equal(t20.interCharMs, 180);
  assert.equal(t20.wordGapMs, 420);

  const t20_15 = audio.computeFarnsworthTiming(20, 15);
  assert.equal(t20_15.interCharMs, 338);

  // Clamps effectiveWpm <= charWpm
  assert.equal(audio.computeFarnsworthTiming(15, 25).interCharMs, 240);

  // Sequence schedule adds word gap cleanly between groups
  const oneWord = audio.buildSequenceSchedule('KM', { wpm: 20, effectiveWpm: 20 });
  const twoWords = audio.buildSequenceSchedule('KM KM', { wpm: 20, effectiveWpm: 20 });
  assert.ok(twoWords.totalDuration > oneWord.totalDuration * 2);
  assert.ok(Math.abs((twoWords.totalDuration - oneWord.totalDuration * 2) - 0.42) < 1e-9);
});

test('WORD_SETS has 50 unique US states, POTA/QSO sets, custom parsing, and maxLength filtering', () => {
  assert.equal(words.WORD_SETS.states.length, 50);
  assert.equal(new Set(words.WORD_SETS.states).size, 50);
  assert.equal(words.WORD_SETS.pota.length, 30);
  assert.equal(new Set(words.WORD_SETS.pota).size, 30);
  const potaPool = words.getWordPool({ wordSet: 'pota', maxLength: 0 });
  assert.equal(potaPool.length, 30);
  const allPool = words.getWordPool({ wordSet: 'all', maxLength: 0 });
  assert.equal(allPool.length, words.getWordPool({ enabledSets: ['states', 'pota', 'qso'], maxLength: 0 }).length);
  for (const w of ['P2P', '5NN', 'BK', 'RR', 'EE', '72', 'QRT']) {
    assert.ok(words.WORD_SETS.pota.includes(w), `Expected POTA word: ${w}`);
  }
  for (const w of ['SOTA', 'CPI', 'NR', 'NIL', 'DUP', 'DUPE', 'PARK', '2FER', '3FER', 'QSO', 'QRP', 'SRI', 'QRV', 'QRM', 'QRN', 'QSB', 'CFM', 'PSE', 'B4']) {
    assert.ok(!words.WORD_SETS.pota.includes(w), `Unexpected removed POTA word: ${w}`);
  }
  assert.ok(words.WORD_SETS.qso.length >= 80);

  const max3 = words.getWordPool({ wordSet: 'all', maxLength: 3 });
  assert.ok(max3.length > 50);
  for (const w of max3) assert.ok(w.length <= 3, `Expected <=3 chars: ${w}`);

  const custom = words.getWordPool({ wordSet: 'custom', customWords: 'cq, test, bad!word, k7abc cq', maxLength: 0 });
  assert.deepEqual(custom, ['CQ', 'TEST', 'K7ABC']);

  assert.equal('generatePotaParkId' in words, false);
  const rng = makeRng(7);
  const potaSet = new Set(words.WORD_SETS.pota);
  for (let i = 0; i < 200; i += 1) {
    const picked = words.pickNextWord({ wordSet: 'pota', maxLength: 0 }, rng);
    assert.ok(potaSet.has(picked), `Unexpected generated word: ${picked}`);
  }
});

test('generateUsCallsign produces only FCC-valid US callsign formats filtered by maxLength (3-6)', () => {
  const rng = makeRng(99);
  const validAll = /^(?:[KNW]\d[A-Z]{1,3}|(?:A[A-L]|[KNW][A-Z])\d[A-Z]{1,2}|[KNW][A-Z]\d[A-Z]{3})$/;
  const validLen3 = /^[KNW]\d[A-Z]$/;
  const validMax4 = /^(?:[KNW]\d[A-Z]{1,2}|(?:A[A-L]|[KNW][A-Z])\d[A-Z])$/;
  const validMax5 = /^(?:[KNW]\d[A-Z]{1,3}|(?:A[A-L]|[KNW][A-Z])\d[A-Z]{1,2})$/;

  const allLens = new Set();
  for (let i = 0; i < 600; i += 1) {
    const c = words.generateUsCallsign(rng, 0);
    assert.match(c, validAll, `Invalid US callsign: ${c}`);
    // Ensure no invalid AA..AL 2x3 callsign is ever generated
    assert.ok(!/^A[A-Z]\d[A-Z]{3}$/.test(c), `Invalid A* 2x3 callsign: ${c}`);
    allLens.add(c.length);
  }
  assert.deepEqual([...allLens].sort(), [3, 4, 5, 6]);

  for (let i = 0; i < 200; i += 1) {
    const c = words.generateUsCallsign(rng, 3);
    assert.equal(c.length, 3, `Expected 3-char US callsign: ${c}`);
    assert.match(c, validLen3, `Invalid 3-char US callsign: ${c}`);
  }

  const max4Lens = new Set();
  for (let i = 0; i < 300; i += 1) {
    const c = words.generateUsCallsign(rng, 4);
    assert.ok(c.length <= 4, `Expected <=4-char US callsign: ${c}`);
    assert.match(c, validMax4, `Invalid <=4-char US callsign: ${c}`);
    max4Lens.add(c.length);
  }
  assert.deepEqual([...max4Lens].sort(), [3, 4]);

  const max5Lens = new Set();
  for (let i = 0; i < 400; i += 1) {
    const c = words.generateUsCallsign(rng, 5);
    assert.ok(c.length <= 5, `Expected <=5-char US callsign: ${c}`);
    assert.match(c, validMax5, `Invalid <=5-char US callsign: ${c}`);
    max5Lens.add(c.length);
  }
  assert.deepEqual([...max5Lens].sort(), [3, 4, 5]);

  const max6Lens = new Set();
  for (let i = 0; i < 600; i += 1) {
    const c = words.generateUsCallsign(rng, 6);
    assert.ok(c.length <= 6, `Expected <=6-char US callsign: ${c}`);
    assert.match(c, validAll, `Invalid <=6-char US callsign: ${c}`);
    max6Lens.add(c.length);
  }
  assert.deepEqual([...max6Lens].sort(), [3, 4, 5, 6]);
});

test('gradeSingleItem diffs exact matches, mismatches, blank skips, and positional slot arrays', () => {
  const exact = words.gradeSingleItem('W1AW', 'w1aw');
  assert.equal(exact.exactMatch, true);
  assert.equal(exact.errorChars, 0);

  const miss = words.gradeSingleItem('KM', 'KX');
  assert.equal(miss.exactMatch, false);
  assert.equal(miss.errorChars, 1);
  assert.equal(miss.charResults[0].ok, true);
  assert.equal(miss.charResults[1].ok, false);

  const blank = words.gradeSingleItem('KM', '');
  assert.equal(blank.exactMatch, false);
  assert.equal(blank.errorChars, 2);

  // Positional slot array with skipped empty box in the middle
  const skippedMid = words.gradeSingleItem('K7PQR', ['k', '', 'P', 'X', 'r']);
  assert.equal(skippedMid.exactMatch, false);
  assert.equal(skippedMid.errorChars, 2);
  assert.deepEqual(skippedMid.charDiffs, [
    { expected: 'K', typed: 'K', ok: true },
    { expected: '7', typed: null, ok: false },
    { expected: 'P', typed: 'P', ok: true },
    { expected: 'Q', typed: 'X', ok: false },
    { expected: 'R', typed: 'R', ok: true }
  ]);
  assert.deepEqual(skippedMid.charResults.map((r) => r.ok), [true, false, true, false, true]);

  const exactSlots = words.gradeSingleItem('W1AW', ['w', '1', 'a', 'w']);
  assert.equal(exactSlots.exactMatch, true);
  assert.equal(exactSlots.errorChars, 0);
});

test('generateSingleCodeGroup supports fixed lengths (1-5), Any (0 = random 1-5), and avoids immediate repeat', () => {
  const rng = makeRng(7);
  const g1 = words.generateSingleCodeGroup({ chars: ['K', 'M'], groupLength: 3 }, rng);
  assert.equal(g1.length, 3);
  assert.match(g1, /^[KM]{3}$/);

  const g2 = words.generateSingleCodeGroup({ chars: ['K', 'M'], groupLength: 1, lastGroup: 'K' }, () => 0);
  assert.equal(g2, 'M');

  const anyLens = new Set();
  for (let i = 0; i < 200; i += 1) {
    const g = words.generateSingleCodeGroup({ chars: ['K', 'M', 'R'], groupLength: 0 }, rng);
    assert.ok(g.length >= 1 && g.length <= 5, `Expected 1-5 char group: ${g}`);
    assert.match(g, /^[KMR]+$/);
    anyLens.add(g.length);
  }
  assert.deepEqual([...anyLens].sort(), [1, 2, 3, 4, 5]);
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

test('markReplayed scores accuracy but excludes replayed answer from ICR and rolling RT', () => {
  const state = engine.createDefaultState('KM');
  state.currentChar = 'K';
  engine.markReplayed(state);
  const res = engine.submitAnswer(state, 'K', { rtMs: 200, icrTargetMs: 800 });
  assert.equal(res.correct, true);
  assert.equal(res.afterReplay, true);
  assert.equal(res.isIcr, false);
  assert.equal(state.charStats.K.accScore, 4);
  assert.equal(state.charStats.K.attempts, 1);
  assert.equal(state.charStats.K.correct, 1);
  assert.equal(state.charStats.K.recentRts.length, 0);
  assert.equal(state.charStats.K.avgRtMs, null);
  assert.equal(state.session.icrHits, 0);
  assert.equal(state.session.rtCount, 0);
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

test('getCharacterRankings builds separate non-overlapping Accuracy and Timing rankings and includes practiced non-active chars', () => {
  const state = engine.createDefaultState('ABCDEF');
  Object.assign(state.charStats.A, { attempts: 4, correct: 4, accScore: 5, recentRts: [1100], avgRtMs: 1100, bestRtMs: 1100 });
  Object.assign(state.charStats.B, { attempts: 4, correct: 1, misses: 3, accScore: 1, recentRts: [280], avgRtMs: 280, bestRtMs: 280 });
  Object.assign(state.charStats.C, { attempts: 4, correct: 3, misses: 1, accScore: 4, recentRts: [400], avgRtMs: 400, bestRtMs: 400 });
  Object.assign(state.charStats.D, { attempts: 4, correct: 2, misses: 2, accScore: 2, recentRts: [900], avgRtMs: 900, bestRtMs: 900 });
  // Digit practiced outside activeChars (e.g. Callsigns / POTA)
  Object.assign(state.charStats['7'], { attempts: 2, correct: 0, misses: 2, accScore: 0 });

  const r = engine.getCharacterRankings(state, 5, 800);
  assert.equal(r.untestedCount, 2);
  assert.ok(r.all.some((x) => x.char === '7' && x.inActiveSet === false));
  assert.deepEqual(r.accuracy.best.map((x) => x.char), ['A', 'C', 'D']);
  assert.deepEqual(r.accuracy.worst.map((x) => x.char), ['7', 'B']);
  assert.deepEqual(r.timing.best.map((x) => x.char), ['B', 'C']);
  assert.deepEqual(r.timing.worst.map((x) => x.char), ['A', 'D']);
});

test('validateImportPayload migrates legacy speed/callsign keys and ignores removed legacy fields', () => {
  assert.equal(storage.validateImportPayload('{bad json').ok, false);

  const valid = storage.validateImportPayload(JSON.stringify({
    app: 'cwmobile-icr',
    version: 2,
    settings: {
      wpm: 30,
      effectiveWpm: 99,
      extraWordSpaces: 9,
      startDelaySec: 3,
      groupDurationSec: 120,
      practiceMode: 'words',
      groupLength: 0,
      groupCharset: 'numbers',
      wordSets: ['states', 'bogus', 'pota'],
      wordMaxLength: 3,
      callsignFormat: 'short',
      copyBehindCue: true,
      sessionLength: 25
    },
    progress: {
      activeChars: ['K', 'M'],
      recentGroupRuns: [{ pct: 95, errors: 1, groupLength: 2, effectiveWpm: 15, charset: 'letters' }]
    }
  }));

  assert.equal(valid.ok, true);
  assert.equal(valid.settings.wpm, 30);
  assert.equal(valid.settings.effectiveWpm, 30);
  assert.equal('extraWordSpaces' in valid.settings, false);
  assert.equal('startDelaySec' in valid.settings, false);
  assert.equal('groupDurationSec' in valid.settings, false);
  assert.equal('sessionLength' in valid.settings, false);
  assert.equal('sessionLength' in storage.DEFAULT_SETTINGS, false);
  assert.equal('sessionLength' in storage.sanitizeSettings({ sessionLength: 50 }), false);
  assert.equal('copyBehindCue' in valid.settings, false);
  assert.equal('copyBehindCue' in storage.DEFAULT_SETTINGS, false);
  assert.equal('groupCharset' in valid.settings, false);
  assert.equal('groupCharset' in storage.DEFAULT_SETTINGS, false);
  assert.equal('callsignFormat' in valid.settings, false);
  assert.equal('callsignFormat' in storage.DEFAULT_SETTINGS, false);
  assert.equal('wordSets' in valid.settings, false);
  assert.equal('wordSets' in storage.DEFAULT_SETTINGS, false);
  assert.equal(valid.settings.practiceMode, 'words');
  assert.equal(valid.settings.groupLength, 0);
  assert.equal(valid.settings.wordSet, 'all');
  assert.equal(valid.settings.wordMaxLength, 3);
  assert.equal(valid.settings.callsignMaxLength, 5);
  assert.equal('recentGroupRuns' in valid.progress, false);

  assert.equal(storage.sanitizeSettings({ wordSet: 'pota' }).wordSet, 'pota');
  assert.equal(storage.sanitizeSettings({ wordSet: 'bogus' }).wordSet, 'all');
  assert.equal(storage.sanitizeSettings({ wordSets: ['pota'] }).wordSet, 'pota');
  assert.equal(storage.sanitizeSettings({ wordSets: ['states', 'qso'] }).wordSet, 'all');
  assert.equal(storage.sanitizeSettings({ groupLength: null }).groupLength, 2);
  assert.equal(storage.sanitizeSettings({ callsignMaxLength: 3 }).callsignMaxLength, 3);
  assert.equal(storage.sanitizeSettings({ callsignMaxLength: 4 }).callsignMaxLength, 4);
  assert.equal(storage.sanitizeSettings({ callsignMaxLength: 6 }).callsignMaxLength, 6);
  assert.equal(storage.sanitizeSettings({ callsignMaxLength: 2 }).callsignMaxLength, 0);

  const exported = storage.serializeExport(valid.settings, valid.progress);
  assert.equal(exported.app, 'morse-mobile');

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

test('playErrorBuzz and playCharacter run safely in headless env and errorBuzzOnMiss defaults true', () => {
  const synth = new audio.MorseAudioSynth();
  assert.equal(synth.playErrorBuzz({ volume: 0.7 }).totalDurationMs, 140);
  assert.ok(synth.playCharacter('K', { wpm: 20 }).totalDurationMs > 0);
  assert.equal(storage.sanitizeSettings({}).errorBuzzOnMiss, true);
  assert.equal(storage.sanitizeSettings({ errorBuzzOnMiss: false }).errorBuzzOnMiss, false);
});

function createMockAudioContext(initialState) {
  const events = {
    resumeCalls: 0,
    bufferSourcesStarted: 0,
    oscStarted: 0,
    oscStopped: 0,
    linearRamps: 0,
    curveCalls: 0
  };
  let resolveResume = null;

  class MockAudioContext {
    constructor() {
      this.state = initialState;
      this.currentTime = 0;
      this.destination = {};
    }
    resume() {
      events.resumeCalls += 1;
      return new Promise((resolve) => {
        resolveResume = () => {
          this.state = 'running';
          resolve();
        };
      });
    }
    createBuffer(channels, length, sampleRate) {
      return { channels, length, sampleRate };
    }
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start() { events.bufferSourcesStarted += 1; }
      };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { setValueAtTime() {} },
        connect() {},
        start() { events.oscStarted += 1; },
        stop() { events.oscStopped += 1; }
      };
    }
    createGain() {
      return {
        gain: {
          value: 0,
          setValueAtTime() {},
          linearRampToValueAtTime() { events.linearRamps += 1; },
          cancelScheduledValues() {},
          cancelAndHoldAtTime() {},
          setValueCurveAtTime() {
            events.curveCalls += 1;
            throw new Error('NotSupportedError: overlapping setValueCurveAtTime');
          }
        },
        connect() {}
      };
    }
  }

  return {
    MockAudioContext,
    events,
    finishResume() {
      if (resolveResume) {
        const fn = resolveResume;
        resolveResume = null;
        fn();
      }
    }
  };
}

test('iOS unlock resumes suspended/interrupted context, plays 1-sample silent buffer, and sets audioSession playback', () => {
  const prevAudioCtx = globalThis.AudioContext;
  const audioSessionDesc = Object.getOwnPropertyDescriptor(globalThis.navigator || {}, 'audioSession');
  const mockSession = { type: 'ambient' };
  const mock = createMockAudioContext('suspended');

  try {
    globalThis.AudioContext = mock.MockAudioContext;
    if (globalThis.navigator) {
      Object.defineProperty(globalThis.navigator, 'audioSession', {
        value: mockSession,
        configurable: true
      });
    }

    const synth = new audio.MorseAudioSynth();
    synth.unlock();
    assert.equal(mockSession.type, 'playback');
    assert.equal(mock.events.resumeCalls, 1);
    assert.equal(mock.events.bufferSourcesStarted, 1);

    mock.finishResume();
    synth.ctx.state = 'interrupted';
    synth.unlock();
    assert.equal(mock.events.resumeCalls, 2);
    assert.equal(mock.events.bufferSourcesStarted, 2);
  } finally {
    globalThis.AudioContext = prevAudioCtx;
    if (globalThis.navigator) {
      if (audioSessionDesc) {
        Object.defineProperty(globalThis.navigator, 'audioSession', audioSessionDesc);
      } else {
        delete globalThis.navigator.audioSession;
      }
    }
  }
});

test('playCharacter avoids setValueCurveAtTime, waits for async resume, invokes onEnded, and stop cancels pending start', async () => {
  const prevAudioCtx = globalThis.AudioContext;
  const mock = createMockAudioContext('suspended');

  try {
    globalThis.AudioContext = mock.MockAudioContext;
    const synth = new audio.MorseAudioSynth();

    let ended = false;
    synth.playCharacter('E', { wpm: 40 }, () => { ended = true; });
    assert.equal(mock.events.resumeCalls, 1);
    assert.equal(mock.events.oscStarted, 0);

    mock.finishResume();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(mock.events.curveCalls, 0);
    assert.ok(mock.events.linearRamps >= 8);
    assert.equal(mock.events.oscStarted, 1);
    assert.equal(mock.events.oscStopped, 1);

    await new Promise((r) => setTimeout(r, 80));
    assert.equal(ended, true);

    // Calling stop() before resume resolves cancels pending playback
    synth.ctx.state = 'interrupted';
    const prevStarted = mock.events.oscStarted;
    synth.playCharacter('E', { wpm: 40 });
    synth.stop();
    mock.finishResume();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(mock.events.oscStarted, prevStarted);

    // playErrorBuzz resumes interrupted context cleanly
    synth.ctx.state = 'interrupted';
    const prevResume = mock.events.resumeCalls;
    synth.playErrorBuzz({ volume: 0.5 });
    assert.equal(mock.events.resumeCalls, prevResume + 1);
    mock.finishResume();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(mock.events.oscStarted, prevStarted + 2);
    synth.stop();
  } finally {
    globalThis.AudioContext = prevAudioCtx;
  }
});

test('formatElapsedTime formats invalid, sub-second, MM:SS, and H:MM:SS values cleanly', () => {
  assert.equal(engine.formatElapsedTime(undefined), '00:00');
  assert.equal(engine.formatElapsedTime(NaN), '00:00');
  assert.equal(engine.formatElapsedTime(-5000), '00:00');
  assert.equal(engine.formatElapsedTime(0), '00:00');
  assert.equal(engine.formatElapsedTime(999), '00:00');
  assert.equal(engine.formatElapsedTime(1000), '00:01');
  assert.equal(engine.formatElapsedTime(59999), '00:59');
  assert.equal(engine.formatElapsedTime(60000), '01:00');
  assert.equal(engine.formatElapsedTime(605000), '10:05');
  assert.equal(engine.formatElapsedTime(3599999), '59:59');
  assert.equal(engine.formatElapsedTime(3600000), '1:00:00');
  assert.equal(engine.formatElapsedTime(3661000), '1:01:01');
  assert.equal(engine.formatElapsedTime(36000000), '10:00:00');
});

test('session timer lifecycle handles start, double-start, pause, resume, clock skew, and reset', () => {
  const timer = engine.createSessionTimer();
  assert.deepEqual(timer, { elapsedMs: 0, startedAt: null });
  assert.equal(engine.getSessionElapsedMs(timer, 1000), 0);

  engine.startSessionTimer(timer, 1000);
  assert.equal(timer.startedAt, 1000);
  assert.equal(engine.getSessionElapsedMs(timer, 3500), 2500);

  // Double-start is a no-op and preserves original startedAt
  engine.startSessionTimer(timer, 2000);
  assert.equal(timer.startedAt, 1000);
  assert.equal(engine.getSessionElapsedMs(timer, 3500), 2500);

  // Negative clock skew never subtracts elapsed time
  assert.equal(engine.getSessionElapsedMs(timer, 500), 0);

  // Pause freezes elapsed time and double-pause is a no-op
  engine.pauseSessionTimer(timer, 4000);
  assert.deepEqual(timer, { elapsedMs: 3000, startedAt: null });
  assert.equal(engine.getSessionElapsedMs(timer, 9000), 3000);
  engine.pauseSessionTimer(timer, 10000);
  assert.deepEqual(timer, { elapsedMs: 3000, startedAt: null });

  // Resume accumulates seamlessly
  engine.startSessionTimer(timer, 10000);
  assert.equal(engine.getSessionElapsedMs(timer, 12500), 5500);

  // Clock skew on pause never subtracts elapsed time
  engine.pauseSessionTimer(timer, 9000);
  assert.deepEqual(timer, { elapsedMs: 3000, startedAt: null });

  // Reset clears elapsedMs and startedAt
  engine.startSessionTimer(timer, 15000);
  engine.resetSessionTimer(timer);
  assert.deepEqual(timer, { elapsedMs: 0, startedAt: null });
  assert.equal(engine.getSessionElapsedMs(timer, 20000), 0);
});

test('recordSessionLogEntry and updateSessionLogEntry manage newest-first order, validation, and cap', () => {
  const state = engine.createDefaultState('KM');
  assert.deepEqual(state.sessionLog, []);

  // Invalid entries rejected
  assert.equal(engine.recordSessionLogEntry(state, { mode: 'bogus', accuracyPct: 90 }), null);
  assert.equal(engine.recordSessionLogEntry(state, { mode: 'words', accuracyPct: NaN }), null);
  assert.equal(engine.recordSessionLogEntry(state, null), null);
  assert.equal(state.sessionLog.length, 0);

  // Valid entries prepend newest-first with clamping
  const first = engine.recordSessionLogEntry(state, {
    mode: 'words',
    endedAt: 1700000000000,
    durationMs: 45200.4,
    accuracyPct: 120
  });
  const second = engine.recordSessionLogEntry(state, {
    mode: 'machine',
    endedAt: 1700000060000,
    durationMs: -100,
    accuracyPct: -5
  });
  assert.deepEqual(first, { mode: 'words', endedAt: 1700000000000, durationMs: 45200, accuracyPct: 100 });
  assert.deepEqual(second, { mode: 'machine', endedAt: 1700000060000, durationMs: 0, accuracyPct: 0 });
  assert.equal(state.sessionLog[0], second);
  assert.equal(state.sessionLog[1], first);

  // In-place update moves entry to index 0
  const updated = engine.updateSessionLogEntry(state, first, {
    endedAt: 1700000120000,
    durationMs: 90000,
    accuracyPct: 88.6
  });
  assert.equal(updated, first);
  assert.equal(state.sessionLog[0], first);
  assert.deepEqual(first, { mode: 'words', endedAt: 1700000120000, durationMs: 90000, accuracyPct: 89 });

  // Fallback records new entry when entryRef is absent
  const orphan = engine.updateSessionLogEntry(state, { mode: 'callsigns', accuracyPct: 50 }, {
    mode: 'callsigns',
    endedAt: 1700000180000,
    durationMs: 12000,
    accuracyPct: 75
  });
  assert.equal(state.sessionLog.length, 3);
  assert.equal(state.sessionLog[0], orphan);

  // Cap at MAX_SESSION_LOG_ENTRIES
  for (let i = 0; i < engine.MAX_SESSION_LOG_ENTRIES + 10; i += 1) {
    engine.recordSessionLogEntry(state, { mode: 'groups', endedAt: i + 1, durationMs: i * 1000, accuracyPct: 50 });
  }
  assert.equal(state.sessionLog.length, engine.MAX_SESSION_LOG_ENTRIES);
  assert.equal(state.sessionLog[0].endedAt, engine.MAX_SESSION_LOG_ENTRIES + 10);

  // resetProgress clears sessionLog
  engine.resetProgress(state);
  assert.deepEqual(state.sessionLog, []);
});

test('groupSessionLogByDay groups past 7 local calendar days with daily totals and weighted accuracy', () => {
  assert.equal(engine.SESSION_LOG_DAYS, 7);

  const empty = engine.groupSessionLogByDay([]);
  assert.deepEqual(empty, {
    days: [],
    totalSessions: 0,
    totalDurationMs: 0,
    windowDays: 7
  });

  // Fixed local noon reference: 2026-12-22 12:00 local time
  const now = new Date(2026, 11, 22, 12, 0, 0).getTime();
  const at = (dayOffset, hour, min) => new Date(2026, 11, 22 - dayOffset, hour, min, 0).getTime();

  const entries = [
    // Today (2 entries: 100s@90%, 300s@70% -> weighted = (9000+21000)/400 = 75%)
    { mode: 'words', endedAt: at(0, 9, 0), durationMs: 100000, accuracyPct: 90 },
    { mode: 'callsigns', endedAt: at(0, 11, 30), durationMs: 300000, accuracyPct: 70 },
    // Yesterday (1 entry)
    { mode: 'groups', endedAt: at(1, 18, 15), durationMs: 240000, accuracyPct: 95 },
    // 6 days ago (boundary inside 7-day window; zero-duration unweighted avg = (80+100)/2 = 90%)
    { mode: 'machine', endedAt: at(6, 0, 5), durationMs: 0, accuracyPct: 80 },
    { mode: 'words', endedAt: at(6, 20, 0), durationMs: 0, accuracyPct: 100 },
    // 7 days ago (excluded)
    { mode: 'words', endedAt: at(7, 23, 59), durationMs: 120000, accuracyPct: 99 },
    // Future (tomorrow, excluded)
    { mode: 'words', endedAt: at(-1, 8, 0), durationMs: 60000, accuracyPct: 100 },
    // Invalid / zero endedAt (excluded)
    { mode: 'words', endedAt: 0, durationMs: 60000, accuracyPct: 100 },
    { mode: 'words', endedAt: NaN, durationMs: 60000, accuracyPct: 100 }
  ];

  const grouped = engine.groupSessionLogByDay(entries, { nowMs: now });
  assert.equal(grouped.windowDays, 7);
  assert.equal(grouped.totalSessions, 5);
  assert.equal(grouped.totalDurationMs, 640000);
  assert.equal(grouped.days.length, 3);

  // Day 0: Today (newest first within day)
  assert.equal(grouped.days[0].dayKey, '2026-12-22');
  assert.equal(grouped.days[0].sessionCount, 2);
  assert.equal(grouped.days[0].totalDurationMs, 400000);
  assert.equal(grouped.days[0].accuracyPct, 75);
  assert.equal(grouped.days[0].entries[0].mode, 'callsigns');
  assert.equal(grouped.days[0].entries[1].mode, 'words');

  // Day 1: Yesterday
  assert.equal(grouped.days[1].dayKey, '2026-12-21');
  assert.equal(grouped.days[1].sessionCount, 1);
  assert.equal(grouped.days[1].totalDurationMs, 240000);
  assert.equal(grouped.days[1].accuracyPct, 95);

  // Day 2: 6 days ago (unweighted fallback when durationMs === 0)
  assert.equal(grouped.days[2].dayKey, '2026-12-16');
  assert.equal(grouped.days[2].sessionCount, 2);
  assert.equal(grouped.days[2].totalDurationMs, 0);
  assert.equal(grouped.days[2].accuracyPct, 90);
});

test('storage persists valid sessionLog entries, drops malformed ones, and defaults missing log to empty array', () => {
  const state = engine.createDefaultState('KM');
  engine.recordSessionLogEntry(state, {
    mode: 'callsigns',
    endedAt: 1700000500000,
    durationMs: 30500,
    accuracyPct: 92
  });
  const exported = storage.serializeExport(storage.DEFAULT_SETTINGS, state);
  assert.equal(exported.progress.sessionLog.length, 1);

  const roundTrip = storage.validateImportPayload(JSON.stringify(exported));
  assert.equal(roundTrip.ok, true);
  assert.deepEqual(roundTrip.progress.sessionLog, [
    { mode: 'callsigns', endedAt: 1700000500000, durationMs: 30500, accuracyPct: 92 }
  ]);

  const mixed = storage.validateImportPayload(JSON.stringify({
    settings: {},
    progress: {
      activeChars: ['K', 'M'],
      sessionLog: [
        { mode: 'words', endedAt: 1000, durationMs: 5000, accuracyPct: 80 },
        { mode: 'invalid', endedAt: 2000, durationMs: 5000, accuracyPct: 80 },
        { mode: 'groups', endedAt: 3000, durationMs: 5000, accuracyPct: 'bad' }
      ]
    }
  }));
  assert.equal(mixed.ok, true);
  assert.deepEqual(mixed.progress.sessionLog, [
    { mode: 'words', endedAt: 1000, durationMs: 5000, accuracyPct: 80 }
  ]);

  const missing = storage.validateImportPayload(JSON.stringify({
    settings: {},
    progress: { activeChars: ['K', 'M'] }
  }));
  assert.equal(missing.ok, true);
  assert.deepEqual(missing.progress.sessionLog, []);
});
