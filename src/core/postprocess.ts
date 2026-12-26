/**
 * Post-processing: turning a noisy, partly-known raw key into a short shared
 * secret.
 *
 * Two stages. Error correction (reconciliation) makes Alice's and Bob's keys
 * identical by comparing parities over public discussion; this is a compact
 * Cascade, which locates a single error in any odd-parity block by binary search
 * and repeats over reshuffled blocks to catch the rest. Every parity announced
 * leaks one bit to a listener, so the leakage is tracked. Privacy amplification
 * then compresses the reconciled key through a Toeplitz hash, shrinking it enough
 * that whatever an eavesdropper learned (from the channel and from the leaked
 * parities) is washed out of the final key.
 */
import { Random } from "../math/random";
import { Bit } from "./types";

function parity(key: readonly Bit[], indices: readonly number[]): 0 | 1 {
  let p = 0;
  for (const i of indices) p ^= key[i];
  return (p & 1) as 0 | 1;
}

function shuffle(n: number, rng: Random): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export interface Reconciliation {
  /** Bob's key after correction (ideally equal to Alice's). */
  corrected: Bit[];
  /** Parity bits announced publicly, i.e. the information leaked to Eve. */
  leakedBits: number;
  /** Errors still remaining against Alice's key. */
  remainingErrors: number;
  /** Passes actually run. */
  passes: number;
}

/**
 * Reconcile Bob's key to Alice's with a compact Cascade. Each pass reshuffles the
 * bits into blocks; a block whose parity disagrees has an odd number of errors, so
 * one of them is located by binary search and flipped. Passes run until a whole
 * pass finds no parity mismatch or `maxPasses` is reached.
 */
export function reconcile(
  aliceKey: readonly Bit[],
  bobKey: readonly Bit[],
  rng: Random,
  initialBlock = 8,
  maxPasses = 12,
): Reconciliation {
  const n = Math.min(aliceKey.length, bobKey.length);
  const corrected = bobKey.slice(0, n);
  let leaked = 0;
  let blockSize = Math.max(2, initialBlock);
  let passes = 0;

  for (let pass = 0; pass < maxPasses; pass += 1) {
    passes += 1;
    const order = shuffle(n, rng);
    let mismatches = 0;

    for (let start = 0; start < n; start += blockSize) {
      const block = order.slice(start, start + blockSize);
      // Announce and compare the block parity: one leaked bit.
      leaked += 1;
      if (parity(aliceKey, block) === parity(corrected, block)) continue;
      mismatches += 1;

      // Binary search for one error: each halving leaks one more parity bit.
      let indices = block;
      while (indices.length > 1) {
        const mid = Math.floor(indices.length / 2);
        const left = indices.slice(0, mid);
        leaked += 1;
        if (parity(aliceKey, left) !== parity(corrected, left)) {
          indices = left;
        } else {
          indices = indices.slice(mid);
        }
      }
      corrected[indices[0]] ^= 1;
    }

    if (mismatches === 0) break;
    blockSize = Math.min(n, blockSize * 2);
  }

  let remainingErrors = 0;
  for (let i = 0; i < n; i += 1) {
    if (corrected[i] !== aliceKey[i]) remainingErrors += 1;
  }

  return { corrected, leakedBits: leaked, remainingErrors, passes };
}

/**
 * Privacy amplification by Toeplitz hashing: multiply the key (as a GF(2) vector)
 * by a random outputLength-by-n Toeplitz matrix. Toeplitz hashing is a
 * 2-universal family, so it is a sound extractor, and being defined by a single
 * random seed it gives Alice and Bob the same function when they share the seed.
 */
export function privacyAmplify(
  key: readonly Bit[],
  outputLength: number,
  rng: Random,
): Bit[] {
  const n = key.length;
  const m = Math.max(0, Math.min(outputLength, n));
  if (m === 0) return [];

  // A Toeplitz matrix is fixed by its first column (m entries) and first row
  // (n-1 more), so m + n - 1 random bits define the whole matrix.
  const diag = Array.from({ length: m + n - 1 }, () => rng.bit());
  const out: Bit[] = [];
  for (let i = 0; i < m; i += 1) {
    let acc = 0;
    for (let j = 0; j < n; j += 1) {
      acc ^= diag[i - j + (n - 1)] & key[j];
    }
    out.push((acc & 1) as Bit);
  }
  return out;
}

/** Binary entropy h(p) in bits. */
export function binaryEntropy(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
}

/**
 * A conservative secure output length for privacy amplification: the reconciled
 * length minus Eve's channel information (reconciledLength * h(qber)), minus the
 * parity bits leaked during reconciliation, minus a safety margin.
 */
export function secureKeyLength(
  reconciledLength: number,
  qber: number,
  leakedBits: number,
  margin = 0,
): number {
  const eveChannel = reconciledLength * binaryEntropy(qber);
  return Math.max(
    0,
    Math.floor(reconciledLength - eveChannel - leakedBits - margin),
  );
}
