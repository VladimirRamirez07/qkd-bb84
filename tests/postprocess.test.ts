import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import { Bit } from "../src/core/types";
import {
  binaryEntropy,
  privacyAmplify,
  reconcile,
  secureKeyLength,
} from "../src/core/postprocess";

function randomKey(n: number, rng: Random): Bit[] {
  return Array.from({ length: n }, () => rng.bit());
}

function injectErrors(key: Bit[], rate: number, rng: Random): Bit[] {
  return key.map((b) => (rng.next() < rate ? ((b ^ 1) as Bit) : b));
}

describe("reconcile (error correction)", () => {
  it("corrects a noisy copy back to Alice's key and leaks parity bits", () => {
    const alice = randomKey(1500, new Random(3));
    const bob = injectErrors(alice, 0.04, new Random(103));
    const r = reconcile(alice, bob, new Random(203));
    expect(r.remainingErrors).toBe(0);
    expect(r.corrected).toEqual(alice);
    expect(r.leakedBits).toBeGreaterThan(0);
  });

  it("stops after one clean pass when the keys already agree", () => {
    const alice = randomKey(800, new Random(1));
    const r = reconcile(alice, alice.slice(), new Random(11));
    expect(r.remainingErrors).toBe(0);
    expect(r.passes).toBe(1);
  });

  it("is reproducible for a fixed seed", () => {
    const alice = randomKey(600, new Random(7));
    const bob = injectErrors(alice, 0.05, new Random(107));
    const a = reconcile(alice, bob.slice(), new Random(5));
    const b = reconcile(alice, bob.slice(), new Random(5));
    expect(a.leakedBits).toBe(b.leakedBits);
    expect(a.corrected).toEqual(b.corrected);
  });
});

describe("privacyAmplify", () => {
  it("produces a key of the requested length (capped at the input)", () => {
    const key = randomKey(200, new Random(2));
    expect(privacyAmplify(key, 100, new Random(9))).toHaveLength(100);
    expect(privacyAmplify(key, 500, new Random(9))).toHaveLength(200);
    expect(privacyAmplify(key, 0, new Random(9))).toHaveLength(0);
  });

  it("gives Alice and Bob the same final key from the same seed", () => {
    const key = randomKey(300, new Random(4));
    const alice = privacyAmplify(key, 120, new Random(77));
    const bob = privacyAmplify(key.slice(), 120, new Random(77));
    expect(bob).toEqual(alice);
  });

  it("changes substantially when a single input bit flips", () => {
    const key = randomKey(200, new Random(5));
    const flipped = key.slice();
    flipped[0] ^= 1;
    const a = privacyAmplify(key, 100, new Random(9));
    const c = privacyAmplify(flipped, 100, new Random(9));
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) if (a[i] !== c[i]) diff += 1;
    expect(diff).toBeGreaterThan(20);
  });
});

describe("secureKeyLength and binaryEntropy", () => {
  it("binary entropy has the expected shape", () => {
    expect(binaryEntropy(0)).toBe(0);
    expect(binaryEntropy(1)).toBe(0);
    expect(binaryEntropy(0.5)).toBeCloseTo(1, 10);
    expect(binaryEntropy(0.11)).toBeCloseTo(binaryEntropy(0.89), 10);
  });

  it("shrinks as QBER and leakage grow, never below zero", () => {
    const clean = secureKeyLength(1000, 0, 100);
    expect(clean).toBe(900);
    const noisy = secureKeyLength(1000, 0.1, 100);
    expect(noisy).toBeLessThan(clean);
    expect(secureKeyLength(100, 0.25, 90)).toBe(0);
  });
});
