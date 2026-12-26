/**
 * A full BB84 session, end to end: transmit and sift, estimate the QBER on a
 * public sample, decide whether to trust the channel, and (if trusted) reconcile
 * the remaining bits and privacy-amplify them into a final shared key.
 *
 * This ties the pieces together in the order the real protocol runs them, and is
 * what the interactive view and the statistics sweep both drive.
 */
import { Random } from "../math/random";
import { Bb84Run, runBb84 } from "./bb84";
import {
  DEFAULT_THRESHOLD,
  Estimation,
  detectEavesdropper,
  estimateQber,
} from "./estimation";
import {
  Reconciliation,
  privacyAmplify,
  reconcile,
  secureKeyLength,
} from "./postprocess";
import { Bit } from "./types";

export interface SessionOptions {
  length: number;
  seed?: number;
  eavesdrop?: boolean;
  /** Per-qubit interception probability for a partial eavesdropper. */
  eveFraction?: number;
  noise?: number;
  /** Fraction of the sifted key revealed to estimate the QBER. */
  sampleFraction?: number;
  /** Abort threshold for the estimated QBER. */
  threshold?: number;
}

export interface SessionResult {
  run: Bb84Run;
  estimation: Estimation;
  detected: boolean;
  /** True when the session aborted because an eavesdropper was suspected. */
  aborted: boolean;
  reconciliation?: Reconciliation;
  finalKey?: Bit[];
  /** Whether Alice's and Bob's final keys matched (sanity check). */
  keysMatch?: boolean;
  stats: {
    sent: number;
    sifted: number;
    siftRate: number;
    qber: number;
    leakedBits: number;
    finalLength: number;
  };
}

export function runSession(options: SessionOptions): SessionResult {
  const {
    length,
    seed = 1,
    eavesdrop = false,
    eveFraction,
    noise = 0,
    sampleFraction = 0.25,
    threshold = DEFAULT_THRESHOLD,
  } = options;

  const rng = new Random(seed);
  const run = runBb84(length, rng, { eavesdrop, eveFraction, noise });
  const estimation = estimateQber(run.aliceKey, run.bobKey, sampleFraction, rng);
  const detected = detectEavesdropper(estimation.qber, threshold);

  const baseStats = {
    sent: length,
    sifted: run.siftedIndices.length,
    siftRate: length === 0 ? 0 : run.siftedIndices.length / length,
    qber: estimation.qber,
  };

  if (detected) {
    return {
      run,
      estimation,
      detected,
      aborted: true,
      stats: { ...baseStats, leakedBits: 0, finalLength: 0 },
    };
  }

  // Reconcile Bob's remaining bits to Alice's, then privacy-amplify both sides
  // with the same Toeplitz seed so they derive an identical final key.
  const reconciliation = reconcile(
    estimation.remainingAlice,
    estimation.remainingBob,
    rng,
  );
  const finalLength = secureKeyLength(
    estimation.remainingAlice.length,
    estimation.qber,
    reconciliation.leakedBits,
  );
  const paSeed = rng.int(1_000_000_000);
  const aliceFinal = privacyAmplify(
    estimation.remainingAlice,
    finalLength,
    new Random(paSeed),
  );
  const bobFinal = privacyAmplify(
    reconciliation.corrected,
    finalLength,
    new Random(paSeed),
  );
  const keysMatch =
    aliceFinal.length === bobFinal.length &&
    aliceFinal.every((b, i) => b === bobFinal[i]);

  return {
    run,
    estimation,
    detected,
    aborted: false,
    reconciliation,
    finalKey: bobFinal,
    keysMatch,
    stats: {
      ...baseStats,
      leakedBits: reconciliation.leakedBits,
      finalLength: bobFinal.length,
    },
  };
}
