"use strict";

/* Question bank for Voice Trivia. Spoken aliases live next to each answer. */
(function (root) {
  function q(category, difficulty, prompt, display, answers) {
    return {
      category: category,
      difficulty: difficulty,
      prompt: prompt,
      display: display,
      answers: answers
    };
  }

  const questions = [
    q("Sports", "easy", "How many players does one soccer team put on the field?", "11", ["11"]),
    q("Sports", "easy", "How many pins stand in a full set of bowling pins?", "10", ["10"]),
    q("Sports", "easy", "What sport is played with a puck on ice?", "Hockey", ["hockey", "ice hockey"]),
    q("Sports", "easy", "How many points is a basketball free throw worth?", "1", ["1"]),
    q("Sports", "medium", "Which country won the 2022 FIFA World Cup?", "Argentina", ["argentina"]),
    q("Sports", "medium", "How many players does one baseball team field?", "9", ["9"]),
    q("Sports", "medium", "In golf, what is one under par on a hole called?", "Birdie", ["birdie"]),
    q("Sports", "medium", "What sport is played at Wimbledon?", "Tennis", ["tennis"]),
    q("Sports", "hard", "How many minutes long is a regulation soccer match, not counting stoppage time?", "90", ["90"]),
    q("Sports", "hard", "Which swimmer has won the most Olympic gold medals?", "Michael Phelps", ["michael phelps", "phelps", "michael felps", "felps"]),
    q("Sports", "hard", "In which city were the 2012 Summer Olympics held?", "London", ["london"]),
    q("Sports", "hard", "How many Grand Slam tournaments are played in tennis each year?", "4", ["4"]),

    q("History", "easy", "Who was the first president of the United States?", "George Washington", ["george washington", "washington"]),
    q("History", "easy", "In what year did Christopher Columbus first reach the Americas?", "1492", ["1492"]),
    q("History", "easy", "Which country gave the Statue of Liberty to the United States?", "France", ["france"]),
    q("History", "easy", "In which city did a famous dividing wall fall in 1989?", "Berlin", ["berlin"]),
    q("History", "medium", "Who was the first person to walk on the Moon?", "Neil Armstrong", ["neil armstrong", "armstrong"]),
    q("History", "medium", "What ship sank in 1912 after hitting an iceberg?", "Titanic", ["titanic"]),
    q("History", "medium", "What war was fought in the United States from 1861 to 1865?", "The Civil War", ["civil war", "american civil war", "us civil war"]),
    q("History", "medium", "Who was the main author of the Declaration of Independence?", "Thomas Jefferson", ["thomas jefferson", "jefferson"]),
    q("History", "hard", "In what year was the Declaration of Independence adopted?", "1776", ["1776"]),
    q("History", "hard", "What was the code name for the 1944 Allied invasion of Normandy?", "Operation Overlord", ["operation overlord", "overlord", "d day", "dday"]),
    q("History", "hard", "Which Egyptian queen ruled from Alexandria and allied with Julius Caesar?", "Cleopatra", ["cleopatra", "cleo patra"]),
    q("History", "hard", "What was the first artificial satellite, launched by the Soviet Union in 1957?", "Sputnik", ["sputnik", "sputnik 1", "sputnik one"]),

    q("Science", "easy", "What planet is closest to the Sun?", "Mercury", ["mercury"]),
    q("Science", "easy", "How many legs does a spider have?", "8", ["8"]),
    q("Science", "easy", "What is the freezing point of water in degrees Celsius?", "0", ["0"]),
    q("Science", "easy", "What is the closest star to Earth?", "The Sun", ["sun", "sol"]),
    q("Science", "medium", "What gas do humans breathe in to survive?", "Oxygen", ["oxygen", "oxogen"]),
    q("Science", "medium", "What is the center of an atom called?", "The nucleus", ["nucleus"]),
    q("Science", "medium", "Which planet is known for its bright rings?", "Saturn", ["saturn"]),
    q("Science", "medium", "What force pulls objects toward Earth?", "Gravity", ["gravity"]),
    q("Science", "hard", "What is the chemical symbol for gold?", "Au", ["au"]),
    q("Science", "hard", "How many chromosomes are in a typical human body cell?", "46", ["46"]),
    q("Science", "hard", "What is the hardest natural mineral?", "Diamond", ["diamond"]),
    q("Science", "hard", "Which blood type is the universal donor for red blood cells?", "O negative", ["o negative", "type o negative", "o neg"]),

    q("Geography", "easy", "What is the capital of France?", "Paris", ["paris"]),
    q("Geography", "easy", "Which continent is Egypt on?", "Africa", ["africa"]),
    q("Geography", "easy", "What is the largest ocean on Earth?", "The Pacific Ocean", ["pacific", "pacific ocean"]),
    q("Geography", "easy", "What is the capital of Italy?", "Rome", ["rome"]),
    q("Geography", "medium", "What is the capital of Canada?", "Ottawa", ["ottawa", "ottowa"]),
    q("Geography", "medium", "What river runs through London?", "The Thames", ["thames", "river thames", "tems"]),
    q("Geography", "medium", "What is the largest country in South America by area?", "Brazil", ["brazil"]),
    q("Geography", "medium", "The Grand Canyon is in which U.S. state?", "Arizona", ["arizona"]),
    q("Geography", "hard", "What is the capital of Mongolia?", "Ulaanbaatar", ["ulaanbaatar", "ulan bator", "ulaan baatar", "ulanbaatar", "ulan batar", "ulan bataar"]),
    q("Geography", "hard", "Lake Baikal is in which country?", "Russia", ["russia"]),
    q("Geography", "hard", "The ancient city of Petra is in which modern country?", "Jordan", ["jordan"]),
    q("Geography", "hard", "Which sea lies between Europe and Africa?", "The Mediterranean Sea", ["mediterranean", "mediterranean sea", "mediteranean"])
  ];

  const rules = {
    roundSize: 8,
    points: { easy: 100, medium: 200, hard: 300 },
    seconds: { easy: 30, medium: 20, hard: 15 }
  };

  root.TRIVIA_QUESTIONS = questions;
  root.TRIVIA_RULES = rules;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { questions: questions, rules: rules };
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
