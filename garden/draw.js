(() => {
  "use strict";

  const roundSize = 6;
  const historyByDeck = new Map();
  const storagePrefix = "forest-pedal:garden:questions:";

  function readHistory(deck, ids) {
    let stored = historyByDeck.get(deck) ?? [];
    try {
      const saved = JSON.parse(window.localStorage.getItem(storagePrefix + deck));
      if (Array.isArray(saved)) stored = saved;
    } catch {
      // Play can continue in memory when the browser blocks storage.
    }
    return [...new Set(stored.filter((id) => ids.has(id)))];
  }

  function saveHistory(deck, history) {
    historyByDeck.set(deck, history);
    try {
      window.localStorage.setItem(storagePrefix + deck, JSON.stringify(history));
    } catch {
      // The current page still remembers its own rounds.
    }
  }

  function drawRound(deck, bank, excluded = []) {
    const history = readHistory(deck, new Set(bank.map(({ id }) => id)));
    const used = new Set(history);
    const reserved = new Set(excluded);
    const available = bank.filter(({ id }) => !reserved.has(id));
    const byId = new Map(available.map((question) => [question.id, question]));
    const fresh = available.filter(({ id }) => !used.has(id));
    const round = [];
    const subjects = new Map();

    // Select never-dealt questions first. When possible, cover a different
    // subject before drawing a second question from a subject already chosen.
    while (round.length < roundSize && fresh.length) {
      const stock = new Map();
      for (const { subject } of fresh) stock.set(subject, (stock.get(subject) ?? 0) + 1);
      let least = Infinity;
      let biggestStock = 0;
      const candidates = [];
      for (const [index, question] of fresh.entries()) {
        const count = subjects.get(question.subject) ?? 0;
        const remaining = stock.get(question.subject);
        if (count < least || (count === least && remaining > biggestStock)) {
          least = count;
          biggestStock = remaining;
          candidates.length = 0;
        }
        if (count === least && remaining === biggestStock) candidates.push(index);
      }
      const index = candidates[Math.floor(Math.random() * candidates.length)];
      const [question] = fresh.splice(index, 1);
      round.push(question);
      subjects.set(question.subject, (subjects.get(question.subject) ?? 0) + 1);
    }

    // Once all eligible questions have been seen, cycle through the oldest
    // ones so a reload or a new round never simply replays the last draw.
    for (const id of history) {
      if (round.length === roundSize) break;
      const question = byId.get(id);
      if (question) round.push(question);
    }

    const drawn = new Set(round.map(({ id }) => id));
    saveHistory(deck, [...history.filter((id) => !drawn.has(id)), ...drawn]);
    return round;
  }

  window.gardenDraw = { drawRound, roundSize };
})();
