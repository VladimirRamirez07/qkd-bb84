/**
 * Core BB84 vocabulary.
 *
 * In BB84 each bit is encoded in one of two conjugate bases. The rectilinear
 * basis uses the horizontal/vertical polarizations |0> and |1>; the diagonal
 * basis uses |+> and |-> at 45 degrees. A measurement in the matching basis
 * recovers the bit exactly; a measurement in the wrong basis gives a random
 * result, which is what makes eavesdropping detectable.
 */

/** A classical bit value. */
export type Bit = 0 | 1;

/** The two BB84 encoding bases. */
export enum Basis {
  Rectilinear = "+",
  Diagonal = "x",
}

/** Both bases, handy for random choice and iteration. */
export const BASES: readonly Basis[] = [Basis.Rectilinear, Basis.Diagonal];

/** A qubit on the wire: a bit value prepared in a given basis. */
export interface Qubit {
  bit: Bit;
  basis: Basis;
}
