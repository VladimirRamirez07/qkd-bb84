import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import { Bit } from "../src/core/types";
import { runBb84 } from "../src/core/bb84";
import {
  DEFAULT_THRESHOLD,
  detectEavesdropper,
  errorRate,
  estimateQber,
} from "../src/core/estimation";

describe("errorRate", () => {
  it("counts disagreements as a fraction", () => {
    expect(errorRate([0, 1, 0, 1], [0, 1, 1, 0])).toBe(0.5);
    expect(errorRate([1, 1, 1], [1, 1, 1])).toBe(0);
    expect(errorRate([], [])).toBe(0);
  });
});

describe("estimateQber", () => {
  it("removes the revealed sample from the remaining key", () => {
    const a: Bit[] = Array.from({ length: 100 }, (_, i) => (i % 2) as Bit);
    const b = a.slice();
    const est = estimateQber(a, b, 0.3, new Random(1));
    expect(est.sampleSize).toBe(30);
    expect(est.remainingAlice).toHaveLength(70);
    expect(est.remainingBob).toHaveLength(70);
  });

  it("estimates near zero on a clean channel and does not flag Eve", () => {
    const run = runBb84(6000, new Random(3));
    const est = estimateQber(run.aliceKey, run.bobKey, 0.25, new Random(42));
    expect(est.qber).toBeLessThan(0.02);
    expect(detectEavesdropper(est.qber)).toBe(false);
  });

  it("estimates near 25% under attack and flags Eve", () => {
    const run = runBb84(6000, new Random(3), { eavesdrop: true });
    const est = estimateQber(run.aliceKey, run.bobKey, 0.25, new Random(42));
    expect(est.qber).toBeGreaterThan(0.18);
    expect(est.qber).toBeLessThan(0.32);
    expect(detectEavesdropper(est.qber)).toBe(true);
  });

  it("is reproducible for a fixed seed", () => {
    const run = runBb84(1000, new Random(8), { eavesdrop: true });
    const a = estimateQber(run.aliceKey, run.bobKey, 0.2, new Random(5));
    const b = estimateQber(run.aliceKey, run.bobKey, 0.2, new Random(5));
    expect(a.qber).toBe(b.qber);
    expect(a.remainingAlice).toEqual(b.remainingAlice);
  });
});

describe("detectEavesdropper", () => {
  it("uses the default BB84 threshold", () => {
    expect(DEFAULT_THRESHOLD).toBeCloseTo(0.11, 5);
    expect(detectEavesdropper(0.05)).toBe(false);
    expect(detectEavesdropper(0.25)).toBe(true);
  });

  it("honors a custom threshold", () => {
    expect(detectEavesdropper(0.08, 0.05)).toBe(true);
    expect(detectEavesdropper(0.08, 0.15)).toBe(false);
  });
});
