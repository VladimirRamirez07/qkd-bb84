# Roadmap

Built in small, verifiable phases. Each phase ends with passing tests and a
commit; feature phases are developed on their own branch and merged through a
pull request. The protocol core has no browser dependency and is fully
unit-tested, driven by a seedable RNG so runs are reproducible.

- [x] Phase 0 - Foundation: TypeScript, Vite, Vitest, CI, a seedable RNG and the
      BB84 bit/basis types.
- [ ] Phase 1 - Qubit preparation and measurement in the two conjugate bases:
      same basis recovers the bit, wrong basis gives a random result.
- [ ] Phase 2 - The BB84 protocol: Alice's random bits and bases, Bob's random
      bases, and key sifting (keep the positions where the bases agree).
- [ ] Phase 3 - Eavesdropper: an intercept-resend Eve that injects about 25%
      QBER into the sifted key.
- [ ] Phase 4 - Error estimation: QBER by sampling and eavesdropper detection
      against a threshold.
- [ ] Phase 5 - Post-processing: parameter estimation, error correction and
      privacy amplification (hash-based key shrinking).
- [ ] Phase 6 - Interactive view: run the protocol, visualize photons, bases,
      sifting and QBER, with and without Eve and a channel-noise control.
- [ ] Phase 7 - Scenarios and statistics: QBER vs eavesdropping fraction, secure
      key rate, with charts.
- [ ] Phase 8 - Polish: README gallery, GIFs and documentation.
