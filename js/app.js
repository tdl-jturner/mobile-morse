(function () {
  'use strict';

  var CW = window.CWMachine;
  var data = CW.data;
  var engine = CW.engine;
  var audio = CW.audio;
  var words = CW.words;
  var storage = CW.storage;

  var synth = new audio.MorseAudioSynth();
  var loaded = storage.loadAppData();
  var settings = loaded.settings;
  var state = loaded.state;

  var activeView = 'practice';
  var isRunning = false; // Single Character active state
  var machineTimer = engine.createSessionTimer();
  var activeMachineLogEntry = null;
  var lastLoggedMachineAttempts = 0;
  var MODE_LABELS = {
    machine: 'Single Character',
    groups: 'Code Groups',
    words: 'Words',
    callsigns: 'Callsigns'
  };
  var sessionTickInterval = null;
  var nextTimer = null;
  var replayTimer = null;
  var soundEndPerf = 0;

  function createItemSession() {
    return {
      active: false,
      current: null,
      slots: [],
      focusIdx: 0,
      gradedDiffs: null,
      count: 0,
      errors: 0,
      totalChars: 0,
      errorChars: 0,
      logged: false,
      lastItem: null,
      nextTimer: null,
      submitTimer: null,
      timer: engine.createSessionTimer()
    };
  }

  var SORT_LABELS = {
    set: 'Sort: Set Order',
    accuracy: 'Sort: Worst Accuracy',
    timing: 'Sort: Slowest'
  };
  var SORT_ORDER = ['set', 'accuracy', 'timing'];

  var el = {
    activeCountBadge: document.getElementById('active-count-badge'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    btnOpenHelp: document.getElementById('btn-open-help'),
    tabPractice: document.getElementById('tab-practice'),
    tabStats: document.getElementById('tab-stats'),
    viewPractice: document.getElementById('view-practice'),
    viewStats: document.getElementById('view-stats'),
    // Speed bar
    btnEffDown: document.getElementById('btn-eff-down'),
    btnEffUp: document.getElementById('btn-eff-up'),
    effWpmVal: document.getElementById('eff-wpm-val'),
    effWpmSlider: document.getElementById('eff-wpm-slider'),
    effWpmSub: document.getElementById('eff-wpm-sub'),
    btnCharDown: document.getElementById('btn-char-down'),
    btnCharUp: document.getElementById('btn-char-up'),
    charWpmVal: document.getElementById('char-wpm-val'),
    charWpmSlider: document.getElementById('char-wpm-slider'),
    charWpmSub: document.getElementById('char-wpm-sub'),
    // Modes
    panelMachine: document.getElementById('panel-machine'),
    panelGroups: document.getElementById('panel-groups'),
    panelWords: document.getElementById('panel-words'),
    panelCallsigns: document.getElementById('panel-callsigns'),
    // Single Character
    statAvgRt: document.getElementById('stat-avg-rt'),
    statIcrRate: document.getElementById('stat-icr-rate'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statStreak: document.getElementById('stat-streak'),
    statSessionTime: document.getElementById('stat-session-time'),
    statConfig: document.getElementById('stat-config'),
    signalLamp: document.getElementById('signal-lamp'),
    feedbackDisplay: document.getElementById('feedback-display'),
    feedbackMain: document.getElementById('feedback-main'),
    feedbackSub: document.getElementById('feedback-sub'),
    rtMeterFill: document.getElementById('rt-meter-fill'),
    rtMeterTarget: document.getElementById('rt-meter-target'),
    rtMeterTargetLabel: document.getElementById('rt-meter-target-label'),
    rtMeterMaxLabel: document.getElementById('rt-meter-max-label'),
    keyInput: document.getElementById('key-input'),
    btnToggleRun: document.getElementById('btn-toggle-run'),
    btnReplay: document.getElementById('btn-replay'),
    btnSkip: document.getElementById('btn-skip'),
    // Code Groups (group-by-group)
    cgLamp: document.getElementById('cg-lamp'),
    cgProgress: document.getElementById('cg-progress'),
    cgTimer: document.getElementById('cg-timer'),
    cgFeedback: document.getElementById('cg-feedback'),
    cgFeedbackMain: document.getElementById('cg-feedback-main'),
    cgFeedbackSub: document.getElementById('cg-feedback-sub'),
    cgBoxes: document.getElementById('cg-boxes'),
    cgInput: document.getElementById('cg-input'),
    btnCgStart: document.getElementById('btn-cg-start'),
    btnCgReplay: document.getElementById('btn-cg-replay'),
    btnCgSkip: document.getElementById('btn-cg-skip'),
    // Word Training
    customWordsWrap: document.getElementById('custom-words-wrap'),
    customWordsInput: document.getElementById('custom-words-input'),
    customWordsStatus: document.getElementById('custom-words-status'),
    btnSaveCustomWords: document.getElementById('btn-save-custom-words'),
    wordLamp: document.getElementById('word-lamp'),
    wordProgress: document.getElementById('word-progress'),
    wordTimer: document.getElementById('word-timer'),
    wordFeedback: document.getElementById('word-feedback'),
    wordFeedbackMain: document.getElementById('word-feedback-main'),
    wordFeedbackSub: document.getElementById('word-feedback-sub'),
    wordBoxes: document.getElementById('word-boxes'),
    wordInput: document.getElementById('word-input'),
    btnWordStart: document.getElementById('btn-word-start'),
    btnWordReplay: document.getElementById('btn-word-replay'),
    btnWordSkip: document.getElementById('btn-word-skip'),
    // US Callsigns
    callLamp: document.getElementById('call-lamp'),
    callProgress: document.getElementById('call-progress'),
    callTimer: document.getElementById('call-timer'),
    callFeedback: document.getElementById('call-feedback'),
    callFeedbackMain: document.getElementById('call-feedback-main'),
    callFeedbackSub: document.getElementById('call-feedback-sub'),
    callBoxes: document.getElementById('call-boxes'),
    callInput: document.getElementById('call-input'),
    btnCallStart: document.getElementById('btn-call-start'),
    btnCallReplay: document.getElementById('btn-call-replay'),
    btnCallSkip: document.getElementById('btn-call-skip'),
    // Stats
    rankAccBest: document.getElementById('rank-acc-best'),
    rankAccWorst: document.getElementById('rank-acc-worst'),
    rankRtBest: document.getElementById('rank-rt-best'),
    rankRtWorst: document.getElementById('rank-rt-worst'),
    statsSummary: document.getElementById('stats-summary'),
    btnStatsSort: document.getElementById('btn-stats-sort'),
    statsAllList: document.getElementById('stats-all-list'),
    sessionLogMeta: document.getElementById('session-log-meta'),
    sessionLogList: document.getElementById('session-log-list'),
    // Settings Modal
    settingsModal: document.getElementById('settings-modal'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    charsetInput: document.getElementById('charset-input'),
    btnApplyCharset: document.getElementById('btn-apply-charset'),
    charsetError: document.getElementById('charset-error'),
    charsetPicker: document.getElementById('charset-picker'),
    settingEffWpm: document.getElementById('setting-eff-wpm'),
    valEffWpm: document.getElementById('val-eff-wpm'),
    settingWpm: document.getElementById('setting-wpm'),
    valWpm: document.getElementById('val-wpm'),
    settingAutoReplay: document.getElementById('setting-auto-replay'),
    settingFreq: document.getElementById('setting-freq'),
    valFreq: document.getElementById('val-freq'),
    settingRise: document.getElementById('setting-rise'),
    valRise: document.getElementById('val-rise'),
    settingVolume: document.getElementById('setting-volume'),
    valVolume: document.getElementById('val-volume'),
    settingErrorBuzz: document.getElementById('setting-error-buzz'),
    btnTestTone: document.getElementById('btn-test-tone'),
    btnExportData: document.getElementById('btn-export-data'),
    btnImportData: document.getElementById('btn-import-data'),
    btnResetData: document.getElementById('btn-reset-data'),
    importFileInput: document.getElementById('import-file-input'),
    dataStatus: document.getElementById('data-status'),
    // Help Modal
    helpModal: document.getElementById('help-modal'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  var ITEM_MODES = {
    groups: {
      session: createItemSession(),
      label: 'group',
      lampEl: el.cgLamp,
      progressEl: el.cgProgress,
      timerEl: el.cgTimer,
      feedbackEl: el.cgFeedback,
      mainEl: el.cgFeedbackMain,
      subEl: el.cgFeedbackSub,
      boxesEl: el.cgBoxes,
      inputEl: el.cgInput,
      startBtn: el.btnCgStart,
      replayBtn: el.btnCgReplay,
      skipBtn: el.btnCgSkip,
      getPreviewLength: function () {
        return settings.groupLength > 0 ? settings.groupLength : 4;
      },
      generateNext: function (session) {
        return words.generateSingleCodeGroup({
          chars: state.activeChars.slice(),
          groupLength: settings.groupLength,
          lastGroup: session.lastItem
        });
      },
      emptyMessage: null
    },
    words: {
      session: createItemSession(),
      label: 'word',
      lampEl: el.wordLamp,
      progressEl: el.wordProgress,
      timerEl: el.wordTimer,
      feedbackEl: el.wordFeedback,
      mainEl: el.wordFeedbackMain,
      subEl: el.wordFeedbackSub,
      boxesEl: el.wordBoxes,
      inputEl: el.wordInput,
      startBtn: el.btnWordStart,
      replayBtn: el.btnWordReplay,
      skipBtn: el.btnWordSkip,
      getPreviewLength: function () {
        return settings.wordMaxLength > 0 ? settings.wordMaxLength : 4;
      },
      generateNext: function (session) {
        return words.pickNextWord({
          wordSet: settings.wordSet,
          customWords: settings.customWords,
          maxLength: settings.wordMaxLength,
          lastWord: session.lastItem
        });
      },
      emptyMessage: { main: 'No matching words', sub: 'Pick another word set or raise Max Len' }
    },
    callsigns: {
      session: createItemSession(),
      label: 'call',
      lampEl: el.callLamp,
      progressEl: el.callProgress,
      timerEl: el.callTimer,
      feedbackEl: el.callFeedback,
      mainEl: el.callFeedbackMain,
      subEl: el.callFeedbackSub,
      boxesEl: el.callBoxes,
      inputEl: el.callInput,
      startBtn: el.btnCallStart,
      replayBtn: el.btnCallReplay,
      skipBtn: el.btnCallSkip,
      getPreviewLength: function () {
        return settings.callsignMaxLength > 0 ? settings.callsignMaxLength : 5;
      },
      generateNext: function () {
        return words.generateUsCallsign(Math.random, settings.callsignMaxLength);
      },
      emptyMessage: null
    }
  };
  var ITEM_MODE_KEYS = Object.keys(ITEM_MODES);

  var presetButtons = document.querySelectorAll('[data-preset]');
  var modeButtons = document.querySelectorAll('[data-mode]');
  var cgLenButtons = document.querySelectorAll('[data-cg-len]');
  var wordSetButtons = document.querySelectorAll('[data-word-set]');
  var wordLenButtons = document.querySelectorAll('[data-word-len]');
  var callLenButtons = document.querySelectorAll('[data-call-len]');

  function isModalOpen() {
    return !el.settingsModal.hidden || !el.helpModal.hidden;
  }

  function persist() {
    storage.saveAppData(settings, state);
  }

  function getIcrTargetMs() {
    return engine.computeIcrTargetMs(settings.effectiveWpm);
  }

  function getTiming() {
    return audio.computeFarnsworthTiming(settings.wpm, settings.effectiveWpm);
  }

  function focusNoScroll(inputEl) {
    if (!inputEl || typeof inputEl.focus !== 'function') return;
    try { inputEl.focus({ preventScroll: true }); } catch (_e) { inputEl.focus(); }
  }

  function setInlineMessage(node, text, kind) {
    node.textContent = text || '';
    node.className = 'inline-message' + (kind ? ' is-' + kind : '');
  }

  function setBoxFeedback(boxEl, mainEl, subEl, kind, mainText, subText) {
    var isCompact = boxEl.classList.contains('feedback-compact');
    boxEl.className = 'feedback-display' + (isCompact ? ' feedback-compact' : '') + ' feedback-' + kind;
    mainEl.textContent = mainText;
    subEl.textContent = subText || '';
  }

  function clearMachineTimers() {
    if (nextTimer !== null) { clearTimeout(nextTimer); nextTimer = null; }
    if (replayTimer !== null) { clearTimeout(replayTimer); replayTimer = null; }
  }

  function clearItemTimer(session) {
    if (session.nextTimer !== null) {
      clearTimeout(session.nextTimer);
      session.nextTimer = null;
    }
    if (session.submitTimer !== null) {
      clearTimeout(session.submitTimer);
      session.submitTimer = null;
    }
  }

  function updateMachineTimerUI() {
    el.statSessionTime.textContent = engine.formatElapsedTime(engine.getSessionElapsedMs(machineTimer));
    el.statSessionTime.classList.toggle('is-running', machineTimer.startedAt !== null);
  }

  function updateModeTimerUI(key) {
    var cfg = ITEM_MODES[key];
    cfg.timerEl.textContent = engine.formatElapsedTime(engine.getSessionElapsedMs(cfg.session.timer));
    cfg.timerEl.classList.toggle('is-running', cfg.session.timer.startedAt !== null);
  }

  function updateAllSessionTimersUI() {
    updateMachineTimerUI();
    for (var i = 0; i < ITEM_MODE_KEYS.length; i += 1) {
      updateModeTimerUI(ITEM_MODE_KEYS[i]);
    }
  }

  function hasRunningSessionTimer() {
    if (machineTimer.startedAt !== null) return true;
    for (var i = 0; i < ITEM_MODE_KEYS.length; i += 1) {
      if (ITEM_MODES[ITEM_MODE_KEYS[i]].session.timer.startedAt !== null) return true;
    }
    return false;
  }

  function syncSessionTimerTick() {
    if (hasRunningSessionTimer()) {
      if (sessionTickInterval === null) {
        sessionTickInterval = setInterval(updateAllSessionTimersUI, 250);
      }
    } else if (sessionTickInterval !== null) {
      clearInterval(sessionTickInterval);
      sessionTickInterval = null;
    }
  }

  function logMachineSessionIfNeeded() {
    if (!state || !state.session || state.session.attempts <= 0) return false;
    var durationMs = engine.getSessionElapsedMs(machineTimer);
    var accuracyPct = Math.round((state.session.correct / state.session.attempts) * 100);
    if (activeMachineLogEntry && Array.isArray(state.sessionLog) && state.sessionLog.indexOf(activeMachineLogEntry) !== -1) {
      if (state.session.attempts === lastLoggedMachineAttempts && durationMs === activeMachineLogEntry.durationMs) {
        return false;
      }
      engine.updateSessionLogEntry(state, activeMachineLogEntry, {
        endedAt: Date.now(),
        durationMs: durationMs,
        accuracyPct: accuracyPct
      });
    } else {
      activeMachineLogEntry = engine.recordSessionLogEntry(state, {
        mode: 'machine',
        endedAt: Date.now(),
        durationMs: durationMs,
        accuracyPct: accuracyPct
      });
    }
    lastLoggedMachineAttempts = state.session.attempts;
    return true;
  }

  function logItemSessionIfNeeded(key) {
    var cfg = ITEM_MODES[key];
    var session = cfg && cfg.session;
    if (!session || session.logged || session.count <= 0 || session.totalChars <= 0) return false;
    var durationMs = engine.getSessionElapsedMs(session.timer);
    var accuracyPct = Math.max(0, Math.round(((session.totalChars - session.errorChars) / session.totalChars) * 100));
    engine.recordSessionLogEntry(state, {
      mode: key,
      endedAt: Date.now(),
      durationMs: durationMs,
      accuracyPct: accuracyPct
    });
    session.logged = true;
    return true;
  }

  function stopAllModes() {
    isRunning = false;
    engine.pauseSessionTimer(machineTimer);
    var changed = logMachineSessionIfNeeded();
    clearMachineTimers();
    for (var i = 0; i < ITEM_MODE_KEYS.length; i += 1) {
      var key = ITEM_MODE_KEYS[i];
      var cfg = ITEM_MODES[key];
      var wasActive = cfg.session.active;
      cfg.session.active = false;
      engine.pauseSessionTimer(cfg.session.timer);
      if (logItemSessionIfNeeded(key)) changed = true;
      clearItemTimer(cfg.session);
      cfg.lampEl.classList.remove('is-sending');
      if (wasActive) {
        setBoxFeedback(cfg.feedbackEl, cfg.mainEl, cfg.subEl, 'idle', 'Stopped', 'Press Start to begin a new session');
      }
      updateModeControls(key);
      renderModeBoxes(key);
    }
    if (changed) persist();
    synth.stop();
    el.signalLamp.classList.remove('is-sending');
    updateControlButtons();
    updateAllSessionTimersUI();
    syncSessionTimerTick();
  }

  // ===== Unified Speed Bar =====
  function syncSpeedUI() {
    var timing = getTiming();
    var targetMs = getIcrTargetMs();

    el.effWpmSlider.max = String(settings.wpm);
    el.effWpmSlider.value = String(settings.effectiveWpm);
    el.effWpmVal.textContent = String(settings.effectiveWpm);
    el.effWpmSub.textContent = targetMs + ' ms ICR · ' + timing.interCharMs + ' ms gap';

    el.charWpmSlider.value = String(settings.wpm);
    el.charWpmVal.textContent = String(settings.wpm);
    el.charWpmSub.textContent = Math.round(timing.dit * 1000) + ' ms dit';

    el.settingEffWpm.max = String(settings.wpm);
    el.settingEffWpm.value = String(settings.effectiveWpm);
    el.valEffWpm.textContent = settings.effectiveWpm + ' WPM · ' + targetMs + ' ms';

    el.settingWpm.value = String(settings.wpm);
    el.valWpm.textContent = settings.wpm + ' WPM';

    updateMetrics();
    updateRtMeter(null);
    if (activeView === 'stats') renderStats();
  }

  function setEffectiveWpm(val) {
    settings.effectiveWpm = Math.max(5, Math.min(settings.wpm, Math.round(Number(val) || 15)));
    syncSpeedUI();
    persist();
  }

  function setCharWpm(val) {
    settings.wpm = Math.max(10, Math.min(45, Math.round(Number(val) || 25)));
    if (settings.effectiveWpm > settings.wpm) {
      settings.effectiveWpm = settings.wpm;
    }
    syncSpeedUI();
    persist();
  }

  // ===== Mode & View Switching =====
  function syncModeConfigUI() {
    var m = settings.practiceMode;
    el.panelMachine.hidden = m !== 'machine';
    el.panelGroups.hidden = m !== 'groups';
    el.panelWords.hidden = m !== 'words';
    el.panelCallsigns.hidden = m !== 'callsigns';

    for (var i = 0; i < modeButtons.length; i += 1) {
      modeButtons[i].classList.toggle('is-active', modeButtons[i].dataset.mode === m);
    }
    for (var k = 0; k < cgLenButtons.length; k += 1) {
      cgLenButtons[k].classList.toggle('is-active', Number(cgLenButtons[k].dataset.cgLen) === settings.groupLength);
    }
    for (var w = 0; w < wordSetButtons.length; w += 1) {
      wordSetButtons[w].classList.toggle('is-active', wordSetButtons[w].dataset.wordSet === settings.wordSet);
    }
    el.customWordsWrap.hidden = settings.wordSet !== 'custom';
    el.customWordsInput.value = settings.customWords || '';

    for (var wl = 0; wl < wordLenButtons.length; wl += 1) {
      wordLenButtons[wl].classList.toggle('is-active', Number(wordLenButtons[wl].dataset.wordLen) === settings.wordMaxLength);
    }
    for (var cl = 0; cl < callLenButtons.length; cl += 1) {
      callLenButtons[cl].classList.toggle('is-active', Number(callLenButtons[cl].dataset.callLen) === settings.callsignMaxLength);
    }

    for (var mk = 0; mk < ITEM_MODE_KEYS.length; mk += 1) {
      updateModeProgress(ITEM_MODE_KEYS[mk]);
      renderModeBoxes(ITEM_MODE_KEYS[mk]);
    }
  }

  function switchMode(mode) {
    stopAllModes();
    settings.practiceMode = mode;
    syncModeConfigUI();
    persist();
  }

  function switchView(view) {
    var next = view === 'stats' ? 'stats' : 'practice';
    if (next === 'stats') {
      stopAllModes();
    }
    activeView = next;
    var isStats = activeView === 'stats';
    el.viewPractice.hidden = isStats;
    el.viewStats.hidden = !isStats;
    el.tabPractice.classList.toggle('is-active', !isStats);
    el.tabPractice.setAttribute('aria-selected', isStats ? 'false' : 'true');
    el.tabStats.classList.toggle('is-active', isStats);
    el.tabStats.setAttribute('aria-selected', isStats ? 'true' : 'false');
    if (isStats) {
      renderStats();
    }
  }

  // ===== MODE 1: Single Character =====
  function updateRtMeter(rtMs) {
    var target = getIcrTargetMs();
    var maxMs = target * 2;
    el.rtMeterTarget.style.left = '50%';
    el.rtMeterTargetLabel.textContent = 'Target ' + target + ' ms';
    el.rtMeterMaxLabel.textContent = maxMs + ' ms';

    if (rtMs === null || rtMs === undefined) {
      el.rtMeterFill.style.width = '0%';
      el.rtMeterFill.className = 'rt-meter-fill';
      return;
    }

    var pct = Math.min(100, Math.max(2, (rtMs / maxMs) * 100));
    el.rtMeterFill.style.width = pct.toFixed(1) + '%';
    el.rtMeterFill.className = rtMs <= target ? 'rt-meter-fill' : 'rt-meter-fill is-slow';
  }

  function updateMetrics() {
    var s = state.session;
    el.activeCountBadge.textContent = state.activeChars.length + ' chars';
    el.statConfig.textContent = '≤' + getIcrTargetMs() + 'ms (' + settings.effectiveWpm + ' WPM)';
    el.statStreak.textContent = String(s.streak);
    el.statAvgRt.textContent = s.rtCount > 0 ? Math.round(s.rtSumMs / s.rtCount) + ' ms' : '—';
    if (s.attempts > 0) {
      el.statIcrRate.textContent = Math.round((s.icrHits / s.attempts) * 100) + '%';
      el.statAccuracy.textContent = Math.round((s.correct / s.attempts) * 100) + '%';
    } else {
      el.statIcrRate.textContent = '—';
      el.statAccuracy.textContent = '—';
    }
  }

  function updateControlButtons() {
    el.btnToggleRun.textContent = isRunning ? 'Pause' : 'Start';
    el.btnToggleRun.classList.toggle('is-running', isRunning);
    el.btnReplay.disabled = !isRunning || !state.currentChar;
    el.btnSkip.disabled = !isRunning || !state.currentChar;
  }

  function playCurrentMachine(isReplay) {
    if (!isRunning || !state.currentChar) return;
    var ch = state.currentChar;
    el.signalLamp.classList.add('is-sending');
    if (!isReplay) {
      setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'sending', 'Sending…', 'Listen & type your answer');
    } else if (!state.missedCurrent || el.feedbackDisplay.classList.contains('feedback-idle')) {
      setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'sending', 'Replaying…', state.missedCurrent ? 'Try again · Space repeats · Enter skips & reveals' : 'Listen & type your answer');
    }

    var playInfo = synth.playCharacter(ch, {
      wpm: settings.wpm,
      frequency: settings.frequency,
      riseTimeMs: settings.riseTimeMs,
      volume: settings.volume
    }, function () {
      el.signalLamp.classList.remove('is-sending');
      if (isRunning && state.currentChar === ch) {
        soundEndPerf = performance.now();
        if (!state.missedCurrent) {
          el.feedbackMain.textContent = 'Type answer';
        } else if (el.feedbackMain.textContent === 'Replaying…') {
          el.feedbackMain.textContent = 'Try Again';
        }
      }
    });

    soundEndPerf = performance.now() + (playInfo ? playInfo.totalDurationMs : 0);
    updateControlButtons();
  }

  function scheduleNextMachine(delayMs) {
    clearMachineTimers();
    if (!isRunning) return;
    nextTimer = setTimeout(function () {
      nextTimer = null;
      if (!isRunning) return;
      engine.selectNextChar(state, { icrTargetMs: getIcrTargetMs() });
      playCurrentMachine(false);
    }, delayMs);
  }

  function startMachine() {
    if (activeView !== 'practice' || settings.practiceMode !== 'machine') {
      switchView('practice');
      switchMode('machine');
    }
    stopAllModes();
    synth.unlock();
    isRunning = true;
    engine.startSessionTimer(machineTimer);
    updateMachineTimerUI();
    syncSessionTimerTick();
    updateControlButtons();
    focusNoScroll(el.keyInput);
    if (state.currentChar) {
      engine.markReplayed(state);
      playCurrentMachine(true);
    } else {
      setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'idle', 'Get Ready…', 'Space repeats · Enter skips & reveals');
      scheduleNextMachine(220);
    }
  }

  function pauseMachine() {
    isRunning = false;
    engine.pauseSessionTimer(machineTimer);
    if (logMachineSessionIfNeeded()) persist();
    updateMachineTimerUI();
    syncSessionTimerTick();
    clearMachineTimers();
    synth.stop();
    el.signalLamp.classList.remove('is-sending');
    updateControlButtons();
    setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'idle', 'Paused', 'Press Start or Space to resume');
  }

  function handleMachineReplay() {
    synth.unlock();
    if (!isRunning) { startMachine(); return; }
    if (!state.currentChar) return;
    if (replayTimer !== null) { clearTimeout(replayTimer); replayTimer = null; }
    engine.markReplayed(state);
    playCurrentMachine(true);
  }

  function handleMachineSkip() {
    if (!isRunning || !state.currentChar) return;
    clearMachineTimers();
    synth.stop();
    el.signalLamp.classList.remove('is-sending');

    var res = engine.skipCurrent(state);
    if (res.ignored) return;

    var pattern = data.formatMorseVisual(data.MORSE_CODE[res.target]);
    var score = state.charStats[res.target] ? state.charStats[res.target].accScore : engine.INITIAL_ACC_SCORE;
    setBoxFeedback(
      el.feedbackDisplay, el.feedbackMain, el.feedbackSub,
      'skip',
      'Skipped: ' + data.getCharDisplayLabel(res.target),
      (pattern ? 'Morse: ' + pattern + ' · ' : '') + 'Acc ' + score + '/5'
    );
    updateRtMeter(null);
    updateMetrics();
    persist();
    updateControlButtons();
    scheduleNextMachine(Math.max(getTiming().interCharMs, 800));
  }

  function handleMachineInput(raw) {
    if (!isRunning || !state.currentChar) return;
    var rtMs = soundEndPerf > 0 ? Math.max(0, Math.round(performance.now() - soundEndPerf)) : 0;

    var res = engine.submitAnswer(state, raw, {
      rtMs: rtMs,
      icrTargetMs: getIcrTargetMs()
    });
    if (res.ignored) return;

    clearMachineTimers();
    synth.stop();
    el.signalLamp.classList.remove('is-sending');

    if (res.correct) {
      var targetLabel = data.getCharDisplayLabel(res.target);
      var pattern = data.formatMorseVisual(data.MORSE_CODE[res.target]);
      if (res.afterMiss) {
        setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'slow', targetLabel + ' ✓', 'Recovered · Acc ' + res.accScore + '/5 · ' + pattern);
        updateRtMeter(null);
      } else if (res.afterReplay) {
        setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'slow', targetLabel + ' ✓', 'Correct (after replay) · Acc ' + res.accScore + '/5 · ' + pattern);
        updateRtMeter(null);
      } else if (res.isIcr) {
        setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'icr', targetLabel + ' · ' + res.rtMs + ' ms', 'Instant! · Acc ' + res.accScore + '/5 · Avg ' + res.avgRtMs + ' ms');
        updateRtMeter(res.rtMs);
      } else {
        setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'slow', targetLabel + ' · ' + res.rtMs + ' ms', 'Correct · slow · Acc ' + res.accScore + '/5 · Avg ' + res.avgRtMs + ' ms');
        updateRtMeter(res.rtMs);
      }

      updateMetrics();
      persist();
      updateControlButtons();
      scheduleNextMachine(getTiming().interCharMs);
    } else {
      setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, 'miss', 'Not ' + data.getCharDisplayLabel(res.typed), 'Try again · Space repeats · Enter skips & reveals');
      updateRtMeter(null);
      updateMetrics();
      persist();
      updateControlButtons();

      var buzzMs = 0;
      if (settings.errorBuzzOnMiss) {
        buzzMs = synth.playErrorBuzz({ volume: settings.volume }).totalDurationMs;
      }
      if (settings.autoReplayOnMiss) {
        var replayDelay = buzzMs > 0 ? buzzMs + 180 : 260;
        replayTimer = setTimeout(function () {
          replayTimer = null;
          if (isRunning && state.currentChar === res.target) {
            playCurrentMachine(true);
          }
        }, replayDelay);
      }
    }
  }

  // ===== Shared Group / Word / Callsign Helpers =====
  function formatAccPct(session) {
    if (!session || session.totalChars <= 0) return '—';
    return Math.max(0, Math.round(((session.totalChars - session.errorChars) / session.totalChars) * 100)) + '% acc';
  }

  function hasAnyTypedSlot(session) {
    if (!session || !Array.isArray(session.slots)) return false;
    for (var i = 0; i < session.slots.length; i += 1) {
      if (session.slots[i] !== '') return true;
    }
    return false;
  }

  function areAllSlotsFilled(session) {
    if (!session || !Array.isArray(session.slots) || session.slots.length === 0) return false;
    for (var i = 0; i < session.slots.length; i += 1) {
      if (session.slots[i] === '') return false;
    }
    return true;
  }

  function formatBoxChar(ch) {
    var prosign = data.getProsignInfo(ch);
    return {
      text: prosign ? prosign.name : ch,
      isProsign: !!prosign
    };
  }

  function renderModeBoxes(key) {
    var cfg = ITEM_MODES[key];
    if (!cfg || !cfg.boxesEl) return;
    var session = cfg.session;
    var frag = document.createDocumentFragment();

    if (session.gradedDiffs && session.gradedDiffs.length > 0) {
      for (var g = 0; g < session.gradedDiffs.length; g += 1) {
        var diff = session.gradedDiffs[g];
        var gBox = document.createElement('button');
        gBox.type = 'button';
        gBox.disabled = true;
        gBox.className = 'char-box ' + (diff.ok ? 'is-ok' : 'is-miss');
        var expChar = diff.expected !== null ? diff.expected : (diff.typed || '');
        var expFmt = formatBoxChar(expChar);
        if (diff.ok) {
          var okSpan = document.createElement('span');
          if (expFmt.isProsign) okSpan.className = 'char-box-prosign';
          okSpan.textContent = expFmt.text;
          gBox.appendChild(okSpan);
          gBox.setAttribute('aria-label', 'Correct: ' + data.getCharDisplayLabel(expChar));
        } else if (diff.typed !== null && diff.expected !== null) {
          var typFmt = formatBoxChar(diff.typed);
          var typSpan = document.createElement('span');
          typSpan.className = 'char-box-typed';
          typSpan.textContent = typFmt.text;
          var expSpan = document.createElement('span');
          expSpan.className = 'char-box-expected' + (expFmt.isProsign ? ' char-box-prosign' : '');
          expSpan.textContent = expFmt.text;
          gBox.appendChild(typSpan);
          gBox.appendChild(expSpan);
          gBox.setAttribute('aria-label', 'Wrong: typed ' + data.getCharDisplayLabel(diff.typed) + ', expected ' + data.getCharDisplayLabel(diff.expected));
        } else {
          var missSpan = document.createElement('span');
          if (expFmt.isProsign) missSpan.className = 'char-box-prosign';
          missSpan.textContent = expFmt.text;
          gBox.appendChild(missSpan);
          gBox.setAttribute('aria-label', 'Missed: ' + data.getCharDisplayLabel(expChar));
        }
        frag.appendChild(gBox);
      }
    } else if (session.active && session.current) {
      for (var i = 0; i < session.slots.length; i += 1) {
        var val = session.slots[i];
        var isFocused = i === session.focusIdx;
        var box = document.createElement('button');
        box.type = 'button';
        box.tabIndex = -1;
        box.dataset.boxIndex = String(i);
        box.className = 'char-box' + (isFocused ? ' is-focused' : '');
        box.setAttribute('aria-label', 'Character ' + (i + 1) + (val ? ': ' + data.getCharDisplayLabel(val) : ': empty'));
        if (val) {
          var fmt = formatBoxChar(val);
          var chSpan = document.createElement('span');
          if (fmt.isProsign) chSpan.className = 'char-box-prosign';
          chSpan.textContent = fmt.text;
          box.appendChild(chSpan);
        } else if (isFocused) {
          var caret = document.createElement('span');
          caret.className = 'char-box-caret';
          caret.setAttribute('aria-hidden', 'true');
          box.appendChild(caret);
        }
        frag.appendChild(box);
      }
    } else {
      var previewLen = cfg.getPreviewLength();
      for (var p = 0; p < previewLen; p += 1) {
        var idleBox = document.createElement('button');
        idleBox.type = 'button';
        idleBox.disabled = true;
        idleBox.className = 'char-box is-idle';
        idleBox.setAttribute('aria-hidden', 'true');
        frag.appendChild(idleBox);
      }
    }

    cfg.boxesEl.innerHTML = '';
    cfg.boxesEl.appendChild(frag);
  }

  function updateModeProgress(key) {
    var cfg = ITEM_MODES[key];
    var count = cfg.session.count;
    var unit = count === 1 ? cfg.label : (cfg.label + 's');
    cfg.progressEl.textContent = count + ' ' + unit + ' · ' + formatAccPct(cfg.session);
  }

  function updateModeControls(key) {
    var cfg = ITEM_MODES[key];
    var active = cfg.session.active;
    var hasCurrent = active && !!cfg.session.current && !cfg.session.gradedDiffs;
    var hasTyped = hasCurrent && hasAnyTypedSlot(cfg.session);
    cfg.startBtn.textContent = active ? 'Stop' : 'Start';
    cfg.startBtn.classList.toggle('is-running', active);
    cfg.replayBtn.disabled = !hasCurrent;
    cfg.skipBtn.disabled = !hasCurrent;
    cfg.skipBtn.innerHTML = hasTyped ? 'Submit <kbd>Enter</kbd>' : 'Skip <kbd>Enter</kbd>';
  }

  function playModeItem(key) {
    var cfg = ITEM_MODES[key];
    var session = cfg.session;
    if (!session.active || !session.current) return;
    var item = session.current;
    cfg.lampEl.classList.add('is-sending');
    var isCompact = cfg.feedbackEl.classList.contains('feedback-compact');
    cfg.feedbackEl.className = 'feedback-display' + (isCompact ? ' feedback-compact' : '') + ' feedback-sending';
    cfg.mainEl.textContent = 'Sending…';
    synth.playSequence(item, {
      wpm: settings.wpm,
      effectiveWpm: settings.effectiveWpm,
      riseTimeMs: settings.riseTimeMs,
      frequency: settings.frequency,
      volume: settings.volume,
      startDelaySec: 0.08
    }, function () {
      if (!session.active || session.current !== item) return;
      cfg.lampEl.classList.remove('is-sending');
      cfg.mainEl.textContent = 'Type answer';
    });
  }

  function nextModePrompt(key) {
    var cfg = ITEM_MODES[key];
    var session = cfg.session;
    if (!session.active) return;
    var next = cfg.generateNext(session);
    if (!next && cfg.emptyMessage) {
      session.active = false;
      session.current = null;
      session.slots = [];
      session.gradedDiffs = null;
      engine.resetSessionTimer(session.timer);
      updateModeTimerUI(key);
      syncSessionTimerTick();
      updateModeControls(key);
      renderModeBoxes(key);
      setBoxFeedback(cfg.feedbackEl, cfg.mainEl, cfg.subEl, 'miss', cfg.emptyMessage.main, cfg.emptyMessage.sub);
      return;
    }
    session.current = next;
    session.lastItem = next;
    session.slots = [];
    for (var i = 0; i < next.length; i += 1) {
      session.slots.push('');
    }
    session.focusIdx = 0;
    session.gradedDiffs = null;
    cfg.inputEl.value = '';
    setBoxFeedback(cfg.feedbackEl, cfg.mainEl, cfg.subEl, 'sending', 'Sending…', 'Space replays · Enter skips');
    renderModeBoxes(key);
    updateModeControls(key);
    playModeItem(key);
    focusNoScroll(cfg.inputEl);
  }

  function startModeSession(key) {
    var cfg = ITEM_MODES[key];
    if (key === 'words' && settings.customWords !== el.customWordsInput.value) {
      settings.customWords = el.customWordsInput.value;
      persist();
    }
    stopAllModes();
    synth.unlock();
    cfg.session = createItemSession();
    cfg.session.active = true;
    engine.startSessionTimer(cfg.session.timer);
    updateModeTimerUI(key);
    syncSessionTimerTick();
    updateModeProgress(key);
    nextModePrompt(key);
  }

  function gradeAndAdvanceItem(key, isSkip) {
    var cfg = ITEM_MODES[key];
    var session = cfg.session;
    if (!session.active || !session.current) return;
    clearItemTimer(session);
    synth.stop();
    cfg.lampEl.classList.remove('is-sending');
    cfg.inputEl.value = '';

    var rawTyped = isSkip ? [] : session.slots.slice();
    if (isSkip) {
      for (var s = 0; s < session.current.length; s += 1) {
        rawTyped.push('');
      }
    }

    var graded = words.gradeSingleItem(session.current, rawTyped);
    session.count += 1;
    session.totalChars += graded.expected.length;
    session.errorChars += graded.errorChars;
    if (!graded.exactMatch) session.errors += 1;
    session.gradedDiffs = graded.charDiffs;

    for (var i = 0; i < graded.charResults.length; i += 1) {
      engine.recordGradedChar(state, graded.charResults[i].char, graded.charResults[i].ok);
    }
    persist();

    if (graded.exactMatch) {
      setBoxFeedback(cfg.feedbackEl, cfg.mainEl, cfg.subEl, 'icr', 'Correct ✓', '');
    } else if (isSkip || graded.typed === '') {
      setBoxFeedback(cfg.feedbackEl, cfg.mainEl, cfg.subEl, 'skip', 'Skipped', '');
    } else {
      setBoxFeedback(cfg.feedbackEl, cfg.mainEl, cfg.subEl, 'miss', graded.errorChars + ' missed', '');
      if (settings.errorBuzzOnMiss) synth.playErrorBuzz({ volume: settings.volume });
    }

    session.current = null;
    renderModeBoxes(key);
    updateModeProgress(key);
    updateModeControls(key);

    var delay = Math.max(550, getTiming().wordGapMs);
    session.nextTimer = setTimeout(function () {
      session.nextTimer = null;
      nextModePrompt(key);
    }, graded.exactMatch ? delay : delay + 450);
  }

  function submitModeAnswer(key) { gradeAndAdvanceItem(key, false); }
  function skipModeItem(key) { gradeAndAdvanceItem(key, true); }

  function handleModeEnter(key) {
    var cfg = ITEM_MODES[key];
    var session = cfg && cfg.session;
    if (!session || !session.active || !session.current || session.gradedDiffs) return;
    if (hasAnyTypedSlot(session)) {
      submitModeAnswer(key);
    } else {
      skipModeItem(key);
    }
  }

  function handleModeCharInput(key, rawStr) {
    var cfg = ITEM_MODES[key];
    var session = cfg && cfg.session;
    if (!session || !session.active || !session.current || session.gradedDiffs) return;
    if (!rawStr) return;

    for (var i = 0; i < rawStr.length; i += 1) {
      var rawCh = rawStr[i];
      if (rawCh === ' ') {
        synth.unlock();
        playModeItem(key);
        return;
      }
      if (rawCh === '\n' || rawCh === '\r') {
        handleModeEnter(key);
        return;
      }
      var ch = data.normalizeAnswerChar(rawCh);
      if (!ch) continue;

      if (session.submitTimer !== null) {
        clearTimeout(session.submitTimer);
        session.submitTimer = null;
      }

      var typedIdx = session.focusIdx;
      session.slots[typedIdx] = ch;

      if (areAllSlotsFilled(session)) {
        renderModeBoxes(key);
        updateModeControls(key);
        session.submitTimer = setTimeout(function () {
          session.submitTimer = null;
          submitModeAnswer(key);
        }, 90);
        return;
      }

      var nextIdx = -1;
      for (var r = typedIdx + 1; r < session.slots.length; r += 1) {
        if (session.slots[r] === '') {
          nextIdx = r;
          break;
        }
      }
      if (nextIdx === -1) {
        for (var l = 0; l < session.slots.length; l += 1) {
          if (session.slots[l] === '') {
            nextIdx = l;
            break;
          }
        }
      }
      if (nextIdx !== -1) {
        session.focusIdx = nextIdx;
      }
    }

    cfg.subEl.textContent = hasAnyTypedSlot(session)
      ? 'Space replays · Enter submits'
      : 'Space replays · Enter skips';
    renderModeBoxes(key);
    updateModeControls(key);
  }

  function handleModeBackspace(key) {
    var cfg = ITEM_MODES[key];
    var session = cfg && cfg.session;
    if (!session || !session.active || !session.current || session.gradedDiffs) return;
    if (session.submitTimer !== null) {
      clearTimeout(session.submitTimer);
      session.submitTimer = null;
    }
    if (session.slots[session.focusIdx] !== '') {
      session.slots[session.focusIdx] = '';
    } else if (session.focusIdx > 0) {
      session.focusIdx -= 1;
      session.slots[session.focusIdx] = '';
    }
    cfg.subEl.textContent = hasAnyTypedSlot(session)
      ? 'Space replays · Enter submits'
      : 'Space replays · Enter skips';
    renderModeBoxes(key);
    updateModeControls(key);
  }

  function handleModeArrow(key, delta) {
    var cfg = ITEM_MODES[key];
    var session = cfg && cfg.session;
    if (!session || !session.active || !session.current || session.gradedDiffs) return;
    var nextIdx = Math.max(0, Math.min(session.slots.length - 1, session.focusIdx + delta));
    if (nextIdx !== session.focusIdx) {
      session.focusIdx = nextIdx;
      renderModeBoxes(key);
    }
  }

  function bindModeControls(key) {
    var cfg = ITEM_MODES[key];
    cfg.startBtn.addEventListener('click', function () {
      if (cfg.session.active) stopAllModes();
      else startModeSession(key);
    });
    cfg.replayBtn.addEventListener('click', function () {
      synth.unlock();
      playModeItem(key);
      focusNoScroll(cfg.inputEl);
    });
    cfg.skipBtn.addEventListener('click', function () {
      handleModeEnter(key);
      focusNoScroll(cfg.inputEl);
    });
    cfg.boxesEl.addEventListener('click', function (e) {
      var box = e.target.closest('.char-box[data-box-index]');
      if (!box) return;
      var session = cfg.session;
      if (!session.active || !session.current || session.gradedDiffs) return;
      session.focusIdx = Number(box.dataset.boxIndex);
      renderModeBoxes(key);
      focusNoScroll(cfg.inputEl);
    });
    cfg.inputEl.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (cfg.session.active && cfg.session.current && !cfg.session.gradedDiffs) {
          synth.unlock();
          playModeItem(key);
        }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        handleModeEnter(key);
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleModeBackspace(key);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleModeArrow(key, -1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleModeArrow(key, 1);
      }
    });
    cfg.inputEl.addEventListener('beforeinput', function (e) {
      if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') {
        e.preventDefault();
        handleModeEnter(key);
      } else if (e.inputType === 'deleteContentBackward') {
        e.preventDefault();
        handleModeBackspace(key);
      }
    });
    cfg.inputEl.addEventListener('input', function () {
      var val = cfg.inputEl.value;
      if (!val) return;
      cfg.inputEl.value = '';
      handleModeCharInput(key, val);
    });
  }

  // ===== Stats Screen =====
  function buildAccPips(score) {
    var wrap = document.createElement('span');
    wrap.className = 'acc-pips';
    wrap.setAttribute('aria-label', 'Accuracy score ' + score + ' out of 5');
    var fillClass = score >= 4 ? 'is-filled-good' : (score >= 2 ? 'is-filled-mid' : 'is-filled-bad');
    for (var i = 1; i <= engine.MAX_ACC_SCORE; i += 1) {
      var pip = document.createElement('span');
      pip.className = 'acc-pip' + (i <= score ? ' ' + fillClass : '');
      wrap.appendChild(pip);
    }
    return wrap;
  }

  function accValueClass(score) { return score >= 4 ? 'is-fast' : (score >= 2 ? 'is-slow' : 'is-weak'); }
  function rtValueClass(avgRtMs, targetMs) { return (avgRtMs === null || avgRtMs === undefined) ? '' : (avgRtMs <= targetMs ? 'is-fast' : 'is-slow'); }

  function renderRankingList(container, items, mode, targetMs, emptyMessage) {
    container.innerHTML = '';
    if (!items || items.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'rank-empty';
      empty.textContent = emptyMessage;
      container.appendChild(empty);
      return;
    }
    var frag = document.createDocumentFragment();
    for (var i = 0; i < items.length; i += 1) {
      var item = items[i];
      var prosign = data.getProsignInfo(item.char);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rank-row';
      btn.dataset.auditionChar = item.char;
      btn.setAttribute('aria-label', 'Audition ' + data.getCharDisplayLabel(item.char));
      if (prosign) btn.title = prosign.name + ' (' + item.char + ') — ' + prosign.desc;

      var num = document.createElement('span');
      num.className = 'rank-num';
      num.textContent = (i + 1) + '.';

      var chSpan = document.createElement('span');
      chSpan.className = 'rank-char';
      chSpan.textContent = prosign ? (prosign.name + ' ' + item.char) : item.char;

      var mid = document.createElement('span');
      mid.className = 'rank-mid';
      if (mode === 'accuracy') {
        mid.appendChild(buildAccPips(item.accScore));
        var sub = document.createElement('span');
        sub.className = 'rank-sub';
        sub.textContent = item.attempts + ' tries';
        mid.appendChild(sub);
      } else {
        var subRt = document.createElement('span');
        subRt.className = 'rank-sub';
        var nRts = item.stat.recentRts ? item.stat.recentRts.length : 0;
        subRt.textContent = nRts + ' clean' + (item.stat.bestRtMs !== null ? ' · best ' + item.stat.bestRtMs + 'ms' : '');
        mid.appendChild(subRt);
      }

      var val = document.createElement('span');
      if (mode === 'accuracy') {
        val.className = 'rank-val ' + accValueClass(item.accScore);
        val.textContent = item.accScore + '/5';
      } else {
        val.className = 'rank-val ' + rtValueClass(item.avgRtMs, targetMs);
        val.textContent = item.avgRtMs + ' ms';
      }

      btn.appendChild(num);
      btn.appendChild(chSpan);
      btn.appendChild(mid);
      btn.appendChild(val);
      frag.appendChild(btn);
    }
    container.appendChild(frag);
  }

  function renderStats() {
    var targetMs = getIcrTargetMs();
    var rankings = engine.getCharacterRankings(state, 5, targetMs);

    renderRankingList(el.rankAccBest, rankings.accuracy.best, 'accuracy', targetMs, 'Practice a character to see top accuracy.');
    renderRankingList(el.rankAccWorst, rankings.accuracy.worst, 'accuracy', targetMs, rankings.accuracy.totalPracticed < 2 ? 'Practice 2+ characters to compare.' : 'No entries yet.');
    renderRankingList(el.rankRtBest, rankings.timing.best, 'timing', targetMs, 'Copy a character cleanly to track speed.');
    renderRankingList(el.rankRtWorst, rankings.timing.worst, 'timing', targetMs, rankings.timing.totalTimed < 2 ? 'Copy 2+ characters cleanly to compare.' : 'No entries yet.');

    el.statsSummary.textContent = rankings.accuracy.totalPracticed + ' practiced · ' + rankings.untestedCount + ' untested · Tap any item to hear it';
    el.btnStatsSort.textContent = SORT_LABELS[settings.statsSort] || SORT_LABELS.set;

    var list = rankings.all.slice();
    if (settings.statsSort === 'accuracy') {
      list.sort(function (a, b) {
        var ap = a.attempts > 0 ? 0 : 1;
        var bp = b.attempts > 0 ? 0 : 1;
        if (ap !== bp) return ap - bp;
        if (a.accScore !== b.accScore) return a.accScore - b.accScore;
        if (a.attempts !== b.attempts) return b.attempts - a.attempts;
        return a.index - b.index;
      });
    } else if (settings.statsSort === 'timing') {
      list.sort(function (a, b) {
        var ra = a.avgRtMs === null ? -1 : a.avgRtMs;
        var rb = b.avgRtMs === null ? -1 : b.avgRtMs;
        if (rb !== ra) return rb - ra;
        return a.index - b.index;
      });
    }

    var frag = document.createDocumentFragment();
    for (var i = 0; i < list.length; i += 1) {
      var item = list[i];
      var prosign = data.getProsignInfo(item.char);
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'stat-char-card';
      card.dataset.auditionChar = item.char;
      card.setAttribute('aria-label', 'Audition ' + data.getCharDisplayLabel(item.char));
      if (prosign) card.title = prosign.name + ' (' + item.char + ') — ' + prosign.desc;

      var top = document.createElement('div');
      top.className = 'stat-char-top';
      var symWrap = document.createElement('span');
      var sym = document.createElement('span');
      sym.className = 'stat-char-sym' + (prosign ? ' is-prosign' : '');
      sym.textContent = prosign ? prosign.name : item.char;
      symWrap.appendChild(sym);
      if (prosign) {
        var keyHint = document.createElement('span');
        keyHint.className = 'stat-char-key';
        keyHint.textContent = ' ' + item.char;
        symWrap.appendChild(keyHint);
      }
      var tries = document.createElement('span');
      tries.className = 'stat-char-tries';
      tries.textContent = item.attempts > 0 ? item.attempts + '×' : 'new';
      top.appendChild(symWrap);
      top.appendChild(tries);

      var pips = buildAccPips(item.accScore);

      var bottom = document.createElement('div');
      bottom.className = 'stat-char-bottom';
      var accTxt = document.createElement('span');
      accTxt.className = 'rank-val ' + (item.attempts > 0 ? accValueClass(item.accScore) : '');
      accTxt.textContent = item.accScore + '/5';
      var rtTxt = document.createElement('span');
      rtTxt.className = 'stat-char-rt ' + rtValueClass(item.avgRtMs, targetMs);
      rtTxt.textContent = item.avgRtMs !== null ? item.avgRtMs + 'ms' : '—';
      bottom.appendChild(accTxt);
      bottom.appendChild(rtTxt);

      card.appendChild(top);
      card.appendChild(pips);
      card.appendChild(bottom);
      frag.appendChild(card);
    }
    el.statsAllList.innerHTML = '';
    el.statsAllList.appendChild(frag);
    renderSessionLog();
  }

  function formatSessionTimeOfDay(ts) {
    if (!ts || typeof ts !== 'number' || !isFinite(ts) || ts <= 0) return '';
    try {
      var d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit'
      });
    } catch (_e) {
      return '';
    }
  }

  function formatDayLabel(dayStartMs, nowMs) {
    var now = new Date(nowMs);
    var todayKey = engine.getLocalDayKey(nowMs);
    var yesterdayKey = engine.getLocalDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime());
    var dayKey = engine.getLocalDayKey(dayStartMs);
    if (dayKey && dayKey === todayKey) return 'Today';
    if (dayKey && dayKey === yesterdayKey) return 'Yesterday';
    try {
      return new Date(dayStartMs).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
    } catch (_e) {
      return dayKey || '';
    }
  }

  function sessionAccClass(pct) {
    return pct >= 90 ? 'is-fast' : (pct >= 75 ? 'is-slow' : 'is-weak');
  }

  function renderSessionLog() {
    var nowMs = Date.now();
    var grouped = engine.groupSessionLogByDay(state.sessionLog, {
      days: engine.SESSION_LOG_DAYS,
      nowMs: nowMs
    });

    if (grouped.totalSessions === 0) {
      el.sessionLogMeta.textContent = 'Last ' + grouped.windowDays + ' days';
    } else {
      el.sessionLogMeta.textContent = 'Last ' + grouped.windowDays + ' days · ' +
        grouped.totalSessions + ' session' + (grouped.totalSessions === 1 ? '' : 's') +
        ' · ' + engine.formatElapsedTime(grouped.totalDurationMs);
    }

    el.sessionLogList.innerHTML = '';

    if (grouped.days.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'rank-empty';
      empty.textContent = (!state.sessionLog || state.sessionLog.length === 0)
        ? 'Complete a practice session to log your history.'
        : 'No practice sessions in the past ' + grouped.windowDays + ' days.';
      el.sessionLogList.appendChild(empty);
      return;
    }

    var frag = document.createDocumentFragment();
    for (var dIdx = 0; dIdx < grouped.days.length; dIdx += 1) {
      var day = grouped.days[dIdx];
      var details = document.createElement('details');
      details.className = 'session-day';
      if (dIdx === 0) details.open = true;

      var summary = document.createElement('summary');
      summary.className = 'session-day-summary';

      var chevron = document.createElement('span');
      chevron.className = 'session-day-chevron';
      chevron.setAttribute('aria-hidden', 'true');

      var titleWrap = document.createElement('div');
      titleWrap.className = 'session-day-title-wrap';
      var dayLabel = document.createElement('span');
      dayLabel.className = 'session-day-label';
      dayLabel.textContent = formatDayLabel(day.dayStartMs, nowMs);
      var dayCount = document.createElement('span');
      dayCount.className = 'session-day-count';
      dayCount.textContent = day.sessionCount + ' session' + (day.sessionCount === 1 ? '' : 's');
      titleWrap.appendChild(dayLabel);
      titleWrap.appendChild(dayCount);

      var totalTimeEl = document.createElement('span');
      totalTimeEl.className = 'session-day-total-time';
      totalTimeEl.textContent = engine.formatElapsedTime(day.totalDurationMs);

      var totalAccEl = document.createElement('span');
      totalAccEl.className = 'rank-val session-log-acc ' + sessionAccClass(day.accuracyPct);
      totalAccEl.textContent = day.accuracyPct + '%';

      summary.appendChild(chevron);
      summary.appendChild(titleWrap);
      summary.appendChild(totalTimeEl);
      summary.appendChild(totalAccEl);
      details.appendChild(summary);

      var body = document.createElement('div');
      body.className = 'session-day-body';

      var header = document.createElement('div');
      header.className = 'session-log-header';
      var hMode = document.createElement('span');
      hMode.textContent = 'Mode';
      var hTime = document.createElement('span');
      hTime.className = 'session-log-col-right';
      hTime.textContent = 'Time';
      var hAcc = document.createElement('span');
      hAcc.className = 'session-log-col-right';
      hAcc.textContent = 'Accuracy';
      header.appendChild(hMode);
      header.appendChild(hTime);
      header.appendChild(hAcc);
      body.appendChild(header);

      for (var i = 0; i < day.entries.length; i += 1) {
        var entry = day.entries[i];
        var row = document.createElement('div');
        row.className = 'session-log-row';

        var modeWrap = document.createElement('div');
        modeWrap.className = 'session-log-mode-wrap';
        var modeLabel = document.createElement('span');
        modeLabel.className = 'session-log-mode';
        modeLabel.textContent = MODE_LABELS[entry.mode] || entry.mode;
        modeWrap.appendChild(modeLabel);
        var tsText = formatSessionTimeOfDay(entry.endedAt);
        if (tsText) {
          var dateEl = document.createElement('span');
          dateEl.className = 'session-log-date';
          dateEl.textContent = tsText;
          modeWrap.appendChild(dateEl);
        }

        var timeEl = document.createElement('span');
        timeEl.className = 'session-log-time';
        timeEl.textContent = engine.formatElapsedTime(entry.durationMs);

        var accEl = document.createElement('span');
        accEl.className = 'rank-val session-log-acc ' + sessionAccClass(entry.accuracyPct);
        accEl.textContent = entry.accuracyPct + '%';

        row.appendChild(modeWrap);
        row.appendChild(timeEl);
        row.appendChild(accEl);
        body.appendChild(row);
      }

      details.appendChild(body);
      frag.appendChild(details);
    }

    el.sessionLogList.appendChild(frag);
  }

  function auditionChar(ch) {
    if (!ch || !data.MORSE_CODE[ch]) return;
    synth.unlock();
    synth.playCharacter(ch, {
      wpm: settings.wpm,
      frequency: settings.frequency,
      riseTimeMs: settings.riseTimeMs,
      volume: settings.volume
    });
  }

  // ===== Settings Modal =====
  function renderCharsetPicker() {
    var activeSet = new Set(state.activeChars);
    var frag = document.createDocumentFragment();
    for (var i = 0; i < data.ALL_CHARS.length; i += 1) {
      var ch = data.ALL_CHARS[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      var prosign = data.getProsignInfo(ch);
      btn.className = 'pick-chip' + (activeSet.has(ch) ? ' is-active' : '') + (prosign ? ' is-prosign' : '');
      btn.dataset.pickChar = ch;
      if (prosign) {
        var nameSpan = document.createElement('span');
        nameSpan.textContent = prosign.name;
        var keySpan = document.createElement('span');
        keySpan.className = 'pick-key-hint';
        keySpan.textContent = ch;
        btn.appendChild(nameSpan);
        btn.appendChild(keySpan);
        btn.title = prosign.name + ' (' + ch + ') — ' + prosign.desc;
        btn.setAttribute('aria-label', 'Prosign ' + prosign.name + ' key ' + ch);
      } else {
        btn.textContent = ch;
      }
      btn.setAttribute('aria-pressed', activeSet.has(ch) ? 'true' : 'false');
      frag.appendChild(btn);
    }
    el.charsetPicker.innerHTML = '';
    el.charsetPicker.appendChild(frag);

    var currentStr = state.activeChars.join('');
    el.charsetInput.value = currentStr;
    for (var j = 0; j < presetButtons.length; j += 1) {
      var pb = presetButtons[j];
      var presetChars = data.parseCharacterSet(data.CHAR_PRESETS[pb.dataset.preset]).join('');
      pb.classList.toggle('is-active', presetChars === currentStr);
    }
  }

  function syncSettingsUI() {
    syncSpeedUI();
    syncModeConfigUI();
    el.settingAutoReplay.checked = settings.autoReplayOnMiss;
    el.settingFreq.value = String(settings.frequency);
    el.valFreq.textContent = settings.frequency + ' Hz';
    el.settingRise.value = String(settings.riseTimeMs);
    el.valRise.textContent = settings.riseTimeMs + ' ms';
    var volPct = Math.round(settings.volume * 100);
    el.settingVolume.value = String(volPct);
    el.valVolume.textContent = volPct + '%';
    el.settingErrorBuzz.checked = settings.errorBuzzOnMiss;
    renderCharsetPicker();
  }

  function applyCharacterSet(rawChars) {
    var res = engine.setActiveChars(state, rawChars);
    if (!res.ok) {
      setInlineMessage(el.charsetError, res.error, 'error');
      return false;
    }
    stopAllModes();
    setInlineMessage(el.charsetError, 'Applied ' + res.activeChars.length + ' characters.', 'ok');
    renderCharsetPicker();
    updateMetrics();
    if (activeView === 'stats') renderStats();
    persist();
    return true;
  }

  function openSettings() {
    stopAllModes();
    setInlineMessage(el.charsetError, '', '');
    setInlineMessage(el.dataStatus, '', '');
    syncSettingsUI();
    el.settingsModal.hidden = false;
  }

  function closeSettings() { el.settingsModal.hidden = true; }
  function openHelp() { stopAllModes(); el.helpModal.hidden = false; }
  function closeHelp() { el.helpModal.hidden = true; }

  // ===== Event Bindings =====
  el.tabPractice.addEventListener('click', function () { switchView('practice'); });
  el.tabStats.addEventListener('click', function () { switchView('stats'); });
  el.btnOpenSettings.addEventListener('click', openSettings);
  el.btnCloseSettings.addEventListener('click', closeSettings);
  el.btnOpenHelp.addEventListener('click', openHelp);
  el.btnCloseHelp.addEventListener('click', closeHelp);
  el.settingsModal.addEventListener('click', function (e) { if (e.target === el.settingsModal) closeSettings(); });
  el.helpModal.addEventListener('click', function (e) { if (e.target === el.helpModal) closeHelp(); });

  // Speed bar
  el.btnEffDown.addEventListener('click', function () { setEffectiveWpm(settings.effectiveWpm - 1); });
  el.btnEffUp.addEventListener('click', function () { setEffectiveWpm(settings.effectiveWpm + 1); });
  el.effWpmSlider.addEventListener('input', function () { setEffectiveWpm(el.effWpmSlider.value); });
  el.btnCharDown.addEventListener('click', function () { setCharWpm(settings.wpm - 1); });
  el.btnCharUp.addEventListener('click', function () { setCharWpm(settings.wpm + 1); });
  el.charWpmSlider.addEventListener('input', function () { setCharWpm(el.charWpmSlider.value); });

  // Mode tabs
  for (var m = 0; m < modeButtons.length; m += 1) {
    modeButtons[m].addEventListener('click', function (e) { switchMode(e.currentTarget.dataset.mode); });
  }

  // Single Character controls
  el.btnToggleRun.addEventListener('click', function () { if (isRunning) pauseMachine(); else startMachine(); });
  el.btnReplay.addEventListener('click', function () { handleMachineReplay(); if (isRunning) focusNoScroll(el.keyInput); });
  el.btnSkip.addEventListener('click', function () { handleMachineSkip(); if (isRunning) focusNoScroll(el.keyInput); });

  // Code Groups controls
  for (var cgl = 0; cgl < cgLenButtons.length; cgl += 1) {
    cgLenButtons[cgl].addEventListener('click', function (e) {
      if (ITEM_MODES.groups.session.active) stopAllModes();
      ITEM_MODES.groups.session.gradedDiffs = null;
      settings.groupLength = Number(e.currentTarget.dataset.cgLen);
      syncModeConfigUI();
      persist();
    });
  }

  // Word Training controls
  for (var ws = 0; ws < wordSetButtons.length; ws += 1) {
    wordSetButtons[ws].addEventListener('click', function (e) {
      if (ITEM_MODES.words.session.active) stopAllModes();
      ITEM_MODES.words.session.gradedDiffs = null;
      settings.wordSet = e.currentTarget.dataset.wordSet;
      syncModeConfigUI();
      persist();
    });
  }
  for (var wl = 0; wl < wordLenButtons.length; wl += 1) {
    wordLenButtons[wl].addEventListener('click', function (e) {
      if (ITEM_MODES.words.session.active) stopAllModes();
      ITEM_MODES.words.session.gradedDiffs = null;
      settings.wordMaxLength = Number(e.currentTarget.dataset.wordLen);
      syncModeConfigUI();
      persist();
    });
  }
  el.customWordsInput.addEventListener('input', function () {
    settings.customWords = el.customWordsInput.value;
    persist();
  });
  el.btnSaveCustomWords.addEventListener('click', function () {
    settings.customWords = el.customWordsInput.value;
    var parsed = words.parseCustomWords(settings.customWords);
    setInlineMessage(el.customWordsStatus, parsed.length + ' custom word' + (parsed.length === 1 ? '' : 's') + ' saved.', 'ok');
    persist();
  });

  // US Callsigns controls
  for (var cl = 0; cl < callLenButtons.length; cl += 1) {
    callLenButtons[cl].addEventListener('click', function (e) {
      if (ITEM_MODES.callsigns.session.active) stopAllModes();
      ITEM_MODES.callsigns.session.gradedDiffs = null;
      settings.callsignMaxLength = Number(e.currentTarget.dataset.callLen);
      syncModeConfigUI();
      persist();
    });
  }

  for (var bm = 0; bm < ITEM_MODE_KEYS.length; bm += 1) {
    bindModeControls(ITEM_MODE_KEYS[bm]);
  }

  // Stats controls & audition
  el.btnStatsSort.addEventListener('click', function () {
    var idx = SORT_ORDER.indexOf(settings.statsSort);
    settings.statsSort = SORT_ORDER[(idx + 1) % SORT_ORDER.length];
    persist();
    renderStats();
  });
  el.viewStats.addEventListener('click', function (e) {
    var target = e.target.closest('[data-audition-char]');
    if (!target) return;
    auditionChar(target.dataset.auditionChar);
  });

  // Character set controls
  for (var p = 0; p < presetButtons.length; p += 1) {
    presetButtons[p].addEventListener('click', function (e) {
      var raw = data.CHAR_PRESETS[e.currentTarget.dataset.preset];
      if (raw) applyCharacterSet(raw);
    });
  }
  el.btnApplyCharset.addEventListener('click', function () { applyCharacterSet(el.charsetInput.value); });
  el.charsetInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); applyCharacterSet(el.charsetInput.value); }
  });
  el.charsetPicker.addEventListener('click', function (e) {
    var chip = e.target.closest('.pick-chip');
    if (!chip) return;
    var ch = chip.dataset.pickChar;
    var current = state.activeChars.slice();
    var idx = current.indexOf(ch);
    if (idx !== -1) {
      if (current.length <= 2) {
        setInlineMessage(el.charsetError, 'Keep at least 2 characters active.', 'error');
        return;
      }
      current.splice(idx, 1);
    } else {
      current.push(ch);
      current.sort(function (a, b) { return data.ALL_CHARS.indexOf(a) - data.ALL_CHARS.indexOf(b); });
    }
    applyCharacterSet(current);
  });

  // Settings modal sliders & toggles
  el.settingEffWpm.addEventListener('input', function () { setEffectiveWpm(el.settingEffWpm.value); });
  el.settingWpm.addEventListener('input', function () { setCharWpm(el.settingWpm.value); });
  el.settingAutoReplay.addEventListener('change', function () { settings.autoReplayOnMiss = !!el.settingAutoReplay.checked; persist(); });
  el.settingErrorBuzz.addEventListener('change', function () { settings.errorBuzzOnMiss = !!el.settingErrorBuzz.checked; persist(); });
  el.settingFreq.addEventListener('input', function () { settings.frequency = Number(el.settingFreq.value); el.valFreq.textContent = settings.frequency + ' Hz'; persist(); });
  el.settingRise.addEventListener('input', function () { settings.riseTimeMs = Number(el.settingRise.value); el.valRise.textContent = settings.riseTimeMs + ' ms'; persist(); });
  el.settingVolume.addEventListener('input', function () { settings.volume = Number(el.settingVolume.value) / 100; el.valVolume.textContent = el.settingVolume.value + '%'; persist(); });
  el.btnTestTone.addEventListener('click', function () { auditionChar('Q'); });

  // Data export / import / reset
  el.btnExportData.addEventListener('click', function () {
    try {
      var json = JSON.stringify(storage.serializeExport(settings, state), null, 2);
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'morse-mobile-backup.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      setInlineMessage(el.dataStatus, 'Backup exported.', 'ok');
    } catch (_err) {
      setInlineMessage(el.dataStatus, 'Could not export backup.', 'error');
    }
  });
  el.btnImportData.addEventListener('click', function () { el.importFileInput.value = ''; el.importFileInput.click(); });
  el.importFileInput.addEventListener('change', function () {
    var file = el.importFileInput.files && el.importFileInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var res = storage.validateImportPayload(reader.result);
      if (!res.ok) { setInlineMessage(el.dataStatus, res.error, 'error'); return; }
      stopAllModes();
      settings = res.settings;
      state = res.progress;
      activeMachineLogEntry = null;
      lastLoggedMachineAttempts = 0;
      engine.resetSessionTimer(machineTimer);
      updateMachineTimerUI();
      syncSessionTimerTick();
      syncSettingsUI();
      if (activeView === 'stats') renderStats();
      persist();
      setInlineMessage(el.dataStatus, 'Backup imported successfully.', 'ok');
    };
    reader.onerror = function () { setInlineMessage(el.dataStatus, 'Failed to read file.', 'error'); };
    reader.readAsText(file);
  });
  el.btnResetData.addEventListener('click', function () {
    var ok = typeof window.confirm === 'function'
      ? window.confirm('Reset all stats, session log, accuracy scores, and rolling speeds? Your character set and settings will be kept.')
      : true;
    if (!ok) return;
    engine.resetProgress(state);
    activeMachineLogEntry = null;
    lastLoggedMachineAttempts = 0;
    engine.resetSessionTimer(machineTimer);
    updateMachineTimerUI();
    syncSessionTimerTick();
    updateRtMeter(null);
    updateMetrics();
    if (activeView === 'stats') renderStats();
    persist();
    setInlineMessage(el.dataStatus, 'Stats reset.', 'ok');
  });

  // Zero-duplicate Mobile + Desktop keyboard bridge (Single Character)
  el.keyInput.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); handleMachineReplay(); return; }
    if (e.key === 'Enter') { e.preventDefault(); handleMachineSkip(); return; }
    if (e.key === 'Escape') { e.preventDefault(); if (isRunning) pauseMachine(); else startMachine(); }
  });
  el.keyInput.addEventListener('beforeinput', function (e) {
    if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { e.preventDefault(); handleMachineSkip(); }
  });
  el.keyInput.addEventListener('input', function () {
    var val = el.keyInput.value;
    if (!val) return;
    el.keyInput.value = '';
    for (var i = 0; i < val.length; i += 1) {
      var ch = val[i];
      if (ch === ' ') handleMachineReplay();
      else if (ch === '\n' || ch === '\r') handleMachineSkip();
      else handleMachineInput(ch);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (isModalOpen()) {
      if (e.key === 'Escape') { e.preventDefault(); closeSettings(); closeHelp(); }
      return;
    }
    if (activeView !== 'practice') {
      if (e.key === 'Escape') { e.preventDefault(); switchView('practice'); }
      return;
    }

    var target = e.target;
    var isField = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.tagName === 'BUTTON');

    if (settings.practiceMode !== 'machine') {
      if (e.key === 'Escape') { e.preventDefault(); stopAllModes(); return; }
      var modeCfg = ITEM_MODES[settings.practiceMode];
      if (!isField && modeCfg && modeCfg.session.active && modeCfg.session.current && !modeCfg.session.gradedDiffs) {
        if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          synth.unlock();
          playModeItem(settings.practiceMode);
          focusNoScroll(modeCfg.inputEl);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleModeEnter(settings.practiceMode);
          focusNoScroll(modeCfg.inputEl);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          handleModeBackspace(settings.practiceMode);
          focusNoScroll(modeCfg.inputEl);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleModeArrow(settings.practiceMode, -1);
          focusNoScroll(modeCfg.inputEl);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleModeArrow(settings.practiceMode, 1);
          focusNoScroll(modeCfg.inputEl);
        } else if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          handleModeCharInput(settings.practiceMode, e.key);
          focusNoScroll(modeCfg.inputEl);
        }
      }
      return;
    }

    if (target === el.keyInput || isField) return;
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); handleMachineReplay(); return; }
    if (e.key === 'Enter') { e.preventDefault(); handleMachineSkip(); return; }
    if (e.key === 'Escape') { e.preventDefault(); if (isRunning) pauseMachine(); else startMachine(); return; }
    if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      handleMachineInput(e.key);
    }
  });

  // Global iOS / WebKit gesture audio unlock & background recovery
  function unlockAudioOnGesture() {
    if (!synth.ctx || synth.ctx.state !== 'running' || !synth.htmlAudioUnlocked) {
      synth.unlock();
    }
  }
  document.addEventListener('touchstart', unlockAudioOnGesture, { passive: true, capture: true });
  document.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true, capture: true });
  document.addEventListener('keydown', unlockAudioOnGesture, { passive: true, capture: true });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      synth.resetUnlockFlags();
    }
  });
  window.addEventListener('pagehide', function () {
    engine.pauseSessionTimer(machineTimer);
    var changed = logMachineSessionIfNeeded();
    for (var i = 0; i < ITEM_MODE_KEYS.length; i += 1) {
      var key = ITEM_MODE_KEYS[i];
      engine.pauseSessionTimer(ITEM_MODES[key].session.timer);
      if (logItemSessionIfNeeded(key)) changed = true;
    }
    if (changed) persist();
  });

  // Initial render
  syncSettingsUI();
  updateControlButtons();
  updateAllSessionTimersUI();
  for (var initIdx = 0; initIdx < ITEM_MODE_KEYS.length; initIdx += 1) {
    updateModeControls(ITEM_MODE_KEYS[initIdx]);
  }
})();
