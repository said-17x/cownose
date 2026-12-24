// Reads the pattern of a nose from a photo, and compares two patterns. Plain JavaScript, no model and no packages.
//
// 1. The photo is made grey and small, small drops and glints are smoothed away, and light and shade are evened out.
// 2. It looks for bumps and junctions that stand out at their own size, and describes the ridges around each one
//    (the SIFT method, Lowe 2004; its patent ended in 2020).
// 3. Two photos show the same nose when many of those places look alike AND lie in the same arrangement.
//    Once a rough fit is found it looks again, more closely, at where each place should be. To take away luck, it does the
//    same with one nose pushed aside, and counts only what is above that. The score is the number of places that agree.

export const SIZE = 512;      // longest side of the photo as it is read
const MOST = 700;             // places kept per photo
const PER_CELL = 18;          // and per cell of an 8 x 8 grid, so that one shiny patch cannot use them all up
const OCTAVES = 4, STEPS = 3, SIGMA = 1.6;

/** Makes a row of numbers longer or shorter: which old ones each new one is made of, and how much of each. */
function weights(from, to) {
  const k = from / to, r = Math.max(1, k), out = [];
  for (let i = 0; i < to; i++) { const c = (i + 0.5) * k - 0.5, a = Math.max(0, Math.ceil(c - r)), b = Math.min(from - 1, Math.floor(c + r)), f = new Float32Array(b - a + 1); let sum = 0; for (let j = a; j <= b; j++) sum += f[j - a] = Math.max(1e-6, 1 - Math.abs(j - c) / r); for (let j = 0; j < f.length; j++) f[j] /= sum; out.push([a, f]); }
  return out;
}
/** Grey, with the longest side always the same, for large and small photos alike. */
export function resize(rgba, w, h, size = SIZE) {
  const k = size / Math.max(w, h), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), X = weights(w, W), Y = weights(h, H), mid = new Float32Array(W * h), out = new Float32Array(W * H), row = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0, p = y * w * 4; x < w; x++, p += 4) row[x] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    for (let x = 0; x < W; x++) { const [a, f] = X[x]; let v = 0; for (let j = 0; j < f.length; j++) v += f[j] * row[a + j]; mid[y * W + x] = v; }
  }
  for (let y = 0; y < H; y++) { const [a, f] = Y[y]; for (let j = 0; j < f.length; j++) { const o = (a + j) * W, t = y * W; for (let x = 0; x < W; x++) out[t + x] += f[j] * mid[o + x]; } }
  return { w: W, h: H, px: out };
}

/**
 * Smooths away sweat drops, glints and bits of straw: each pixel becomes the 9th darkest of 25 around it.
 * Drops are in other spots an hour later. Without this step, photos from one sitting match by their drops instead of their skin.
 */
function wipe({ w, h, px }) {
  const out = px.slice(), low = new Float32Array(9);
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
    let n = 0;
    for (let j = -4; j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) {
      const v = px[(y + j) * w + x + i]; if (n === 9 && v >= low[8]) continue;
      let k = n < 9 ? n++ : 8; while (k > 0 && low[k - 1] > v) { low[k] = low[k - 1]; k--; } low[k] = v;
    }
    out[y * w + x] = low[8];
  }
  return { w, h, px: out };
}

/** Takes away slow changes of light and brings faint and strong ridges to the same strength. */
function even({ w, h, px }) {
  const r = Math.round(Math.max(w, h) * 0.05), W = w + 1, a = new Float64Array(W * (h + 1)), b = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0, q = 0;
    for (let x = 0; x < w; x++) { const v = px[y * w + x]; s += v; q += v * v; a[(y + 1) * W + x + 1] = a[y * W + x + 1] + s; b[(y + 1) * W + x + 1] = b[y * W + x + 1] + q; }
  }
  const out = new Float32Array(w * h); let spread = 0;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), n = (x1 - x0) * (y1 - y0);
      const at = (t) => t[y1 * W + x1] - t[y0 * W + x1] - t[y1 * W + x0] + t[y0 * W + x0];
      const m = at(a) / n, sd = Math.sqrt(Math.max(0, at(b) / n - m * m));
      spread += sd; out[y * w + x] = (px[y * w + x] - m) / (sd + 4);
    }
  }
  return { w, h, px: out, contrast: spread / (w * h) };
}

function blur({ w, h, px }, sigma) {
  const r = Math.ceil(sigma * 3), k = new Float32Array(2 * r + 1); let sum = 0;
  for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp(-i * i / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const mid = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0; const o = y * w;
    if (x >= r && x < w - r) for (let i = -r; i <= r; i++) s += k[i + r] * px[o + x + i];
    else for (let i = -r; i <= r; i++) s += k[i + r] * px[o + Math.min(w - 1, Math.max(0, x + i))];
    mid[o + x] = s;
  }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) {
    const o = Math.min(h - 1, Math.max(0, y + i)) * w, t = y * w, f = k[i + r];
    for (let x = 0; x < w; x++) out[t + x] += f * mid[o + x];
  }
  return { w, h, px: out };
}

const half = ({ w, h, px }) => {
  const W = w >> 1, H = h >> 1, out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = px[2 * y * w + 2 * x];
  return { w: W, h: H, px: out };
};

/** Places that stand out from their surroundings at their own size. */
function places(layers, octave, found) {
  const { w, h } = layers[0], dogs = [];
  for (let i = 0; i + 1 < layers.length; i++) { const d = new Float32Array(w * h), a = layers[i].px, b = layers[i + 1].px; for (let p = 0; p < d.length; p++) d[p] = b[p] - a[p]; dogs.push(d); }
  const edge = 8;
  for (let s = 1; s <= STEPS; s++) {
    const d = dogs[s], lo = dogs[s - 1], hi = dogs[s + 1];
    for (let y = edge; y < h - edge; y++) for (let x = edge; x < w - edge; x++) {
      const p = y * w + x, v = d[p]; if (Math.abs(v) < 0.04) continue;
      const up = v > 0; let top = true;
      for (let j = -1; j <= 1 && top; j++) for (let i = -1; i <= 1; i++) {
        const q = p + j * w + i;
        if (up ? (lo[q] >= v || hi[q] >= v || (q !== p && d[q] >= v)) : (lo[q] <= v || hi[q] <= v || (q !== p && d[q] <= v))) { top = false; break; }
      }
      if (!top) continue;
      // a place along a straight ridge can slide, so it is no use
      const xx = d[p + 1] + d[p - 1] - 2 * v, yy = d[p + w] + d[p - w] - 2 * v, xy = (d[p + w + 1] - d[p + w - 1] - d[p - w + 1] + d[p - w - 1]) / 4;
      const tr = xx + yy, det = xx * yy - xy * xy; if (det <= 0 || tr * tr / det > 12.1) continue;
      const nudge = (g, c) => Math.max(-0.5, Math.min(0.5, c ? -g / c : 0)), ss = lo[p] + hi[p] - 2 * v;
      const dx = nudge((d[p + 1] - d[p - 1]) / 2, xx), dy = nudge((d[p + w] - d[p - w]) / 2, yy), ds = nudge((hi[p] - lo[p]) / 2, ss);
      found.push({ octave, layer: s, x: x + dx, y: y + dy, sigma: SIGMA * 2 ** ((s + ds) / STEPS), strength: Math.abs(v) });
    }
  }
}

/** The one or two main directions of the ridges around a place. */
function directions({ w, h, px }, x, y, sigma) {
  const bins = new Float32Array(36), s = 1.5 * sigma, r = Math.round(3 * s), cx = Math.round(x), cy = Math.round(y);
  for (let j = Math.max(1, cy - r); j <= Math.min(h - 2, cy + r); j++) for (let i = Math.max(1, cx - r); i <= Math.min(w - 2, cx + r); i++) {
    const p = j * w + i, gx = px[p + 1] - px[p - 1], gy = px[p + w] - px[p - w], d2 = (i - x) ** 2 + (j - y) ** 2;
    bins[(Math.floor(Math.atan2(gy, gx) / (2 * Math.PI) * 36) + 36) % 36] += Math.hypot(gx, gy) * Math.exp(-d2 / (2 * s * s));
  }
  let b = bins; for (let t = 0; t < 4; t++) { const c = new Float32Array(36); for (let i = 0; i < 36; i++) c[i] = (b[(i + 35) % 36] + b[i] + b[(i + 1) % 36]) / 3; b = c; }
  const most = Math.max(...b), out = [];
  for (let i = 0; i < 36; i++) {
    const l = b[(i + 35) % 36], c = b[i], n = b[(i + 1) % 36];
    if (c > l && c >= n && c > 0.85 * most) out.push([c, (i + 0.5 + 0.5 * (l - n) / (l - 2 * c + n)) / 36 * 2 * Math.PI]);
  }
  return out.sort((a, c) => c[0] - a[0]).slice(0, 2).map((o) => o[1]);
}

/** 128 numbers that describe the ridges around a place, turned to its own direction. */
function describe({ w, h, px }, x, y, sigma, angle, out, at) {
  const cell = 3 * sigma, r = Math.round(cell * Math.SQRT2 * 2.5), c = Math.cos(angle) / cell, s = Math.sin(angle) / cell, v = new Float32Array(128), cx = Math.round(x), cy = Math.round(y);
  for (let j = Math.max(1, cy - r); j <= Math.min(h - 2, cy + r); j++) for (let i = Math.max(1, cx - r); i <= Math.min(w - 2, cx + r); i++) {
    const dx = i - x, dy = j - y, u = c * dx + s * dy, t = -s * dx + c * dy, a = u + 1.5, b = t + 1.5; if (a <= -1 || a >= 4 || b <= -1 || b >= 4) continue;
    const p = j * w + i, gx = px[p + 1] - px[p - 1], gy = px[p + w] - px[p - w], m = Math.sqrt(gx * gx + gy * gy) * Math.exp(-(u * u + t * t) / 8);
    let o = (Math.atan2(gy, gx) - angle) / (2 * Math.PI) * 8; o -= Math.floor(o / 8) * 8;
    const a0 = Math.floor(a), b0 = Math.floor(b), o0 = Math.floor(o), fa = a - a0, fb = b - b0, fo = o - o0;
    for (let A = 0; A < 2; A++) { const ia = a0 + A; if (ia < 0 || ia > 3) continue; const wa = m * (A ? fa : 1 - fa);
      for (let B = 0; B < 2; B++) { const ib = b0 + B; if (ib < 0 || ib > 3) continue; const wb = wa * (B ? fb : 1 - fb), q = (ib * 4 + ia) * 8;
        v[q + (o0 & 7)] += wb * (1 - fo); v[q + ((o0 + 1) & 7)] += wb * fo; } }
  }
  let n = 0; for (const e of v) n += e * e; n = Math.sqrt(n) || 1;
  let sum = 0; for (let i = 0; i < 128; i++) sum += v[i] = Math.min(0.2, v[i] / n);
  for (let i = 0; i < 128; i++) out[at + i] = Math.min(255, Math.round(512 * Math.sqrt(v[i] / (sum || 1))));
}

/** One bit per number, for a quick first look. */
export function sketch(desc) {
  const n = desc.length / 128, bits = new Uint32Array(n * 4);
  for (let i = 0; i < n; i++) { const d = desc.subarray(i * 128, i * 128 + 128), mid = Uint8Array.from(d).sort()[64]; for (let k = 0; k < 128; k++) if (d[k] > mid) bits[i * 4 + (k >> 5)] |= 1 << (k & 31); }
  return bits;
}

/**
 * Reads a nose. rgba: the pixels of the photo, already cut to the nose.
 * Gives { w, h, n, at: x, y, size, direction of each place, desc, bits, quality }.
 */
export function readNose(rgba, w, h) {
  const small = resize(rgba, w, h), flat = even(wipe(small));
  let light = 0; for (const v of small.px) light += v; light /= small.px.length;

  const found = [], stacks = []; let base = blur(flat, Math.sqrt(SIGMA ** 2 - 0.25));
  for (let o = 0; o < OCTAVES && Math.min(base.w, base.h) > 24; o++) {
    const layers = [base]; for (let i = 1; i < STEPS + 3; i++) { const was = SIGMA * 2 ** ((i - 1) / STEPS), now = SIGMA * 2 ** (i / STEPS); layers.push(blur(layers[i - 1], Math.sqrt(now * now - was * was))); }
    stacks.push(layers); places(layers, o, found); base = half(layers[STEPS]);
  }
  found.sort((a, b) => b.strength - a.strength);
  const used = new Uint16Array(64), kept = [];
  for (const f of found) { const k = 2 ** f.octave, c = Math.min(7, Math.floor(f.y * k / flat.h * 8)) * 8 + Math.min(7, Math.floor(f.x * k / flat.w * 8)); if (used[c] >= PER_CELL) continue; used[c]++; kept.push(f); if (kept.length >= MOST) break; }

  const all = []; for (const f of kept) for (const a of directions(stacks[f.octave][f.layer], f.x, f.y, f.sigma)) all.push([f, a]);
  const n = all.length, at = new Float32Array(n * 4), desc = new Uint8Array(n * 128);
  all.forEach(([f, a], i) => { const k = 2 ** f.octave; at.set([f.x * k, f.y * k, f.sigma * k, a], i * 4); describe(stacks[f.octave][f.layer], f.x, f.y, f.sigma, a, desc, i * 128); });
  return { w: flat.w, h: flat.h, n, at, desc, bits: sketch(desc), quality: { places: kept.length, light, contrast: flat.contrast } };
}

const ones = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };

/** Places of a that look like exactly one place of b. */
function alike(a, b, ratio) {
  const out = [], A = a.bits, B = b.bits, da = a.desc, db = b.desc;
  for (let i = 0; i < a.n; i++) {
    const a0 = A[i * 4], a1 = A[i * 4 + 1], a2 = A[i * 4 + 2], a3 = A[i * 4 + 3], p = i * 128; let best = 1e9, next = 1e9, who = -1;
    for (let j = 0; j < b.n; j++) {
      const q = j * 4, first = ones(a0 ^ B[q]) + ones(a1 ^ B[q + 1]); if (first > 30 || first + ones(a2 ^ B[q + 2]) + ones(a3 ^ B[q + 3]) > 44) continue;
      let d = 0; const r = j * 128; for (let k = 0; k < 128 && d < next; k += 16) for (let l = k; l < k + 16; l++) { const e = da[p + l] - db[r + l]; d += e * e; }
      if (d < best) {
        // a second direction of the same place is not a rival
        if (who < 0 || Math.abs(b.at[who * 4] - b.at[q]) + Math.abs(b.at[who * 4 + 1] - b.at[q + 1]) > 3) next = best;
        best = d; who = j;
      } else if (d < next && Math.abs(b.at[who * 4] - b.at[q]) + Math.abs(b.at[who * 4 + 1] - b.at[q + 1]) > 3) next = d;
    }
    if (who >= 0 && best < ratio * ratio * Math.min(next, 160000)) out.push([i, who, best]);
  }
  return out;
}

/** Least squares: the stretch, turn and shift that carries the places of a onto those of b. */
function fit(a, b, pairs) {
  let n = 0, mx = 0, my = 0, ux = 0, uy = 0;
  for (const [i, j] of pairs) { n++; mx += a.at[i * 4]; my += a.at[i * 4 + 1]; ux += b.at[j * 4]; uy += b.at[j * 4 + 1]; }
  mx /= n; my /= n; ux /= n; uy /= n;
  let xx = 1e-6, xy = 0, yy = 1e-6, xu = 0, yu = 0, xv = 0, yv = 0;
  for (const [i, j] of pairs) { const x = a.at[i * 4] - mx, y = a.at[i * 4 + 1] - my, u = b.at[j * 4] - ux, v = b.at[j * 4 + 1] - uy; xx += x * x; xy += x * y; yy += y * y; xu += x * u; yu += y * u; xv += x * v; yv += y * v; }
  if (n < 6) { const s = xx + yy, c = (xu + yv) / s, d = (xv - yu) / s; return [c, -d, ux - c * mx + d * my, d, c, uy - d * mx - c * my]; } // too few for a full stretch
  const det = xx * yy - xy * xy; if (det < 1e-3) return null;
  const p = (xu * yy - yu * xy) / det, q = (yu * xx - xu * xy) / det, r = (xv * yy - yv * xy) / det, s = (yv * xx - xv * xy) / det;
  return [p, q, ux - p * mx - q * my, r, s, uy - r * mx - s * my];
}
/** Only what a person holding a phone can cause: some turn, some distance, a slanted view. */
function possible(m) { if (!m) return false; const [p, q, , r, s] = m, det = p * s - q * r; if (det < 0.12 || det > 8) return false; const f = p * p + q * q + r * r + s * s, big = Math.sqrt((f + Math.sqrt(Math.max(0, f * f - 4 * det * det))) / 2); return big * big / det < 2.2 && Math.abs(Math.atan2(r - q, p + s)) < 1.05; }

/** With b laid over a by m and then pushed aside by (sx, sy): the places that look alike right where they should be. */
function closer(a, b, m, sx, sy, size) {
  const A = a.at, B = b.at, scale = Math.sqrt(Math.abs(m[0] * m[4] - m[1] * m[3])), turn = Math.atan2(m[3] - m[1], m[0] + m[4]), reach = 0.02 * size, hit = new Map();
  for (let i = 0; i < a.n; i++) {
    const x = A[i * 4], y = A[i * 4 + 1], X = m[0] * x + m[1] * y + m[2] + sx, Y = m[3] * x + m[4] * y + m[5] + sy; let best = 80000, who = -1;
    for (let j = 0; j < b.n; j++) {
      if (Math.abs(B[j * 4] - X) > reach || Math.abs(B[j * 4 + 1] - Y) > reach) continue;
      let d = B[j * 4 + 3] - A[i * 4 + 3] - turn; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; const k = B[j * 4 + 2] / A[i * 4 + 2] / scale; if (Math.abs(d) > 0.5 || k > 1.6 || k < 0.62) continue;
      let s = 0; for (let l = 0; l < 128 && s < best; l++) { const e = a.desc[i * 128 + l] - b.desc[j * 128 + l]; s += e * e; } if (s < best) { best = s; who = j; }
    }
    if (who >= 0) hit.set(Math.round(B[who * 4] / 4) * 1000 + Math.round(B[who * 4 + 1] / 4), [x, y, B[who * 4], B[who * 4 + 1]]);
  }
  return [...hit.values()];
}

/**
 * Compares two noses. score: how many places look alike and lie in the same arrangement.
 * pairs: those places, as [x, y in a, x, y in b], to draw them.
 */
export function compare(a, b, ratio = 0.9) {
  const maybe = alike(a, b, ratio), size = Math.max(b.w, b.h), A = a.at, B = b.at; if (maybe.length < 4) return { score: 0, pairs: [] };
  const agree = (m, within) => {
    const scale = Math.sqrt(Math.abs(m[0] * m[4] - m[1] * m[3])), turn = Math.atan2(m[3] - m[1], m[0] + m[4]), t2 = (within * size) ** 2, out = [];
    for (const e of maybe) {
      const i = e[0] * 4, j = e[1] * 4, x = A[i], y = A[i + 1]; if ((m[0] * x + m[1] * y + m[2] - B[j]) ** 2 + (m[3] * x + m[4] * y + m[5] - B[j + 1]) ** 2 > t2) continue;
      let d = B[j + 3] - A[i + 3] - turn; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(d) > 0.5) continue;
      const k = B[j + 2] / A[i + 2] / scale; if (k > 1.7 || k < 0.59) continue; out.push(e);
    }
    return out;
  };
  // every likeness proposes how the photo was turned and moved; the best few proposals are worked out further
  const guesses = [];
  for (const [i, j] of maybe) {
    const k = B[j * 4 + 2] / A[i * 4 + 2], t = B[j * 4 + 3] - A[i * 4 + 3], c = k * Math.cos(t), s = k * Math.sin(t), x = A[i * 4], y = A[i * 4 + 1], m = [c, -s, B[j * 4] - c * x + s * y, s, c, B[j * 4 + 1] - s * x - c * y];
    if (possible(m)) guesses.push([agree(m, 0.08), m]);
  }
  guesses.sort((p, q) => q[0].length - p[0].length); let best = [];
  for (const [first] of guesses.slice(0, 6)) {
    let set = first; for (const within of [0.06, 0.04, 0.025, 0.025]) { if (set.length < 4) break; const m = fit(a, b, set); set = possible(m) ? agree(m, within) : []; }
    if (set.length > best.length) best = set;
  }
  // each place counts once, on both sides
  const pairs = [], near = (x, y, X, Y) => Math.abs(x - X) + Math.abs(y - Y) < 4;
  for (const [i, j] of best.sort((p, q) => p[2] - q[2])) { const e = [A[i * 4], A[i * 4 + 1], B[j * 4], B[j * 4 + 1]]; if (!pairs.some((p) => near(p[0], p[1], e[0], e[1]) || near(p[2], p[3], e[2], e[3]))) pairs.push(e); }
  const m = best.length >= 6 && fit(a, b, best); if (!m || !possible(m)) return { score: pairs.length < 4 ? 0 : pairs.length, pairs };
  const again = closer(a, b, m, 0, 0, size); let luck = 0; for (let k = 0; k < 8 && again.length - luck > pairs.length; k++) luck = Math.max(luck, closer(a, b, m, Math.cos(k * Math.PI / 4) * 0.05 * size, Math.sin(k * Math.PI / 4) * 0.05 * size, size).length);
  return again.length - luck > pairs.length ? { score: again.length - luck, pairs: again } : { score: pairs.length, pairs };
}
