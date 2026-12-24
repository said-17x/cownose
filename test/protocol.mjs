// The rules of the test with real photos. Written on 24 December 2026, before any of the photos had been opened, so that they
// cannot be bent to fit the result. One change since: photos go by file number, not by the time inside the file, because most
// files have no time and some have the time of editing.
import { createHash } from 'node:crypto';
import { answer, trouble } from '../app/decide.js';

const draw = (text) => createHash('sha256').update(`cownose ${text}`).digest().readUInt32BE(0);

/** 4 in 10 animals are for practice, 6 in 10 for the final test. The name of the folder decides, nobody chooses. */
export const partOf = (animal) => (draw(`part ${animal}`) % 10 < 4 ? 'practice' : 'final');
/** 1 in 4 animals is never registered, in both parts. */
export const isStranger = (animal) => draw(`stranger ${animal}`) % 4 === 0;
export const REGISTER = 3; // the first photos of an animal, by the camera's file number
export const ASK = 5;      // later photos asked about, spread evenly over what is left

/**
 * Photos of one sitting share the same drops and dirt, which makes them easy. So photos taken again on another occasion are also
 * counted apart. Another occasion: the same camera, with a jump of more than 60 in its file numbers. Added on 24 December 2026 after
 * the practice animals had shown the difference, and before the final animals were opened.
 */
export function occasions(photos) {
  const runs = []; let was = null;
  for (const p of photos) { const m = /([A-Z]+)_?(\d+)\.\w+$/i.exec(p), at = m ? [m[1], Number(m[2])] : null; if (!was || !at || at[0] !== was[0] || at[1] - was[1] <= 60) { (runs.at(-1) ?? runs[runs.push([]) - 1]).push(p); } else runs.push([p]); was = at; }
  return runs;
}

/** animals: { name: [photo, ...] } in order. Gives what is registered and what is asked. An animal with too few photos counts as a stranger. */
export function plan(animals, part) {
  const herd = [], ask = [];
  for (const [name, photos] of Object.entries(animals)) {
    if (partOf(name) !== part) continue;
    const known = !isStranger(name) && photos.length > REGISTER, rest = known ? photos.slice(REGISTER) : photos, n = Math.min(ASK, rest.length);
    if (known) herd.push({ id: name, photos: photos.slice(0, REGISTER) });
    const first = occasions(photos)[0], late = known && first.length >= REGISTER ? photos.slice(first.length) : [];
    const mine = Array.from({ length: n }, (_, i) => rest[Math.floor((i + 0.5) * rest.length / n)]), more = Math.min(ASK, late.length);
    for (const photo of mine) ask.push({ animal: name, known, photo, late: late.includes(photo) });
    for (let i = 0; i < more; i++) { const photo = late[Math.floor((i + 0.5) * late.length / more)]; if (!mine.includes(photo)) ask.push({ animal: name, known, photo, late: true, extra: true }); } // only in the count of other occasions
  }
  return { herd, ask };
}

/**
 * The pass marks, from the practice animals.
 * match: a quarter above the highest score any wrong animal reached.
 * none: the score that 95 in 100 photos of never registered animals stay under. (The first version of this rule, 99 in 100 photos of
 * registered animals, was dropped on the practice animals: a few blurred photos pulled it so low that strangers got "can't tell".)
 * rows: [{ animal, known, ranked: [{ id, score }] }], without animals that turned out to be in the set twice.
 */
export function chooseMarks(rows) {
  let wrong = 0; const strange = [];
  for (const r of rows) for (const c of r.ranked) if (c.id !== r.animal) wrong = Math.max(wrong, c.score);
  for (const r of rows) if (!r.known) strange.push(r.ranked[0].score);
  strange.sort((a, b) => a - b); const match = Math.ceil(wrong * 1.25) + 1;
  return { match, none: Math.min(match, (strange[Math.floor(strange.length * 0.95)] ?? match) + 1) };
}

/**
 * One animal under two names in the photo set, seen by eye: the same straw, stains, freckles or cracks in the same spots. The matching
 * pointed them out, so they were found after the scores were known. That is why both counts are published: they are left out of the
 * second count, never out of the first. The other wrong pairs in the final part scored 24 or less. [folder left out, the same animal, photo of the one, photo of the other]
 */
export const TWICE = [
  ['cattle_5508', 'cattle_4613', 'DSCF0299', 'DSCF0334'],
  ['cattle_5816', 'cattle_5132', 'DSCF7742', 'DSCF7743'],
  // the final part
  ['cattle_6283', 'cattle_1900', 'DSCF6810', 'DSCF6809'],
  ['cattle_2100', 'cattle_2000', 'DSCF8473', 'DSCF8496'],
  ['cattle_8095', 'cattle_2000', 'DSCF8497', 'DSCF8496'],
  ['cattle_3300', 'cattle_2710', 'DSCF1723', 'DSCF1736'],
  ['cattle_6012', 'cattle_5408', 'DSCF1015', 'DSCF1016'],
  ['cattle_5407', 'cattle_6011', 'DSCF1007', 'DSCF1006'], // and its photo DSCF1037 shows the animal of cattle_5408
  ['cattle_6278', 'cattle_3400', 'DSCF7939', 'DSCF7952'],
  ['cattle_2700', 'cattle_4680', 'DSCF1278', 'DSCF1249'],
];
const out = new Set(TWICE.map((t) => t[0]));
export const once = (rows) => rows.filter((r) => !out.has(r.animal)).map((r) => ({ ...r, ranked: r.ranked.filter((c) => !out.has(c.id)) }));

/** Counts each kind of answer apart. */
export function count(rows, marks) {
  const t = { known: { photos: 0, right: 0, wrong: 0, missed: 0, unsure: 0 }, stranger: { photos: 0, wrong: 0, right: 0, unsure: 0 }, wrongOnes: [], missedOnes: [] };
  for (const r of rows) {
    const g = r.known ? t.known : t.stranger, bad = trouble(r.quality, marks), a = bad ? { answer: 'unsure' } : answer(r.ranked, marks); g.photos++;
    if (a.answer === 'unsure') g.unsure++;
    else if (a.answer === 'match') { if (a.id === r.animal) g.right++; else { g.wrong++; t.wrongOnes.push({ animal: r.animal, photo: r.photo, named: a.id, score: r.ranked[0].score }); } }
    else if (r.known) { g.missed++; t.missedOnes.push({ animal: r.animal, photo: r.photo, score: r.ranked.find((c) => c.id === r.animal)?.score }); } else g.right++;
  }
  return t;
}

/** Worth building an app on: at most 1 wrong match in 100 photos, and at least 85 in 100 photos of registered animals recognised. */
export const GOAL = { wrong: 0.01, right: 0.85 };
export const good = (t) => (t.known.wrong + t.stranger.wrong) / (t.known.photos + t.stranger.photos) <= GOAL.wrong && t.known.right / t.known.photos >= GOAL.right;
