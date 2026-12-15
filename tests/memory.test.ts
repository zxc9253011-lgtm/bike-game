import assert from "node:assert/strict";
import test from "node:test";
import { createGame, flip, levels, move, settle, type MemoryLevel, type MemoryState } from "../src/lib/memory.ts";

function deck(duel = false): MemoryState {
  return {
    ...createGame("easy", duel),
    cards: ["sunflower", "tulip", "sunflower", "butterfly", "tulip", "butterfly"],
  };
}

test("all levels shuffle a deck with exactly two copies of each chosen picture", () => {
  const counts = { easy: 3, standard: 4, challenge: 6 };
  for (const level of Object.keys(counts) as MemoryLevel[]) {
    const game = createGame(level, true, () => 0.25);
    const pictures = new Set(game.cards);
    assert.equal(levels[level].pairs, counts[level]);
    assert.equal(pictures.size, counts[level]);
    assert.equal(game.cards.length, counts[level] * 2);
    for (const picture of pictures) {
      assert.equal(game.cards.filter((card) => card === picture).length, 2);
    }
    assert.deepEqual(game, createGame(level, true, () => 0.25));
    assert.equal(game.turn, 0);
    assert.equal(game.attempts, 0);
    assert.equal(game.duel, true);
  }
});

test("flips cannot reveal invalid, already exposed, or matched cards or a third card", () => {
  const game = deck();
  for (const index of [-1, 6, 1.5, NaN]) assert.equal(flip(game, index), game);
  assert.equal(settle(game), game);

  const first = flip(game, 0);
  assert.deepEqual(first.exposed, [0]);
  assert.equal(settle(first), first);
  assert.equal(flip(first, 0), first);

  const second = flip(first, 2);
  assert.equal(second.cursor, 2);
  assert.deepEqual(second.exposed, [0, 2]);
  assert.equal(flip(second, 1), second);
  assert.equal(move(second, 1), second);
  assert.equal(second.attempts, 0);

  const matched = settle(second);
  assert.deepEqual(matched.matched, [0, 2]);
  assert.equal(flip(matched, 0), matched);
  assert.equal(matched.attempts, 1);
});

test("in two-player mode a miss passes the turn and a match scores for the current player", () => {
  const game = deck(true);
  const missed = settle(flip(flip(game, 0), 1));
  assert.equal(missed.turn, 1);
  assert.deepEqual(missed.scores, [0, 0]);
  assert.deepEqual(missed.exposed, []);
  assert.deepEqual(missed.matched, []);
  assert.equal(missed.attempts, 1);

  const matched = settle(flip(flip(missed, 3), 5));
  assert.equal(matched.turn, 1);
  assert.deepEqual(matched.scores, [0, 1]);
  assert.deepEqual(matched.matched, [3, 5]);
  assert.equal(matched.attempts, 2);

  const secondMiss = settle(flip(flip(matched, 0), 1));
  assert.equal(secondMiss.turn, 0);
  assert.deepEqual(secondMiss.scores, [0, 1]);
  assert.equal(secondMiss.attempts, 3);
});

test("moving wraps and skips matched or exposed cards", () => {
  const initial = deck();
  assert.equal(move(initial, -1).cursor, 5);
  assert.equal(move(move(initial, -1), 1).cursor, 0);

  const matched = settle(flip(flip(initial, 0), 2));
  assert.equal(move(matched, -1).cursor, 1);
  const exposed = flip(matched, 1);
  assert.equal(move(exposed, -1).cursor, 5);
  assert.equal(move(exposed, 1).cursor, 3);
});

test("playing leaves earlier states unchanged and solved boards ignore input", () => {
  const initial = deck();
  for (const items of [initial.cards, initial.matched, initial.exposed, initial.scores]) Object.freeze(items);
  Object.freeze(initial);

  const missed = settle(flip(flip(initial, 0), 1));
  assert.equal(missed.turn, 0);
  const first = settle(flip(flip(missed, 0), 2));
  const second = settle(flip(flip(first, 1), 4));
  const finished = settle(flip(flip(second, 3), 5));

  assert.deepEqual(initial.matched, []);
  assert.deepEqual(initial.exposed, []);
  assert.deepEqual(initial.scores, [0, 0]);
  assert.deepEqual(first.matched, [0, 2]);
  assert.deepEqual(first.scores, [1, 0]);
  assert.deepEqual(finished.scores, [3, 0]);
  assert.equal(finished.attempts, 4);
  assert.equal(move(finished, 1), finished);
  assert.equal(flip(finished, 3), finished);
  assert.equal(settle(finished), finished);
});
