/**
 * The BB84 protocol, without an eavesdropper or channel noise yet.
 *
 * Alice draws a random bit and a random basis for each qubit and sends the
 * prepared qubits to Bob. Bob measures each one in a basis he also chooses at
 * random. They then publicly compare bases (not bit values) and keep only the
 * positions where their bases agreed: this is the sifted key. Over an ideal
 * channel the sifted keys are identical, because wherever the bases match Bob
 * measures in Alice's basis and recovers her bit exactly. About half of the
 * qubits survive sifting, since the bases agree half the time.
 */
import { Random } from "../math/random";
import { measure, prepare, randomBasis } from "./qubit";
import { Basis, Bit } from "./types";

export interface Bb84Run {
  /** Number of qubits Alice sent. */
  length: number;
  aliceBits: Bit[];
  aliceBases: Basis[];
  bobBases: Basis[];
  /** Bob's measurement outcome for every qubit. */
  bobResults: Bit[];
  /** Positions where Alice's and Bob's bases matched. */
  siftedIndices: number[];
  /** Alice's bits at the sifted positions. */
  aliceKey: Bit[];
  /** Bob's bits at the sifted positions. */
  bobKey: Bit[];
}

export function runBb84(length: number, rng: Random): Bb84Run {
  const aliceBits: Bit[] = [];
  const aliceBases: Basis[] = [];
  const bobBases: Basis[] = [];
  const bobResults: Bit[] = [];

  for (let i = 0; i < length; i += 1) {
    const bit = rng.bit();
    const aBasis = randomBasis(rng);
    const bBasis = randomBasis(rng);
    const qubit = prepare(bit, aBasis);
    const result = measure(qubit, bBasis, rng);

    aliceBits.push(bit);
    aliceBases.push(aBasis);
    bobBases.push(bBasis);
    bobResults.push(result);
  }

  return sift({ length, aliceBits, aliceBases, bobBases, bobResults });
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
