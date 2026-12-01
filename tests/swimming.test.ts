import assert from "node:assert/strict";
import test from "node:test";
import { createSwimRacers, PalmCircle, POOL_METERS, SWIM_LANES, SWIM_WALLS, swimStroke, type SwimRacer } from "../src/lib/swimming.ts";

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

test("a directional stroke stays in bounds and cannot pass a wall in its lane", () => {
  const [left, right] = createSwimRacers();
  assert.equal(swimStroke(left, "left").lane, 0);
  assert.equal(swimStroke(right, "right").lane, 2);
  const nearWall = { ...left, meters: 10, strokes: 4 };
  const stopped = swimStroke(nearWall, "left");
  assert.deepEqual(stopped, { meters: 10, lane: 0, strokes: 5, blocked: true });
  assert.deepEqual(swimStroke(stopped, "right"), { meters: 12.5, lane: 1, strokes: 6, blocked: false });
});

test("both start lanes have a route through all walls and finish at 50 meters", () => {
  for (const start of createSwimRacers()) {
    let states = new Map<string, SwimRacer>();
    states.set(`${start.meters}:${start.lane}`, start);
    for (let step = 0; step < 26; step++) {
      const next = new Map<string, SwimRacer>();
      for (const racer of states.values()) {
        for (const hand of ["left", "right"] as const) {
          const after = swimStroke(racer, hand);
          next.set(`${after.meters}:${after.lane}`, after);
        }
      }
      states = next;
    }
    const finisher = [...states.values()].find((racer) => racer.meters === POOL_METERS);
    assert.ok(finisher);
    assert.equal(swimStroke(finisher, "left"), finisher);
    assert.ok(SWIM_WALLS.every((wall) => wall.lanes.length < SWIM_LANES.length));
  }
});
