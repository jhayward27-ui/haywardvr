"use strict";

/* Voice trivia: Web Speech API for questions and answers, localStorage for scores. */
(function () {
  var CATEGORIES = ["Sports", "History", "Science", "Geography"];
  var DIFFICULTIES = ["easy", "medium", "hard"];
  var STORE_KEY = "voiceTrivia.v1";
  var RING_C = 2 * Math.PI * 52;

  var DIFF_COPY = {
    easy: "Gentler questions and 30 seconds on the easy ones. Easy is worth 100 points, medium 200, hard 300.",
    medium: "A balanced mix. Medium questions are worth 200 points, with a few easier and harder ones in the round.",
    hard: "The hardest questions come first. Hard ones give you 15 seconds and are worth 300 points."
  };
  var INPUT_COPY = {
    voice: "Chrome will ask for the microphone. Spoken answers are transcribed by the browser speech service.",
    type: "You will type each answer. The mic button still works if you want to try voice mid-round."
  };

  var store = defaultStore();
  var timerRing = null;
  var timerValue = null;
  var state = freshState();

  function freshState() {
    return {
      phase: "idle",
      questions: [],
      index: 0,
      question: null,
      score: 0,
      correct: 0,
      answered: 0,
      locked: false,
      listening: false,
      interim: "",
      submitOnStop: false,
      recognition: null,
      voiceBlocked: false,
      micPermission: "unknown",
      bannerText: "",
      timerId: 0,
      deadline: 0,
      totalMs: 0,
      autoTimer: 0,
      quitArmed: false,
      quitTimer: 0,
      speechToken: 0,
      lastGameId: "",
      boardFrom: "start",
      roundDifficulty: "easy",
      roundCategory: "Sports",
      finishedRound: false,
      saveFailed: false
    };
  }

  function $(id) {
    return document.getElementById(id);
  }

  function defaultStore() {
    return {
      name: "",
      category: "Sports",
      difficulty: "easy",
      readAloud: true,
      inputMode: "voice",
      games: []
    };
  }

  function labelDifficulty(value) {
    if (value === "medium") return "Medium";
    if (value === "hard") return "Hard";
    return "Easy";
  }

  function formatScore(value) {
    var number = Number(value);
    if (!isFinite(number)) return "0";
    return number.toLocaleString();
  }

  function formatWhen(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return "";
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
      }).format(date);
    } catch (err) {
      return date.toLocaleString();
    }
  }

  function validGame(game) {
    return !!(
      game &&
      typeof game.id === "string" &&
      typeof game.name === "string" &&
      typeof game.score === "number" &&
      isFinite(game.score) &&
      typeof game.accuracy === "number" &&
      typeof game.date === "string" &&
      typeof game.correct === "number" &&
      typeof game.total === "number"
    );
  }

  function compareGames(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
    return String(b.date).localeCompare(String(a.date));
  }

  function sanitizeStore(raw) {
    var base = defaultStore();
    if (!raw || typeof raw !== "object") return base;
    var name = typeof raw.name === "string" ? raw.name.replace(/\s+/g, " ").trim().slice(0, 24) : "";
    var category = CATEGORIES.indexOf(raw.category) >= 0 ? raw.category : base.category;
    var difficulty = DIFFICULTIES.indexOf(raw.difficulty) >= 0 ? raw.difficulty : base.difficulty;
    var inputMode = raw.inputMode === "type" ? "type" : "voice";
    var readAloud = raw.readAloud !== false;
    var games = Array.isArray(raw.games) ? raw.games.filter(validGame).slice(0, 10) : [];
    games.sort(compareGames);
    return {
      name: name,
      category: category,
      difficulty: difficulty,
      inputMode: inputMode,
      readAloud: readAloud,
      games: games
    };
  }

  function loadStore() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return defaultStore();
      return sanitizeStore(JSON.parse(raw));
    } catch (err) {
      return defaultStore();
    }
  }

  function saveStore() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
      return true;
    } catch (err) {
      return false;
    }
  }

  function focusEl(node) {
    if (!node || !node.focus) return;
    try {
      node.focus({ preventScroll: true });
    } catch (err) {
      node.focus();
    }
  }

  function showScreen(name) {
    ["start", "mic", "play", "results", "board"].forEach(function (screen) {
      $("screen-" + screen).hidden = screen !== name;
    });
    if (name !== "play") $("stage").classList.remove("is-correct", "is-wrong");
  }

  function setBanner(text) {
    var node = $("banner");
    if (!text) {
      node.hidden = true;
      node.textContent = "";
      return;
    }
    node.hidden = false;
    node.textContent = text;
  }

  function showHeard(label, text, placeholder) {
    $("heard-label").textContent = label;
    $("heard-text").textContent = text;
    $("heard").classList.toggle("is-empty", !!placeholder);
  }

  function voiceSupported() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  function pickVoice() {
    if (!window.speechSynthesis) return null;
    var voices = window.speechSynthesis.getVoices();
    var google = null;
    var us = null;
    var english = null;
    for (var i = 0; i < voices.length; i += 1) {
      var voice = voices[i];
      var lang = voice.lang || "";
      if (!google && lang === "en-US" && /Google/.test(voice.name || "")) google = voice;
      if (!us && /^en-US/i.test(lang)) us = voice;
      if (!english && /^en/i.test(lang)) english = voice;
    }
    return google || us || english;
  }

  function primeSpeech() {
    if (!window.speechSynthesis || !store.readAloud) return;
    try {
      window.speechSynthesis.resume();
      var blip = new SpeechSynthesisUtterance(" ");
      blip.volume = 0;
      blip.rate = 2;
      window.speechSynthesis.speak(blip);
    } catch (err) {}
  }

  function stopSpeaking() {
    state.speechToken += 1;
    if (!window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
    } catch (err) {}
  }

  function speak(text, onend) {
    var token = ++state.speechToken;
    if (!window.speechSynthesis || !store.readAloud || !text) {
      if (onend) onend();
      return;
    }
    try {
      window.speechSynthesis.cancel();
    } catch (err) {}
    window.setTimeout(function () {
      if (token !== state.speechToken) return;
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = 1;
      utterance.pitch = 1;
      var voice = pickVoice();
      if (voice) utterance.voice = voice;
      var settled = false;
      var started = false;
      var startWatch = 0;
      var endWatch = 0;
      function finish() {
        if (settled || token !== state.speechToken) return;
        settled = true;
        window.clearTimeout(startWatch);
        window.clearTimeout(endWatch);
        if (onend) onend();
      }
      startWatch = window.setTimeout(function () {
        if (!started) finish();
      }, 800);
      endWatch = window.setTimeout(finish, Math.min(12000, 1200 + text.length * 70));
      utterance.onstart = function () {
        started = true;
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    }, 60);
  }

  function renderTimer(leftMs, totalMs) {
    var ms = Math.max(0, leftMs);
    var seconds = Math.ceil(ms / 1000);
    timerValue.textContent = String(seconds);
    var ratio = totalMs > 0 ? Math.max(0, Math.min(1, ms / totalMs)) : 0;
    timerRing.style.strokeDashoffset = String(RING_C * (1 - ratio));
    $("timer-wrap").classList.toggle("is-urgent", state.phase === "answering" && seconds <= 5);
    $("timer-caption").textContent = state.phase === "speaking" ? "Starts after the reading" : "Seconds left";
  }

  function stopTimer() {
    if (state.timerId) {
      window.clearInterval(state.timerId);
      state.timerId = 0;
    }
  }

  function startTimer(seconds) {
    stopTimer();
    state.totalMs = seconds * 1000;
    state.deadline = Date.now() + state.totalMs;
    renderTimer(state.totalMs, state.totalMs);
    state.timerId = window.setInterval(function () {
      var left = state.deadline - Date.now();
      if (left <= 0) {
        renderTimer(0, state.totalMs);
        stopTimer();
        onTimeout();
        return;
      }
      renderTimer(left, state.totalMs);
    }, 100);
  }

  function renderMic() {
    var button = $("mic");
    var listening = state.listening;
    button.classList.toggle("is-listening", listening);
    button.setAttribute("aria-pressed", listening ? "true" : "false");
    button.setAttribute("aria-label", listening ? "Stop listening and submit" : "Start listening");
    $("bars").hidden = !listening;
    if (listening) $("mic-caption-text").textContent = "Listening… tap to finish";
    else if (state.voiceBlocked) $("mic-caption-text").textContent = "Mic blocked. Tap to retry";
    else $("mic-caption-text").textContent = "Tap to answer";
  }

  function renderMute() {
    $("mute-btn").textContent = store.readAloud ? "Mute playback" : "Play aloud";
    $("mute-btn").setAttribute("aria-pressed", store.readAloud ? "true" : "false");
    $("read-aloud").checked = !!store.readAloud;
  }

  function renderPips() {
    var row = $("pips");
    row.replaceChildren();
    var lastDone = state.phase === "feedback" ? state.index : state.index - 1;
    state.questions.forEach(function (_, index) {
      var pip = document.createElement("span");
      if (index <= lastDone) pip.className = "is-done";
      else if (index === state.index) pip.className = "is-now";
      row.appendChild(pip);
    });
  }

  function renderBest() {
    var node = $("start-best");
    if (!store.games.length) {
      node.textContent = "No saved scores yet.";
      return;
    }
    var top = store.games[0];
    node.textContent = "Best on this browser: " + formatScore(top.score) + " · " + top.name;
  }

  function selectChoice(selector, attr, value) {
    var matched = false;
    document.querySelectorAll(selector).forEach(function (button) {
      var on = button.getAttribute(attr) === value;
      if (on) matched = true;
      button.classList.toggle("is-selected", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (!matched) {
      var first = document.querySelector(selector);
      if (!first) return;
      first.classList.add("is-selected");
      first.setAttribute("aria-pressed", "true");
    }
  }

  function selectedValue(selector, attr, fallback) {
    var selected = document.querySelector(selector + ".is-selected");
    if (!selected) return fallback;
    return selected.getAttribute(attr) || fallback;
  }

  function applyStoreToForm() {
    $("player-name").value = store.name || "";
    selectChoice("[data-category]", "data-category", store.category);
    selectChoice("[data-difficulty]", "data-difficulty", store.difficulty);
    selectChoice("[data-input]", "data-input", store.inputMode);
    $("difficulty-copy").textContent = DIFF_COPY[store.difficulty] || DIFF_COPY.easy;
    $("input-copy").textContent = INPUT_COPY[store.inputMode] || INPUT_COPY.voice;
    renderMute();
    renderBest();
  }

  function haltMic() {
    state.submitOnStop = false;
    state.listening = false;
    if (state.recognition) {
      try {
        state.recognition.abort();
      } catch (err) {}
    }
    renderMic();
  }

  function ensureRecognition() {
    if (state.recognition) return state.recognition;
    var Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) return null;
    var recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 5;
    recognition.onstart = function () {
      state.listening = true;
      state.voiceBlocked = false;
      state.bannerText = "";
      setBanner("");
      renderMic();
    };
    recognition.onresult = function (event) {
      if (!event.results || !event.results.length) return;
      var result = event.results[event.results.length - 1];
      var alternatives = [];
      var count = result.length || 0;
      for (var i = 0; i < count; i += 1) {
        if (result[i] && result[i].transcript) alternatives.push(result[i].transcript);
      }
      var top = alternatives[0] || "";
      if (!result.isFinal) {
        state.interim = top;
        if (top) showHeard("Heard", top, false);
        return;
      }
      state.interim = "";
      grade(alternatives);
    };
    recognition.onerror = function (event) {
      var code = event && event.error;
      if (code === "aborted") return;
      state.listening = false;
      renderMic();
      if (code === "not-allowed" || code === "service-not-allowed") {
        state.voiceBlocked = true;
        state.bannerText = "Microphone blocked. Type your answer below. You can allow the mic from the lock icon in the address bar.";
        setBanner(state.bannerText);
        $("answer-label").textContent = "Type your answer";
        showHeard("Heard", "Type your answer below.", true);
        focusEl($("answer-input"));
        return;
      }
      if (code === "no-speech") {
        showHeard("Heard", "No speech heard. Tap the mic and try again.", true);
        return;
      }
      if (code === "audio-capture") {
        state.voiceBlocked = true;
        setBanner("No microphone was found. Type your answer below.");
        $("answer-label").textContent = "Type your answer";
        showHeard("Heard", "Type your answer below.", true);
        return;
      }
      if (code === "network") {
        setBanner("Voice recognition needs a network connection in Chrome. Type your answer for now.");
        return;
      }
      showHeard("Heard", "Didn't catch that. Try the mic again, or type your answer.", true);
    };
    recognition.onend = function () {
      var interim = state.interim;
      var shouldSubmit = state.submitOnStop && interim && !state.locked && state.phase === "answering";
      state.listening = false;
      state.submitOnStop = false;
      renderMic();
      if (shouldSubmit) grade([interim]);
    };
    state.recognition = recognition;
    return recognition;
  }

  function onMic() {
    if (state.locked || (state.phase !== "speaking" && state.phase !== "answering")) return;
    if (state.phase === "speaking") {
      stopSpeaking();
      beginAnswering();
    }
    if (state.listening) {
      state.submitOnStop = true;
      try {
        state.recognition.stop();
      } catch (err) {}
      return;
    }
    var recognition = ensureRecognition();
    if (!recognition) {
      state.voiceBlocked = true;
      setBanner("Speech recognition is not available in this browser. Type your answer. Chrome on a computer works best.");
      $("answer-label").textContent = "Type your answer";
      focusEl($("answer-input"));
      return;
    }
    try {
      state.interim = "";
      showHeard("Heard", "Listening…", true);
      recognition.start();
      state.listening = true;
      renderMic();
    } catch (err) {
      state.listening = false;
      renderMic();
      setBanner("The microphone did not start. Type your answer instead.");
      focusEl($("answer-input"));
    }
  }

  function acceptedAnswers(question) {
    var list = (question.answers || []).slice();
    if (question.display) list.push(question.display);
    return list;
  }

  function grade(transcripts) {
    if (state.phase !== "answering" || state.locked) return;
    var list = (transcripts || []).map(function (item) {
      return String(item || "").trim();
    }).filter(Boolean);
    if (!list.length) return;
    state.locked = true;
    stopTimer();
    haltMic();
    stopSpeaking();
    var question = state.question;
    var said = list[0];
    var ok = false;
    var accepted = acceptedAnswers(question);
    for (var i = 0; i < list.length; i += 1) {
      if (window.SpeechMatch.matches(list[i], accepted)) {
        ok = true;
        said = list[i];
        break;
      }
    }
    state.answered += 1;
    var points = 0;
    if (ok) {
      points = window.TRIVIA_RULES.points[question.difficulty] || 0;
      state.score += points;
      state.correct += 1;
    }
    showFeedback({
      ok: ok,
      timeout: false,
      said: said,
      answer: question.display,
      points: points
    });
  }

  function onTimeout() {
    if (state.phase !== "answering" || state.locked) return;
    var pending = String(state.interim || "").trim();
    if (pending) {
      grade([pending]);
      return;
    }
    state.locked = true;
    stopTimer();
    haltMic();
    stopSpeaking();
    state.answered += 1;
    showFeedback({
      ok: false,
      timeout: true,
      said: "",
      answer: state.question.display,
      points: 0
    });
  }

  function showFeedback(info) {
    state.phase = "feedback";
    state.quitArmed = false;
    $("end-btn").textContent = "Quit round";
    $("answer-area").hidden = true;
    $("meters").hidden = true;
    $("tool-row").hidden = true;
    $("skip-read").hidden = true;
    var box = $("feedback");
    box.hidden = false;
    box.classList.toggle("is-correct", info.ok);
    box.classList.toggle("is-wrong", !info.ok);
    $("stage").classList.toggle("is-correct", info.ok);
    $("stage").classList.toggle("is-wrong", !info.ok);
    $("feedback-kicker").textContent = info.ok ? "Correct" : (info.timeout ? "Time's up" : "Not quite");
    var title = $("feedback-title");
    title.textContent = info.ok ? "+" + info.points : info.answer;
    title.classList.toggle("is-points", info.ok);
    var said = info.said ? info.said.trim() : "";
    var answer = info.answer || "";
    var detail;
    if (!info.ok) {
      detail = (said ? 'You said "' + said + '." ' : "") + "The answer is " + answer + ".";
    } else if (said && said.toLowerCase() !== answer.toLowerCase()) {
      detail = 'You said "' + said + '." The answer is ' + answer + ".";
    } else {
      detail = "The answer is " + answer + ".";
    }
    $("feedback-detail").textContent = detail;
    $("play-score").textContent = formatScore(state.score);
    $("next-btn").textContent = state.index + 1 >= state.questions.length ? "See results" : "Next question";
    renderPips();
    var spoken = info.ok
      ? "Correct. The answer is " + info.answer + "."
      : (info.timeout
        ? "Time is up. The answer is " + info.answer + "."
        : "Not quite. The answer is " + info.answer + ".");
    speak(spoken);
    window.clearTimeout(state.autoTimer);
    state.autoTimer = window.setTimeout(function () {
      if (state.phase === "feedback") goNext();
    }, 5000);
    focusEl($("next-btn"));
  }

  function beginAnswering() {
    if (state.phase !== "speaking" || !state.question) return;
    state.phase = "answering";
    $("skip-read").hidden = true;
    var seconds = window.TRIVIA_RULES.seconds[state.question.difficulty] || 20;
    startTimer(seconds);
  }

  function showQuestion() {
    window.clearTimeout(state.autoTimer);
    stopTimer();
    haltMic();
    state.locked = false;
    state.interim = "";
    state.phase = "speaking";
    state.quitArmed = false;
    $("end-btn").textContent = "Quit round";
    var question = state.questions[state.index];
    state.question = question;
    var rules = window.TRIVIA_RULES;
    var seconds = rules.seconds[question.difficulty] || 20;
    $("play-kicker").textContent = state.roundCategory + " · " + labelDifficulty(state.roundDifficulty) + " round";
    $("play-score").textContent = formatScore(state.score);
    $("play-progress").textContent = "Question " + (state.index + 1) + " of " + state.questions.length;
    $("q-meta").textContent = labelDifficulty(question.difficulty) + " · " + (rules.points[question.difficulty] || 0) + " pts";
    $("question-text").textContent = question.prompt;
    $("feedback").hidden = true;
    $("answer-area").hidden = false;
    $("meters").hidden = false;
    $("tool-row").hidden = false;
    $("answer-input").value = "";
    $("answer-label").textContent = state.voiceBlocked || store.inputMode === "type" ? "Type your answer" : "Or type it";
    $("stage").classList.remove("is-correct", "is-wrong");
    renderPips();
    renderTimer(seconds * 1000, seconds * 1000);
    renderMic();
    renderMute();
    setBanner(state.voiceBlocked ? (state.bannerText || "Microphone blocked. Type your answer below.") : (state.bannerText || ""));
    showHeard(
      "Heard",
      store.inputMode === "type" || state.voiceBlocked ? "Type your answer below." : "Tap the mic and say your answer.",
      true
    );
    if (store.readAloud) {
      $("skip-read").hidden = false;
      speak(question.prompt, function () {
        if (state.phase === "speaking" && state.question === question) beginAnswering();
      });
    } else {
      $("skip-read").hidden = true;
      beginAnswering();
    }
    if (store.inputMode === "type" || state.voiceBlocked) focusEl($("answer-input"));
    else focusEl($("mic"));
  }

  function goNext() {
    if (state.phase !== "feedback") return;
    window.clearTimeout(state.autoTimer);
    stopSpeaking();
    if (state.index + 1 >= state.questions.length) {
      finishGame(true);
      return;
    }
    state.index += 1;
    showQuestion();
  }

  function commitScore(entry) {
    var games = store.games.slice();
    games.push(entry);
    games.sort(compareGames);
    var kept = games.slice(0, 10);
    var made = kept.some(function (game) { return game.id === entry.id; });
    store.games = kept;
    state.saveFailed = !saveStore();
    return made;
  }

  function finishGame(completed) {
    if (state.finishedRound) return;
    state.finishedRound = true;
    stopSpeaking();
    haltMic();
    stopTimer();
    window.clearTimeout(state.autoTimer);
    window.clearTimeout(state.quitTimer);
    state.phase = "results";
    var total = state.answered;
    var accuracy = total ? Math.round((state.correct / total) * 100) : 0;
    var made = false;
    if (completed && total > 0) {
      var entry = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name: store.name || "Player",
        score: state.score,
        accuracy: accuracy,
        correct: state.correct,
        total: total,
        category: state.roundCategory,
        difficulty: state.roundDifficulty,
        date: new Date().toISOString()
      };
      state.lastGameId = entry.id;
      made = commitScore(entry);
    }
    $("results-kicker").textContent = labelDifficulty(state.roundDifficulty) + " round · " + state.roundCategory;
    $("results-score").textContent = formatScore(state.score);
    if (!total) {
      $("results-accuracy").textContent = "No answers yet";
      $("results-detail").textContent = "Answer a few questions to earn a score.";
    } else {
      $("results-accuracy").textContent = accuracy + "% accuracy";
      $("results-detail").textContent = state.correct + " of " + total + " correct";
    }
    var note;
    if (!completed) note = "This round was not saved because it ended early. Finish all 8 questions to reach the leaderboard.";
    else if (!total) note = "Nothing to save yet.";
    else if (state.saveFailed) note = "This browser blocked saving the score.";
    else if (made && store.games[0] && store.games[0].id === state.lastGameId) note = "Top score on this browser.";
    else if (made) note = "Saved to the leaderboard.";
    else note = "Finished. This score did not reach the top 10.";
    $("results-note").textContent = note;
    showScreen("results");
    focusEl($("results-heading"));
  }

  function beginRound() {
    if (!window.isSecureContext && store.inputMode !== "type" && !state.voiceBlocked && !state.bannerText) {
      state.bannerText = "If the microphone does not start, serve this folder and open it from localhost in Chrome. You can type your answers either way.";
    }
    stopSpeaking();
    haltMic();
    stopTimer();
    window.clearTimeout(state.autoTimer);
    window.clearTimeout(state.quitTimer);
    state.finishedRound = false;
    state.score = 0;
    state.correct = 0;
    state.answered = 0;
    state.index = 0;
    state.locked = false;
    state.interim = "";
    state.roundCategory = store.category;
    state.roundDifficulty = store.difficulty;
    state.questions = window.TriviaRound.pickQuestions(
      window.TRIVIA_QUESTIONS,
      store.category,
      store.difficulty,
      window.TRIVIA_RULES.roundSize
    );
    if (!state.questions.length) {
      $("name-error").hidden = false;
      $("name-error").textContent = "Those questions could not be loaded.";
      showScreen("start");
      return;
    }
    showScreen("play");
    showQuestion();
  }

  function onStart(event) {
    event.preventDefault();
    var name = $("player-name").value.replace(/\s+/g, " ").trim().slice(0, 24);
    if (!name) {
      $("name-error").hidden = false;
      $("name-error").textContent = "Enter your name to start.";
      $("player-name").setAttribute("aria-invalid", "true");
      focusEl($("player-name"));
      return;
    }
    $("name-error").hidden = true;
    $("player-name").removeAttribute("aria-invalid");
    store.name = name;
    store.category = selectedValue("[data-category]", "data-category", store.category);
    store.difficulty = selectedValue("[data-difficulty]", "data-difficulty", store.difficulty);
    store.inputMode = selectedValue("[data-input]", "data-input", store.inputMode);
    store.readAloud = $("read-aloud").checked;
    saveStore();
    primeSpeech();
    if (store.inputMode === "type") {
      state.bannerText = "";
      beginRound();
      return;
    }
    if (!voiceSupported()) {
      store.inputMode = "type";
      saveStore();
      applyStoreToForm();
      state.voiceBlocked = true;
      state.bannerText = window.isSecureContext
        ? "This browser does not support speech recognition. Type your answers. Chrome on a computer works best."
        : "Speech recognition is unavailable when this file is opened directly. Type your answers, or serve the folder and open it from localhost in Chrome.";
      beginRound();
      return;
    }
    if (state.micPermission === "granted") {
      state.voiceBlocked = false;
      state.bannerText = "";
      beginRound();
      return;
    }
    if (state.micPermission === "denied") {
      state.voiceBlocked = true;
      state.bannerText = "Microphone is blocked for this page. Type your answers, or allow the mic in the site settings.";
      beginRound();
      return;
    }
    $("mic-file-note").hidden = window.isSecureContext;
    showScreen("mic");
    focusEl($("mic-allow"));
  }

  function onAllowMic() {
    var button = $("mic-allow");
    button.disabled = true;
    primeSpeech();
    var secureMic = navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext;
    var request = secureMic
      ? navigator.mediaDevices.getUserMedia({ audio: true })
      : Promise.resolve(null);
    request.then(function (stream) {
      if (stream && stream.getTracks) {
        stream.getTracks().forEach(function (track) { track.stop(); });
      }
      state.micPermission = secureMic ? "granted" : state.micPermission;
      state.voiceBlocked = false;
      state.bannerText = "";
      store.inputMode = "voice";
      saveStore();
      beginRound();
    }).catch(function (err) {
      var denied = err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      state.voiceBlocked = true;
      if (denied) state.micPermission = "denied";
      state.bannerText = denied
        ? "Microphone permission was denied. Type your answers for this round."
        : "Microphone unavailable. Type your answers for this round.";
      store.inputMode = "type";
      saveStore();
      applyStoreToForm();
      beginRound();
    }).then(function () {
      button.disabled = false;
    });
  }

  function onTypeInstead() {
    store.inputMode = "type";
    saveStore();
    applyStoreToForm();
    state.bannerText = "";
    beginRound();
  }

  function onMute() {
    store.readAloud = !store.readAloud;
    saveStore();
    renderMute();
    if (!store.readAloud) {
      var wasReading = state.phase === "speaking";
      stopSpeaking();
      if (wasReading) beginAnswering();
    }
  }

  function onQuit() {
    if (state.phase !== "speaking" && state.phase !== "answering" && state.phase !== "feedback") return;
    if (!state.quitArmed) {
      state.quitArmed = true;
      $("end-btn").textContent = "Click again to quit";
      window.clearTimeout(state.quitTimer);
      state.quitTimer = window.setTimeout(function () {
        state.quitArmed = false;
        $("end-btn").textContent = "Quit round";
      }, 2800);
      return;
    }
    finishGame(false);
  }

  function submitTyped(event) {
    if (event) event.preventDefault();
    if (state.locked) return;
    if (state.phase !== "speaking" && state.phase !== "answering") return;
    var value = $("answer-input").value;
    if (!String(value).trim()) {
      var input = $("answer-input");
      input.classList.remove("is-shake");
      void input.offsetWidth;
      input.classList.add("is-shake");
      return;
    }
    stopSpeaking();
    haltMic();
    state.phase = "answering";
    grade([value]);
  }

  function renderBoard() {
    var list = $("board-list");
    var empty = $("board-empty");
    list.replaceChildren();
    if (!store.games.length) {
      empty.hidden = false;
      list.hidden = true;
      return;
    }
    empty.hidden = true;
    list.hidden = false;
    store.games.forEach(function (game, index) {
      var item = document.createElement("li");
      item.className = "board-row";
      if (game.id === state.lastGameId) item.classList.add("is-latest");
      var rank = document.createElement("span");
      rank.className = "rank";
      rank.textContent = String(index + 1);
      var main = document.createElement("div");
      main.className = "board-main";
      var title = document.createElement("strong");
      title.textContent = game.name;
      var meta = document.createElement("p");
      meta.textContent = [
        game.category || "Trivia",
        labelDifficulty(game.difficulty),
        game.accuracy + "% accuracy",
        game.correct + " of " + game.total,
        formatWhen(game.date)
      ].join(" · ");
      main.appendChild(title);
      main.appendChild(meta);
      var score = document.createElement("span");
      score.className = "board-score";
      score.textContent = formatScore(game.score);
      item.appendChild(rank);
      item.appendChild(main);
      item.appendChild(score);
      list.appendChild(item);
    });
  }

  function openBoard(from) {
    state.boardFrom = from;
    renderBoard();
    showScreen("board");
    focusEl($("board-back"));
  }

  function bindChoices(selector, attr, onPick) {
    document.querySelectorAll(selector).forEach(function (button) {
      button.addEventListener("click", function () {
        document.querySelectorAll(selector).forEach(function (other) {
          var on = other === button;
          other.classList.toggle("is-selected", on);
          other.setAttribute("aria-pressed", on ? "true" : "false");
        });
        onPick(button.getAttribute(attr));
      });
    });
  }

  function watchMicPermission() {
    if (!navigator.permissions || !navigator.permissions.query) return;
    navigator.permissions.query({ name: "microphone" }).then(function (status) {
      state.micPermission = status.state;
      status.onchange = function () {
        state.micPermission = status.state;
      };
    }).catch(function () {
      state.micPermission = "unknown";
    });
  }

  function init() {
    if (!window.TRIVIA_QUESTIONS || !window.TriviaRound || !window.SpeechMatch || !window.TRIVIA_RULES) {
      $("name-error").hidden = false;
      $("name-error").textContent = "The game files did not load. Keep the assets folder next to index.html.";
      return;
    }
    timerRing = $("timer-ring");
    timerValue = $("timer-value");
    timerRing.style.strokeDasharray = String(RING_C);
    timerRing.style.strokeDashoffset = "0";
    store = loadStore();
    applyStoreToForm();
    watchMicPermission();
    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = function () {
        pickVoice();
      };
    }
    bindChoices("[data-category]", "data-category", function (value) {
      store.category = value;
      saveStore();
    });
    bindChoices("[data-difficulty]", "data-difficulty", function (value) {
      store.difficulty = value;
      $("difficulty-copy").textContent = DIFF_COPY[value] || "";
      saveStore();
    });
    bindChoices("[data-input]", "data-input", function (value) {
      store.inputMode = value === "type" ? "type" : "voice";
      $("input-copy").textContent = INPUT_COPY[store.inputMode];
      saveStore();
    });
    $("player-name").addEventListener("input", function () {
      $("name-error").hidden = true;
      $("player-name").removeAttribute("aria-invalid");
    });
    $("read-aloud").addEventListener("change", function () {
      store.readAloud = $("read-aloud").checked;
      saveStore();
      renderMute();
    });
    $("start-form").addEventListener("submit", onStart);
    $("open-board").addEventListener("click", function () { openBoard("start"); });
    $("mic-allow").addEventListener("click", onAllowMic);
    $("mic-type").addEventListener("click", onTypeInstead);
    $("mic-back").addEventListener("click", function () {
      showScreen("start");
      focusEl($("player-name"));
    });
    $("mic").addEventListener("click", onMic);
    $("skip-read").addEventListener("click", function () {
      if (state.phase !== "speaking") return;
      stopSpeaking();
      beginAnswering();
    });
    $("mute-btn").addEventListener("click", onMute);
    $("answer-form").addEventListener("submit", submitTyped);
    $("answer-input").addEventListener("animationend", function () {
      $("answer-input").classList.remove("is-shake");
    });
    $("next-btn").addEventListener("click", goNext);
    $("end-btn").addEventListener("click", onQuit);
    $("play-again").addEventListener("click", beginRound);
    $("results-board").addEventListener("click", function () { openBoard("results"); });
    $("results-setup").addEventListener("click", function () {
      stopSpeaking();
      renderBest();
      showScreen("start");
      focusEl($("player-name"));
    });
    $("board-back").addEventListener("click", function () {
      showScreen(state.boardFrom === "results" ? "results" : "start");
    });
    showScreen("start");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
