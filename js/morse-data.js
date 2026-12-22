(function (global) {
  'use strict';

  const MORSE_CODE = {
    A: '.-',
    B: '-...',
    C: '-.-.',
    D: '-..',
    E: '.',
    F: '..-.',
    G: '--.',
    H: '....',
    I: '..',
    J: '.---',
    K: '-.-',
    L: '.-..',
    M: '--',
    N: '-.',
    O: '---',
    P: '.--.',
    Q: '--.-',
    R: '.-.',
    S: '...',
    T: '-',
    U: '..-',
    V: '...-',
    W: '.--',
    X: '-..-',
    Y: '-.--',
    Z: '--..',
    '0': '-----',
    '1': '.----',
    '2': '..---',
    '3': '...--',
    '4': '....-',
    '5': '.....',
    '6': '-....',
    '7': '--...',
    '8': '---..',
    '9': '----.',
    '.': '.-.-.-',
    ',': '--..--',
    '?': '..--..',
    '/': '-..-.',
    '=': '-...-',
    '+': '.-.-.',
    '%': '...-.-',
    '(': '-.--.',
    '&': '.-...',
    '*': '-...-.-',
    '<': '-.-.-'
  };

  const PROSIGN_LABELS = {
    '=': { name: 'BT', desc: 'Break' },
    '+': { name: 'AR', desc: 'End of message' },
    '%': { name: 'SK', desc: 'End of contact' },
    '(': { name: 'KN', desc: 'Named station only' },
    '&': { name: 'AS', desc: 'Wait / Stand by' },
    '*': { name: 'BK', desc: 'Break-in' },
    '<': { name: 'KA', desc: 'Starting signal' }
  };

  const PROSIGN_NAME_TO_CHAR = {
    BT: '=',
    AR: '+',
    SK: '%',
    KN: '(',
    AS: '&',
    BK: '*',
    KA: '<'
  };

  const ALL_CHARS = [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
    'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
    '.', ',', '?', '/',
    '=', '+', '%', '(', '&', '*', '<'
  ];

  const CHAR_PRESETS = {
    letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    numbers: '0123456789',
    alphanumeric: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
    punctuation: '.,?/',
    prosigns: '=+%(&*<',
    all: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,?/=+%(&*<'
  };

  function expandProsignTokens(str) {
    return String(str == null ? '' : str).replace(/<([A-Za-z]{2})>/g, function (match, name) {
      var upper = name.toUpperCase();
      return Object.prototype.hasOwnProperty.call(PROSIGN_NAME_TO_CHAR, upper)
        ? PROSIGN_NAME_TO_CHAR[upper]
        : match;
    });
  }

  function parseCharacterSet(raw) {
    var chars;
    if (Array.isArray(raw)) {
      chars = raw.map(expandProsignTokens);
    } else {
      chars = expandProsignTokens(raw).split('');
    }
    const seen = new Set();
    const result = [];
    for (let i = 0; i < chars.length; i += 1) {
      const ch = String(chars[i] == null ? '' : chars[i]).toUpperCase();
      if (ch.length === 1 && Object.prototype.hasOwnProperty.call(MORSE_CODE, ch) && !seen.has(ch)) {
        seen.add(ch);
        result.push(ch);
      }
    }
    return result;
  }

  function getProsignInfo(ch) {
    if (ch == null) return null;
    const key = String(ch);
    return Object.prototype.hasOwnProperty.call(PROSIGN_LABELS, key) ? PROSIGN_LABELS[key] : null;
  }

  function getCharDisplayLabel(ch) {
    const info = getProsignInfo(ch);
    return info ? (info.name + ' (' + ch + ')') : String(ch == null ? '' : ch);
  }

  function formatTokenDisplay(text) {
    var str = String(text == null ? '' : text);
    var hasProsign = false;
    for (var i = 0; i < str.length; i += 1) {
      if (getProsignInfo(str[i])) {
        hasProsign = true;
        break;
      }
    }
    if (!hasProsign) return str;
    var parts = [];
    for (var j = 0; j < str.length; j += 1) {
      var info = getProsignInfo(str[j]);
      parts.push(info ? ('<' + info.name + '>') : str[j]);
    }
    return parts.join(' ');
  }

  function normalizeAnswerChar(raw) {
    if (raw == null) return null;
    const str = String(raw);
    if (str.length !== 1) return null;
    if (/\s/.test(str)) return null;
    return str.toUpperCase();
  }

  function formatMorseVisual(pattern) {
    if (!pattern) return '';
    return String(pattern)
      .split('')
      .map(function (sym) {
        if (sym === '.') return '·';
        if (sym === '-') return '−';
        return sym;
      })
      .join(' ');
  }

  const api = {
    MORSE_CODE: MORSE_CODE,
    PROSIGN_LABELS: PROSIGN_LABELS,
    ALL_CHARS: ALL_CHARS,
    CHAR_PRESETS: CHAR_PRESETS,
    parseCharacterSet: parseCharacterSet,
    getProsignInfo: getProsignInfo,
    getCharDisplayLabel: getCharDisplayLabel,
    formatTokenDisplay: formatTokenDisplay,
    normalizeAnswerChar: normalizeAnswerChar,
    formatMorseVisual: formatMorseVisual
  };

  global.CWMachine = global.CWMachine || {};
  global.CWMachine.data = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
