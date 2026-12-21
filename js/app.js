(function () {
  'use strict';

  var CW = window.CWMachine;
  var data = CW.data;
  var engine = CW.engine;
  var audio = CW.audio;
  var storage = CW.storage;

  var synth = new audio.MorseAudioSynth();
  var loaded = storage.loadAppData();
  var settings = loaded.settings;
  var state = loaded.state;

  var activeView = 'practice';
  var isRunning = false;
  var nextTimer = null;
  var replayTimer = null;
  var soundEndPerf = 0;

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
    rankAccBest: document.getElementById('rank-acc-best'),
    rankAccWorst: document.getElementById('rank-acc-worst'),
    rankRtBest: document.getElementById('rank-rt-best'),
    rankRtWorst: document.getElementById('rank-rt-worst'),
    statsSummary: document.getElementById('stats-summary'),
    btnStatsSort: document.getElementById('btn-stats-sort'),
    statsAllList: document.getElementById('stats-all-list'),
    settingsModal: document.getElementById('settings-modal'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    charsetSection: document.getElementById('charset-section'),
    charsetInput: document.getElementById('charset-input'),
    btnApplyCharset: document.getElementById('btn-apply-charset'),
    charsetError: document.getElementById('charset-error'),
    charsetPicker: document.getElementById('charset-picker'),
    settingIcrWpm: document.getElementById('setting-icr-wpm'),
    valIcrTarget: document.getElementById('val-icr-target'),
    settingWpm: document.getElementById('setting-wpm'),
    valWpm: document.getElementById('val-wpm'),
    settingFarnsworth: document.getElementById('setting-farnsworth'),
    valFarnsworth: document.getElementById('val-farnsworth'),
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
    helpModal: document.getElementById('help-modal'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  var presetButtons = document.querySelectorAll('[data-preset]');

  function clearTimers() {
    if (nextTimer !== null) {
      clearTimeout(nextTimer);
      nextTimer = null;
    }
    if (replayTimer !== null) {
      clearTimeout(replayTimer);
      replayTimer = null;
    }
  }

  function isModalOpen() {
    return !el.settingsModal.hidden || !el.helpModal.hidden;
  }

  function persist() {
    storage.saveAppData(settings, state);
  }

  function setSignal(sending) {
    el.signalLamp.classList.toggle('is-sending', !!sending);
  }

  function getIcrTargetMs() {
    return engine.computeIcrTargetMs(settings.icrTargetWpm);
  }

  function getFarnsworthDelayMs() {
    return audio.computeFarnsworthDelayMs(settings.wpm, settings.farnsworthWpm);
  }

  function setFeedback(kind, mainText, subText, statusLabel) {
    el.feedbackDisplay.className = 'feedback-display feedback-' + kind;
    el.feedbackMain.textContent = mainText;
    el.feedbackSub.textContent = subText || '';
    if (statusLabel) {
      el.statusText.textContent = statusLabel;
    }
  }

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
    if (rtMs <= target) {
      el.rtMeterFill.className = 'rt-meter-fill';
    } else {
      el.rtMeterFill.className = 'rt-meter-fill is-slow';
    }
  }

  function updateMetrics() {
    var s = state.session;
    el.activeCountBadge.textContent = state.activeChars.length + ' chars';
    el.statConfig.textContent = settings.wpm + '/' + settings.farnsworthWpm + ' WPM · ICR ' + settings.icrTargetWpm;
    el.statStreak.textContent = String(s.streak);

    if (s.rtCount > 0) {
      el.statAvgRt.textContent = Math.round(s.rtSumMs / s.rtCount) + ' ms';
    } else {
      el.statAvgRt.textContent = '—';
    }

    if (s.attempts > 0) {
      el.statIcrRate.textContent = Math.round((s.icrHits / s.attempts) * 100) + '%';
      el.statAccuracy.textContent = Math.round((s.correct / s.attempts) * 100) + '%';
    } else {
      el.statIcrRate.textContent = '—';
      el.statAccuracy.textContent = '—';
    }
  }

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
      if (prosign) {
        btn.title = prosign.name + ' (' + item.char + ') — ' + prosign.desc;
      }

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

    renderRankingList(
      el.rankAccBest,
      rankings.accuracy.best,
      'accuracy',
      targetMs,
      'Practice a character to see top accuracy.'
    );
    renderRankingList(
      el.rankAccWorst,
      rankings.accuracy.worst,
      'accuracy',
      targetMs,
      rankings.accuracy.totalPracticed < 2
        ? 'Practice 2+ characters to compare.'
        : 'No entries yet.'
    );
    renderRankingList(
      el.rankRtBest,
      rankings.timing.best,
      'timing',
      targetMs,
      'Copy a character cleanly to track speed.'
    );
    renderRankingList(
      el.rankRtWorst,
      rankings.timing.worst,
      'timing',
      targetMs,
      rankings.timing.totalTimed < 2
        ? 'Copy 2+ characters cleanly to compare.'
        : 'No entries yet.'
    );

    el.statsSummary.textContent =
      rankings.accuracy.totalPracticed + ' practiced · ' +
      rankings.untestedCount + ' untested · Tap any item to hear it';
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
      if (prosign) {
        card.title = prosign.name + ' (' + item.char + ') — ' + prosign.desc;
      }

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

  function switchView(view) {
    var next = view === 'stats' ? 'stats' : 'practice';
    if (next === 'stats' && isRunning) {
      pauseSession();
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
      var key = pb.dataset.preset;
      var presetChars = data.parseCharacterSet(data.CHAR_PRESETS[key]).join('');
      pb.classList.toggle('is-active', presetChars === currentStr);
    }
  }

  function syncSettingsUI() {
    el.settingIcrWpm.value = String(settings.icrTargetWpm);
    el.valIcrTarget.textContent = settings.icrTargetWpm + ' WPM · ' + getIcrTargetMs() + ' ms';
    el.settingWpm.value = String(settings.wpm);
    el.valWpm.textContent = settings.wpm + ' WPM';
    el.settingFarnsworth.max = String(settings.wpm);
    el.settingFarnsworth.value = String(settings.farnsworthWpm);
    el.valFarnsworth.textContent = settings.farnsworthWpm + ' WPM · ' + getFarnsworthDelayMs() + ' ms';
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
    updateRtMeter(null);
  }

  function setInlineMessage(node, text, kind) {
    node.textContent = text || '';
    node.className = 'inline-message' + (kind ? ' is-' + kind : '');
  }

  function updateControlButtons() {
    el.btnToggleRun.textContent = isRunning ? 'Pause' : 'Start';
    el.btnToggleRun.classList.toggle('is-running', isRunning);
    el.btnReplay.disabled = !isRunning || !state.currentChar;
    el.btnSkip.disabled = !isRunning || !state.currentChar;
  }

  function playCurrent(isReplay) {
    if (!isRunning || !state.currentChar) return;
    var ch = state.currentChar;

    setSignal(true);
    if (!isReplay) {
      setFeedback('sending', '···', 'Listen & type your answer', 'Sending…');
    } else {
      el.statusText.textContent = 'Replaying…';
    }

    var playInfo = synth.playCharacter(ch, {
      wpm: settings.wpm,
      frequency: settings.frequency,
      riseTimeMs: settings.riseTimeMs,
      volume: settings.volume
    }, function () {
      setSignal(false);
      if (isRunning && state.currentChar === ch && !state.missedCurrent) {
        el.statusText.textContent = 'Listen & Type';
      } else if (isRunning && state.currentChar === ch && state.missedCurrent) {
        el.statusText.textContent = 'Try Again';
      }
    });

    soundEndPerf = performance.now() + (playInfo ? playInfo.totalDurationMs : 0);
    updateControlButtons();
  }

  function scheduleNextPrompt(delayMs) {
    clearTimers();
    if (!isRunning) return;
    nextTimer = setTimeout(function () {
      nextTimer = null;
      if (!isRunning) return;
      engine.selectNextChar(state, { icrTargetMs: getIcrTargetMs() });
      playCurrent(false);
    }, delayMs);
  }

  function startSession() {
    if (activeView !== 'practice') {
      switchView('practice');
    }
    synth.unlock();
    clearTimers();
    isRunning = true;
    updateControlButtons();
    if (el.keyInput && typeof el.keyInput.focus === 'function') {
      try {
        el.keyInput.focus({ preventScroll: true });
      } catch (_err) {
        el.keyInput.focus();
      }
    }
    if (state.currentChar) {
      playCurrent(true);
    } else {
      setFeedback('idle', 'Get Ready…', 'Space repeats · Enter skips & reveals', 'Starting');
      scheduleNextPrompt(220);
    }
  }

  function pauseSession() {
    isRunning = false;
    clearTimers();
    synth.stop();
    setSignal(false);
    updateControlButtons();
    setFeedback('idle', 'Paused', 'Press Start or Space to resume', 'Paused');
  }

  function handleReplay() {
    synth.unlock();
    if (!isRunning) {
      startSession();
      return;
    }
    if (!state.currentChar) return;
    if (replayTimer !== null) {
      clearTimeout(replayTimer);
      replayTimer = null;
    }
    playCurrent(true);
  }

  function handleSkip() {
    if (!isRunning || !state.currentChar) return;
    clearTimers();
    synth.stop();
    setSignal(false);

    var res = engine.skipCurrent(state);
    if (res.ignored) return;

    var pattern = data.formatMorseVisual(data.MORSE_CODE[res.target]);
    var score = state.charStats[res.target] ? state.charStats[res.target].accScore : engine.INITIAL_ACC_SCORE;
    setFeedback(
      'skip',
      'Skipped: ' + data.getCharDisplayLabel(res.target),
      (pattern ? 'Morse: ' + pattern + ' · ' : '') + 'Acc ' + score + '/5',
      'Skipped'
    );
    updateRtMeter(null);
    updateMetrics();
    persist();
    updateControlButtons();

    scheduleNextPrompt(Math.max(getFarnsworthDelayMs(), 800));
  }

  function handleCharacterInput(raw) {
    if (!isRunning || !state.currentChar) return;
    var rtMs = soundEndPerf > 0 ? Math.max(0, Math.round(performance.now() - soundEndPerf)) : 0;

    var res = engine.submitAnswer(state, raw, {
      rtMs: rtMs,
      icrTargetMs: getIcrTargetMs()
    });

    if (res.ignored) return;

    clearTimers();
    synth.stop();
    setSignal(false);

    if (res.correct) {
      var targetLabel = data.getCharDisplayLabel(res.target);
      var pattern = data.formatMorseVisual(data.MORSE_CODE[res.target]);
      if (res.afterMiss) {
        setFeedback('slow', targetLabel + ' ✓', 'Recovered · Acc ' + res.accScore + '/5 · ' + pattern, 'Recovered');
        updateRtMeter(null);
      } else if (res.isIcr) {
        setFeedback(
          'icr',
          targetLabel + ' · ' + res.rtMs + ' ms',
          'Instant! · Acc ' + res.accScore + '/5 · Avg ' + res.avgRtMs + ' ms',
          'Instant!'
        );
        updateRtMeter(res.rtMs);
      } else {
        setFeedback(
          'slow',
          targetLabel + ' · ' + res.rtMs + ' ms',
          'Correct · slow · Acc ' + res.accScore + '/5 · Avg ' + res.avgRtMs + ' ms',
          'Correct (Slow)'
        );
        updateRtMeter(res.rtMs);
      }

      updateMetrics();
      persist();
      updateControlButtons();
      scheduleNextPrompt(getFarnsworthDelayMs());
    } else {
      setFeedback(
        'miss',
        'Not ' + data.getCharDisplayLabel(res.typed),
        'Try again · Space repeats · Enter skips & reveals',
        'Wrong — Try Again'
      );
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
            playCurrent(true);
          }
        }, replayDelay);
      }
    }
  }

  function applyCharacterSet(rawChars) {
    var res = engine.setActiveChars(state, rawChars);
    if (!res.ok) {
      setInlineMessage(el.charsetError, res.error, 'error');
      return false;
    }
    clearTimers();
    synth.stop();
    setSignal(false);
    setInlineMessage(el.charsetError, 'Applied ' + res.activeChars.length + ' characters.', 'ok');
    renderCharsetPicker();
    updateMetrics();
    updateControlButtons();
    if (activeView === 'stats') {
      renderStats();
    }
    persist();
    if (isRunning) {
      scheduleNextPrompt(250);
    }
    return true;
  }

  function openSettings(scrollToCharset) {
    if (isRunning) {
      pauseSession();
    }
    setInlineMessage(el.charsetError, '', '');
    setInlineMessage(el.dataStatus, '', '');
    syncSettingsUI();
    el.settingsModal.hidden = false;
    if (scrollToCharset && el.charsetSection && typeof el.charsetSection.scrollIntoView === 'function') {
      el.charsetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function closeSettings() {
    el.settingsModal.hidden = true;
  }

  function openHelp() {
    if (isRunning) {
      pauseSession();
    }
    el.helpModal.hidden = false;
  }

  function closeHelp() {
    el.helpModal.hidden = true;
  }

  // Event bindings: view tabs, header & modals
  el.tabPractice.addEventListener('click', function () { switchView('practice'); });
  el.tabStats.addEventListener('click', function () { switchView('stats'); });
  el.btnOpenSettings.addEventListener('click', function () { openSettings(false); });
  el.btnCharset.addEventListener('click', function () { openSettings(true); });
  el.btnCloseSettings.addEventListener('click', closeSettings);
  el.btnOpenHelp.addEventListener('click', openHelp);
  el.btnCloseHelp.addEventListener('click', closeHelp);

  el.settingsModal.addEventListener('click', function (e) {
    if (e.target === el.settingsModal) closeSettings();
  });
  el.helpModal.addEventListener('click', function (e) {
    if (e.target === el.helpModal) closeHelp();
  });

  // Drill controls
  el.btnToggleRun.addEventListener('click', function () {
    if (isRunning) pauseSession();
    else startSession();
  });

  el.btnReplay.addEventListener('click', function () {
    handleReplay();
    if (isRunning && el.keyInput) {
      try { el.keyInput.focus({ preventScroll: true }); } catch (_e) { el.keyInput.focus(); }
    }
  });

  el.btnSkip.addEventListener('click', function () {
    handleSkip();
    if (isRunning && el.keyInput) {
      try { el.keyInput.focus({ preventScroll: true }); } catch (_e) { el.keyInput.focus(); }
    }
  });

  // Stats controls & click-to-audition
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
      var presetKey = e.currentTarget.dataset.preset;
      var raw = data.CHAR_PRESETS[presetKey];
      if (raw) applyCharacterSet(raw);
    });
  }

  el.btnApplyCharset.addEventListener('click', function () {
    applyCharacterSet(el.charsetInput.value);
  });

  el.charsetInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyCharacterSet(el.charsetInput.value);
    }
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
      current.sort(function (a, b) {
        return data.ALL_CHARS.indexOf(a) - data.ALL_CHARS.indexOf(b);
      });
    }
    applyCharacterSet(current);
  });

  // Settings sliders & toggles
  el.settingIcrWpm.addEventListener('input', function () {
    settings.icrTargetWpm = Number(el.settingIcrWpm.value);
    el.valIcrTarget.textContent = settings.icrTargetWpm + ' WPM · ' + getIcrTargetMs() + ' ms';
    updateMetrics();
    updateRtMeter(null);
    if (activeView === 'stats') renderStats();
    persist();
  });

  el.settingWpm.addEventListener('input', function () {
    settings.wpm = Number(el.settingWpm.value);
    el.valWpm.textContent = settings.wpm + ' WPM';
    el.settingFarnsworth.max = String(settings.wpm);
    if (settings.farnsworthWpm > settings.wpm) {
      settings.farnsworthWpm = settings.wpm;
      el.settingFarnsworth.value = String(settings.farnsworthWpm);
    }
    el.valFarnsworth.textContent = settings.farnsworthWpm + ' WPM · ' + getFarnsworthDelayMs() + ' ms';
    updateMetrics();
    persist();
  });

  el.settingFarnsworth.addEventListener('input', function () {
    settings.farnsworthWpm = Math.min(settings.wpm, Number(el.settingFarnsworth.value));
    el.valFarnsworth.textContent = settings.farnsworthWpm + ' WPM · ' + getFarnsworthDelayMs() + ' ms';
    updateMetrics();
    persist();
  });

  el.settingAutoReplay.addEventListener('change', function () {
    settings.autoReplayOnMiss = !!el.settingAutoReplay.checked;
    persist();
  });

  el.settingErrorBuzz.addEventListener('change', function () {
    settings.errorBuzzOnMiss = !!el.settingErrorBuzz.checked;
    persist();
  });

  el.settingFreq.addEventListener('input', function () {
    settings.frequency = Number(el.settingFreq.value);
    el.valFreq.textContent = settings.frequency + ' Hz';
    persist();
  });

  el.settingRise.addEventListener('input', function () {
    settings.riseTimeMs = Number(el.settingRise.value);
    el.valRise.textContent = settings.riseTimeMs + ' ms';
    persist();
  });

  el.settingVolume.addEventListener('input', function () {
    settings.volume = Number(el.settingVolume.value) / 100;
    el.valVolume.textContent = el.settingVolume.value + '%';
    persist();
  });

  el.btnTestTone.addEventListener('click', function () {
    auditionChar('Q');
  });

  // Data export / import / reset
  el.btnExportData.addEventListener('click', function () {
    try {
      var payload = storage.serializeExport(settings, state);
      var json = JSON.stringify(payload, null, 2);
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

  el.btnImportData.addEventListener('click', function () {
    el.importFileInput.value = '';
    el.importFileInput.click();
  });

  el.importFileInput.addEventListener('change', function () {
    var file = el.importFileInput.files && el.importFileInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var res = storage.validateImportPayload(reader.result);
      if (!res.ok) {
        setInlineMessage(el.dataStatus, res.error, 'error');
        return;
      }
      settings = res.settings;
      state = res.progress;
      syncSettingsUI();
      updateMetrics();
      if (activeView === 'stats') renderStats();
      updateControlButtons();
      persist();
      setInlineMessage(el.dataStatus, 'Backup imported successfully.', 'ok');
    };
    reader.onerror = function () {
      setInlineMessage(el.dataStatus, 'Failed to read file.', 'error');
    };
    reader.readAsText(file);
  });

  el.btnResetData.addEventListener('click', function () {
    var ok = typeof window.confirm === 'function'
      ? window.confirm('Reset all stats, accuracy scores, and rolling speeds? Your character set and audio settings will be kept.')
      : true;
    if (!ok) return;
    engine.resetProgress(state);
    updateRtMeter(null);
    updateMetrics();
    if (activeView === 'stats') renderStats();
    persist();
    setInlineMessage(el.dataStatus, 'Stats reset.', 'ok');
  });

  // Zero-duplicate Mobile + Desktop keyboard bridge
  el.keyInput.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      handleReplay();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSkip();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (isRunning) pauseSession();
      else startSession();
    }
  });

  el.keyInput.addEventListener('beforeinput', function (e) {
    if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') {
      e.preventDefault();
      handleSkip();
    }
  });

  el.keyInput.addEventListener('input', function () {
    var val = el.keyInput.value;
    if (!val) return;
    el.keyInput.value = '';
    for (var i = 0; i < val.length; i += 1) {
      var ch = val[i];
      if (ch === ' ') {
        handleReplay();
      } else if (ch === '\n' || ch === '\r') {
        handleSkip();
      } else {
        handleCharacterInput(ch);
      }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (isModalOpen()) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
        closeHelp();
      }
      return;
    }

    if (activeView !== 'practice') {
      if (e.key === 'Escape') {
        e.preventDefault();
        switchView('practice');
      }
      return;
    }

    var target = e.target;
    if (target === el.keyInput) return;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.tagName === 'BUTTON')) {
      return;
    }

    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      handleReplay();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSkip();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (isRunning) pauseSession();
      else startSession();
      return;
    }
    if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      handleCharacterInput(e.key);
    }
  });

  // Initial render
  syncSettingsUI();
  updateMetrics();
  updateControlButtons();
})();
