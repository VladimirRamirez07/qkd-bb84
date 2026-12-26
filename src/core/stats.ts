/**
 * Statistics over many BB84 sessions. Sweeping a parameter (the eavesdropping
 * fraction, or the channel noise) and averaging over repeated runs traces the
 * characteristic curves of the protocol: the QBER climbing with interception, and
 * the secure key rate collapsing to zero once the error rate crosses the detection
 * threshold.
 */
import { runSession, SessionOptions } from "./session";

export interface SweepPoint {
  /** The swept parameter value. */
  value: number;
  /** Mean QBER across the repeats. */
  qber: number;
  /** Mean fraction of qubits kept after sifting. */
  siftRate: number;
  /** Mean secure key rate: final key length divided by qubits sent. */
  keyRate: number;
  /** Fraction of runs that aborted (eavesdropper detected). */
  detectedRate: number;
}

/**
 * For each value, run `repeats` sessions (each with a distinct seed derived from
 * the value and repeat index) and average the outcomes.
 */
export function sweep(
  values: readonly number[],
  toOptions: (value: number, seed: number) => SessionOptions,
  repeats = 20,
): SweepPoint[] {
  return values.map((value, vi) => {
    let qber = 0;
    let siftRate = 0;
    let keyRate = 0;
    let detected = 0;
    for (let r = 0; r < repeats; r += 1) {
      const seed = 1 + vi * 100003 + r * 131;
      const s = runSession(toOptions(value, seed));
      qber += s.stats.qber;
      siftRate += s.stats.siftRate;
      keyRate += s.stats.sent === 0 ? 0 : s.stats.finalLength / s.stats.sent;
      if (s.aborted) detected += 1;
    }
    return {
      value,
      qber: qber / repeats,
      siftRate: siftRate / repeats,
      keyRate: keyRate / repeats,
      detectedRate: detected / repeats,
    };
  });
}

/** Evenly spaced values from `from` to `to` inclusive (count >= 2). */
export function linspace(from: number, to: number, count: number): number[] {
  if (count < 2) return [from];
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(from + ((to - from) * i) / (count - 1));
  }
  return out;
}

/** Sweep the eavesdropping fraction from 0 to 1. */
export function sweepEavesdropping(
  length = 400,
  points = 11,
  repeats = 20,
): SweepPoint[] {
  return sweep(
    linspace(0, 1, points),
    (value, seed) => ({ length, seed, eveFraction: value }),
    repeats,
  );
}

/** Sweep the channel noise from 0 to a maximum. */
export function sweepNoise(
  length = 400,
  maxNoise = 0.2,
  points = 11,
  repeats = 20,
): SweepPoint[] {
  return sweep(
    linspace(0, maxNoise, points),
    (value, seed) => ({ length, seed, noise: value }),
    repeats,
  );
}
