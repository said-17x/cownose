// The rules of the test with real photos. Written on 24 December 2026, before any of the photos had been opened, so that they
// cannot be bent to fit the result.
import { createHash } from 'node:crypto';
import { answer, trouble } from '../app/decide.js';

const draw = (text) => createHash('sha256').update(`cownose ${text}`).digest().readUInt32BE(0);

/** 4 in 10 animals are for practice, 6 in 10 for the final test. The name of the folder decides, nobody chooses. */
export const partOf = (animal) => (draw(`part ${animal}`) % 10 < 4 ? 'practice' : 'final');
/** 1 in 4 animals is never registered, in both parts. */
export const isStranger = (animal) => draw(`stranger ${animal}`) % 4 === 0;
export const REGISTER = 3; // the first photos of an animal, by time when the time is known, otherwise by name
export const ASK = 5;      // later photos asked about, spread evenly over what is left

/** animals: { name: [photo, ...] } in order. Gives what is registered and what is asked. An animal with too few photos counts as a stranger. */
export function plan(animals, part) {
  const herd = [], ask = [];
  for (const [name, photos] of Object.entries(animals)) {
    if (partOf(name) !== part) continue;
    const known = !isStranger(name) && photos.length > REGISTER, rest = known ? photos.slice(REGISTER) : photos, n = Math.min(ASK, rest.length);
    if (known) herd.push({ id: name, photos: photos.slice(0, REGISTER) });
    for (let i = 0; i < n; i++) ask.push({ animal: name, known, photo: rest[Math.floor((i + 0.5) * rest.length / n)] });
  }
  return { herd, ask };
}

/**
 * The pass marks, from the practice animals.
 * match: a quarter above the highest score any wrong animal reached.
 * none: the score that 99 in 100 photos of registered animals reach, but never above the match mark.
 * rows: [{ animal, known, ranked: [{ id, score }] }], without animals that turned out to be in the set twice.
 */
export function chooseMarks(rows) {
  let wrong = 0; const right = [];
  for (const r of rows) for (const c of r.ranked) if (c.id !== r.animal) wrong = Math.max(wrong, c.score); else right.push(c.score);
  right.sort((a, b) => a - b); const match = Math.ceil(wrong * 1.25) + 1;
  return { match, none: Math.min(match, right[Math.floor(right.length * 0.01)] ?? match) };
}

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
