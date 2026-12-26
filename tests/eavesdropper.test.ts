import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import { runBb84 } from "../src/core/bb84";

function errorRate(aliceKey: number[], bobKey: number[]): number {
  let errors = 0;
  for (let i = 0; i < aliceKey.length; i += 1) {
    if (aliceKey[i] !== bobKey[i]) errors += 1;
  }
  return aliceKey.length === 0 ? 0 : errors / aliceKey.length;
}

describe("intercept-resend eavesdropper", () => {
  it("records Eve's bases and results only when she is active", () => {
    const clean = runBb84(200, new Random(1));
    expect(clean.eavesdropper).toBe(false);
    expect(clean.eveBases).toBeUndefined();

    const attacked = runBb84(200, new Random(1), { eavesdrop: true });
    expect(attacked.eavesdropper).toBe(true);
    expect(attacked.eveBases).toHaveLength(200);
    expect(attacked.eveResults).toHaveLength(200);
  });

  it("injects about 25% QBER into the sifted key", () => {
    const run = runBb84(8000, new Random(2024), { eavesdrop: true });
    const qber = errorRate(run.aliceKey, run.bobKey);
    expect(qber).toBeGreaterThan(0.20);
    expect(qber).toBeLessThan(0.30);
  });

  it("leaves the sifted key error-free without an eavesdropper", () => {
    const run = runBb84(8000, new Random(2024));
    expect(errorRate(run.aliceKey, run.bobKey)).toBe(0);
  });

  it("still sifts roughly half the qubits under attack", () => {
    const run = runBb84(4000, new Random(5), { eavesdrop: true });
    const fraction = run.siftedIndices.length / run.length;
    expect(fraction).toBeGreaterThan(0.45);
    expect(fraction).toBeLessThan(0.55);
  });

  it("recovers Alice's bit when Eve happened to guess her basis", () => {
    // Where Eve used Alice's basis and Bob also used it, the chain is lossless.
    const run = runBb84(3000, new Random(11), { eavesdrop: true });
    for (let j = 0; j < run.siftedIndices.length; j += 1) {
      const i = run.siftedIndices[j];
      if (run.eveBases![i] === run.aliceBases[i]) {
        expect(run.bobKey[j]).toBe(run.aliceKey[j]);
      }
    }
  });
});
