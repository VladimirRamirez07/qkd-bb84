#!/usr/bin/env python3
"""
Render README gallery GIFs for qkd-bb84.

This reimplements the BB84 protocol (the same mulberry32 RNG, measurement rule,
intercept-resend eavesdropper, QBER estimation, Cascade reconciliation and
Toeplitz privacy amplification as the TypeScript engine) and draws three views in
the UI's visual language: a clean secure run, a run where Eve is detected, and the
security sweep. Frames are assembled into GIFs with ffmpeg.
"""
import math
import os
import shutil
import subprocess

import cairocffi as cairo

MASK = 0xFFFFFFFF


class Random:
    def __init__(self, seed=1):
        self.state = (seed & MASK) or 0x9E3779B9

    def next(self):
        self.state = (self.state + 0x6D2B79F5) & MASK
        t = self.state
        t = ((t ^ (t >> 15)) * (t | 1)) & MASK
        t ^= (t + ((t ^ (t >> 7)) * (t | 61)) & MASK) & MASK
        t &= MASK
        return ((t ^ (t >> 14)) & MASK) / 4294967296

    def bit(self):
        return 0 if self.next() < 0.5 else 1

    def chance(self, p):
        return self.next() < p

    def int(self, n):
        return int(self.next() * n)


RECT, DIAG = "+", "x"


def random_basis(rng):
    return RECT if rng.bit() == 0 else DIAG


def measure(bit, qbasis, mbasis, rng):
    return bit if qbasis == mbasis else rng.bit()


def run_bb84(length, rng, eavesdrop=False, eve_fraction=None, noise=0.0):
    frac = eve_fraction if eve_fraction is not None else (1.0 if eavesdrop else 0.0)
    active = frac > 0
    a_bits, a_bases, b_bases, b_res = [], [], [], []
    e_bases, e_res = [], []
    for _ in range(length):
        bit = rng.bit()
        ab = random_basis(rng)
        bb = random_basis(rng)
        on_bit, on_basis = bit, ab
        if active:
            if rng.chance(frac):
                eb = random_basis(rng)
                ebit = measure(on_bit, on_basis, eb, rng)
                e_bases.append(eb)
                e_res.append(ebit)
                on_bit, on_basis = ebit, eb
            else:
                e_bases.append(None)
                e_res.append(None)
        if noise > 0 and rng.chance(noise):
            on_bit ^= 1
        res = measure(on_bit, on_basis, bb, rng)
        a_bits.append(bit)
        a_bases.append(ab)
        b_bases.append(bb)
        b_res.append(res)
    sift = [i for i in range(length) if a_bases[i] == b_bases[i]]
    return dict(length=length, eavesdropper=active, aliceBits=a_bits,
                aliceBases=a_bases, bobBases=b_bases, bobResults=b_res,
                eveBases=e_bases if active else None,
                eveResults=e_res if active else None, sift=sift,
                aliceKey=[a_bits[i] for i in sift],
                bobKey=[b_res[i] for i in sift])


def error_rate(a, b):
    n = min(len(a), len(b))
    if n == 0:
        return 0.0
    return sum(1 for i in range(n) if a[i] != b[i]) / n


def estimate_qber(a, b, fraction, rng):
    n = min(len(a), len(b))
    size = min(n, round(n * fraction))
    order = list(range(n))
    for i in range(size):
        j = i + rng.int(n - i)
        order[i], order[j] = order[j], order[i]
    sampled = set(order[:size])
    errs = sum(1 for i in sampled if a[i] != b[i])
    rem_a = [a[i] for i in range(n) if i not in sampled]
    rem_b = [b[i] for i in range(n) if i not in sampled]
    qber = 0.0 if size == 0 else errs / size
    return qber, rem_a, rem_b


def parity(key, idx):
    p = 0
    for i in idx:
        p ^= key[i]
    return p & 1


def reconcile(alice, bob, rng, initial_block=8, max_passes=12):
    n = min(len(alice), len(bob))
    corrected = bob[:n]
    leaked = 0
    block = max(2, initial_block)
    for _ in range(max_passes):
        order = list(range(n))
        for i in range(n - 1, 0, -1):
            j = rng.int(i + 1)
            order[i], order[j] = order[j], order[i]
        mismatches = 0
        start = 0
        while start < n:
            blk = order[start:start + block]
            leaked += 1
            if parity(alice, blk) != parity(corrected, blk):
                mismatches += 1
                idx = blk
                while len(idx) > 1:
                    mid = len(idx) // 2
                    left = idx[:mid]
                    leaked += 1
                    if parity(alice, left) != parity(corrected, left):
                        idx = left
                    else:
                        idx = idx[mid:]
                corrected[idx[0]] ^= 1
            start += block
        if mismatches == 0:
            break
        block = min(n, block * 2)
    return corrected, leaked


def binary_entropy(p):
    if p <= 0 or p >= 1:
        return 0.0
    return -p * math.log2(p) - (1 - p) * math.log2(1 - p)


def secure_key_length(n, qber, leaked, margin=0):
    return max(0, math.floor(n - n * binary_entropy(qber) - leaked - margin))


def run_session(length, seed=1, eavesdrop=False, eve_fraction=None, noise=0.0,
                sample=0.25, threshold=0.11):
    rng = Random(seed)
    run = run_bb84(length, rng, eavesdrop, eve_fraction, noise)
    qber, rem_a, rem_b = estimate_qber(run["aliceKey"], run["bobKey"], sample, rng)
    detected = qber > threshold
    sift = len(run["sift"])
    sift_rate = 0 if length == 0 else sift / length
    if detected:
        return dict(run=run, qber=qber, siftRate=sift_rate, detected=True,
                    aborted=True, leaked=0, finalLength=0)
    corrected, leaked = reconcile(rem_a, rem_b, rng)
    final_len = secure_key_length(len(rem_a), qber, leaked)
    return dict(run=run, qber=qber, siftRate=sift_rate, detected=False,
                aborted=False, leaked=leaked, finalLength=final_len)


def linspace(a, b, count):
    if count < 2:
        return [a]
    return [a + (b - a) * i / (count - 1) for i in range(count)]


def sweep(values, to_opts, repeats=12):
    pts = []
    for vi, v in enumerate(values):
        q = kr = det = 0.0
        for r in range(repeats):
            seed = 1 + vi * 100003 + r * 131
            s = run_session(**to_opts(v, seed))
            q += s["qber"]
            kr += s["finalLength"] / s["run"]["length"]
            det += 1 if s["aborted"] else 0
        pts.append(dict(value=v, qber=q / repeats, keyRate=kr / repeats,
                        detectedRate=det / repeats))
    return pts


# --- Rendering -------------------------------------------------------------
BG = (10 / 255, 12 / 255, 18 / 255)
SURFACE2 = (23 / 255, 27 / 255, 40 / 255)
TEXT = (232 / 255, 235 / 255, 244 / 255)
MUTED = (154 / 255, 163 / 255, 184 / 255)
FAINT = (100 / 255, 110 / 255, 134 / 255)
ACCENT = (124 / 255, 147 / 255, 255 / 255)
TEAL = (52 / 255, 211 / 255, 180 / 255)
AMBER = (242 / 255, 180 / 255, 91 / 255)
RED = (255 / 255, 107 / 255, 107 / 255)

STRIP_N = 40
CELL = 19
GAP = 3
W = 860


def strip_frame(ctx, run, reveal, title, secure):
    rows = ["Alice", "Eve", "Bob", "Sift"] if run["eavesdropper"] else ["Alice", "Bob", "Sift"]
    H = 150 + len(rows) * (CELL + GAP)
    ctx.set_source_rgb(*BG)
    ctx.rectangle(0, 0, W, H)
    ctx.fill()

    ctx.select_font_face("DejaVu Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(19)
    ctx.set_source_rgb(*TEXT)
    ctx.move_to(24, 34)
    ctx.show_text(title)

    # Verdict pill.
    col = TEAL if secure else RED
    label = "Secure key established" if secure else "Eavesdropper detected - channel aborted"
    ctx.set_source_rgba(*col, 0.14)
    rounded_rect(ctx, 24, 50, W - 48, 34, 8)
    ctx.fill()
    ctx.set_source_rgb(*col)
    ctx.arc(44, 67, 5, 0, 2 * math.pi)
    ctx.fill()
    ctx.select_font_face("DejaVu Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(13)
    ctx.set_source_rgb(*TEXT)
    ctx.move_to(58, 72)
    ctx.show_text(label)

    # Strip.
    x0 = 24 + 52
    y0 = 104
    ctx.set_font_size(10)
    for r, name in enumerate(rows):
        ctx.set_source_rgb(*FAINT)
        ctx.move_to(24, y0 + r * (CELL + GAP) + CELL - 6)
        ctx.show_text(name.upper())
    for i in range(min(reveal, STRIP_N)):
        cx = x0 + i * (CELL + GAP)
        sifted = run["aliceBases"][i] == run["bobBases"][i]
        error = sifted and run["aliceBits"][i] != run["bobResults"][i]
        cells = [("q", run["aliceBases"][i], run["aliceBits"][i])]
        if run["eavesdropper"]:
            cells.append(("eve", run["eveBases"][i], run["eveResults"][i]))
        cells.append(("q", run["bobBases"][i], run["bobResults"][i]))
        cells.append(("sift", sifted, error))
        for r, cell in enumerate(cells):
            cy = y0 + r * (CELL + GAP)
            draw_cell(ctx, cx, cy, cell)


def draw_cell(ctx, x, y, cell):
    kind = cell[0]
    if kind == "sift":
        sifted, error = cell[1], cell[2]
        if not sifted:
            bg, fg, glyph = None, FAINT, "\u00b7"
        elif error:
            bg, fg, glyph = (RED, 0.18), RED, "\u00d7"
        else:
            bg, fg, glyph = (TEAL, 0.16), TEAL, "\u2713"
    else:
        basis, bit = cell[1], cell[2]
        if basis is None:
            bg, fg, glyph = None, FAINT, "\u00b7"
        else:
            fg = ACCENT if basis == RECT else TEAL
            glyph = ("+" if basis == RECT else "\u00d7") + str(bit)
            bg = (fg, 0.10)
    if bg is not None:
        ctx.set_source_rgba(*bg[0], bg[1])
    else:
        ctx.set_source_rgb(*SURFACE2)
    rounded_rect(ctx, x, y, CELL, CELL, 4)
    ctx.fill()
    ctx.set_source_rgb(*fg)
    ctx.select_font_face("DejaVu Sans Mono", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(9)
    ext = ctx.text_extents(glyph)
    ctx.move_to(x + CELL / 2 - ext[2] / 2 - ext[0], y + CELL / 2 + 3)
    ctx.show_text(glyph)


def rounded_rect(ctx, x, y, w, h, r):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


SWH = 360


def sweep_frame(ctx, points, reveal, xmax, xlabel):
    ctx.set_source_rgb(*BG)
    ctx.rectangle(0, 0, W, SWH)
    ctx.fill()

    ctx.select_font_face("DejaVu Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(18)
    ctx.set_source_rgb(*TEXT)
    ctx.move_to(24, 32)
    ctx.show_text("Security sweep")

    padL, padR, padT, padB = 52, 24, 54, 48
    pw = W - padL - padR
    ph = SWH - padT - padB
    x0, ybot = padL, padT + ph

    def px(v):
        return x0 + (v / xmax) * pw

    def py(v):
        return ybot - v * ph

    ctx.select_font_face("DejaVu Sans Mono", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(10)
    for i in range(5):
        yv = i / 4
        y = py(yv)
        ctx.set_source_rgba(1, 1, 1, 0.05)
        ctx.set_line_width(1)
        ctx.move_to(x0, y)
        ctx.line_to(x0 + pw, y)
        ctx.stroke()
        ctx.set_source_rgba(*MUTED, 0.8)
        ext = ctx.text_extents(f"{yv:.2f}")
        ctx.move_to(x0 - 8 - ext[2], y + 3)
        ctx.show_text(f"{yv:.2f}")

    # Threshold.
    ctx.set_source_rgba(*RED, 0.55)
    ctx.set_dash([4, 4])
    ctx.move_to(x0, py(0.11))
    ctx.line_to(x0 + pw, py(0.11))
    ctx.stroke()
    ctx.set_dash([])

    for i in range(5):
        xv = xmax * i / 4
        ctx.set_source_rgba(*MUTED, 0.8)
        s = f"{xv:.2f}"
        ext = ctx.text_extents(s)
        ctx.move_to(px(xv) - ext[2] / 2, ybot + 16)
        ctx.show_text(s)
    ctx.set_source_rgba(*FAINT, 0.95)
    ext = ctx.text_extents(xlabel)
    ctx.move_to(x0 + pw / 2 - ext[2] / 2, ybot + 32)
    ctx.show_text(xlabel)

    for field, color in (("qber", ACCENT), ("keyRate", TEAL), ("detectedRate", AMBER)):
        ctx.set_source_rgb(*color)
        ctx.set_line_width(2)
        ctx.new_path()
        for i in range(min(reveal, len(points))):
            p = points[i]
            x, y = px(p["value"]), py(p[field])
            ctx.move_to(x, y) if i == 0 else ctx.line_to(x, y)
        ctx.stroke()
        for i in range(min(reveal, len(points))):
            p = points[i]
            ctx.arc(px(p["value"]), py(p[field]), 2.6, 0, 2 * math.pi)
            ctx.fill()


def assemble(frames_dir, gif_path, fps):
    palette = os.path.join(frames_dir, "palette.png")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps),
                    "-i", os.path.join(frames_dir, "f%04d.png"),
                    "-vf", "palettegen=max_colors=128", palette], check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps),
                    "-i", os.path.join(frames_dir, "f%04d.png"), "-i", palette,
                    "-lavfi", "paletteuse=dither=bayer:bayer_scale=3", gif_path],
                   check=True)
    shutil.rmtree(frames_dir)
    return os.path.getsize(gif_path) // 1024


def render_strip_gif(outdir, name, session, title):
    run = session["run"]
    secure = not session["aborted"]
    rows = 4 if run["eavesdropper"] else 3
    H = 150 + rows * (CELL + GAP)
    frames_dir = os.path.join(outdir, f"_f_{name}")
    os.makedirs(frames_dir, exist_ok=True)
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surface)
    f = 0
    for reveal in range(0, STRIP_N + 1):
        strip_frame(ctx, run, reveal, title, secure)
        surface.write_to_png(os.path.join(frames_dir, f"f{f:04d}.png"))
        f += 1
    for _ in range(18):  # hold
        strip_frame(ctx, run, STRIP_N, title, secure)
        surface.write_to_png(os.path.join(frames_dir, f"f{f:04d}.png"))
        f += 1
    kb = assemble(frames_dir, os.path.join(outdir, f"{name}.gif"), 24)
    print(f"  {name:12s} -> {name}.gif ({kb} KB)")


def render_sweep_gif(outdir):
    points = sweep(linspace(0, 1, 11),
                   lambda v, s: dict(length=300, seed=s, eve_fraction=v))
    frames_dir = os.path.join(outdir, "_f_sweep")
    os.makedirs(frames_dir, exist_ok=True)
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, SWH)
    ctx = cairo.Context(surface)
    f = 0
    for reveal in range(0, len(points) + 1):
        sweep_frame(ctx, points, reveal, 1.0, "Eve interception fraction")
        surface.write_to_png(os.path.join(frames_dir, f"f{f:04d}.png"))
        f += 1
    for _ in range(24):
        sweep_frame(ctx, points, len(points), 1.0, "Eve interception fraction")
        surface.write_to_png(os.path.join(frames_dir, f"f{f:04d}.png"))
        f += 1
    kb = assemble(frames_dir, os.path.join(outdir, "security-sweep.gif"), 14)
    print(f"  {'sweep':12s} -> security-sweep.gif ({kb} KB)")


def main():
    outdir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "docs"))
    os.makedirs(outdir, exist_ok=True)
    print("Rendering gallery GIFs:")

    # A clean secure run (pick a seed that keeps a healthy key).
    secure = run_session(length=96, seed=20250101, sample=0.25)
    render_strip_gif(outdir, "secure-run", secure, "BB84  -  secure run")

    # An eavesdropped run that gets detected.
    attacked = run_session(length=96, seed=77, eavesdrop=True, sample=0.25)
    render_strip_gif(outdir, "eavesdropper", attacked, "BB84  -  Eve intercepts")

    render_sweep_gif(outdir)
    print("Done.")


if __name__ == "__main__":
    main()
