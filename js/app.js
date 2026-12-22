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
  if (!Array.isArray(state.recentGroupRuns)) state.recentGroupRuns = [];

  var activeView = 'practice';
  var isRunning = false; // Morse Machine active state
  var nextTimer = null;
  var replayTimer = null;
  var soundEndPerf = 0;

  // Code Groups state
  var cgRunning = false;
  var cgGroups = [];
  var cgTotalMs = 0;
  var cgStartPerf = 0;
  var cgTickTimer = null;
  var cgEndTimer = null;

  // Word Training state
  var wordSession = { active: false, current: null, count: 0, errors: 0, totalChars: 0, errorChars: 0, audioEnded: false, lastWord: null, nextTimer: null };

  // US Callsigns state
  var callSession = { active: false, current: null, count: 0, errors: 0, totalChars: 0, errorChars: 0, audioEnded: false, nextTimer: null };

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
    effWpmReadout: document.getElementById('eff-wpm-readout'),
    effWpmSlider: document.getElementById('eff-wpm-slider'),
    effWpmSub: document.getElementById('eff-wpm-sub'),
    btnCharDown: document.getElementById('btn-char-down'),
    btnCharUp: document.getElementById('btn-char-up'),
    charWpmReadout: document.getElementById('char-wpm-readout'),
    charWpmSlider: document.getElementById('char-wpm-slider'),
    charWpmSub: document.getElementById('char-wpm-sub'),
    // Modes
    panelMachine: document.getElementById('panel-machine'),
    panelGroups: document.getElementById('panel-groups'),
    panelWords: document.getElementById('panel-words'),
    panelCallsigns: document.getElementById('panel-callsigns'),
    // Morse Machine
    statAvgRt: document.getElementById('stat-avg-rt'),
    statIcrRate: document.getElementById('stat-icr-rate'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statStreak: document.getElementById('stat-streak'),
    statConfig: document.getElementById('stat-config'),
    signalLamp: document.getElementById('signal-lamp'),
    statusText: document.getElementById('status-text'),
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
    btnCharset: document.getElementById('btn-charset'),
    // Code Groups
    btnEwsDown: document.getElementById('btn-ews-down'),
    btnEwsUp: document.getElementById('btn-ews-up'),
    ewsReadout: document.getElementById('ews-readout'),
    cgLamp: document.getElementById('cg-lamp'),
    cgStatus: document.getElementById('cg-status'),
    cgTimer: document.getElementById('cg-timer'),
    cgProgressFill: document.getElementById('cg-progress-fill'),
    cgInput: document.getElementById('cg-input'),
    btnCgStart: document.getElementById('btn-cg-start'),
    btnCgStop: document.getElementById('btn-cg-stop'),
    cgResults: document.getElementById('cg-results'),
    cgScoreBanner: document.getElementById('cg-score-banner'),
    cgScoreMain: document.getElementById('cg-score-main'),
    cgScoreSub: document.getElementById('cg-score-sub'),
    cgRollingAvg: document.getElementById('cg-rolling-avg'),
    btnCgBumpSpeed: document.getElementById('btn-cg-bump-speed'),
    btnCgRepeat: document.getElementById('btn-cg-repeat'),
    cgDiffView: document.getElementById('cg-diff-view'),
    // Word Training
    toggleWordCopyBehind: document.getElementById('toggle-word-copy-behind'),
    customWordsWrap: document.getElementById('custom-words-wrap'),
    customWordsInput: document.getElementById('custom-words-input'),
    customWordsStatus: document.getElementById('custom-words-status'),
    btnSaveCustomWords: document.getElementById('btn-save-custom-words'),
    wordLamp: document.getElementById('word-lamp'),
    wordStatus: document.getElementById('word-status'),
    wordProgress: document.getElementById('word-progress'),
    wordFeedback: document.getElementById('word-feedback'),
    wordFeedbackMain: document.getElementById('word-feedback-main'),
    wordFeedbackSub: document.getElementById('word-feedback-sub'),
    wordInput: document.getElementById('word-input'),
    btnWordStart: document.getElementById('btn-word-start'),
    btnWordReplay: document.getElementById('btn-word-replay'),
    btnWordSubmit: document.getElementById('btn-word-submit'),
    btnWordBumpSpeed: document.getElementById('btn-word-bump-speed'),
    // US Callsigns
    toggleCallCopyBehind: document.getElementById('toggle-call-copy-behind'),
    callLamp: document.getElementById('call-lamp'),
    callStatus: document.getElementById('call-status'),
    callProgress: document.getElementById('call-progress'),
    callFeedback: document.getElementById('call-feedback'),
    callFeedbackMain: document.getElementById('call-feedback-main'),
    callFeedbackSub: document.getElementById('call-feedback-sub'),
    callInput: document.getElementById('call-input'),
    btnCallStart: document.getElementById('btn-call-start'),
    btnCallReplay: document.getElementById('btn-call-replay'),
    btnCallSubmit: document.getElementById('btn-call-submit'),
    btnCallBumpSpeed: document.getElementById('btn-call-bump-speed'),
    // Stats
    rankAccBest: document.getElementById('rank-acc-best'),
    rankAccWorst: document.getElementById('rank-acc-worst'),
    rankRtBest: document.getElementById('rank-rt-best'),
    rankRtWorst: document.getElementById('rank-rt-worst'),
    statsSummary: document.getElementById('stats-summary'),
    btnStatsSort: document.getElementById('btn-stats-sort'),
    statsAllList: document.getElementById('stats-all-list'),
    // Settings Modal
    settingsModal: document.getElementById('settings-modal'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    charsetSection: document.getElementById('charset-section'),
    charsetInput: document.getElementById('charset-input'),
    btnApplyCharset: document.getElementById('btn-apply-charset'),
    charsetError: document.getElementById('charset-error'),
    charsetPicker: document.getElementById('charset-picker'),
    settingEffWpm: document.getElementById('setting-eff-wpm'),
    valEffWpm: document.getElementById('val-eff-wpm'),
    settingWpm: document.getElementById('setting-wpm'),
    valWpm: document.getElementById('val-wpm'),
    settingEws: document.getElementById('setting-ews'),
    valEws: document.getElementById('val-ews'),
    settingStartDelay: document.getElementById('setting-start-delay'),
    valStartDelay: document.getElementById('val-start-delay'),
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

  var presetButtons = document.querySelectorAll('[data-preset]');
  var modeButtons = document.querySelectorAll('[data-mode]');
  var cgCharsetButtons = document.querySelectorAll('[data-cg-charset]');
  var cgLenButtons = document.querySelectorAll('[data-cg-len]');
  var cgDurButtons = document.querySelectorAll('[data-cg-dur]');
  var wordSetButtons = document.querySelectorAll('[data-word-set]');
  var wordLenButtons = document.querySelectorAll('[data-word-len]');
  var callFormatButtons = document.querySelectorAll('[data-call-format]');
  var sessionLenButtons = document.querySelectorAll('[data-session-len]');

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
    return audio.computeFarnsworthTiming(settings.wpm, settings.effectiveWpm, settings.extraWordSpaces);
  }

  function formatClock(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  }

  function setInlineMessage(node, text, kind) {
    node.textContent = text || '';
    node.className = 'inline-message' + (kind ? ' is-' + kind : '');
  }

  function setBoxFeedback(boxEl, mainEl, subEl, statusEl, kind, mainText, subText, statusLabel) {
    boxEl.className = 'feedback-display feedback-' + kind;
    mainEl.textContent = mainText;
    subEl.textContent = subText || '';
    if (statusEl && statusLabel) {
      statusEl.textContent = statusLabel;
    }
  }

  function clearMachineTimers() {
    if (nextTimer !== null) {
      clearTimeout(nextTimer);
      nextTimer = null;
    }
    if (replayTimer !== null) {
      clearTimeout(replayTimer);
      replayTimer = null;
    }
  }

  function clearGroupTimers() {
    if (cgTickTimer !== null) {
      clearInterval(cgTickTimer);
      cgTickTimer = null;
    }
    if (cgEndTimer !== null) {
      clearTimeout(cgEndTimer);
      cgEndTimer = null;
    }
  }

  function clearWordTimer() {
    if (wordSession.nextTimer !== null) {
      clearTimeout(wordSession.nextTimer);
      wordSession.nextTimer = null;
    }
  }

  function clearCallTimer() {
    if (callSession.nextTimer !== null) {
      clearTimeout(callSession.nextTimer);
      callSession.nextTimer = null;
    }
  }

  function stopAllModes() {
    isRunning = false;
    cgRunning = false;
    wordSession.active = false;
    callSession.active = false;
    clearMachineTimers();
    clearGroupTimers();
    clearWordTimer();
    clearCallTimer();
    synth.stop();
    el.signalLamp.classList.remove('is-sending');
    el.cgLamp.classList.remove('is-sending');
    el.wordLamp.classList.remove('is-sending');
    el.callLamp.classList.remove('is-sending');
    updateControlButtons();
    updateCgControls();
    updateWordControls();
    updateCallControls();
  }

  // ===== Unified Speed Bar =====
  function syncSpeedUI() {
    var timing = getTiming();
    var targetMs = getIcrTargetMs();

    el.effWpmSlider.max = String(settings.wpm);
    el.effWpmSlider.value = String(settings.effectiveWpm);
    el.effWpmReadout.innerHTML = settings.effectiveWpm + ' <small>WPM</small>';
    el.effWpmSub.textContent = targetMs + ' ms ICR · ' + timing.interCharMs + ' ms gap';

    el.charWpmSlider.value = String(settings.wpm);
    el.charWpmReadout.innerHTML = settings.wpm + ' <small>WPM</small>';
    el.charWpmSub.textContent = Math.round(timing.dit * 1000) + ' ms dit';

    el.settingEffWpm.max = String(settings.wpm);
    el.settingEffWpm.value = String(settings.effectiveWpm);
    el.valEffWpm.textContent = settings.effectiveWpm + ' WPM · ' + targetMs + ' ms';

    el.settingWpm.value = String(settings.wpm);
    el.valWpm.textContent = settings.wpm + ' WPM';

    el.ewsReadout.textContent = String(settings.extraWordSpaces);
    el.settingEws.value = String(settings.extraWordSpaces);
    el.valEws.textContent = String(settings.extraWordSpaces);

    el.settingStartDelay.value = String(settings.startDelaySec);
    el.valStartDelay.textContent = settings.startDelaySec + ' s';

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

  function bumpEffectiveWpm() {
    if (settings.effectiveWpm < settings.wpm) {
      setEffectiveWpm(settings.effectiveWpm + 1);
    } else if (settings.wpm < 45) {
      settings.wpm += 1;
      settings.effectiveWpm = settings.wpm;
      syncSpeedUI();
      persist();
    }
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

    for (var j = 0; j < cgCharsetButtons.length; j += 1) {
      cgCharsetButtons[j].classList.toggle('is-active', cgCharsetButtons[j].dataset.cgCharset === settings.groupCharset);
    }
    for (var k = 0; k < cgLenButtons.length; k += 1) {
      cgLenButtons[k].classList.toggle('is-active', Number(cgLenButtons[k].dataset.cgLen) === settings.groupLength);
    }
    for (var d = 0; d < cgDurButtons.length; d += 1) {
      cgDurButtons[d].classList.toggle('is-active', Number(cgDurButtons[d].dataset.cgDur) === settings.groupDurationSec);
    }
    if (!cgRunning) {
      el.cgTimer.textContent = formatClock(settings.groupDurationSec);
    }

    for (var w = 0; w < wordSetButtons.length; w += 1) {
      var ws = wordSetButtons[w].dataset.wordSet;
      wordSetButtons[w].classList.toggle('is-active', settings.wordSets.indexOf(ws) !== -1);
    }
    el.customWordsWrap.hidden = settings.wordSets.indexOf('custom') === -1;
    el.customWordsInput.value = settings.customWords || '';

    for (var wl = 0; wl < wordLenButtons.length; wl += 1) {
      wordLenButtons[wl].classList.toggle('is-active', Number(wordLenButtons[wl].dataset.wordLen) === settings.wordMaxLength);
    }

    for (var cf = 0; cf < callFormatButtons.length; cf += 1) {
      callFormatButtons[cf].classList.toggle('is-active', callFormatButtons[cf].dataset.callFormat === settings.callsignFormat);
    }

    for (var sl = 0; sl < sessionLenButtons.length; sl += 1) {
      sessionLenButtons[sl].classList.toggle('is-active', Number(sessionLenButtons[sl].dataset.sessionLen) === settings.sessionLength);
    }

    el.toggleWordCopyBehind.checked = settings.copyBehindCue;
    el.toggleCallCopyBehind.checked = settings.copyBehindCue;
    updateWordProgress();
    updateCallProgress();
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

  // ===== Metrics & RT Meter (Morse Machine) =====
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
      setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, el.statusText, 'sending', '···', 'Listen & type your answer', 'Sending…');
    } else {
      el.statusText.textContent = 'Replaying…';
    }

    var playInfo = synth.playCharacter(ch, {
      wpm: settings.wpm,
      frequency: settings.frequency,
      riseTimeMs: settings.riseTimeMs,
      volume: settings.volume
    }, function () {
      el.signalLamp.classList.remove('is-sending');
      if (isRunning && state.currentChar === ch && !state.missedCurrent) {
        el.statusText.textContent = 'Listen & Type';
      } else if (isRunning && state.currentChar === ch && state.missedCurrent) {
        el.statusText.textContent = 'Try Again';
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
    updateControlButtons();
    if (el.keyInput && typeof el.keyInput.focus === 'function') {
      try { el.keyInput.focus({ preventScroll: true }); } catch (_e) { el.keyInput.focus(); }
    }
    if (state.currentChar) {
      playCurrentMachine(true);
    } else {
      setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, el.statusText, 'idle', 'Get Ready…', 'Space repeats · Enter skips & reveals', 'Starting');
      scheduleNextMachine(220);
    }
  }

  function pauseMachine() {
    isRunning = false;
    clearMachineTimers();
    synth.stop();
    el.signalLamp.classList.remove('is-sending');
    updateControlButtons();
    setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, el.statusText, 'idle', 'Paused', 'Press Start or Space to resume', 'Paused');
  }

  function handleMachineReplay() {
    synth.unlock();
    if (!isRunning) {
      startMachine();
      return;
    }
    if (!state.currentChar) return;
    if (replayTimer !== null) {
      clearTimeout(replayTimer);
      replayTimer = null;
    }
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
      el.feedbackDisplay, el.feedbackMain, el.feedbackSub, el.statusText,
      'skip',
      'Skipped: ' + data.getCharDisplayLabel(res.target),
      (pattern ? 'Morse: ' + pattern + ' · ' : '') + 'Acc ' + score + '/5',
      'Skipped'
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
        setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, el.statusText, 'slow', targetLabel + ' ✓', 'Recovered · Acc ' + res.accScore + '/5 · ' + pattern, 'Recovered');
        updateRtMeter(null);
      } else if (res.isIcr) {
        setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, el.statusText, 'icr', targetLabel + ' · ' + res.rtMs + ' ms', 'Instant! · Acc ' + res.accScore + '/5 · Avg ' + res.avgRtMs + ' ms', 'Instant!');
        updateRtMeter(res.rtMs);
      } else {
        setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, el.statusText, 'slow', targetLabel + ' · ' + res.rtMs + ' ms', 'Correct · slow · Acc ' + res.accScore + '/5 · Avg ' + res.avgRtMs + ' ms', 'Correct (Slow)');
        updateRtMeter(res.rtMs);
      }

      updateMetrics();
      persist();
      updateControlButtons();
      scheduleNextMachine(getTiming().interCharMs);
    } else {
      setBoxFeedback(el.feedbackDisplay, el.feedbackMain, el.feedbackSub, el.statusText, 'miss', 'Not ' + data.getCharDisplayLabel(res.typed), 'Try again · Space repeats · Enter skips & reveals', 'Wrong — Try Again');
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

  // ===== MODE 2: Code Groups =====
  function getCodeGroupChars() {
    if (settings.groupCharset === 'numbers') return data.parseCharacterSet(data.CHAR_PRESETS.numbers);
    if (settings.groupCharset === 'mixed') return data.parseCharacterSet(data.CHAR_PRESETS.alphanumeric);
    if (settings.groupCharset === 'custom') return state.activeChars.slice();
    return data.parseCharacterSet(data.CHAR_PRESETS.letters);
  }

  function updateCgControls() {
    el.btnCgStart.disabled = cgRunning;
    el.btnCgStop.disabled = !cgRunning;
  }

  function renderDiffGroups(container, groups) {
    container.innerHTML = '';
    var frag = document.createDocumentFragment();
    for (var i = 0; i < groups.length; i += 1) {
      var g = groups[i];
      var box = document.createElement('div');
      box.className = 'diff-group ' + (g.ok ? 'is-ok' : 'is-err');

      var sentEl = document.createElement('span');
      sentEl.className = 'diff-sent';
      for (var j = 0; j < g.chars.length; j += 1) {
        var c = g.chars[j];
        var sp = document.createElement('span');
        sp.className = c.ok ? 'diff-char-ok' : 'diff-char-err';
        sp.textContent = c.expected !== null ? c.expected : (c.typed || '');
        sentEl.appendChild(sp);
      }
      box.appendChild(sentEl);

      if (!g.ok) {
        var typedEl = document.createElement('span');
        typedEl.className = 'diff-typed';
        typedEl.textContent = g.typed || '∅';
        box.appendChild(typedEl);
      }
      frag.appendChild(box);
    }
    container.appendChild(frag);
  }

  function finishCodeGroups() {
    if (!cgRunning) return;
    cgRunning = false;
    clearGroupTimers();
    synth.stop();
    el.cgLamp.classList.remove('is-sending');
    el.cgProgressFill.style.width = '100%';
    el.cgTimer.textContent = '0:00';
    el.cgStatus.textContent = 'Graded';
    updateCgControls();

    var graded = words.gradeCopy(cgGroups, el.cgInput.value);
    for (var i = 0; i < graded.charResults.length; i += 1) {
      engine.recordGradedChar(state, graded.charResults[i].char, graded.charResults[i].ok);
    }

    state.recentGroupRuns.push({
      pct: graded.accuracyPct,
      errors: graded.errorChars,
      groupLength: settings.groupLength,
      effectiveWpm: settings.effectiveWpm,
      charset: settings.groupCharset
    });
    if (state.recentGroupRuns.length > 5) {
      state.recentGroupRuns = state.recentGroupRuns.slice(-5);
    }
    persist();

    el.cgResults.hidden = false;
    el.cgScoreBanner.className = 'score-banner ' + (graded.passed90 ? 'is-pass' : 'is-fail');
    el.cgScoreMain.textContent = graded.accuracyPct + '% (' + (graded.passed90 ? '≥ 90% Pass' : 'Keep drilling') + ')';
    el.cgScoreSub.textContent = graded.errorChars + ' errors / ' + graded.totalChars + ' chars';

    var runs = state.recentGroupRuns;
    var sum = 0;
    for (var r = 0; r < runs.length; r += 1) sum += runs[r].pct;
    var avgPct = runs.length > 0 ? Math.round(sum / runs.length) : 0;
    el.cgRollingAvg.textContent = 'Last ' + runs.length + ' run' + (runs.length === 1 ? '' : 's') + ' avg: ' + avgPct + '% accuracy' + (avgPct >= 90 && runs.length >= 3 ? ' — ready for +1 Effective WPM!' : '');
    el.btnCgBumpSpeed.hidden = !(graded.passed90 && (settings.effectiveWpm < settings.wpm || settings.wpm < 45));

    renderDiffGroups(el.cgDiffView, graded.groups);
  }

  function startCodeGroups() {
    stopAllModes();
    synth.unlock();
    var chars = getCodeGroupChars();
    var generated = words.generateCodeGroups({
      chars: chars,
      groupLength: settings.groupLength,
      durationSec: settings.groupDurationSec,
      charWpm: settings.wpm,
      effectiveWpm: settings.effectiveWpm,
      extraWordSpaces: settings.extraWordSpaces
    });

    cgGroups = generated.groups;
    cgRunning = true;
    el.cgResults.hidden = true;
    el.cgInput.value = '';
    el.cgProgressFill.style.width = '0%';
    updateCgControls();

    var startDelaySec = settings.startDelaySec;
    el.cgStatus.textContent = startDelaySec > 0 ? ('Starting in ' + startDelaySec + 's…') : 'Sending…';
    var playInfo = synth.playSequence(generated.text, {
      wpm: settings.wpm,
      effectiveWpm: settings.effectiveWpm,
      extraWordSpaces: settings.extraWordSpaces,
      riseTimeMs: settings.riseTimeMs,
      frequency: settings.frequency,
      volume: settings.volume,
      startDelaySec: Math.max(0.05, startDelaySec)
    }, function () {
      if (cgRunning) {
        el.cgLamp.classList.remove('is-sending');
        el.cgStatus.textContent = 'Finish typing & click Stop';
        cgEndTimer = setTimeout(function () {
          cgEndTimer = null;
          finishCodeGroups();
        }, 1200);
      }
    });

    cgTotalMs = playInfo.totalDurationMs;
    cgStartPerf = performance.now();
    el.cgLamp.classList.add('is-sending');

    cgTickTimer = setInterval(function () {
      if (!cgRunning) return;
      var elapsed = performance.now() - cgStartPerf;
      var pct = Math.min(100, (elapsed / Math.max(1, cgTotalMs)) * 100);
      el.cgProgressFill.style.width = pct.toFixed(1) + '%';
      el.cgTimer.textContent = formatClock((cgTotalMs - elapsed) / 1000);
      if (elapsed >= playInfo.startDelayMs && el.cgStatus.textContent.indexOf('Starting') === 0) {
        el.cgStatus.textContent = 'Sending…';
      }
    }, 150);

    try { el.cgInput.focus({ preventScroll: true }); } catch (_e) { el.cgInput.focus(); }
  }

  // ===== MODE 3 & 4 Shared Word / Callsign Flow =====
  function renderItemDiffText(diffs) {
    var parts = [];
    for (var i = 0; i < diffs.length; i += 1) {
      var d = diffs[i];
      parts.push(d.ok ? d.expected : (d.expected !== null ? '[' + d.expected + ']' : '[' + (d.typed || '?') + ']'));
    }
    return parts.join('');
  }

  function updateWordProgress() {
    el.wordProgress.textContent = 'Word ' + wordSession.count + ' / ' + settings.sessionLength + ' · ' + wordSession.errors + ' err';
  }

  function updateWordControls() {
    el.btnWordStart.textContent = wordSession.active ? 'Stop' : 'Start';
    el.btnWordStart.classList.toggle('is-running', wordSession.active);
    el.btnWordReplay.disabled = !wordSession.active || !wordSession.current;
    el.btnWordSubmit.disabled = !wordSession.active || !wordSession.current;
  }

  function playCurrentWord() {
    if (!wordSession.active || !wordSession.current) return;
    wordSession.audioEnded = false;
    el.wordLamp.classList.add('is-sending');
    el.wordStatus.textContent = 'Sending…';
    synth.playSequence(wordSession.current, {
      wpm: settings.wpm,
      effectiveWpm: settings.effectiveWpm,
      extraWordSpaces: 0,
      riseTimeMs: settings.riseTimeMs,
      frequency: settings.frequency,
      volume: settings.volume,
      startDelaySec: 0.08
    }, function () {
      wordSession.audioEnded = true;
      el.wordLamp.classList.remove('is-sending');
      if (wordSession.active) {
        el.wordStatus.textContent = settings.copyBehindCue ? 'Ready — copy behind ✓' : 'Type & Enter';
      }
    });
  }

  function nextWordPrompt() {
    if (!wordSession.active) return;
    var next = words.pickNextWord({
      enabledSets: settings.wordSets,
      customWords: settings.customWords,
      maxLength: settings.wordMaxLength,
      lastWord: wordSession.lastWord
    });
    if (!next) {
      wordSession.active = false;
      updateWordControls();
      setBoxFeedback(el.wordFeedback, el.wordFeedbackMain, el.wordFeedbackSub, el.wordStatus, 'miss', 'No matching words', 'Enable another set or raise Max Length', 'Empty Pool');
      return;
    }
    wordSession.current = next;
    wordSession.lastWord = next;
    el.wordInput.value = '';
    setBoxFeedback(el.wordFeedback, el.wordFeedbackMain, el.wordFeedbackSub, el.wordStatus, 'sending', '···', settings.copyBehindCue ? 'Wait until finished before typing' : 'Listen & type word, then Enter', 'Sending…');
    updateWordControls();
    playCurrentWord();
    try { el.wordInput.focus({ preventScroll: true }); } catch (_e) { el.wordInput.focus(); }
  }

  function startWordSession() {
    stopAllModes();
    synth.unlock();
    wordSession = { active: true, current: null, count: 0, errors: 0, totalChars: 0, errorChars: 0, audioEnded: false, lastWord: null, nextTimer: null };
    el.btnWordBumpSpeed.hidden = true;
    updateWordProgress();
    nextWordPrompt();
  }

  function submitWordAnswer() {
    if (!wordSession.active || !wordSession.current) return;
    clearWordTimer();
    synth.stop();
    el.wordLamp.classList.remove('is-sending');

    var waited = wordSession.audioEnded;
    var graded = words.gradeSingleItem(wordSession.current, el.wordInput.value);
    wordSession.count += 1;
    wordSession.totalChars += graded.expected.length;
    wordSession.errorChars += graded.errorChars;
    if (!graded.exactMatch) wordSession.errors += 1;

    for (var i = 0; i < graded.charResults.length; i += 1) {
      engine.recordGradedChar(state, graded.charResults[i].char, graded.charResults[i].ok);
    }
    persist();

    var cbNote = settings.copyBehindCue ? (waited ? ' · Copied behind ✓' : ' · Started early') : '';
    if (graded.exactMatch) {
      setBoxFeedback(el.wordFeedback, el.wordFeedbackMain, el.wordFeedbackSub, el.wordStatus, 'icr', graded.expected + ' ✓', 'Exact match' + cbNote, 'Correct');
    } else {
      setBoxFeedback(el.wordFeedback, el.wordFeedbackMain, el.wordFeedbackSub, el.wordStatus, 'miss', graded.expected, 'You typed: ' + (graded.typed || '∅') + ' · Diff: ' + renderItemDiffText(graded.charDiffs) + cbNote, 'Missed');
      if (settings.errorBuzzOnMiss) synth.playErrorBuzz({ volume: settings.volume });
    }

    wordSession.current = null;
    updateWordProgress();
    updateWordControls();

    if (wordSession.count >= settings.sessionLength) {
      wordSession.active = false;
      var pass = wordSession.errors < 3 || (wordSession.totalChars > 0 && ((wordSession.totalChars - wordSession.errorChars) / wordSession.totalChars) >= 0.9);
      el.btnWordBumpSpeed.hidden = !(pass && (settings.effectiveWpm < settings.wpm || settings.wpm < 45));
      el.wordStatus.textContent = pass ? 'Round Passed!' : 'Round Complete';
      updateWordControls();
      return;
    }

    var delay = Math.max(550, getTiming().wordGapMs);
    wordSession.nextTimer = setTimeout(function () {
      wordSession.nextTimer = null;
      nextWordPrompt();
    }, graded.exactMatch ? delay : delay + 450);
  }

  // US Callsigns
  function updateCallProgress() {
    el.callProgress.textContent = 'Call ' + callSession.count + ' / ' + settings.sessionLength + ' · ' + callSession.errors + ' err';
  }

  function updateCallControls() {
    el.btnCallStart.textContent = callSession.active ? 'Stop' : 'Start';
    el.btnCallStart.classList.toggle('is-running', callSession.active);
    el.btnCallReplay.disabled = !callSession.active || !callSession.current;
    el.btnCallSubmit.disabled = !callSession.active || !callSession.current;
  }

  function playCurrentCall() {
    if (!callSession.active || !callSession.current) return;
    callSession.audioEnded = false;
    el.callLamp.classList.add('is-sending');
    el.callStatus.textContent = 'Sending…';
    synth.playSequence(callSession.current, {
      wpm: settings.wpm,
      effectiveWpm: settings.effectiveWpm,
      extraWordSpaces: 0,
      riseTimeMs: settings.riseTimeMs,
      frequency: settings.frequency,
      volume: settings.volume,
      startDelaySec: 0.08
    }, function () {
      callSession.audioEnded = true;
      el.callLamp.classList.remove('is-sending');
      if (callSession.active) {
        el.callStatus.textContent = settings.copyBehindCue ? 'Ready — copy behind ✓' : 'Type & Enter';
      }
    });
  }

  function nextCallPrompt() {
    if (!callSession.active) return;
    callSession.current = words.generateUsCallsign(Math.random, settings.callsignFormat);
    el.callInput.value = '';
    setBoxFeedback(el.callFeedback, el.callFeedbackMain, el.callFeedbackSub, el.callStatus, 'sending', '···', settings.copyBehindCue ? 'Wait until finished before typing' : 'Listen & type US callsign, then Enter', 'Sending…');
    updateCallControls();
    playCurrentCall();
    try { el.callInput.focus({ preventScroll: true }); } catch (_e) { el.callInput.focus(); }
  }

  function startCallSession() {
    stopAllModes();
    synth.unlock();
    callSession = { active: true, current: null, count: 0, errors: 0, totalChars: 0, errorChars: 0, audioEnded: false, nextTimer: null };
    el.btnCallBumpSpeed.hidden = true;
    updateCallProgress();
    nextCallPrompt();
  }

  function submitCallAnswer() {
    if (!callSession.active || !callSession.current) return;
    clearCallTimer();
    synth.stop();
    el.callLamp.classList.remove('is-sending');

    var waited = callSession.audioEnded;
    var graded = words.gradeSingleItem(callSession.current, el.callInput.value);
    callSession.count += 1;
    callSession.totalChars += graded.expected.length;
    callSession.errorChars += graded.errorChars;
    if (!graded.exactMatch) callSession.errors += 1;

    for (var i = 0; i < graded.charResults.length; i += 1) {
      engine.recordGradedChar(state, graded.charResults[i].char, graded.charResults[i].ok);
    }
    persist();

    var cbNote = settings.copyBehindCue ? (waited ? ' · Copied behind ✓' : ' · Started early') : '';
    if (graded.exactMatch) {
      setBoxFeedback(el.callFeedback, el.callFeedbackMain, el.callFeedbackSub, el.callStatus, 'icr', graded.expected + ' ✓', 'Exact match' + cbNote, 'Correct');
    } else {
      setBoxFeedback(el.callFeedback, el.callFeedbackMain, el.callFeedbackSub, el.callStatus, 'miss', graded.expected, 'You typed: ' + (graded.typed || '∅') + ' · Diff: ' + renderItemDiffText(graded.charDiffs) + cbNote, 'Missed');
      if (settings.errorBuzzOnMiss) synth.playErrorBuzz({ volume: settings.volume });
    }

    callSession.current = null;
    updateCallProgress();
    updateCallControls();

    if (callSession.count >= settings.sessionLength) {
      callSession.active = false;
      var pass = callSession.errors < 3 || (callSession.totalChars > 0 && ((callSession.totalChars - callSession.errorChars) / callSession.totalChars) >= 0.9);
      el.btnCallBumpSpeed.hidden = !(pass && (settings.effectiveWpm < settings.wpm || settings.wpm < 45));
      el.callStatus.textContent = pass ? 'Round Passed!' : 'Round Complete';
      updateCallControls();
      return;
    }

    var delay = Math.max(550, getTiming().wordGapMs);
    callSession.nextTimer = setTimeout(function () {
      callSession.nextTimer = null;
      nextCallPrompt();
    }, graded.exactMatch ? delay : delay + 450);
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

  function accValueClass(score) {
    if (score >= 4) return 'is-fast';
    if (score >= 2) return 'is-slow';
    return 'is-weak';
  }

  function rtValueClass(avgRtMs, targetMs) {
    if (avgRtMs === null || avgRtMs === undefined) return '';
    return avgRtMs <= targetMs ? 'is-fast' : 'is-slow';
  }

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

  function openSettings(scrollToCharset) {
    stopAllModes();
    setInlineMessage(el.charsetError, '', '');
    setInlineMessage(el.dataStatus, '', '');
    syncSettingsUI();
    el.settingsModal.hidden = false;
    if (scrollToCharset && el.charsetSection && typeof el.charsetSection.scrollIntoView === 'function') {
      el.charsetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function closeSettings() { el.settingsModal.hidden = true; }
  function openHelp() { stopAllModes(); el.helpModal.hidden = false; }
  function closeHelp() { el.helpModal.hidden = true; }

  // ===== Event Bindings =====
  el.tabPractice.addEventListener('click', function () { switchView('practice'); });
  el.tabStats.addEventListener('click', function () { switchView('stats'); });
  el.btnOpenSettings.addEventListener('click', function () { openSettings(false); });
  el.btnCharset.addEventListener('click', function () { openSettings(true); });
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
    modeButtons[m].addEventListener('click', function (e) {
      switchMode(e.currentTarget.dataset.mode);
    });
  }

  // Morse Machine controls
  el.btnToggleRun.addEventListener('click', function () { if (isRunning) pauseMachine(); else startMachine(); });
  el.btnReplay.addEventListener('click', function () {
    handleMachineReplay();
    if (isRunning) try { el.keyInput.focus({ preventScroll: true }); } catch (_e) { el.keyInput.focus(); }
  });
  el.btnSkip.addEventListener('click', function () {
    handleMachineSkip();
    if (isRunning) try { el.keyInput.focus({ preventScroll: true }); } catch (_e) { el.keyInput.focus(); }
  });

  // Code Groups controls
  for (var cgc = 0; cgc < cgCharsetButtons.length; cgc += 1) {
    cgCharsetButtons[cgc].addEventListener('click', function (e) {
      settings.groupCharset = e.currentTarget.dataset.cgCharset;
      syncModeConfigUI();
      persist();
    });
  }
  for (var cgl = 0; cgl < cgLenButtons.length; cgl += 1) {
    cgLenButtons[cgl].addEventListener('click', function (e) {
      settings.groupLength = Number(e.currentTarget.dataset.cgLen);
      syncModeConfigUI();
      persist();
    });
  }
  for (var cgd = 0; cgd < cgDurButtons.length; cgd += 1) {
    cgDurButtons[cgd].addEventListener('click', function (e) {
      settings.groupDurationSec = Number(e.currentTarget.dataset.cgDur);
      syncModeConfigUI();
      persist();
    });
  }
  el.btnEwsDown.addEventListener('click', function () {
    settings.extraWordSpaces = Math.max(0, settings.extraWordSpaces - 1);
    syncSpeedUI();
    persist();
  });
  el.btnEwsUp.addEventListener('click', function () {
    settings.extraWordSpaces = Math.min(5, settings.extraWordSpaces + 1);
    syncSpeedUI();
    persist();
  });
  el.btnCgStart.addEventListener('click', startCodeGroups);
  el.btnCgStop.addEventListener('click', finishCodeGroups);
  el.btnCgRepeat.addEventListener('click', startCodeGroups);
  el.btnCgBumpSpeed.addEventListener('click', function () {
    bumpEffectiveWpm();
    startCodeGroups();
  });

  // Word Training controls
  for (var ws = 0; ws < wordSetButtons.length; ws += 1) {
    wordSetButtons[ws].addEventListener('click', function (e) {
      var key = e.currentTarget.dataset.wordSet;
      var idx = settings.wordSets.indexOf(key);
      if (idx !== -1) {
        if (settings.wordSets.length > 1) settings.wordSets.splice(idx, 1);
      } else {
        settings.wordSets.push(key);
      }
      syncModeConfigUI();
      persist();
    });
  }
  for (var wl = 0; wl < wordLenButtons.length; wl += 1) {
    wordLenButtons[wl].addEventListener('click', function (e) {
      settings.wordMaxLength = Number(e.currentTarget.dataset.wordLen);
      syncModeConfigUI();
      persist();
    });
  }
  el.toggleWordCopyBehind.addEventListener('change', function () {
    settings.copyBehindCue = !!el.toggleWordCopyBehind.checked;
    el.toggleCallCopyBehind.checked = settings.copyBehindCue;
    persist();
  });
  el.btnSaveCustomWords.addEventListener('click', function () {
    settings.customWords = el.customWordsInput.value;
    var parsed = words.parseCustomWords(settings.customWords);
    setInlineMessage(el.customWordsStatus, parsed.length + ' custom word' + (parsed.length === 1 ? '' : 's') + ' saved.', 'ok');
    persist();
  });
  el.btnWordStart.addEventListener('click', function () { if (wordSession.active) stopAllModes(); else startWordSession(); });
  el.btnWordReplay.addEventListener('click', function () { synth.unlock(); playCurrentWord(); });
  el.btnWordSubmit.addEventListener('click', submitWordAnswer);
  el.btnWordBumpSpeed.addEventListener('click', function () { bumpEffectiveWpm(); startWordSession(); });
  el.wordInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); submitWordAnswer(); }
    else if ((e.key === ' ' || e.code === 'Space') && el.wordInput.value === '' && wordSession.active) {
      e.preventDefault();
      synth.unlock();
      playCurrentWord();
    }
  });

  // US Callsigns controls
  for (var cf = 0; cf < callFormatButtons.length; cf += 1) {
    callFormatButtons[cf].addEventListener('click', function (e) {
      settings.callsignFormat = e.currentTarget.dataset.callFormat;
      syncModeConfigUI();
      persist();
    });
  }
  el.toggleCallCopyBehind.addEventListener('change', function () {
    settings.copyBehindCue = !!el.toggleCallCopyBehind.checked;
    el.toggleWordCopyBehind.checked = settings.copyBehindCue;
    persist();
  });
  el.btnCallStart.addEventListener('click', function () { if (callSession.active) stopAllModes(); else startCallSession(); });
  el.btnCallReplay.addEventListener('click', function () { synth.unlock(); playCurrentCall(); });
  el.btnCallSubmit.addEventListener('click', submitCallAnswer);
  el.btnCallBumpSpeed.addEventListener('click', function () { bumpEffectiveWpm(); startCallSession(); });
  el.callInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); submitCallAnswer(); }
    else if ((e.key === ' ' || e.code === 'Space') && el.callInput.value === '' && callSession.active) {
      e.preventDefault();
      synth.unlock();
      playCurrentCall();
    }
  });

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
  el.settingEws.addEventListener('input', function () {
    settings.extraWordSpaces = Number(el.settingEws.value);
    syncSpeedUI();
    persist();
  });
  el.settingStartDelay.addEventListener('input', function () {
    settings.startDelaySec = Number(el.settingStartDelay.value);
    el.valStartDelay.textContent = settings.startDelaySec + ' s';
    persist();
  });
  for (var sl = 0; sl < sessionLenButtons.length; sl += 1) {
    sessionLenButtons[sl].addEventListener('click', function (e) {
      settings.sessionLength = Number(e.currentTarget.dataset.sessionLen);
      syncModeConfigUI();
      persist();
    });
  }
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
      a.download = 'cwmobile-icr-backup.json';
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
      settings = res.settings;
      state = res.progress;
      stopAllModes();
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
      ? window.confirm('Reset all stats, accuracy scores, rolling speeds, and Code Groups history? Your character set and settings will be kept.')
      : true;
    if (!ok) return;
    engine.resetProgress(state);
    el.cgResults.hidden = true;
    updateRtMeter(null);
    updateMetrics();
    if (activeView === 'stats') renderStats();
    persist();
    setInlineMessage(el.dataStatus, 'Stats reset.', 'ok');
  });

  // Zero-duplicate Mobile + Desktop keyboard bridge (Morse Machine)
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
    if (settings.practiceMode !== 'machine') {
      if (e.key === 'Escape') { e.preventDefault(); stopAllModes(); }
      return;
    }
    var target = e.target;
    if (target === el.keyInput) return;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.tagName === 'BUTTON')) {
      return;
    }
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); handleMachineReplay(); return; }
    if (e.key === 'Enter') { e.preventDefault(); handleMachineSkip(); return; }
    if (e.key === 'Escape') { e.preventDefault(); if (isRunning) pauseMachine(); else startMachine(); return; }
    if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      handleMachineInput(e.key);
    }
  });

  // Initial render
  syncSettingsUI();
  updateControlButtons();
  updateCgControls();
  updateWordControls();
  updateCallControls();
})();
