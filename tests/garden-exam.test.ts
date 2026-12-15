import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

type ExamQuestion = {
  subject: string;
  prompt: string;
  choices: string[];
  correct: string;
  explanation: string;
  source: { label: string; url: string };
};
const window = {} as { gardenExam: { questions: (player: number) => ExamQuestion[] } };
runInNewContext(readFileSync(new URL("../public/garden/exam.js", import.meta.url), "utf8"), { window });

test("both players receive six distinct official questions across the five subjects", () => {
  const first = window.gardenExam.questions(0);
  const second = window.gardenExam.questions(1);
  for (const items of [first, second]) {
    assert.equal(items.length, 6);
    assert.deepEqual([...new Set(items.map(({ subject }) => subject))].sort(),
      ["國文", "數學", "社會", "自然", "英語閱讀"]);
    for (const question of items) {
      assert.equal(new Set(question.choices).size, 4);
      assert.ok(question.prompt && question.explanation);
      assert.match(question.source.url, /^https:\/\/cap\.rcpet\.edu\.tw\/exam\/11[35]\/11[35]exam\.html$/);
    }
  }
  assert.equal(new Set([...first, ...second].map((question) => question.source.label)).size, 12);
});

test("the four-button keys match the official 113 and 115 answer sheets", () => {
  assert.deepEqual(Array.from(window.gardenExam.questions(0), (question) => question.correct),
    ["1", "4", "4", "2", "2", "3"]);
  assert.deepEqual(Array.from(window.gardenExam.questions(1), (question) => question.correct),
    ["3", "4", "1", "1", "3", "2"]);
});
