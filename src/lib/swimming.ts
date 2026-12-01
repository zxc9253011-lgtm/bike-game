type Sample = { x: number; y: number; time: number; hand: number };
const distance = (a: Sample, b: Sample) => Math.hypot(a.x - b.x, a.y - b.y);

export const POOL_METERS = 50;
export const SWIM_LANES = [0, 1, 2] as const;
export const SWIM_LANE_NAMES = ["左道", "中道", "右道"] as const;
export type SwimLane = (typeof SWIM_LANES)[number];
export type SwimHand = "left" | "right";
export type SwimPair<T> = [T, T];

export const SWIM_WALLS: { meters: number; lanes: readonly SwimLane[] }[] = [
  { meters: 12, lanes: [0, 2] },
  { meters: 24.5, lanes: [1] },
  { meters: 37, lanes: [0, 1] },
  { meters: 47, lanes: [1, 2] },
];

export type SwimRacer = {
  meters: number;
  lane: SwimLane;
  strokes: number;
  blocked: boolean;
};

export function createSwimRacers(): SwimPair<SwimRacer> {
  return [
    { meters: 0, lane: 0, strokes: 0, blocked: false },
    { meters: 0, lane: 2, strokes: 0, blocked: false },
  ];
}

export function swimStroke(racer: SwimRacer, hand: SwimHand): SwimRacer {
  if (racer.meters >= POOL_METERS) return racer;
  const nextLane = racer.lane + (hand === "left" ? -1 : 1);
  const lane = SWIM_LANES[nextLane] ?? racer.lane;
  const meters = Math.min(POOL_METERS, racer.meters + STROKE_METERS);
  const blocked = SWIM_WALLS.some((wall) =>
    wall.meters > racer.meters && wall.meters <= meters && wall.lanes.includes(lane),
  );
  return { meters: blocked ? racer.meters : meters, lane, strokes: racer.strokes + 1, blocked };
}
export const STROKE_METERS = 2.5;
export const PALM_GAP_MS = 450;

const MAX_CIRCLE_MS = 5500;
const MIN_CIRCLE_MS = 440;
const MIN_POINTS = 8;

export class PalmCircle {
  private trail: Sample[] = [];
  private lastTracked = -Infinity;

  get path(): readonly Sample[] {
    return this.trail;
  }

  reset() {
    this.trail = [];
    this.lastTracked = -Infinity;
  }

  missing(time: number): boolean {
    if (time - this.lastTracked <= PALM_GAP_MS) return false;
    this.reset();
    return true;
  }

  update(sample: Sample): boolean {
    if (!Number.isFinite(sample.x) || !Number.isFinite(sample.y) ||
        !Number.isFinite(sample.time) || !Number.isFinite(sample.hand) || sample.hand <= 0) {
      return false;
    }
    if (sample.time <= this.lastTracked) return false;
    this.missing(sample.time);
    this.lastTracked = sample.time;
    this.trail = this.trail.filter((point) => sample.time - point.time <= MAX_CIRCLE_MS);

    const previous = this.trail.at(-1);
    if (previous) {
      const moved = distance(previous, sample);
      const scale = (previous.hand + sample.hand) / 2;
      if (moved > scale * Math.min(4, 1.7 + (sample.time - previous.time) / 130)) {
        this.trail = [];
      } else if (moved < scale * 0.09) {
        if (this.trail.length === 1) this.trail[0] = sample;
        return false;
      }
    }
    this.trail.push(sample);

    let minX = sample.x;
    let maxX = sample.x;
    let minY = sample.y;
    let maxY = sample.y;
    let totalHand = sample.hand;
    for (let start = this.trail.length - 2; start >= 0; start--) {
      const first = this.trail[start];
      const count = this.trail.length - start;
      minX = Math.min(minX, first.x);
      maxX = Math.max(maxX, first.x);
      minY = Math.min(minY, first.y);
      maxY = Math.max(maxY, first.y);
      totalHand += first.hand;
      if (count < MIN_POINTS || sample.time - first.time < MIN_CIRCLE_MS) continue;

      const hand = totalHand / count;
      const width = maxX - minX;
      const height = maxY - minY;
      const shortSide = Math.min(width, height);
      if (shortSide < hand * 1.05 || shortSide < Math.max(width, height) * 0.34 ||
          distance(first, sample) > Math.max(hand * 0.8, shortSide * 0.53)) continue;

      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      let rotation = 0;
      let travel = 0;
      let lastAngle = Math.atan2((first.y - cy) / height, (first.x - cx) / width);
      for (let index = start + 1; index < this.trail.length; index++) {
        const point = this.trail[index];
        const nx = (point.x - cx) / width;
        const ny = (point.y - cy) / height;
        const angle = Math.atan2(ny, nx);
        const change = Math.atan2(Math.sin(angle - lastAngle), Math.cos(angle - lastAngle));
        if (Math.hypot(nx, ny) < 0.19 || Math.abs(change) > Math.PI * 0.64) {
          travel = Infinity;
          break;
        }
        rotation += change;
        travel += Math.abs(change);
        lastAngle = angle;
      }
      if (Math.abs(rotation) >= 5.6 && Math.abs(rotation) >= travel * 0.85) {
        this.trail = [sample];
        return true;
      }
    }
    return false;
  }
}
