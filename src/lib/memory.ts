export const levels = {
  easy: { name: "入門", pairs: 3 },
  standard: { name: "標準", pairs: 4 },
  challenge: { name: "挑戰", pairs: 6 },
} as const;

const tokens = ["sunflower", "tulip", "butterfly", "watering-can", "leaf", "ladybug"] as const;

export type MemoryLevel = keyof typeof levels;
export type MemoryToken = (typeof tokens)[number];

export type MemoryState = {
  readonly cards: readonly MemoryToken[];
  readonly matched: readonly number[];
  readonly exposed: readonly number[];
  readonly turn: 0 | 1;
  readonly scores: readonly [number, number];
  readonly attempts: number;
  readonly cursor: number;
  readonly duel: boolean;
};

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}

export function createGame(level: MemoryLevel, duel = false, random = Math.random): MemoryState {
  const chosen = shuffle(tokens, random).slice(0, levels[level].pairs);
  return {
    cards: shuffle([...chosen, ...chosen], random),
    matched: [],
    exposed: [],
    turn: 0,
    scores: [0, 0],
    attempts: 0,
    cursor: 0,
    duel,
  };
}

export function flip(state: MemoryState, index: number): MemoryState {
  if (state.exposed.length >= 2 || !Number.isInteger(index) || index < 0 ||
      index >= state.cards.length || state.matched.includes(index) || state.exposed.includes(index)) {
    return state;
  }
  return { ...state, cursor: index, exposed: [...state.exposed, index] };
}

export function settle(state: MemoryState): MemoryState {
  if (state.exposed.length !== 2) return state;

  const [first, second] = state.exposed;
  const attempts = state.attempts + 1;
  if (state.cards[first] === state.cards[second]) {
    const scores: [number, number] = [...state.scores];
    scores[state.turn]++;
    return { ...state, matched: [...state.matched, first, second], exposed: [], scores, attempts };
  }

  const turn = state.duel ? (state.turn === 0 ? 1 : 0) : state.turn;
  return { ...state, exposed: [], turn, attempts };
}

export function move(state: MemoryState, direction: 1 | -1): MemoryState {
  if (state.exposed.length >= 2 || state.matched.length === state.cards.length) return state;

  const count = state.cards.length;
  let index = state.cursor;
  for (let step = 0; step < count; step++) {
    index = (index + direction + count) % count;
    if (!state.matched.includes(index) && !state.exposed.includes(index)) {
      return index === state.cursor ? state : { ...state, cursor: index };
    }
  }
  return state;
}
