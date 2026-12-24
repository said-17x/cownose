// The matching on drawn noses. This shows that the code does what it should, not how well it does on cattle: see test/measure.mjs.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { drawNose, drawPhoto } from '../app/drawn.js'; import { readNose, compare, resize } from '../app/nose.js'; import { answer, decide, trouble, MARKS } from '../app/decide.js';
const noses = [1, 2, 3, 4].map(drawNose), read = (a, i, o) => { const p = drawPhoto(noses[a], a * 100 + i, { hard: 0.7, ...o }); return readNose(p.rgba, p.w, p.h); };
const herd = [0, 1, 2].map((a) => ({ id: `cow${a}`, noses: [read(a, 1), read(a, 2)] }));

test('each registered nose is recognised from a new picture', () => { for (const a of [0, 1, 2]) assert.equal(decide(read(a, 3), herd).id, `cow${a}`); });
test('a nose that was never registered gets no match', () => { assert.equal(decide(read(3, 3), herd).answer, 'none'); });
test('an empty herd gives no match', () => { assert.equal(decide(read(0, 3), []).answer, 'none'); });
test('blurred, dark and empty photos are not answered', () => {
  assert.equal(decide(read(0, 4, { blur: 14 }), herd).answer, 'unsure');
  const flat = (v) => readNose(new Uint8ClampedArray(300 * 240 * 4).fill(v), 300, 240).quality; assert.equal(trouble(flat(5)), 'dark'); assert.equal(trouble(flat(250)), 'bright'); assert.equal(trouble(flat(120)), 'flat');
});
test('new sweat drops do not hide the skin', () => {
  const wet = (i, seed) => { const p = drawPhoto(noses[0], i, { hard: 0.4, mud: 0 }); let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 220; k++) { const x = r() * p.w, y = r() * p.h, q = 1.5 + r() * 2; for (let j = -4; j <= 4; j++) for (let l = -4; l <= 4; l++) if (Math.hypot(j, l) < q) { const o = ((Math.round(y) + j) * p.w + Math.round(x) + l) * 4; if (o >= 0 && o < p.rgba.length) p.rgba[o] = p.rgba[o + 1] = p.rgba[o + 2] = 215; } } return readNose(p.rgba, p.w, p.h); };
  assert.ok(compare(wet(11, 5), wet(12, 77)).score >= MARKS.match);
});
test('small and large photos are read at the same size', () => { for (const [w, h] of [[200, 160], [1400, 1120]]) { const g = resize(new Uint8ClampedArray(w * h * 4).fill(100), w, h); assert.deepEqual([g.w, g.h], [512, 410]); assert.ok(g.px.every((v) => Math.abs(v - 100) < 0.1)); } });
test('the answer changes where the marks are, and two animals above the mark name nobody', () => {
  const of = (...s) => answer(s.map((score, i) => ({ id: i, score }))).answer, { match, none } = MARKS;
  assert.equal(of(match), 'match'); assert.equal(of(match - 1), 'unsure'); assert.equal(of(none), 'unsure'); assert.equal(of(none - 1), 'none'); assert.equal(of(match + 50, match), 'unsure'); assert.equal(of(), 'none');
});
