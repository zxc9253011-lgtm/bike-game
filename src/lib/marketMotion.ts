import type { PosePoint } from "./motion";

export type MarketSide = "left" | "right";
export type MarketGesture = MarketSide | "down" | "both" | "missing";
export type CalibrationStep = "rest" | "left" | "lowerLeft" | "right" | "lowerRight" | "done";
export type Lift = [number, number];

export const MAX_MARKET_GAP_MS = 650;
export const MARKET_HOLD_MS = 1000;

export function seatedHands(points: PosePoint[] | undefined, aspect: number): Lift | null {
  const leftShoulder = points?.[11];
  const rightShoulder = points?.[12];
  const leftWrist = points?.[15];
  const rightWrist = points?.[16];
  if (!leftShoulder || !rightShoulder || !leftWrist || !rightWrist) return null;
  if ([leftShoulder, rightShoulder, leftWrist, rightWrist].some((point) =>
    (point.visibility ?? 0) < 0.5 || !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) || point.x < 0.01 || point.x > 0.99 ||
    point.y < 0.01 || point.y > 0.99)) return null;

  const center = (leftShoulder.x + rightShoulder.x) / 2;
  const scale = Math.abs(leftShoulder.x - rightShoulder.x) * aspect;
  if (center < 0.23 || center > 0.77 || !Number.isFinite(scale) || scale < 0.13) return null;
  // Pose indices describe anatomical left/right. Mirroring is for display only.
  return [
    (leftShoulder.y - leftWrist.y) / scale,
    (rightShoulder.y - rightWrist.y) / scale,
  ];
}

function handGesture(left: boolean, right: boolean): MarketGesture {
  return left && right ? "both" : left ? "left" : right ? "right" : "down";
}

export class MarketCalibration {
  step: CalibrationStep = "rest";
  gesture: MarketGesture = "missing";
  private baseline: Lift = [0, 0];
  private thresholds: Lift = [0.12, 0.12];
  private candidate: { at: number; sum: Lift; count: number } | null = null;
  private lastAt = -Infinity;
  private raised = [false, false];

  update(lift: Lift | null, now: number) {
    if (!lift || now - this.lastAt > MAX_MARKET_GAP_MS) {
      this.candidate = null;
      this.raised = [false, false];
    }
    this.lastAt = now;
    if (!lift) {
      this.gesture = "missing";
      return;
    }

    const gains = lift.map((value, index) => value - this.baseline[index]);
    if (this.step === "rest") {
      this.gesture = handGesture(lift[0] > -0.12, lift[1] > -0.12);
      // Begin with hands comfortably below their own shoulders.
      if (this.gesture !== "down") {
        this.candidate = null;
        return;
      }
      const average = this.stable(lift, now, 400);
      if (average) {
        this.baseline = average;
        this.step = "left";
      }
      return;
    }

    this.raised = gains.map((gain, index) =>
      gain >= this.thresholds[index] * (this.raised[index] ? 0.66 : 1));
    this.gesture = handGesture(this.raised[0], this.raised[1]);
    if (this.step === "done") return;

    const expected = this.step === "left" || this.step === "right" ? this.step : "down";
    if (this.gesture !== expected) {
      this.candidate = null;
      return;
    }
    const average = this.stable([gains[0], gains[1]], now, 280);
    if (!average) return;
    if (this.step === "left") {
      this.thresholds[0] = Math.max(0.085, average[0] * 0.55);
      this.step = "lowerLeft";
    } else if (this.step === "lowerLeft") this.step = "right";
    else if (this.step === "right") {
      this.thresholds[1] = Math.max(0.085, average[1] * 0.55);
      this.step = "lowerRight";
    } else this.step = "done";
  }

  private stable(lift: Lift, now: number, duration: number): Lift | null {
    const candidate = this.candidate ?? { at: now, sum: [0, 0], count: 0 };
    this.candidate = candidate;
    candidate.count++;
    candidate.sum[0] += lift[0];
    candidate.sum[1] += lift[1];
    if (candidate.count < 3 || now - candidate.at < duration) return null;
    this.candidate = null;
    return [candidate.sum[0] / candidate.count, candidate.sum[1] / candidate.count];
  }
}

export class MarketHold {
  private side: MarketSide | null = null;
  private startedAt = 0;
  private lastAt = -Infinity;
  private releasedAt: number | null = null;
  private waiting = true;

  requireRelease() {
    this.side = null;
    this.waiting = true;
    this.releasedAt = null;
  }

  update(gesture: MarketGesture, now: number) {
    if (now - this.lastAt > MAX_MARKET_GAP_MS) this.requireRelease();
    this.lastAt = now;

    if (gesture === "down") {
      this.releasedAt ??= now;
      this.side = null;
      if (now - this.releasedAt >= 140) this.waiting = false;
    } else this.releasedAt = null;

    if (gesture !== "left" && gesture !== "right") {
      this.side = null;
      return { side: null, progress: 0, submit: null, released: !this.waiting && gesture === "down" };
    }
    if (this.waiting) return { side: null, progress: 0, submit: null, released: false };
    if (gesture !== this.side) {
      this.side = gesture;
      this.startedAt = now;
    }
    const progress = Math.min(1, (now - this.startedAt) / MARKET_HOLD_MS);
    const submit = progress === 1 ? this.side : null;
    if (submit) this.requireRelease();
    return { side: gesture, progress, submit, released: false };
  }
}
