(function (global) {
  'use strict';

  var data = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
    ? require('./morse-data.js')
    : (global.CWMachine && global.CWMachine.data);

  var audio = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
    ? require('./audio-synth.js')
    : (global.CWMachine && global.CWMachine.audio);

  const WORD_SETS = {
    states: [
      'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
      'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
      'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
      'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
      'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
    ],
    pota: [
      'CQ', 'POTA', 'US', 'RST', '599', '579', '559', 'TU', '73', 'GL',
      'GA', 'GE', 'GM', 'ES', 'TNX', 'FB', 'BK', 'DE', 'QTH', 'QSL',
      'QRZ', 'QSY', 'QRM', 'QRN', 'QSB', 'QRP', 'AGN', 'NR', 'PARK', '2FER',
      '3FER', 'SOTA', 'RIG', 'ANT', 'EFHW', 'VERT', 'DIPOLE', 'BATT', 'WX', 'UR',
      'MY', 'NAME', 'OP', 'HW', 'CPI', 'CFM', 'PSE', 'SRI', 'WATT', 'SOLID',
      'COPY', 'HPE', 'CUAGN', 'B4', 'DUP', 'NIL', 'SIG', 'FER'
    ],
    qso: [
      'CQ', 'DE', 'RST', '599', '579', '559', 'QTH', 'NAME', 'RIG', 'ANT',
      'WX', 'TEMP', 'HR', 'UR', 'MY', 'IS', 'IN', 'ES', 'TU', 'TNX',
      'FB', 'GL', 'GM', 'GA', 'GE', 'GN', '73', '88', 'HW', 'CPI',
      'COPY', 'SOLID', 'CFM', 'PSE', 'QSL', 'QRZ', 'QRM', 'QRN', 'QSB', 'QSY',
      'QRP', 'QRO', 'QRT', 'QRU', 'QRV', 'AGN', 'ALL', 'OM', 'YL', 'XYL',
      'OP', 'AGE', 'YRS', 'HAM', 'CW', 'KEY', 'BUG', 'PADDLE', 'DIPOLE', 'YAGI',
      'VERT', 'LOOP', 'WATTS', 'PWR', 'SUNNY', 'RAIN', 'CLOUDY', 'WARM', 'COLD', 'WINDY',
      'CLEAR', 'SNOW', 'NICE', 'GOOD', 'GREAT', 'FINE', 'BEST', 'HOPE', 'CUAGN', 'SOON',
      'DR', 'SRI', 'B4', 'FER', 'CUL', 'HI', 'R', 'RR', 'OK', 'YES',
      'NO', 'TKS', 'TX', 'RX', 'TEST', 'ABT', 'CONDX', 'DX', 'FREQ', 'GUD',
      'HPE', 'INFO', 'MSG', 'NW', 'OT', 'RPT', 'SIG', 'SKED', 'STN', 'TFC',
      'VY', 'WDS', 'WKD', 'WKG', 'WL'
    ]
  };

  var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var DIGITS = '0123456789';
  var A_SECOND = 'ABCDEFGHIJKL'; // AA..AL (FCC valid 2-letter A prefixes)

  function pickOne(arrOrStr, rng) {
    var idx = Math.floor(rng() * arrOrStr.length);
    return arrOrStr[Math.min(arrOrStr.length - 1, Math.max(0, idx))];
  }

  function isValidToken(token) {
    if (!token) return false;
    for (var i = 0; i < token.length; i += 1) {
      if (!Object.prototype.hasOwnProperty.call(data.MORSE_CODE, token[i])) {
        return false;
      }
    }
    return true;
  }

  function parseCustomWords(raw) {
    var parts = String(raw == null ? '' : raw).toUpperCase().split(/[\s,;]+/);
    var seen = new Set();
    var result = [];
    for (var i = 0; i < parts.length; i += 1) {
      var tok = parts[i].trim();
      if (tok && isValidToken(tok) && !seen.has(tok)) {
        seen.add(tok);
        result.push(tok);
      }
    }
    return result;
  }

  function generatePotaParkId(rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var num = 1 + Math.floor(rand() * 9999);
    var padded = String(Math.min(9999, Math.max(1, num))).padStart(4, '0');
    return 'US' + padded;
  }

  function getWordPool(options) {
    var opts = options || {};
    var enabled = Array.isArray(opts.enabledSets) ? opts.enabledSets : ['states', 'pota', 'qso'];
    var maxLength = Number(opts.maxLength) || 0;
    var seen = new Set();
    var pool = [];

    function addList(list) {
      for (var i = 0; i < list.length; i += 1) {
        var w = String(list[i]).toUpperCase();
        if (!w || seen.has(w)) continue;
        if (maxLength > 0 && w.length > maxLength) continue;
        if (!isValidToken(w)) continue;
        seen.add(w);
        pool.push(w);
      }
    }

    for (var s = 0; s < enabled.length; s += 1) {
      var key = enabled[s];
      if (key === 'custom') {
        addList(parseCustomWords(opts.customWords));
      } else if (Object.prototype.hasOwnProperty.call(WORD_SETS, key)) {
        addList(WORD_SETS[key]);
      }
    }
    return pool;
  }

  function pickNextWord(options, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var opts = options || {};
    var enabled = Array.isArray(opts.enabledSets) ? opts.enabledSets : ['states', 'pota', 'qso'];
    var maxLength = Number(opts.maxLength) || 0;
    var lastWord = opts.lastWord || null;

    var pool = getWordPool(opts);
    var allowParkId = enabled.indexOf('pota') !== -1 && (maxLength === 0 || maxLength >= 6);

    if (allowParkId && (pool.length === 0 || rand() < 0.15)) {
      return generatePotaParkId(rand);
    }

    if (pool.length === 0) {
      return null;
    }

    var candidate = pickOne(pool, rand);
    if (pool.length >= 2 && candidate === lastWord) {
      for (var tries = 0; tries < 5; tries += 1) {
        candidate = pickOne(pool, rand);
        if (candidate !== lastWord) break;
      }
    }
    return candidate;
  }

  function randomLetters(count, rng) {
    var out = '';
    for (var i = 0; i < count; i += 1) {
      out += pickOne(LETTERS, rng);
    }
    return out;
  }

  function generateUsCallsign(rng, formatFilter) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var filter = formatFilter === 'short' ? 'short' : 'all';
    var r = rand();
    var fmt;

    if (filter === 'short') {
      if (r < 0.34) fmt = '1x2';
      else if (r < 0.67) fmt = '2x1';
      else fmt = '2x2';
    } else {
      if (r < 0.20) fmt = '1x2';
      else if (r < 0.40) fmt = '2x1';
      else if (r < 0.65) fmt = '2x2';
      else if (r < 0.80) fmt = '1x3';
      else fmt = '2x3';
    }

    var digit = pickOne(DIGITS, rand);
    var prefix;
    var suffixLen;

    if (fmt === '1x2') {
      prefix = pickOne('KNW', rand);
      suffixLen = 2;
    } else if (fmt === '1x3') {
      prefix = pickOne('KNW', rand);
      suffixLen = 3;
    } else if (fmt === '2x3') {
      // FCC 2x3 never uses A* prefixes (AA..AL are reserved for 2x1/2x2)
      prefix = pickOne('KNW', rand) + pickOne(LETTERS, rand);
      suffixLen = 3;
    } else {
      // 2x1 or 2x2: AA..AL, KA..KZ, NA..NZ, WA..WZ
      var first = pickOne('AKNW', rand);
      prefix = first + (first === 'A' ? pickOne(A_SECOND, rand) : pickOne(LETTERS, rand));
      suffixLen = fmt === '2x1' ? 1 : 2;
    }

    return prefix + digit + randomLetters(suffixLen, rand);
  }

  function generateSingleCodeGroup(options, rng) {
    var opts = options || {};
    var rand = typeof rng === 'function' ? rng : Math.random;
    var chars = Array.isArray(opts.chars) && opts.chars.length > 0
      ? opts.chars
      : data.parseCharacterSet(data.CHAR_PRESETS.letters);
    var groupLength = Math.max(1, Math.min(5, Math.round(Number(opts.groupLength) || 2)));
    var lastGroup = opts.lastGroup || null;

    var g = '';
    for (var j = 0; j < groupLength; j += 1) {
      g += pickOne(chars, rand);
    }
    if (chars.length >= 2 && lastGroup && g === lastGroup) {
      g = g.slice(0, -1) + chars[(chars.indexOf(g[g.length - 1]) + 1) % chars.length];
    }
    return g;
  }

  function generateCodeGroups(options) {
    var opts = options || {};
    var rand = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var chars = Array.isArray(opts.chars) && opts.chars.length > 0
      ? opts.chars
      : data.parseCharacterSet(data.CHAR_PRESETS.letters);
    var groupLength = Math.max(1, Math.min(5, Math.round(Number(opts.groupLength) || 2)));
    var durationSec = Math.max(5, Math.min(300, Number(opts.durationSec) || 60));
    var targetMs = durationSec * 1000;
    var charWpm = Number(opts.charWpm) || 25;
    var effectiveWpm = Number(opts.effectiveWpm) || 15;
    var extraWordSpaces = Number(opts.extraWordSpaces) || 0;

    var groups = [];
    var totalMs = 0;

    // Cap loop defensively for tiny speeds or huge durations
    for (var i = 0; i < 400; i += 1) {
      var g = '';
      for (var j = 0; j < groupLength; j += 1) {
        g += pickOne(chars, rand);
      }
      if (chars.length >= 2 && groups.length > 0 && g === groups[groups.length - 1]) {
        g = g.slice(0, -1) + chars[(chars.indexOf(g[g.length - 1]) + 1) % chars.length];
      }

      var candidate = groups.concat(g);
      var sched = audio.buildSequenceSchedule(candidate.join(' '), {
        wpm: charWpm,
        effectiveWpm: effectiveWpm,
        extraWordSpaces: extraWordSpaces
      });

      if (groups.length > 0 && sched.totalDurationMs > targetMs) {
        break;
      }
      groups = candidate;
      totalMs = sched.totalDurationMs;
      if (totalMs >= targetMs) {
        break;
      }
    }

    return {
      groups: groups,
      text: groups.join(' '),
      totalDurationMs: totalMs
    };
  }

  function gradeCopy(sentGroups, typedText) {
    var sent = Array.isArray(sentGroups) ? sentGroups.map(function (g) { return String(g).toUpperCase(); }) : [];
    var cleaned = String(typedText == null ? '' : typedText).toUpperCase().trim();
    var typedTokens = cleaned ? cleaned.split(/\s+/) : [];

    // Allow continuous typing without spaces when copying 1-char groups
    var allSingle = sent.length > 1 && sent.every(function (g) { return g.length === 1; });
    if (allSingle && typedTokens.length === 1 && typedTokens[0].length > 1) {
      typedTokens = typedTokens[0].split('');
    }

    var totalChars = 0;
    var errorChars = 0;
    var groupDiffs = [];
    var charResults = [];

    for (var i = 0; i < sent.length; i += 1) {
      var s = sent[i];
      var t = typedTokens[i] || '';
      var maxLen = Math.max(s.length, t.length);
      var chars = [];
      var groupOk = true;
      totalChars += s.length;

      for (var j = 0; j < maxLen; j += 1) {
        var sc = j < s.length ? s[j] : null;
        var tc = j < t.length ? t[j] : null;
        var ok = sc !== null && sc === tc;
        if (!ok) {
          errorChars += 1;
          groupOk = false;
        }
        chars.push({ expected: sc, typed: tc, ok: ok });
        if (sc !== null) {
          charResults.push({ char: sc, ok: ok });
        }
      }

      groupDiffs.push({
        sent: s,
        typed: t,
        ok: groupOk,
        chars: chars
      });
    }

    var accuracyPct = totalChars > 0
      ? Math.max(0, Math.round(((totalChars - errorChars) / totalChars) * 100))
      : 0;

    return {
      totalChars: totalChars,
      errorChars: errorChars,
      correctChars: Math.max(0, totalChars - errorChars),
      accuracyPct: accuracyPct,
      passed90: accuracyPct >= 90,
      groups: groupDiffs,
      charResults: charResults
    };
  }

  function gradeSingleItem(expected, typed) {
    var exp = String(expected == null ? '' : expected).toUpperCase().trim();
    var act = String(typed == null ? '' : typed).toUpperCase().trim();
    var maxLen = Math.max(exp.length, act.length);
    var charDiffs = [];
    var charResults = [];
    var errorChars = 0;

    for (var i = 0; i < maxLen; i += 1) {
      var ec = i < exp.length ? exp[i] : null;
      var ac = i < act.length ? act[i] : null;
      var ok = ec !== null && ec === ac;
      if (!ok) errorChars += 1;
      charDiffs.push({ expected: ec, typed: ac, ok: ok });
      if (ec !== null) {
        charResults.push({ char: ec, ok: ok });
      }
    }

    return {
      expected: exp,
      typed: act,
      exactMatch: exp === act,
      errorChars: errorChars,
      charDiffs: charDiffs,
      charResults: charResults
    };
  }

  const api = {
    WORD_SETS: WORD_SETS,
    parseCustomWords: parseCustomWords,
    generatePotaParkId: generatePotaParkId,
    getWordPool: getWordPool,
    pickNextWord: pickNextWord,
    generateUsCallsign: generateUsCallsign,
    generateSingleCodeGroup: generateSingleCodeGroup,
    generateCodeGroups: generateCodeGroups,
    gradeCopy: gradeCopy,
    gradeSingleItem: gradeSingleItem
  };

  global.CWMachine = global.CWMachine || {};
  global.CWMachine.words = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
