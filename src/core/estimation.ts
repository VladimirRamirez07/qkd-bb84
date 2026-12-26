/**
 * Error estimation and eavesdropper detection.
 *
 * After sifting, Alice and Bob sacrifice a random sample of their shared bits by
 * announcing them publicly and comparing. The fraction that disagree estimates the
 * quantum bit error rate (QBER) of the whole sifted key. The sampled bits are then
 * thrown away, because they have been exposed. A clean channel shows a QBER near
 * zero; an intercept-resend eavesdropper pushes it toward 25 percent. If the
 * estimate exceeds a security threshold, Alice and Bob abort: the channel is not
 * trustworthy. The surviving, unannounced bits become the raw key for
 * post-processing.
 */
import { Random } from "../math/random";
import { Bit } from "./types";

/** Fraction of positions where the two keys disagree. */
export function errorRate(a: readonly Bit[], b: readonly Bit[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let errors = 0;
  for (let i = 0; i < n; i += 1) {
    if (a[i] !== b[i]) errors += 1;
  }
  return errors / n;
}

/** The standard BB84 abort threshold: above ~11% no secure key can be distilled. */
export const DEFAULT_THRESHOLD = 0.11;

export interface Estimation {
  /** How many sifted bits were revealed and compared. */
  sampleSize: number;
  /** Disagreements found in the sample. */
  sampleErrors: number;
  /** Estimated QBER from the sample. */
  qber: number;
  /** Alice's remaining (unrevealed) key bits. */
  remainingAlice: Bit[];
  /** Bob's remaining (unrevealed) key bits. */
  remainingBob: Bit[];
}

/**
 * Reveal a random `fraction` of the sifted key, measure the QBER on it, and return
 * the estimate together with the bits that were not revealed.
 */
export function estimateQber(
  aliceKey: readonly Bit[],
  bobKey: readonly Bit[],
  fraction: number,
  rng: Random,
): Estimation {
  const n = Math.min(aliceKey.length, bobKey.length);
  const sampleSize = Math.min(n, Math.round(n * fraction));

  // Fisher-Yates partial shuffle to pick `sampleSize` distinct positions.
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < sampleSize; i += 1) {
    const j = i + rng.int(n - i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const sampled = new Set(order.slice(0, sampleSize));

  let sampleErrors = 0;
  const remainingAlice: Bit[] = [];
  const remainingBob: Bit[] = [];
  for (let i = 0; i < n; i += 1) {
    if (sampled.has(i)) {
      if (aliceKey[i] !== bobKey[i]) sampleErrors += 1;
    } else {
      remainingAlice.push(aliceKey[i]);
      remainingBob.push(bobKey[i]);
    }
  }

  const qber = sampleSize === 0 ? 0 : sampleErrors / sampleSize;
  return { sampleSize, sampleErrors, qber, remainingAlice, remainingBob };
}

/** True if the estimated QBER is high enough to suspect an eavesdropper. */
export function detectEavesdropper(qber: number, threshold = DEFAULT_THRESHOLD): boolean {
  return qber > threshold;
}
