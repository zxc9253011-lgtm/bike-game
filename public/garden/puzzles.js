(() => {
const GARDEN_LEVELS = { easy: "入門", standard: "標準", challenge: "挑戰" };

const gardenTokens = {
  sunflower: { name: "向日葵" },
  tulip: { name: "鬱金香" },
  butterfly: { name: "蝴蝶" },
  "watering-can": { name: "澆水壺" },
  leaf: { name: "葉子" },
  ladybug: { name: "瓢蟲" },
};

const palettes = [
  [
    ["sunflower", "tulip", "butterfly"],
    ["leaf", "watering-can", "ladybug"],
    ["ladybug", "butterfly", "sunflower"],
    ["tulip", "leaf", "watering-can"],
    ["butterfly", "sunflower", "leaf"],
    ["watering-can", "ladybug", "tulip"],
  ],
  [
    ["tulip", "butterfly", "leaf"],
    ["butterfly", "leaf", "watering-can"],
    ["leaf", "ladybug", "tulip"],
    ["ladybug", "watering-can", "sunflower"],
    ["watering-can", "sunflower", "butterfly"],
    ["sunflower", "ladybug", "tulip"],
  ],
];

// The two players use the same structures but different pictures. Each
// sequence shows two full repetitions before the final partial repetition.
const patterns = {
  easy: [
    { motif: [0, 1], extra: 0 },
    { motif: [0, 1], extra: 1 },
    { motif: [0, 1], extra: 0 },
    { motif: [0, 1], extra: 1 },
    { motif: [0, 1], extra: 0 },
    { motif: [0, 1], extra: 1 },
  ],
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

const firstPlayerSides = ["left", "right", "right", "left", "right", "left"];

function gardenQuestions(level, player = 0) {
  return patterns[level].map(({ motif: slots, extra }, index) => {
    const palette = palettes[player][index];
    const motif = slots.map((slot) => palette[slot]);
    const sequence = [...motif, ...motif, ...motif.slice(0, extra)];
    const answer = motif[extra];
    const distractor = answer === palette[0] ? palette[1] : palette[0];
    const firstSide = firstPlayerSides[index];
    const correct = player === 0 ? firstSide : firstSide === "left" ? "right" : "left";
    const group = motif.map((token) => gardenTokens[token].name).join("、");

    return {
      sequence,
      choices: correct === "left" ? [answer, distractor] : [distractor, answer],
      correct,
      explanation: `「${group}」一組一組重複，下一張是${gardenTokens[answer].name}。`,
    };
  });
}

window.gardenPuzzles = { levels: GARDEN_LEVELS, tokens: gardenTokens, questions: gardenQuestions };
})();
