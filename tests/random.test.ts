import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";

describe("Random", () => {
  it("is deterministic for a given seed", () => {
    const a = new Random(42);
    const b = new Random(42);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("gives different streams for different seeds", () => {
    const a = new Random(1);
    const b = new Random(2);
    expect(a.next()).not.toBe(b.next());
  });

  it("stays within [0, 1)", () => {
    const r = new Random(7);
    for (let i = 0; i < 1000; i += 1) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("produces roughly balanced bits", () => {
    const r = new Random(123);
    let ones = 0;
    const n = 10000;
    for (let i = 0; i < n; i += 1) ones += r.bit();
    expect(ones / n).toBeGreaterThan(0.45);
    expect(ones / n).toBeLessThan(0.55);
  });

  it("int(n) stays in range", () => {
    const r = new Random(9);
    for (let i = 0; i < 500; i += 1) {
      const v = r.int(6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});
