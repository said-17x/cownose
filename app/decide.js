// Turns scores into one of three answers: match, none (no match), unsure (can't tell).
import { compare } from './nose.js';

/** Where the answers change. Chosen on the practice animals only; see test/protocol.mjs. */
export const MARKS = { match: 20, none: 10, sharp: 0.22, places: 120, contrast: 4, dark: 18, light: 235 };

/** Why a photo is not good enough to answer from, or null. */
export function trouble(q, m = MARKS) {
  if (q.light < m.dark) return 'dark';
  if (q.light > m.light) return 'bright';
  if (q.contrast < m.contrast) return 'flat';
  if (q.sharp < m.sharp) return 'blurred';
  if (q.places < m.places) return 'empty';
  return null;
}

/** herd: [{ id, noses: [nose, ...] }]. Gives every animal with its best score, best first. */
export function rank(nose, herd, each) {
  return herd.map((cow, i) => { let top = { score: 0, pairs: [], photo: 0 }; cow.noses.forEach((n, photo) => { const c = compare(nose, n); if (c.score > top.score) top = { ...c, photo }; }); each?.(i + 1, herd.length); return { id: cow.id, ...top }; }).sort((a, b) => b.score - a.score);
}

/** The answer from the scores. Two animals above the mark means one of them is wrong, so nobody is named. */
export function answer(ranked, m = MARKS) {
  const [a, b] = ranked;
  if (!a || a.score < m.none) return { answer: 'none' };
  if (a.score < m.match) return { answer: 'unsure', why: 'between', id: a.id };
  if (b && b.score >= m.match) return { answer: 'unsure', why: 'two', id: a.id, other: b.id };
  return { answer: 'match', id: a.id };
}

export function decide(nose, herd, m = MARKS, each) {
  const why = trouble(nose.quality, m); if (why) return { answer: 'unsure', why, ranked: [] };
  const ranked = rank(nose, herd, each); return { ...answer(ranked, m), ranked };
}
