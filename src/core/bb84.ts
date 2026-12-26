/**
 * The BB84 protocol, now with an optional intercept-resend eavesdropper.
 *
 * Alice draws a random bit and a random basis for each qubit and sends the
 * prepared qubits to Bob, who measures each one in a basis he also chooses at
 * random. They then publicly compare bases (not bit values) and keep only the
 * positions where their bases agreed: the sifted key. Over an ideal channel the
 * sifted keys are identical, because wherever the bases match Bob measures in
 * Alice's basis and recovers her bit exactly, and about half the qubits survive.
 *
 * Eve cannot copy a qubit, so her best simple attack is intercept-resend: measure
 * each qubit in a basis she guesses and send Bob a fresh qubit prepared from her
 * result. Half the time she guesses Alice's basis wrong, which both randomizes her
 * own bit and sends Bob a qubit in the wrong basis. On the sifted key that injects
 * an error wherever she guessed wrong and Bob then disagrees: 1/2 * 1/2 = 1/4, so
 * the quantum bit error rate climbs to about 25 percent. That jump is how Alice
 * and Bob detect her.
 */
import { Random } from "../math/random";
import { measure, prepare, randomBasis } from "./qubit";
import { Basis, Bit } from "./types";

export interface Bb84Options {
  /** If true, an intercept-resend eavesdropper intercepts every qubit. */
  eavesdrop?: boolean;
  /**
   * Probability that Eve intercepts a given qubit (a partial eavesdropper).
   * Overrides `eavesdrop`; the sifted QBER rises as eveFraction / 4.
   */
  eveFraction?: number;
  /** Bit-flip channel noise: probability a transmitted qubit flips in transit. */
  noise?: number;
}

export interface Bb84Run {
  /** Number of qubits Alice sent. */
  length: number;
  eavesdropper: boolean;
  aliceBits: Bit[];
  aliceBases: Basis[];
  bobBases: Basis[];
  /** Bob's measurement outcome for every qubit. */
  bobResults: Bit[];
  /**
   * Eve's bases and results per qubit, present only when she is active. An entry
   * is null where Eve (a partial eavesdropper) let that qubit pass untouched.
   */
  eveBases?: (Basis | null)[];
  eveResults?: (Bit | null)[];
  /** Positions where Alice's and Bob's bases matched. */
  siftedIndices: number[];
  /** Alice's bits at the sifted positions. */
  aliceKey: Bit[];
  /** Bob's bits at the sifted positions. */
  bobKey: Bit[];
}

export function runBb84(
  length: number,
  rng: Random,
  options: Bb84Options = {},
): Bb84Run {
  const eveFraction = options.eveFraction ?? (options.eavesdrop ? 1 : 0);
  const eavesdrop = eveFraction > 0;
  const noise = options.noise ?? 0;
  const aliceBits: Bit[] = [];
  const aliceBases: Basis[] = [];
  const bobBases: Basis[] = [];
  const bobResults: Bit[] = [];
  const eveBases: (Basis | null)[] = [];
  const eveResults: (Bit | null)[] = [];

  for (let i = 0; i < length; i += 1) {
    const bit = rng.bit();
    const aBasis = randomBasis(rng);
    const bBasis = randomBasis(rng);

    // What actually reaches Bob: Alice's qubit, unless Eve intercepts and
    // resends a fresh one prepared from her own measurement.
    let onWire = prepare(bit, aBasis);
    if (eavesdrop) {
      if (rng.chance(eveFraction)) {
        const eBasis = randomBasis(rng);
        const eBit = measure(onWire, eBasis, rng);
        eveBases.push(eBasis);
        eveResults.push(eBit);
        onWire = prepare(eBit, eBasis);
      } else {
        // Eve let this qubit pass untouched.
        eveBases.push(null);
        eveResults.push(null);
      }
    }

    // A bit-flip channel: the qubit's value is flipped in transit with
    // probability `noise`, which shows up as errors on the sifted key.
    if (noise > 0 && rng.chance(noise)) {
      onWire = prepare((onWire.bit ^ 1) as Bit, onWire.basis);
    }

    const result = measure(onWire, bBasis, rng);

    aliceBits.push(bit);
    aliceBases.push(aBasis);
    bobBases.push(bBasis);
    bobResults.push(result);
  }

  const run: Omit<Bb84Run, "siftedIndices" | "aliceKey" | "bobKey"> = {
    length,
    eavesdropper: eavesdrop,
    aliceBits,
    aliceBases,
    bobBases,
    bobResults,
  };
  if (eavesdrop) {
    run.eveBases = eveBases;
    run.eveResults = eveResults;
  }
  return sift(run);
}

/** Keep the positions where the bases agree and read off each side's key. */
export function sift(
  partial: Omit<Bb84Run, "siftedIndices" | "aliceKey" | "bobKey">,
): Bb84Run {
  const siftedIndices: number[] = [];
  const aliceKey: Bit[] = [];
  const bobKey: Bit[] = [];

  for (let i = 0; i < partial.length; i += 1) {
    if (partial.aliceBases[i] === partial.bobBases[i]) {
      siftedIndices.push(i);
      aliceKey.push(partial.aliceBits[i]);
      bobKey.push(partial.bobResults[i]);
    }
  }

  return { ...partial, siftedIndices, aliceKey, bobKey };
}
