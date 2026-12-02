import assert from "node:assert/strict";
import test from "node:test";
import { evaluateMarketAnswer, marketQuestions, type MarketLevel } from "../src/lib/market.ts";
import { MarketCalibration, MarketHold, seatedHands, type Lift } from "../src/lib/marketMotion.ts";
import type { PosePoint } from "../src/lib/motion.ts";

test("seated calibration learns two attainable lift heights without tracking legs", () => {
  const down: Lift = [-0.65, -0.58];
  const detector = new MarketCalibration();
  let time = 0;
  function frames(lifts: Lift | null) {
    for (let sample = 0; sample < 6; sample++) {
      detector.update(lifts, time);
      time += 110;
    }
  }
  frames(down);
  assert.equal(detector.step, "left");
  frames([-0.4, -0.58]);
  assert.equal(detector.step, "lowerLeft");
  frames(down);
  assert.equal(detector.step, "right");
  frames([-0.65, -0.15]);
  assert.equal(detector.step, "lowerRight");
  frames(down);
  assert.equal(detector.step, "done");
  assert.equal(detector.gesture, "down");
  detector.update([-0.48, -0.58], time += 100);
  assert.equal(detector.gesture, "left");
  detector.update([-0.48, -0.24], time += 100);
  assert.equal(detector.gesture, "both");
  detector.update(down, time += 100);
  assert.equal(detector.gesture, "down");
  detector.update(null, time += 100);
  assert.equal(detector.gesture, "missing");
  detector.update([-0.65, -0.24], time += 100);
  assert.equal(detector.gesture, "right");
});

test("shoulder-relative tracking respects natural left and right in an unmirrored camera frame", () => {
  const points: PosePoint[] = [];
  points[11] = { x: .62, y: .36, z: 0, visibility: .95 };
  points[12] = { x: .38, y: .36, z: 0, visibility: .95 };
  points[15] = { x: .62, y: .48, z: 0, visibility: .95 };
  points[16] = { x: .38, y: .64, z: 0, visibility: .95 };
  const lifts = seatedHands(points, 4 / 3);
  assert.ok(lifts && lifts[0] > lifts[1]);
  points[16].visibility = .2;
  assert.equal(seatedHands(points, 4 / 3), null);
});

test("one-second holds cancel on loss or both hands and require release between submissions", () => {
  const hold = new MarketHold();
  hold.update("down", 100);
  assert.equal(hold.update("down", 245).released, true);
  assert.equal(hold.update("left", 300).side, "left");
  assert.equal(hold.update("left", 750).progress, .45);
  assert.equal(hold.update("both", 850).progress, 0);
  hold.update("left", 950);
  assert.equal(hold.update("missing", 1400).submit, null);
  hold.update("left", 1500);
  assert.equal(hold.update("left", 2000).submit, null);
  assert.equal(hold.update("left", 2500).submit, "left");
  for (const now of [2600, 3100, 3600, 4100])
    assert.equal(hold.update("left", now).submit, null);
  hold.update("down", 4200);
  assert.equal(hold.update("down", 4350).released, true);
  hold.update("right", 4400);
  assert.equal(hold.update("right", 4900).submit, null);
  assert.equal(hold.update("right", 5400).submit, "right");
});

test("each difficulty has six questions, the assigned memory load, and a fixed-pair rule change", () => {
  for (const [level, expected] of [["easy", 1], ["standard", 2], ["advanced", 3]] as [MarketLevel, number][]) {
    const questions = marketQuestions(level);
    assert.equal(questions.length, 6);
    assert.equal(questions[0].list?.length, expected);
    assert.equal(questions[1].list?.length, level === "advanced" ? undefined : expected);
    assert.deepEqual(questions[4].cards, questions[5].cards);
    assert.notEqual(questions[4].correct, questions[5].correct);
    assert.equal(questions[5].switchRule, true);
  }
  assert.equal(marketQuestions("standard", true).length, 2);
});

test("wrong answers show one hint before revealing and track the attempt that succeeded", () => {
  const question = marketQuestions("standard")[0];
  assert.equal(evaluateMarketAnswer(question, "left", 0).outcome, "first");
  assert.deepEqual(evaluateMarketAnswer(question, "right", 0), {
    correct: false, outcome: null, message: question.hint,
  });
  assert.equal(evaluateMarketAnswer(question, "left", 1).outcome, "hinted");
  assert.equal(evaluateMarketAnswer(question, "right", 1).outcome, "revealed");
});
