// The heavy work, off the page so that it stays responsive.
import { readNose } from './nose.js'; import { decide, rank, trouble } from './decide.js'; import { drawNose, drawPhoto } from './drawn.js';
const jobs = {
  read: ({ rgba, w, h }) => { const nose = readNose(rgba, w, h); return { nose, why: trouble(nose.quality) }; },
  decide: ({ nose, herd }, step) => decide(nose, herd, undefined, step),
  rank: ({ nose, herd }) => rank(nose, herd),
  draw: ({ animal, photo }) => drawPhoto(drawNose(animal), animal * 100 + photo, { hard: 0.7 }),
};
onmessage = ({ data: { id, job, input } }) => { try { postMessage({ id, done: jobs[job](input, (at, of) => { if (at % 5 === 0) postMessage({ id, at, of }); }) }); } catch (e) { postMessage({ id, failed: String(e?.message ?? e) }); } };
