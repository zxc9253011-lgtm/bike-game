(() => {
  "use strict";

  const levels = { easy: "入門", standard: "標準", challenge: "挑戰" };
  const tokens = {
    sunflower: { name: "向日葵" },
    tulip: { name: "鬱金香" },
    butterfly: { name: "蝴蝶" },
    "watering-can": { name: "澆水壺" },
    leaf: { name: "楓葉" },
    ladybug: { name: "瓢蟲" },
  };

  // Each puzzle shows two complete copies of the motif, followed by
  // any partial copy. The motifs have no shorter repeating period.
  const patterns = {
    easy: [{ motif: [0, 1], extra: 0 }, { motif: [0, 1], extra: 1 }],
    standard: [
      { motif: [0, 0, 1], extra: 0 },
      { motif: [0, 1, 2], extra: 2 },
      { motif: [0, 1, 1], extra: 1 },
      { motif: [0, 0, 1], extra: 2 },
      { motif: [0, 1, 2], extra: 1 },
      { motif: [0, 1, 1], extra: 0 },
    ],
    challenge: [
      { motif: [0, 1, 0, 2], extra: 1 },
      { motif: [0, 0, 1, 1], extra: 0 },
      { motif: [0, 1, 1, 2], extra: 1 },
      { motif: [0, 1, 2, 1], extra: 0 },
      { motif: [0, 1, 1, 0], extra: 1 },
      { motif: [0, 0, 1, 2], extra: 0 },
    ],
  };

  const { drawRound, roundSize } = window.gardenDraw;
  const pictures = Object.keys(tokens);
  const palettes = pictures.flatMap((first) =>
    pictures.filter((second) => second !== first).flatMap((second) =>
      pictures.filter((third) => third !== first && third !== second)
        .map((third) => [first, second, third])));
  const banks = new Map();

  function bankFor(level) {
    if (banks.has(level)) return banks.get(level);
    const bank = new Map();
    for (const { motif: slots, extra } of patterns[level]) {
      for (const palette of palettes) {
        const motif = slots.map((slot) => palette[slot]);
        const sequence = [...motif, ...motif, ...motif.slice(0, extra)];
        const id = sequence.join(",");
        if (bank.has(id)) continue;
        const answer = motif[extra];
        const distractor = answer === palette[0] ? palette[1] : palette[0];
        const group = motif.map((token) => tokens[token].name).join("、");
        bank.set(id, {
          id, sequence, answer, distractor,
          explanation: "「" + group + "」一組一組重複，下一張是" + tokens[answer].name + "。",
        });
      }
    }
    const items = [...bank.values()];
    banks.set(level, items);
    return items;
  }

  function questions(level, excluded = []) {
    const sides = Array.from({ length: roundSize }, (_, index) => index % 2 ? "right" : "left");
    for (let index = sides.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [sides[index], sides[swap]] = [sides[swap], sides[index]];
    }
    return drawRound("pattern:" + level, bankFor(level), excluded).map(({ answer, distractor, ...question }, index) => ({
      ...question,
      choices: sides[index] === "left" ? [answer, distractor] : [distractor, answer],
      correct: sides[index],
    }));
  }

  window.gardenPuzzles = { levels, tokens, questions };
})();
