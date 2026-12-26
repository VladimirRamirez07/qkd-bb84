import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import { Basis, Bit } from "../src/core/types";
import { measure, prepare, randomBasis } from "../src/core/qubit";

describe("qubit preparation and measurement", () => {
  it("prepare carries the bit and basis", () => {
    const q = prepare(1, Basis.Diagonal);
    expect(q.bit).toBe(1);
    expect(q.basis).toBe(Basis.Diagonal);
  });

  it("recovers the bit exactly when measured in the matching basis", () => {
    const rng = new Random(1);
    for (const basis of [Basis.Rectilinear, Basis.Diagonal]) {
      for (const bit of [0, 1] as Bit[]) {
        expect(measure(prepare(bit, basis), basis, rng)).toBe(bit);
      }
    }
  });

  it("is a fair coin flip when measured in the wrong basis", () => {
    const rng = new Random(2024);
    const q = prepare(0, Basis.Rectilinear);
    let ones = 0;
    const n = 20000;
    for (let i = 0; i < n; i += 1) {
      ones += measure(q, Basis.Diagonal, rng);
    }
    const ratio = ones / n;
    expect(ratio).toBeGreaterThan(0.47);
    expect(ratio).toBeLessThan(0.53);
  });

  it("a wrong-basis measurement does not depend on the encoded bit", () => {
    // With the same RNG stream, measuring bit 0 and bit 1 in the wrong basis
    // yields the same outcome: the result is independent of what was encoded.
    const q0 = prepare(0, Basis.Rectilinear);
    const q1 = prepare(1, Basis.Rectilinear);
    const a = new Random(55);
    const b = new Random(55);
    for (let i = 0; i < 100; i += 1) {
      expect(measure(q0, Basis.Diagonal, a)).toBe(measure(q1, Basis.Diagonal, b));
    }
  });

  it("randomBasis returns both bases over many draws", () => {
    const rng = new Random(9);
    const seen = new Set<Basis>();
    for (let i = 0; i < 50; i += 1) seen.add(randomBasis(rng));
    expect(seen.has(Basis.Rectilinear)).toBe(true);
    expect(seen.has(Basis.Diagonal)).toBe(true);
  });
});
