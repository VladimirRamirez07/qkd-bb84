import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import { runBb84 } from "../src/core/bb84";
import { errorRate } from "../src/core/estimation";
import {
  linspace,
  sweep,
  sweepEavesdropping,
  sweepNoise,
} from "../src/core/stats";

describe("partial eavesdropper", () => {
  it("scales QBER with the interception fraction (~fraction/4)", () => {
    for (const f of [0, 0.5, 1]) {
      const run = runBb84(10000, new Random(5), { eveFraction: f });
      const qber = errorRate(run.aliceKey, run.bobKey);
      expect(Math.abs(qber - f / 4)).toBeLessThan(0.03);
    }
  });

  it("marks null entries where Eve let a qubit pass", () => {
    const run = runBb84(2000, new Random(6), { eveFraction: 0.5 });
    const passed = run.eveBases!.filter((b) => b === null).length;
    expect(passed).toBeGreaterThan(800);
    expect(passed).toBeLessThan(1200);
  });
});

describe("linspace", () => {
  it("spans the endpoints inclusively", () => {
    const xs = linspace(0, 1, 5);
    expect(xs).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});

describe("sweep", () => {
  it("averages each point and reports valid rates", () => {
    const pts = sweep(
      [0, 1],
      (value, seed) => ({ length: 300, seed, eveFraction: value }),
      10,
    );
    expect(pts).toHaveLength(2);
    for (const p of pts) {
      expect(p.qber).toBeGreaterThanOrEqual(0);
      expect(p.keyRate).toBeGreaterThanOrEqual(0);
      expect(p.detectedRate).toBeGreaterThanOrEqual(0);
      expect(p.detectedRate).toBeLessThanOrEqual(1);
    }
  });

  it("eavesdropping sweep: QBER rises and key rate falls to zero", () => {
    const pts = sweepEavesdropping(400, 11, 15);
    expect(pts[0].qber).toBeLessThan(0.03);
    expect(pts[pts.length - 1].qber).toBeGreaterThan(0.2);
    // No interception keeps a key; full interception is detected and aborts.
    expect(pts[0].keyRate).toBeGreaterThan(0);
    expect(pts[pts.length - 1].keyRate).toBe(0);
    expect(pts[pts.length - 1].detectedRate).toBeGreaterThan(0.9);
  });

  it("noise sweep: QBER tracks the noise level", () => {
    const pts = sweepNoise(400, 0.2, 5, 15);
    expect(pts[0].qber).toBeLessThan(0.03);
    expect(pts[pts.length - 1].qber).toBeGreaterThan(0.15);
  });
});
