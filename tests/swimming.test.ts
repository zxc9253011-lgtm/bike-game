import assert from "node:assert/strict";
import test from "node:test";
import { PalmCircle } from "../src/lib/swimming.ts";

function point(frame: number, angle: number, radius = 45) {
  return { x: 100 + Math.cos(angle) * radius, y: 100 + Math.sin(angle) * radius, time: frame * 75, hand: 28 };
}

test("counts successive closed circles independently in either direction", () => {
  for (const direction of [-1, 1]) {
    const circle = new PalmCircle();
    let strokes = 0;
    for (let frame = 0; frame <= 60; frame++) {
      if (circle.update(point(frame, direction * frame * Math.PI / 10))) strokes++;
    }
    assert.equal(strokes, 3);
  }
});

test("small jitter and repeated half-circle motions do not register", () => {
  const jitter = new PalmCircle();
  const sway = new PalmCircle();
  for (let frame = 0; frame < 80; frame++) {
    assert.equal(jitter.update(point(frame, frame * Math.PI / 10, 4)), false);
    const tick = frame % 20;
    assert.equal(sway.update(point(frame, Math.min(tick, 20 - tick) * Math.PI / 10)), false);
  }
});

test("tracking gaps and a new race discard partial strokes", () => {
  for (const reset of [false, true]) {
    const circle = new PalmCircle();
    for (let frame = 0; frame < 12; frame++)
      assert.equal(circle.update(point(frame, frame * Math.PI / 10)), false);
    if (reset) circle.reset();
    for (let frame = 12; frame <= 20; frame++)
      assert.equal(circle.update(point(frame + (reset ? 0 : 10), frame * Math.PI / 10)), false);
  }
});
