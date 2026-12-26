(function (global) {
  'use strict';

  var data = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
    ? require('./morse-data.js')
    : (global.CWMachine && global.CWMachine.data);

  const WORD_SETS = {
    states: [
      'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
      'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
      'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
      'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
      'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
    ],
    pota: [
      'CQ', 'POTA', 'DE', 'P2P',
      'RST', '5NN', '599', '579', '559', '449', '339',
      'UR', 'TU', 'TNX', '73', '72', 'GL', 'FB', 'ES',
      'GM', 'GA', 'GE', 'BK', 'RR', 'EE',
      'QSL', 'QRZ', 'QRT', 'QSY', 'AGN'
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

  function getWordPool(options) {
    var opts = options || {};
    var enabled;
    if (typeof opts.wordSet === 'string') {
      enabled = opts.wordSet === 'all' ? ['states', 'pota', 'qso'] : [opts.wordSet];
    } else if (Array.isArray(opts.enabledSets)) {
      enabled = opts.enabledSets;
    } else {
      enabled = ['states', 'pota', 'qso'];
    }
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
    var lastWord = opts.lastWord || null;

    var pool = getWordPool(opts);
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

  function generateUsCallsign(rng, maxLength) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var maxLen = Number(maxLength) || 0;
    var r = rand();
    var fmt;

    if (maxLen === 3) {
      fmt = '1x1';
    } else if (maxLen === 4) {
      if (r < 0.10) fmt = '1x1';
      else if (r < 0.55) fmt = '1x2';
      else fmt = '2x1';
    } else if (maxLen === 5) {
      if (r < 0.08) fmt = '1x1';
      else if (r < 0.31) fmt = '1x2';
      else if (r < 0.54) fmt = '2x1';
      else if (r < 0.82) fmt = '2x2';
      else fmt = '1x3';
    } else {
      if (r < 0.06) fmt = '1x1';
      else if (r < 0.25) fmt = '1x2';
      else if (r < 0.44) fmt = '2x1';
      else if (r < 0.68) fmt = '2x2';
      else if (r < 0.82) fmt = '1x3';
      else fmt = '2x3';
    }

    var digit = pickOne(DIGITS, rand);
    var prefix;
    var suffixLen;

    if (fmt === '1x1') {
      prefix = pickOne('KNW', rand);
      suffixLen = 1;
    } else if (fmt === '1x2') {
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
    var isAny = opts.groupLength !== undefined && opts.groupLength !== null && opts.groupLength !== '' && Number(opts.groupLength) === 0;
    var groupLength = isAny
      ? (1 + Math.floor(Math.min(Math.max(rand(), 0), 0.9999999999) * 5))
      : Math.max(1, Math.min(5, Math.round(Number(opts.groupLength) || 2)));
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

  function gradeSingleItem(expected, typed) {
    var exp = String(expected == null ? '' : expected).toUpperCase().trim();
    var isSlotArray = Array.isArray(typed);
    var actSlots = null;
    var act = '';

    if (isSlotArray) {
      actSlots = [];
      for (var s = 0; s < typed.length; s += 1) {
        var rawSlot = typed[s] == null ? '' : String(typed[s]).toUpperCase().trim();
        actSlots.push(rawSlot.length > 0 ? rawSlot[0] : null);
      }
      act = actSlots.map(function (c) { return c === null ? ' ' : c; }).join('').trim();
    } else {
      act = String(typed == null ? '' : typed).toUpperCase().trim();
    }

    var maxLen = isSlotArray ? Math.max(exp.length, actSlots.length) : Math.max(exp.length, act.length);
    var charDiffs = [];
    var charResults = [];
    var errorChars = 0;

    for (var i = 0; i < maxLen; i += 1) {
      var ec = i < exp.length ? exp[i] : null;
      var ac = isSlotArray
        ? (i < actSlots.length ? actSlots[i] : null)
        : (i < act.length ? act[i] : null);
      var ok = ec !== null && ac !== null && ec === ac;
      if (!ok) errorChars += 1;
      charDiffs.push({ expected: ec, typed: ac, ok: ok });
      if (ec !== null) {
        charResults.push({ char: ec, ok: ok });
      }
    }

    return {
      expected: exp,
      typed: act,
      exactMatch: errorChars === 0 && exp.length > 0,
      errorChars: errorChars,
      charDiffs: charDiffs,
      charResults: charResults
    };
  }

  const api = {
    WORD_SETS: WORD_SETS,
    parseCustomWords: parseCustomWords,
    getWordPool: getWordPool,
    pickNextWord: pickNextWord,
    generateUsCallsign: generateUsCallsign,
    generateSingleCodeGroup: generateSingleCodeGroup,
    gradeSingleItem: gradeSingleItem
  };

  global.CWMachine = global.CWMachine || {};
  global.CWMachine.words = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
