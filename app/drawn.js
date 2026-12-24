// Draws made-up noses, for the tests and for trying the page without a cow. These are NOT photos and prove nothing about real cattle.
// Every nose has the same outline and nostrils; only the pattern of bumps differs, so that a match has to come from the pattern.

export function dice(seed) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const W = 720, H = 560, soft = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The nose itself: height and colour of the skin. */
export function drawNose(seed) {
  const r = dice(seed), step = 27, gw = Math.ceil(W / step) + 2, gh = Math.ceil(H / step) + 2, X = new Float32Array(gw * gh), Y = new Float32Array(gw * gh), up = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const g = j * gw + i; X[g] = (i - 0.5 + (j % 2) * 0.5 + (r() - 0.5) * 0.95) * step; Y[g] = (j - 0.5 + (r() - 0.5) * 0.95) * step; up[g] = 0.75 + 0.5 * r(); }
  const high = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ci = Math.floor(x / step) + 1, cj = Math.floor(y / step) + 1; let a = 1e9, b = 1e9, who = 0;
    for (let j = Math.max(0, cj - 2); j <= Math.min(gh - 1, cj + 2); j++) for (let i = Math.max(0, ci - 2); i <= Math.min(gw - 1, ci + 2); i++) { const g = j * gw + i, d = Math.hypot(X[g] - x, (Y[g] - y) * 1.15); if (d < a) { b = a; a = d; who = g; } else if (d < b) b = d; }
    high[y * W + x] = 5 * up[who] * soft(0, 9, b - a) * (1 - 0.25 * a / step);
  }
  return { w: W, h: H, high };
}

/**
 * A "photo" of that nose. Each one has its own angle, distance, light, stretch of the skin, wet shine, mud and noise.
 * o: { hard: 0 to 1, blur: pixels, mud: 0 to 1 }
 */
export function drawPhoto(nose, seed, o = {}) {
  const { hard = 0.5, blur = 0.6, mud = 0.04 } = o, r = dice(seed + 7919), w = 640, h = 500, u = (k) => (r() * 2 - 1) * k;
  const turn = u(0.3 * hard), size = 1.06 + u(0.16 * hard), px = u(0.00045 * hard), py = u(0.00045 * hard), mx = u(35 * hard), my = u(30 * hard), c = Math.cos(turn) * size, s = Math.sin(turn) * size;
  const wave = [u(7 * hard), u(7 * hard), r() * 6, r() * 6, 0.006 + r() * 0.006, 0.006 + r() * 0.006], la = r() * 2 * Math.PI, slant = 0.5 + 0.5 * hard * r(), lx = Math.cos(la) * slant, ly = Math.sin(la) * slant, gloss = 90 * r() * hard, dim = 0.75 + 0.4 * r();
  const blobs = []; for (let i = 0; i < 40 * mud; i++) blobs.push([r() * w, r() * h, 12 + r() * 45, r() * 6]);
  const f = new Float32Array(w * h), high = nose.high, at = (x, y) => { x = Math.max(0, Math.min(W - 1.01, x)); y = Math.max(0, Math.min(H - 1.01, y)); const i = x | 0, j = y | 0, a = x - i, b = y - j, p = j * W + i; return (high[p] * (1 - a) + high[p + 1] * a) * (1 - b) + (high[p + W] * (1 - a) + high[p + W + 1] * a) * b; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - w / 2, dy = y - h / 2, k = 1 / (1 + px * dx + py * dy); let X = (c * dx - s * dy) * k, Y = (s * dx + c * dy) * k;
    X += W / 2 + mx + wave[0] * Math.sin(Y * wave[4] + wave[2]); Y += H / 2 + my + wave[1] * Math.sin(X * wave[5] + wave[3]);
    const z = at(X, Y), gx = at(X + 1.5, Y) - at(X - 1.5, Y), gy = at(X, Y + 1.5) - at(X, Y - 1.5), n = 1 / Math.sqrt(gx * gx + gy * gy + 1), lit = (1 - lx * gx - ly * gy) * n / Math.hypot(1, slant);
    let v = (38 + 11 * z) * (0.35 + 0.75 * Math.max(0, lit)) + gloss * Math.max(0, lit) ** 24;
    v *= dim * (1 + 0.35 * hard * (lx * dx + ly * dy) / w);
    for (const side of [-1, 1]) { const e = Math.hypot((X - W / 2 - side * 255) / 74, (Y - 215 - side * 0) / 105); v = 14 + (v - 14) * soft(0.85, 1.1, e); }
    const o2 = Math.hypot((X - W / 2) / 400, (Y - H / 2) / 310); v = v * (1 - soft(0.93, 1.05, o2)) + (70 + 25 * Math.sin(X * 0.9 + Y * 0.35)) * soft(0.93, 1.05, o2);
    for (const [bx, by, br, bp] of blobs) { const d = Math.hypot(x - bx, y - by) / (br * (1 + 0.25 * Math.sin(3 * Math.atan2(y - by, x - bx) + bp))); if (d < 1.1) v = 62 + (v - 62) * soft(0.85, 1.1, d); }
    f[y * w + x] = v;
  }
  let g = f;
  if (blur > 0.2) { const rad = Math.ceil(blur * 3), kern = []; let sum = 0; for (let i = -rad; i <= rad; i++) { kern.push(Math.exp(-i * i / (2 * blur * blur))); sum += kern[i + rad]; } for (const [sx, sy] of [[1, 0], [0, 1]]) { const t = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let q = 0; for (let i = -rad; i <= rad; i++) q += kern[i + rad] * g[Math.max(0, Math.min(h - 1, y + i * sy)) * w + Math.max(0, Math.min(w - 1, x + i * sx))]; t[y * w + x] = q / sum; } g = t; } }
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) { const v = g[p] + (r() + r() + r() - 1.5) * 9 * hard; rgba[p * 4] = v * 1.06 + 4; rgba[p * 4 + 1] = v * 0.97; rgba[p * 4 + 2] = v * 0.93; rgba[p * 4 + 3] = 255; }
  return { w, h, rgba };
}
