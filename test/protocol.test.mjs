import { test } from 'node:test'; import assert from 'node:assert/strict'; import { plan, count, chooseMarks, occasions, partOf, isStranger, once } from './protocol.mjs';
const animals = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`cattle_${i}`, Array.from({ length: 4 + i % 9 }, (_, k) => `cattle_${i}_DSCF${1000 + i * 20 + k}.jpg`)])), quality = { light: 100, contrast: 15, places: 600 };

test('no animal is in both parts, and no asked photo was registered', () => {
  const a = plan(animals, 'practice'), b = plan(animals, 'final'), names = (p) => new Set(p.ask.map((x) => x.animal)); for (const n of names(a)) assert.ok(!names(b).has(n));
  for (const p of [a, b]) { const known = new Set(p.herd.flatMap((c) => c.photos)); assert.ok(p.ask.every((x) => !known.has(x.photo))); assert.ok(p.ask.filter((x) => !x.known).every((x) => isStranger(x.animal) && !p.herd.some((c) => c.id === x.animal))); }
  assert.equal(names(a).size + names(b).size, 200); assert.equal(partOf('cattle_1'), partOf('cattle_1'));
});
test('a jump in the file numbers is another occasion', () => { assert.deepEqual(occasions(['a_DSCF0001.jpg', 'a_DSCF0050.jpg', 'a_DSCF0200.jpg']).map((r) => r.length), [2, 1]); assert.equal(occasions(['a_DJI_0001.jpg', 'a_DSCF0900.jpg']).length, 1); });
test('wrong, missed and unsure are counted apart', () => {
  const m = { match: 26, none: 16, places: 130, contrast: 4, dark: 18, light: 235 }, r = (animal, known, ranked, q = quality) => ({ animal, known, quality: q, ranked });
  const t = count([r('a', true, [{ id: 'a', score: 90 }]), r('a', true, [{ id: 'b', score: 90 }, { id: 'a', score: 3 }]), r('a', true, [{ id: 'a', score: 5 }]), r('a', true, [{ id: 'a', score: 20 }]), r('z', false, [{ id: 'a', score: 40 }]), r('z', false, [{ id: 'a', score: 4 }]), r('a', true, [{ id: 'a', score: 90 }], { ...quality, places: 5 })], m);
  assert.deepEqual(t.known, { photos: 5, right: 1, wrong: 1, missed: 1, unsure: 2 }); assert.deepEqual(t.stranger, { photos: 2, wrong: 1, right: 1, unsure: 0 });
});
test('the marks follow the highest wrong score', () => { assert.deepEqual(chooseMarks([{ animal: 'a', known: true, ranked: [{ id: 'a', score: 200 }, { id: 'b', score: 20 }] }, { animal: 'z', known: false, ranked: [{ id: 'a', score: 12 }] }]), { match: 26, none: 13 }); });
test('an animal that is in the set twice is left out of the second count only', () => { assert.equal(once([{ animal: 'cattle_5508', ranked: [] }, { animal: 'cattle_1', ranked: [{ id: 'cattle_5816', score: 9 }] }]).length, 1); });
