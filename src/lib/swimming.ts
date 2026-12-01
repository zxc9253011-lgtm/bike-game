type Sample = { x: number; y: number; time: number; hand: number };
const distance = (a: Sample, b: Sample) => Math.hypot(a.x - b.x, a.y - b.y);

export const POOL_METERS = 25;
export const STROKE_METERS = 2.5;

export class PalmCircle {
  private trail: Sample[] = [];

  reset() {
    this.trail = [];
  }

  update(sample: Sample): boolean {
    const previous = this.trail.at(-1);
    if (previous) {
      if (sample.time - previous.time > 450 ||
          distance(previous, sample) > Math.max(previous.hand, sample.hand) * 2.5) {
        this.reset();
      } else if (distance(previous, sample) < sample.hand * 0.10) {
        // Keep the motion point but refresh its timestamp during a short hold.
        if (this.trail.length === 1) previous.time = sample.time;
        return false;
      }
    }
    this.trail.push(sample);
    this.trail = this.trail.filter((point) => sample.time - point.time <= 3500);
    for (let start = this.trail.length - 10; start >= 0; start--) {
      const first = this.trail[start];
      if (sample.time - first.time < 480) continue;
      const points = this.trail.slice(start);
      const hand = points.reduce((sum, point) => sum + point.hand, 0) / points.length;
      if (distance(first, sample) > hand * 0.75) continue;
      const x = points.map((point) => point.x);
      const y = points.map((point) => point.y);
      const width = Math.max(...x) - Math.min(...x);
      const height = Math.max(...y) - Math.min(...y);
      if (Math.min(width, height) < hand * 1.25 ||
          Math.min(width, height) / Math.max(width, height) < 0.45) continue;

      const cx = (Math.min(...x) + Math.max(...x)) / 2;
      const cy = (Math.min(...y) + Math.max(...y)) / 2;
      let rotation = 0;
      let travel = 0;
      let lastAngle = Math.atan2(first.y - cy, first.x - cx);
      for (const point of points.slice(1)) {
        if (Math.hypot((point.x - cx) / width, (point.y - cy) / height) < 0.23) {
          travel = Infinity;
          break;
        }
        const angle = Math.atan2(point.y - cy, point.x - cx);
        const change = Math.atan2(Math.sin(angle - lastAngle), Math.cos(angle - lastAngle));
        rotation += change;
        travel += Math.abs(change);
        lastAngle = angle;
      }
      if (Math.abs(rotation) >= 5.65 && Math.abs(rotation) >= travel * 0.87) {
        this.trail = [sample];
        return true;
      }
    }
    return false;
  }
}
