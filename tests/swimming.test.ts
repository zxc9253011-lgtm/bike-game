import assert from "node:assert/strict";
import test from "node:test";
import { createSwimRacers, PalmCircle, SWIM_DISTANCES, STROKE_METERS, swimStroke } from "../src/lib/swimming.ts";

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

test("a slow circle survives short landmark gaps and lower frame rates", () => {
  const circle = new PalmCircle();
  let strokes = 0;
  for (let frame = 0; frame <= 24; frame++) {
    const time = frame * 210;
    if (frame === 7 || frame === 18) {
      assert.equal(circle.missing(time), false);
      continue;
    }
    const angle = frame * Math.PI / 12;
    if (circle.update({ x: 110 + 31 * Math.cos(angle), y: 90 + 16 * Math.sin(angle), time, hand: 26 })) strokes++;
  }
  assert.equal(strokes, 1);
});

test("running-like bobbing with slight lateral sway never scores", () => {
  const circle = new PalmCircle();
  for (let frame = 0; frame < 160; frame++) {
    const phase = frame * 0.38;
    assert.equal(circle.update({
      x: 100 + 7 * Math.cos(phase * 0.5),
      y: 100 + 46 * Math.sin(phase),
      time: frame * 65,
      hand: 24,
    }), false);
  }
});

test("every stroke advances the swimmer until the chosen finish distance", () => {
  for (const distance of SWIM_DISTANCES) {
    const [start, opponent] = createSwimRacers();
    let racer = start;
    for (let stroke = 1; stroke <= distance / STROKE_METERS; stroke++) {
      racer = swimStroke(racer, distance);
      assert.deepEqual(racer, { meters: stroke * STROKE_METERS, strokes: stroke });
    }
    assert.equal(swimStroke(racer, distance), racer);
    assert.deepEqual(opponent, { meters: 0, strokes: 0 });
  }
});
