"use strict";

/* Build an 8-question round, weighted toward the difficulty the player picked. */
(function (root) {
  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const hold = copy[i];
      copy[i] = copy[j];
      copy[j] = hold;
    }
    return copy;
  }

  function pickQuestions(questions, category, difficulty, count) {
    const size = count || 8;
    const pool = (questions || []).filter(function (question) {
      return question && question.category === category;
    });
    function take(level) {
      return shuffle(pool.filter(function (question) {
        return question.difficulty === level;
      }));
    }
    const easy = take("easy");
    const medium = take("medium");
    const hard = take("hard");
    let ordered;
    if (difficulty === "hard") ordered = hard.concat(medium, easy);
    else if (difficulty === "medium") {
      ordered = medium.concat(easy.slice(0, 2), hard.slice(0, 2), easy.slice(2), hard.slice(2));
    } else ordered = easy.concat(medium, hard);
    return ordered.slice(0, size);
  }

  const api = { pickQuestions: pickQuestions };
  root.TriviaRound = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
