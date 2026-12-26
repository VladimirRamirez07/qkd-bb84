/**
 * A small seedable pseudo-random generator so simulations are reproducible: the
 * same seed always yields the same run, which is what lets the protocol be tested
 * deterministically. This is mulberry32 — fast, with a clean 32-bit state — and
 * is emphatically not for cryptography; it only drives the simulation.
 */
export class Random {
  private state: number;

  constructor(seed = 1) {
    // Keep the state a nonzero 32-bit unsigned integer.
    this.state = (seed >>> 0) || 0x9e3779b9;
  }

  /** Next float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** A single uniformly random bit, 0 or 1. */
  bit(): 0 | 1 {
    return this.next() < 0.5 ? 0 : 1;
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** Integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
}
