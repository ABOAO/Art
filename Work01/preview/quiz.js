import { QUIZ_QUESTIONS } from "./modules/quiz/questions.js";
import { scoreQuiz } from "./modules/quiz/scoring.js";
import { COUNTRY_PROFILES } from "./modules/countries/profiles.js";

const element = (id) => document.getElementById(id);
const progressKey = "travel-persona.preview.v1";
let answers = {};
let index = 0;

function save() {
  try { sessionStorage.setItem(progressKey, JSON.stringify({ answers, index })); } catch {}
}

function restore() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(progressKey));
    if (!stored?.answers || !Number.isInteger(stored.index)) return;
    // Restore only a continuous sequence of answers that still exist in the current quiz.
    for (const question of QUIZ_QUESTIONS) {
      const value = stored.answers[question.id];
      if (!question.options.some((option) => option.id === value)) break;
      answers[question.id] = value;
    }
    index = Math.max(0, Math.min(stored.index, Object.keys(answers).length));
  } catch {}
}

function show(id) {
  for (const section of document.querySelectorAll("main > section")) section.hidden = section.id !== id;
}

function render() {
  if (index === QUIZ_QUESTIONS.length) {
    const match = scoreQuiz(answers);
    const country = COUNTRY_PROFILES.find((profile) => profile.code === match.countryCode);
    const plate = element("destination-art");
    plate.src = `public/art/destination-${country.code}.jpg`;
    plate.alt = country.illustrationAlt;
    element("persona").textContent = country.personalityType;
    element("destination").textContent = country.flag + " " + country.name + " · 契合度 " + match.matchPercentage + "%";
    element("description").textContent = country.description;
    element("cities").textContent = country.cities.join("、");
    element("season").textContent = country.bestSeason;
    show("result");
    element("persona").focus();
    return;
  }
  const question = QUIZ_QUESTIONS[index];
  element("count").textContent = "第 " + (index + 1) + " 題，共 " + QUIZ_QUESTIONS.length + " 題";
  element("progress").max = QUIZ_QUESTIONS.length;
  element("progress").value = index + 1;
  element("question").textContent = question.title;
  element("answers").replaceChildren(...question.options.map((option) => {
    const button = document.createElement("button");
    const letter = document.createElement("span");
    letter.textContent = option.id;
    button.type = "button";
    button.setAttribute("aria-pressed", String(option.id === answers[question.id]));
    button.append(letter, option.text);
    button.addEventListener("click", () => {
      answers[question.id] = option.id;
      index++;
      save();
      render();
    });
    return button;
  }));
  element("back").disabled = index === 0;
  show("quiz");
  element("question").focus();
}

restore();
const begin = element("begin");
begin.disabled = false;
if (index === QUIZ_QUESTIONS.length) begin.textContent = "查看我的結果";
else if (Object.keys(answers).length) begin.textContent = "接續作答";
begin.addEventListener("click", render);
element("back").addEventListener("click", () => { index--; save(); render(); });
element("restart").addEventListener("click", () => { answers = {}; index = 0; save(); render(); });
