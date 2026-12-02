import type { MarketSide } from "./marketMotion";

export const MARKET_LEVELS = { easy: "入門", standard: "標準", advanced: "進階", challenge: "挑戰" };
export type MarketLevel = keyof typeof MARKET_LEVELS;
export const goods = {
  banana: { name: "香蕉", price: 35 },
  egg: { name: "雞蛋", price: 60 },
  tofu: { name: "豆腐", price: 40 },
  grape: { name: "葡萄", price: 80 },
  greens: { name: "青菜", price: 30 },
  carrot: { name: "紅蘿蔔", price: 45 },
  apple: { name: "蘋果", price: 55 },
  orange: { name: "柳橙", price: 40 },
};
export type Good = keyof typeof goods;

export type MarketQuestion = {
  round: "記住要買什麼" | "照條件買菜" | "老闆換規則了" | "示範";
  prompt: string;
  cards: [Good, Good];
  correct: MarketSide;
  hint: string;
  reason: string;
  list?: Good[];
  switchRule?: boolean;
};

export function marketQuestions(level: MarketLevel, practice = false, secondPlayer = false): MarketQuestion[] {
  const memory = (cards: [Good, Good], correct: MarketSide, list?: Good[]): MarketQuestion => {
    const name = goods[cards[correct === "left" ? 0 : 1]].name;
    return {
      round: "記住要買什麼", prompt: "哪一樣在剛才的購物清單上？",
      cards, correct, list,
      hint: "想一想清單上的品名，再選一樣。",
      reason: `${name}在剛才的購物清單上。`,
    };
  };
  const conditions = (
    prompt: string, cards: [Good, Good], correct: MarketSide, hint: string, reason: string,
    round: MarketQuestion["round"] = "照條件買菜", switchRule = false,
  ): MarketQuestion => ({ round, prompt, cards, correct, hint, reason, switchRule });

  if (practice) return [
    conditions("請選香蕉", ["banana", "tofu"], "left", "找一找黃色的水果。", "左邊是香蕉。", "示範"),
    conditions("請選雞蛋", ["greens", "egg"], "right", "找一找有蛋殼的商品。", "右邊是雞蛋。", "示範"),
  ];
  if (level === "challenge") {
    const orderQuestion = (cards: [Good, Good], correct: MarketSide, reason: string): MarketQuestion => ({
      round: "記住要買什麼", prompt: "哪一樣比較早出現在購物清單？",
      cards, correct, hint: "兩樣都在清單上，回想它們出現的先後順序。", reason,
    });
    const rule = "老闆換規則了";
    if (secondPlayer) return [
      memory(["carrot", "greens"], "left", ["apple", "carrot", "tofu", "grape"]),
      orderQuestion(["apple", "tofu"], "left", "蘋果排第一，豆腐排第三。"),
      conditions("請選 35 元以上、60 元以內比較貴的水果", ["banana", "apple"], "right",
        "兩樣都在預算範圍內，再比價格。", "蘋果 55 元，高於香蕉 35 元。"),
      conditions("請選超過 35 元、50 元以內的水果", ["orange", "grape"], "left",
        "找同時超過下限、又符合上限的商品。", "柳橙 40 元，符合兩個條件。"),
      conditions("請選 50 元以內的蔬菜", ["apple", "greens"], "right",
        "先找蔬菜，再核對價格。", "青菜是蔬菜，價格是 30 元。", rule),
      conditions("改選超過 50 元的水果", ["apple", "greens"], "left",
        "這一次要找水果，也要比 50 元貴。", "蘋果是水果，價格是 55 元。", rule, true),
    ];
    return [
      memory(["tofu", "egg"], "right", ["banana", "egg", "orange", "greens"]),
      orderQuestion(["orange", "banana"], "right", "香蕉排第一，柳橙排第三。"),
      conditions("請選 35 元以上、60 元以內比較便宜的水果", ["orange", "apple"], "left",
        "兩樣都在預算範圍內，再比價格。", "柳橙 40 元，低於蘋果 55 元。"),
      conditions("請選超過 35 元、50 元以內的蔬菜", ["greens", "carrot"], "right",
        "找同時超過下限、又符合上限的商品。", "紅蘿蔔 45 元，符合兩個條件。"),
      conditions("請選 50 元以內的蔬菜", ["carrot", "grape"], "left",
        "先找蔬菜，再核對價格。", "紅蘿蔔是蔬菜，價格是 45 元。", rule),
      conditions("改選超過 50 元的水果", ["carrot", "grape"], "right",
        "這一次要找水果，也要比 50 元貴。", "葡萄是水果，價格是 80 元。", rule, true),
    ];
  }

  if (secondPlayer) {
    const pair: [Good, Good] = level === "advanced" ? ["greens", "tofu"] : ["grape", "banana"];
    const rule = "老闆換規則了";
    return [
      memory(["orange", "tofu"], "right", level === "easy" ? ["tofu"]
        : level === "standard" ? ["tofu", "apple"] : ["carrot", "tofu", "grape"]),
      memory(["grape", "orange"], "left", level === "easy" ? ["grape"]
        : level === "standard" ? ["grape", "carrot"] : undefined),
      level === "easy"
        ? conditions("請買水果", ["orange", "egg"], "left", "想一想哪樣是水果。", "柳橙是水果。")
        : conditions("請買 50 元以內的水果", ["orange", "apple"], "left",
            "兩樣都是水果，再比較價格。", "柳橙 40 元，符合 50 元以內。"),
      level === "easy"
        ? conditions("請買比較便宜的商品", ["carrot", "tofu"], "right", "比較兩張卡片上的價格。", "豆腐 40 元，比紅蘿蔔便宜。")
        : conditions("請買 50 元以內的蔬菜", ["egg", "greens"], "right",
            "先看商品種類，再看價格。", "青菜是蔬菜，30 元也符合預算。"),
      level === "advanced"
        ? conditions("請選比較貴的商品", pair, "right", "比較兩個價格。", "豆腐 40 元，比青菜貴。", rule)
        : conditions("請選比較便宜的商品", pair, "right", "比較兩個價格。", "香蕉 35 元，比葡萄便宜。", rule),
      level === "advanced"
        ? conditions("改選蔬菜", pair, "left", "這一題看商品的種類。", "青菜是蔬菜。", rule, true)
        : conditions("改選比較貴的商品", pair, "left", "這一題請找價格較高的商品。", "葡萄 80 元，比香蕉貴。", rule, true),
    ];
  }

  const pair: [Good, Good] = level === "advanced" ? ["tofu", "carrot"] : ["greens", "egg"];
  const priceSwitch = "老闆換規則了";
  return [
    memory(["egg", "tofu"], "left", level === "easy" ? ["egg"]
      : level === "standard" ? ["banana", "egg"] : ["banana", "egg", "orange"]),
    memory(["carrot", "orange"], "right", level === "easy" ? ["orange"]
      : level === "standard" ? ["orange", "greens"] : undefined),
    level === "easy"
      ? conditions("請買水果", ["tofu", "grape"], "right", "想一想哪樣是水果。", "葡萄是水果。")
      : conditions("請買 50 元以內的水果", ["grape", "banana"], "right",
          "兩樣都是水果，再比較價格。", "香蕉 35 元，符合 50 元以內。"),
    level === "easy"
      ? conditions("請買比較便宜的商品", ["greens", "egg"], "left", "比較兩張卡片上的價格。", "青菜 30 元，比雞蛋便宜。")
      : conditions(level === "advanced" ? "請買 50 元以內的蔬菜" : "請買 50 元以內的水果",
          level === "advanced" ? ["carrot", "apple"] : ["orange", "apple"], "left",
          "先看商品種類，再看價格。",
          level === "advanced" ? "紅蘿蔔是蔬菜，45 元也符合預算。" : "柳橙 40 元，符合 50 元以內。"),
    conditions("請選比較便宜的商品", pair, "left", "比較兩個價格。",
      level === "advanced" ? "豆腐 40 元，比紅蘿蔔便宜。" : "青菜 30 元，比雞蛋便宜。", priceSwitch),
    conditions(level === "advanced" ? "改選蔬菜" : "改選比較貴的商品", pair, "right",
      level === "advanced" ? "這一題看商品的種類。" : "這一題請找價格較高的商品。",
      level === "advanced" ? "紅蘿蔔是蔬菜。" : "雞蛋 60 元，比青菜貴。", priceSwitch, true),
  ];
}

export type MarketOutcome = "first" | "hinted" | "revealed";
export type MarketResult = { outcome: MarketOutcome; assisted: boolean };

export function evaluateMarketAnswer(question: MarketQuestion, choice: MarketSide, attempt: number) {
  const correct = choice === question.correct;
  const outcome: MarketOutcome | null = correct ? (attempt === 0 ? "first" : "hinted")
    : attempt === 0 ? null : "revealed";
  return { correct, outcome, message: outcome ? question.reason : question.hint };
}

export function marketScore(results: readonly MarketResult[], camera: boolean): number {
  return results.reduce((score, result) => {
    if (camera && result.assisted) return score;
    return score + (result.outcome === "first" ? 2 : result.outcome === "hinted" ? 1 : 0);
  }, 0);
}
