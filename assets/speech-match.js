"use strict";

/* Match spoken or typed trivia answers. Numbers, years, and filler words are normalized. */
(function (root) {
  const ONES = {
    zero: 0,
    oh: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9
  };
  const TEENS = {
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19
  };
  const TENS = {
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90
  };

  const PREFIXES = [
    "i think it is",
    "i think its",
    "i think",
    "i said",
    "it is",
    "its",
    "it was",
    "that is",
    "thats",
    "this is",
    "the answer is",
    "my answer is",
    "answer is",
    "maybe",
    "um",
    "uh",
    "er",
    "well",
    "so",
    "please"
  ];

  const TRAILING = [
    "degrees celsius",
    "degree celsius",
    "degrees",
    "degree",
    "celsius",
    "players",
    "player",
    "minutes",
    "minute",
    "points",
    "point"
  ];

  function has(map, key) {
    return Object.prototype.hasOwnProperty.call(map, key);
  }

  function escapeReg(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function collapseInitialisms(value) {
    return value.replace(/\b(?:[a-z]\s+){1,5}[a-z]\b/g, function (match) {
      return match.replace(/\s+/g, "");
    });
  }

  function clean(raw) {
    let text = String(raw || "").toLowerCase();
    text = text.replace(/['’]/g, "");
    text = text.replace(/\boh[\s-]*neg(?:ative)?\b/g, "o negative");
    text = text.replace(/\bo[\s-]*neg(?:ative)?\b/g, "o negative");
    text = text.replace(/\bo[\s-]*minus\b/g, "o negative");
    text = text.replace(/[^a-z0-9]+/g, " ");
    text = text.replace(/\s+/g, " ").trim();

    let guard = 0;
    let changed = true;
    while (changed && guard < 8) {
      changed = false;
      guard += 1;
      for (let i = 0; i < PREFIXES.length; i += 1) {
        const prefix = PREFIXES[i];
        if (text === prefix) {
          text = "";
          changed = true;
        } else if (text.indexOf(prefix + " ") === 0) {
          text = text.slice(prefix.length).trim();
          changed = true;
        }
      }
    }

    text = collapseInitialisms(text);
    if (text.indexOf("the ") === 0) text = text.slice(4).trim();
    if (text.indexOf("a ") === 0) text = text.slice(2).trim();

    for (let i = 0; i < TRAILING.length; i += 1) {
      const tail = TRAILING[i];
      if (text.length > tail.length + 1 && text.slice(-tail.length - 1) === " " + tail) {
        text = text.slice(0, -tail.length).trim();
        break;
      }
    }
    return text;
  }

  function twoDigitWords(n) {
    const ones = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
    const teens = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
    const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
    if (n < 10) return ones[n];
    if (n < 20) return teens[n - 10];
    const ten = Math.floor(n / 10);
    const one = n % 10;
    return one ? tens[ten] + " " + ones[one] : tens[ten];
  }

  function yearPhrases(yearStr) {
    const year = parseInt(yearStr, 10);
    if (!isFinite(year) || year < 1000 || year > 9999) return [];
    const hi = Math.floor(year / 100);
    const lo = year % 100;
    if (lo === 0) return [twoDigitWords(hi) + " hundred"];
    return [twoDigitWords(hi) + " " + twoDigitWords(lo)];
  }

  function parseSpokenNumber(text) {
    if (/^\d+$/.test(text)) return text;
    if (has(ONES, text) && text !== "oh") return String(ONES[text]);
    if (text === "oh") return "0";
    if (has(TEENS, text)) return String(TEENS[text]);
    if (has(TENS, text)) return String(TENS[text]);
    const parts = text.split(" ");
    if (
      parts.length === 2 &&
      has(TENS, parts[0]) &&
      has(ONES, parts[1]) &&
      parts[1] !== "zero" &&
      parts[1] !== "oh"
    ) {
      return String(TENS[parts[0]] + ONES[parts[1]]);
    }
    return null;
  }

  function spokenDigits(text) {
    const parts = text.split(" ");
    if (parts.length < 2) return null;
    let out = "";
    for (let i = 0; i < parts.length; i += 1) {
      if (!has(ONES, parts[i])) return null;
      out += String(ONES[parts[i]]);
    }
    return out;
  }

  function includesPhrase(hay, needle) {
    if (!needle || needle.length < 4) return false;
    const re = new RegExp("(?:^|\\s)" + escapeReg(needle) + "(?:\\s|$)");
    return re.test(hay);
  }

  function oneMatch(spoken, answer) {
    const normalized = clean(answer);
    if (!normalized) return false;
    if (spoken === normalized) return true;
    if (includesPhrase(spoken, normalized)) return true;
    if (/^\d+$/.test(normalized)) {
      const asNumber = parseSpokenNumber(spoken);
      if (asNumber !== null && asNumber === normalized) return true;
      const digits = spokenDigits(spoken);
      if (digits !== null && digits === normalized) return true;
      if (normalized.length === 4) {
        const phrases = yearPhrases(normalized);
        for (let i = 0; i < phrases.length; i += 1) {
          if (spoken === phrases[i]) return true;
        }
      }
    }
    const compact = normalized.replace(/\s+/g, "");
    if (compact.length === 2 && /^[a-z]+$/.test(compact)) {
      if (spoken.replace(/\s+/g, "") === compact) return true;
      if (spoken.split(" ").indexOf(compact) !== -1) return true;
    }
    return false;
  }

  function matches(raw, accepted) {
    const spoken = clean(raw);
    if (!spoken) return false;
    const list = accepted || [];
    for (let i = 0; i < list.length; i += 1) {
      if (oneMatch(spoken, list[i])) return true;
    }
    return false;
  }

  const api = { matches: matches, clean: clean };
  root.SpeechMatch = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
