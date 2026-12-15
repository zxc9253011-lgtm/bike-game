import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

type ExamQuestion = {
  id: string;
  subject: string;
  prompt: string;
  choices: string[];
  correct: string;
  explanation: string;
  source: { label: string; url: string };
};
type PatternQuestion = {
  id: string;
  sequence: string[];
  choices: string[];
  correct: "left" | "right";
};

const scripts = ["draw.js", "exam.js", "puzzles.js"].map((name) =>
  readFileSync(new URL("../public/garden/" + name, import.meta.url), "utf8"));

function openGarden(storage = new Map<string, string>()) {
  const window = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, data: string) => storage.set(key, data),
    },
  } as {
    localStorage: { getItem: (key: string) => string | null; setItem: (key: string, data: string) => void };
    gardenExam: { bank: ExamQuestion[]; questions: (excluded?: string[]) => ExamQuestion[] };
    gardenPuzzles: { questions: (level: string, excluded?: string[]) => PatternQuestion[] };
  };
  // Deterministic random input proves that history changes the draw even
  // when every newly opened page would otherwise pick the same items.
  const math = Object.assign(Object.create(Math), { random: () => 0.43 });
  for (const script of scripts) runInNewContext(script, { window, Math: math });
  return window;
}

test("exam questions have distinct official citations, options, and feedback", () => {
  const { bank } = openGarden().gardenExam;
  assert.ok(bank.length >= 30);
  assert.equal(new Set(bank.map(({ id }) => id)).size, bank.length);
  assert.deepEqual([...new Set(bank.map(({ subject }) => subject))].sort(),
    ["國文", "數學", "社會", "自然", "英語閱讀"]);
  for (const question of bank) {
    assert.equal(question.choices.length, 4);
    assert.equal(new Set(question.choices).size, 4);
    assert.ok(question.prompt && question.explanation);
    assert.match(question.correct, /^[1-4]$/);
    assert.match(question.source.url, /^https:\/\/cap\.rcpet\.edu\.tw\/exam\/11[3-5]\/11[3-5]exam\.html$/);
  }
});

test("original four-button keys still match official 113 and 115 answers", () => {
  const reference = {
    "113:數學:1": "1", "113:國文:2": "4", "113:英語閱讀:16": "4",
    "113:自然:2": "2", "113:社會:5": "2", "115:數學:3": "3",
    "113:數學:8": "3", "113:國文:6": "4", "113:英語閱讀:19": "1",
    "113:自然:5": "1", "113:社會:13": "3", "115:數學:9": "2",
  };
  const { bank } = openGarden().gardenExam;
  for (const [id, correct] of Object.entries(reference)) {
    assert.equal(bank.find((question) => question.id === id)?.correct, correct, id);
  }
});

test("exam rounds remember earlier opens and avoid repeats until the bank cycles", () => {
  const storage = new Map<string, string>();
  const { bank } = openGarden().gardenExam;
  const seen = new Set<string>();
  let previous = new Set<string>();
  for (let index = 0; index < Math.ceil(bank.length / 6) + 1; index++) {
    const { questions } = openGarden(storage).gardenExam;
    const round = questions();
    assert.equal(round.length, 6);
    assert.equal(new Set(round.map(({ id }) => id)).size, 6);
    assert.equal(round.some(({ id }) => previous.has(id)), false);
    if (index < bank.length / 6) assert.equal(new Set(round.map(({ subject }) => subject)).size, 5);
    const freshCount = round.filter(({ id }) => !seen.has(id)).length;
    assert.equal(freshCount, Math.min(6, bank.length - seen.size));
    previous = new Set(round.map(({ id }) => id));
    for (const { id } of round) seen.add(id);
  }
});

test("exam opponents cannot repeat the first player's items even after the bank cycles", () => {
  const { bank, questions } = openGarden().gardenExam;
  for (let index = 0; index < Math.ceil(bank.length / 6) + 1; index++) questions();
  const first = Array.from(questions(), ({ id }) => id);
  const second = questions(first);
  assert.equal(second.length, 6);
  assert.equal(second.some(({ id }) => first.includes(id)), false);
});

test("all pattern levels generate valid fresh rounds across reloads", () => {
  const storage = new Map<string, string>();
  for (const level of ["easy", "standard", "challenge"]) {
    const seen = new Set<string>();
    for (let round = 0; round < 3; round++) {
      const questions = openGarden(storage).gardenPuzzles.questions(level);
      assert.equal(questions.length, 6);
      assert.equal(questions.filter(({ correct }) => correct === "left").length, 3);
      for (const question of questions) {
        assert.equal(seen.has(question.id), false);
        seen.add(question.id);
        const period = level === "easy" ? 2 : level === "standard" ? 3 : 4;
        assert.ok(question.sequence.every((item, index) => item === question.sequence[index % period]));
        assert.equal(question.choices[question.correct === "left" ? 0 : 1],
          question.sequence[question.sequence.length % period]);
      }
    }
  }
});
