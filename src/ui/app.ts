/**
 * Interactive BB84 view. Running a session transmits the qubits, sifts, estimates
 * the QBER, decides whether to trust the channel, and (when it does) reconciles
 * and privacy-amplifies the key. The channel strip shows, qubit by qubit, Alice's
 * and Bob's bases and bits, Eve's interception when she is active, and which
 * positions were kept, dropped or turned into errors.
 */
import { runSession, SessionResult } from "../core/session";
import { Basis } from "../core/types";

const STRIP_LIMIT = 40;

interface Controls {
  length: number;
  noise: number;
  sample: number;
  eve: boolean;
}

export function mountApp(root: HTMLElement): void {
  root.innerHTML = SHELL;

  const lengthInput = root.querySelector<HTMLInputElement>("#length")!;
  const noiseInput = root.querySelector<HTMLInputElement>("#noise")!;
  const sampleInput = root.querySelector<HTMLInputElement>("#sample")!;
  const eveToggle = root.querySelector<HTMLButtonElement>("#eve")!;
  const runBtn = root.querySelector<HTMLButtonElement>("#run")!;

  const lengthVal = root.querySelector<HTMLSpanElement>("#length-val")!;
  const noiseVal = root.querySelector<HTMLSpanElement>("#noise-val")!;
  const sampleVal = root.querySelector<HTMLSpanElement>("#sample-val")!;

  const verdict = root.querySelector<HTMLDivElement>("#verdict")!;
  const metrics = root.querySelector<HTMLDivElement>("#metrics")!;
  const stripMeta = root.querySelector<HTMLDivElement>("#strip-meta")!;
  const strip = root.querySelector<HTMLDivElement>("#strip")!;
  const keybits = root.querySelector<HTMLDivElement>("#keybits")!;

  const controls: Controls = { length: 96, noise: 0, sample: 0.25, eve: false };

  function syncLabels(): void {
    lengthVal.textContent = String(controls.length);
    noiseVal.textContent = `${Math.round(controls.noise * 100)}%`;
    sampleVal.textContent = `${Math.round(controls.sample * 100)}%`;
    eveToggle.classList.toggle("on", controls.eve);
  }

  lengthInput.addEventListener("input", () => {
    controls.length = Number(lengthInput.value);
    syncLabels();
  });
  noiseInput.addEventListener("input", () => {
    controls.noise = Number(noiseInput.value);
    syncLabels();
  });
  sampleInput.addEventListener("input", () => {
    controls.sample = Number(sampleInput.value);
    syncLabels();
  });
  eveToggle.addEventListener("click", () => {
    controls.eve = !controls.eve;
    syncLabels();
  });
  runBtn.addEventListener("click", run);

  function run(): void {
    const result = runSession({
      length: controls.length,
      seed: Math.floor(Math.random() * 1_000_000_000),
      eavesdrop: controls.eve,
      noise: controls.noise,
      sampleFraction: controls.sample,
    });
    render(result);
  }

  function render(r: SessionResult): void {
    // Verdict.
    if (r.aborted) {
      verdict.className = "verdict aborted";
      verdict.innerHTML =
        '<span class="dot"></span><span>Eavesdropper detected &mdash; channel aborted, no key</span>';
    } else {
      verdict.className = "verdict secure";
      verdict.innerHTML =
        '<span class="dot"></span><span>Secure key established</span>';
    }

    // Metrics.
    const s = r.stats;
    const qberWarn = r.detected ? "warn" : "";
    metrics.innerHTML = `
      ${metric("Qubits sent", String(s.sent))}
      ${metric("Sifted", `${s.sifted}`)}
      ${metric("Sift rate", `${(s.siftRate * 100).toFixed(0)}%`)}
      ${metric("QBER", `${(s.qber * 100).toFixed(1)}%`, qberWarn)}
      ${metric("Leaked", String(s.leakedBits))}
      ${metric("Final key", String(s.finalLength), "accent")}
    `;

    // Channel strip.
    const n = Math.min(r.run.length, STRIP_LIMIT);
    stripMeta.textContent =
      r.run.length > STRIP_LIMIT
        ? `Showing the first ${STRIP_LIMIT} of ${r.run.length} qubits.`
        : `All ${r.run.length} qubits.`;

    const rows = r.run.eavesdropper
      ? ["Alice", "Eve", "Bob", "Sift"]
      : ["Alice", "Bob", "Sift"];
    const labels = rows.map((label) => `<div>${label}</div>`).join("");

    const cols: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const sifted = r.run.aliceBases[i] === r.run.bobBases[i];
      const error = sifted && r.run.aliceBits[i] !== r.run.bobResults[i];
      const cells: string[] = [];
      cells.push(qubitCell(r.run.aliceBases[i], r.run.aliceBits[i]));
      if (r.run.eavesdropper) {
        cells.push(qubitCell(r.run.eveBases![i], r.run.eveResults![i], true));
      }
      cells.push(qubitCell(r.run.bobBases[i], r.run.bobResults[i]));
      cells.push(siftCell(sifted, error));
      cols.push(`<div class="strip-grid">${cells.join("")}</div>`);
    }

    strip.innerHTML = `
      <div class="strip-wrap">
        <div class="rowlabels">${labels}</div>
        <div style="display:flex; gap:3px;">${cols.join("")}</div>
      </div>
    `;

    // Final key.
    if (r.aborted || !r.finalKey || r.finalKey.length === 0) {
      keybits.className = "keybits empty";
      keybits.textContent = r.aborted
        ? "No key: the session was aborted because the measured error rate is too high to be safe."
        : "No key distilled from this run.";
    } else {
      keybits.className = "keybits";
      keybits.textContent = r.finalKey.join("");
    }
  }

  syncLabels();
  run();
}

function metric(name: string, num: string, cls = ""): string {
  return `<div class="metric"><div class="name">${name}</div><div class="num ${cls}">${num}</div></div>`;
}

function qubitCell(basis: Basis, bit: number, eve = false): string {
  const kind = basis === Basis.Rectilinear ? "rect" : "diag";
  const glyph = basis === Basis.Rectilinear ? "+" : "\u00d7";
  return `<div class="cell ${kind}${eve ? " eve" : ""}">${glyph}${bit}</div>`;
}

function siftCell(sifted: boolean, error: boolean): string {
  if (!sifted) return '<div class="cell sift-drop">&middot;</div>';
  if (error) return '<div class="cell sift-error">&times;</div>';
  return '<div class="cell sift-keep">&check;</div>';
}

const SHELL = `
  <header class="masthead">
    <div>
      <h1>BB84 <span>&mdash; quantum key distribution</span></h1>
    </div>
    <p>Alice and Bob build a shared secret over a quantum channel, and an eavesdropper gives herself away by the errors she leaves behind.</p>
  </header>
  <div class="layout">
    <section class="stage">
      <div class="verdict secure" id="verdict"></div>
      <div class="card">
        <h2>Results</h2>
        <div class="metrics" id="metrics"></div>
      </div>
      <div class="card">
        <h2>Quantum channel</h2>
        <div class="strip-meta" id="strip-meta"></div>
        <div class="strip" id="strip"></div>
        <div class="legend">
          <span class="key"><span class="chip" style="background:rgba(124,147,255,0.35)"></span>+ rectilinear basis</span>
          <span class="key"><span class="chip" style="background:rgba(52,211,180,0.35)"></span>&times; diagonal basis</span>
          <span class="key"><span class="chip" style="background:var(--teal-soft)"></span>kept (bases match)</span>
          <span class="key"><span class="chip" style="background:var(--red-soft)"></span>error</span>
        </div>
      </div>
      <div class="card">
        <h2>Final shared key</h2>
        <div class="keybits" id="keybits"></div>
      </div>
    </section>
    <aside class="panel">
      <div class="card">
        <h2>Parameters</h2>
        <div class="control">
          <label>Qubits sent <span class="value" id="length-val">96</span></label>
          <input type="range" id="length" min="16" max="256" step="8" value="96" />
        </div>
        <div class="control">
          <label>Channel noise <span class="value" id="noise-val">0%</span></label>
          <input type="range" id="noise" min="0" max="0.2" step="0.01" value="0" />
        </div>
        <div class="control">
          <label>QBER sample <span class="value" id="sample-val">25%</span></label>
          <input type="range" id="sample" min="0.1" max="0.5" step="0.05" value="0.25" />
        </div>
      </div>
      <div class="card">
        <h2>Eavesdropper</h2>
        <button class="toggle" id="eve">
          <span>Eve intercepts</span>
          <span class="switch"></span>
        </button>
      </div>
      <button class="btn" id="run">Run protocol</button>
    </aside>
  </div>
`;
