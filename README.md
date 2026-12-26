# qkd-bb84

A BB84 quantum key distribution simulator built from scratch in TypeScript: the
protocol, an intercept-resend eavesdropper, error estimation and post-processing,
with an interactive view. No cryptography or numerical libraries.

Part of a computational-science series alongside a CPU ray tracer, a CHIP-8
emulator, a 2D physics engine, a quantum simulator, a quantum assembler/VM and a
1D Schrodinger solver.

## Status

Phase 0 (foundation) is in place: the TypeScript + Vite + Vitest toolchain, a
seedable RNG for reproducible runs, the BB84 bit/basis types, and continuous
integration. See `docs/ROADMAP.md` for the plan.

## Getting started

Requires Node.js 20 or newer.

    npm install
    npm run dev        # start the demo at http://localhost:5173

Development tasks:

    npm test           # run the test suite
    npm run typecheck
    npm run build

## License

MIT. See `LICENSE`.
