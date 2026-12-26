import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import { runBb84 } from "../src/core/bb84";
import { errorRate } from "../src/core/estimation";
import { runSession } from "../src/core/session";

describe("channel noise", () => {
  it("drives the sifted QBER toward the noise level", () => {
    const run = runBb84(8000, new Random(4), { noise: 0.1 });
    const qber = errorRate(run.aliceKey, run.bobKey);
    expect(qber).toBeGreaterThan(0.07);
    expect(qber).toBeLessThan(0.13);
  });

  it("leaves a noiseless channel error-free", () => {
    const run = runBb84(8000, new Random(4), { noise: 0 });
    expect(errorRate(run.aliceKey, run.bobKey)).toBe(0);
  });
});

describe("runSession", () => {
  it("produces a matching final key over a clean channel", () => {
    const s = runSession({ length: 4000, seed: 10 });
    expect(s.detected).toBe(false);
    expect(s.aborted).toBe(false);
    expect(s.keysMatch).toBe(true);
    expect(s.finalKey!.length).toBe(s.stats.finalLength);
    expect(s.stats.finalLength).toBeGreaterThan(0);
  });

  it("aborts without a key when an eavesdropper is detected", () => {
    const s = runSession({ length: 4000, seed: 10, eavesdrop: true });
    expect(s.detected).toBe(true);
    expect(s.aborted).toBe(true);
    expect(s.finalKey).toBeUndefined();
    expect(s.stats.finalLength).toBe(0);
  });

  it("tolerates mild noise, correcting it into a matching key", () => {
    const s = runSession({ length: 6000, seed: 21, noise: 0.03 });
    expect(s.detected).toBe(false);
    expect(s.keysMatch).toBe(true);
    expect(s.reconciliation!.remainingErrors).toBe(0);
  });

  it("is reproducible for a fixed seed", () => {
    const a = runSession({ length: 2000, seed: 7, noise: 0.02 });
    const b = runSession({ length: 2000, seed: 7, noise: 0.02 });
    expect(a.stats).toEqual(b.stats);
    expect(a.finalKey).toEqual(b.finalKey);
  });
});
