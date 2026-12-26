/**
 * Preparation and measurement of a single BB84 qubit.
 *
 * A qubit carries a bit encoded in one of the two conjugate bases. When it is
 * measured in the same basis it was prepared in, the bit comes back exactly. When
 * it is measured in the other basis the outcome is a fair coin flip, independent
 * of the encoded bit, and the original information is destroyed. That asymmetry is
 * the whole foundation of BB84: an eavesdropper who guesses the basis wrong both
 * randomizes their own result and disturbs the qubit.
 */
import { Random } from "../math/random";
import { Basis, Bit, Qubit } from "./types";

/** Prepare a qubit: a bit value fixed into an encoding basis. */
export function prepare(bit: Bit, basis: Basis): Qubit {
  return { bit, basis };
}

/**
 * Measure a qubit in `basis`. Matching basis is deterministic and returns the
 * encoded bit; a mismatched basis returns a uniformly random bit drawn from
 * `rng` (and, physically, would collapse the qubit into that outcome).
 */
export function measure(qubit: Qubit, basis: Basis, rng: Random): Bit {
  if (qubit.basis === basis) {
    return qubit.bit;
  }
  return rng.bit();
}

/** A uniformly random basis choice, as Alice, Bob and Eve each make per qubit. */
export function randomBasis(rng: Random): Basis {
  return rng.bit() === 0 ? Basis.Rectilinear : Basis.Diagonal;
}
