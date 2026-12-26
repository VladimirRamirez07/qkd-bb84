import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import { runBb84 } from "../src/core/bb84";

describe("BB84 protocol (ideal channel)", () => {
  it("produces the declared number of qubits and per-qubit records", () => {
    const run = runBb84(500, new Random(1));
    expect(run.length).toBe(500);
    expect(run.aliceBits).toHaveLength(500);
    expect(run.aliceBases).toHaveLength(500);
    expect(run.bobBases).toHaveLength(500);
    expect(run.bobResults).toHaveLength(500);
  });

  it("gives identical sifted keys over a noiseless, unattacked channel", () => {
    const run = runBb84(2000, new Random(7));
    expect(run.aliceKey.length).toBeGreaterThan(0);
    expect(run.bobKey).toEqual(run.aliceKey);
  });

  it("keeps the sifted positions consistent with the raw records", () => {
    const run = runBb84(1000, new Random(3));
    for (let j = 0; j < run.siftedIndices.length; j += 1) {
      const i = run.siftedIndices[j];
      expect(run.aliceBases[i]).toBe(run.bobBases[i]);
      expect(run.aliceKey[j]).toBe(run.aliceBits[i]);
      expect(run.bobKey[j]).toBe(run.bobResults[i]);
    }
  });

  it("sifts roughly half the qubits (bases agree ~50% of the time)", () => {
    const run = runBb84(4000, new Random(2024));
    const fraction = run.siftedIndices.length / run.length;
    expect(fraction).toBeGreaterThan(0.45);
    expect(fraction).toBeLessThan(0.55);
  });

  it("is reproducible for a fixed seed", () => {
    const a = runBb84(300, new Random(99));
    const b = runBb84(300, new Random(99));
    expect(b.aliceKey).toEqual(a.aliceKey);
    expect(b.siftedIndices).toEqual(a.siftedIndices);
  });
});
