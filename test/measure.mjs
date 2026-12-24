// Measures the matching.
//   node test/measure.mjs data/photos          the practice animals: scores and the pass marks that follow from them
//   node test/measure.mjs data/photos --final  the final animals, with the marks in app/decide.js. Meant to be run once.
//   node test/measure.mjs --drawn              drawn noses, to see that everything runs. Says nothing about real cattle.
//   add --recount to count the scores of the last run again, --some=30 for a quick look at fewer practice animals
// The photo folder holds one folder per animal.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createHash } from 'node:crypto'; import { availableParallelism } from 'node:os';
import { readNose } from '../app/nose.js'; import { rank, MARKS } from '../app/decide.js'; import { drawNose, drawPhoto } from '../app/drawn.js'; import { plan, chooseMarks, count, good, once, partOf } from './protocol.mjs';

const here = fileURLToPath(new URL('..', import.meta.url)), cache = join(here, 'data', 'cache', createHash('sha256').update(readFileSync(new URL('../app/nose.js', import.meta.url))).digest('hex').slice(0, 10));

async function nose(photo) {
  if (photo.startsWith('drawn/')) { const [, a, i] = photo.split('/').map(Number), p = drawPhoto(drawNose(a), a * 100 + i, { hard: 0.8 }); return readNose(p.rgba, p.w, p.h); }
  const file = join(cache, createHash('sha256').update(photo).digest('hex').slice(0, 24));
  if (existsSync(file)) { const { quality, w, h, n } = JSON.parse(readFileSync(file + '.json')), b = readFileSync(file), all = new Uint8Array(b).buffer; return { w, h, n, quality, at: new Float32Array(all, 0, n * 4), bits: new Uint32Array(all, n * 16, n * 4), desc: new Uint8Array(all, n * 32, n * 128) }; }
  const { default: sharp } = await import('sharp'), { data, info } = await sharp(photo).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true }), r = readNose(data, info.width, info.height);
  mkdirSync(cache, { recursive: true }); writeFileSync(file + '.json', JSON.stringify({ quality: r.quality, w: r.w, h: r.h, n: r.n })); writeFileSync(file, Buffer.concat([r.at, r.bits, r.desc].map((t) => Buffer.from(t.buffer, t.byteOffset, t.byteLength)))); return r;
}

if (!isMainThread) {
  const herd = []; for (const c of workerData.herd) herd.push({ id: c.id, noses: await Promise.all(c.photos.map(nose)) });
  parentPort.on('message', async (a) => { if (!a) return parentPort.close(); const n = await nose(a.photo); parentPort.postMessage({ ...a, quality: n.quality, ranked: rank(n, herd).map(({ id, score }) => ({ id, score })) }); });
  parentPort.postMessage(null);
} else await main();

async function run({ herd, ask }) {
  const rows = [], todo = [...ask], all = herd.flatMap((c) => c.photos.map((photo) => ({ photo })));
  const pool = (list, data, take) => Promise.all(Array.from({ length: Math.max(1, Math.min(12, availableParallelism() - 3)) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: data }); w.on('message', (m) => { if (m) take(m); w.postMessage(list.shift() ?? null); }); w.on('error', no); w.on('exit', ok); })));
  if (!all[0]?.photo.startsWith('drawn/')) await pool(all, { herd: [] }, () => {}); // read every registered photo once
  await pool(todo, { herd }, (m) => { rows.push(m); if (rows.length % 100 === 0) console.error(`${rows.length} of ${ask.length}`); });
  return rows;
}

async function main() {
  const drawn = process.argv.includes('--drawn'), final = process.argv.includes('--final'), dir = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!drawn && !dir) { console.error('Say where the photos are: node test/measure.mjs data/photos'); process.exit(1); }
  const part = final ? 'final' : 'practice'; let animals = {};
  if (drawn) for (let a = 1; a <= 60; a++) animals[a] = Array.from({ length: 6 }, (_, i) => `drawn/${a}/${i}`);
  else for (const d of readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))) {
    if (partOf(d.name) !== part) continue;
    animals[d.name] = readdirSync(join(dir, d.name)).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((f) => join(dir, d.name, f));
  }
  const some = Number(process.argv.find((a) => a.startsWith('--some='))?.slice(7)); if (some && !final) animals = Object.fromEntries(Object.entries(animals).filter((_, i) => i % Math.max(1, Math.round(Object.keys(animals).length / some)) === 0)); // a quick look at fewer animals
  const p = plan(animals, part), saved = join(here, 'test', 'out', `${drawn ? 'drawn' : part}.json`), all = process.argv.includes('--recount') ? JSON.parse(readFileSync(saved)) : await run(p), rows = all.filter((r) => !r.extra), late = all.filter((r) => r.late), t = count(rows, MARKS), l = count(late, MARKS).known;
  mkdirSync(join(here, 'test', 'out'), { recursive: true }); writeFileSync(saved, JSON.stringify(all));
  console.log(`${drawn ? 'DRAWN noses, not cattle. ' : ''}${part}: ${p.herd.length} animals registered, ${new Set(p.ask.filter((a) => !a.known).map((a) => a.animal)).size} never registered`);
  const right = rows.filter((r) => r.known).map((r) => r.ranked.find((c) => c.id === r.animal).score).sort((a, b) => a - b), wrong = rows.map((r) => r.ranked.find((c) => c.id !== r.animal)?.score ?? 0).sort((a, b) => b - a);
  console.log(`right animal, scores: lowest ${right.slice(0, 12).join(' ')} ... middle ${right[right.length >> 1]}`); console.log(`wrong animals, highest scores: ${wrong.slice(0, 20).join(' ')}`);
  console.log(`right animal came first: ${rows.filter((r) => r.known && r.ranked[0].id === r.animal).length} of ${right.length}`);
  console.log('marks in use', MARKS, final ? '' : `rule gives ${JSON.stringify(chooseMarks(once(rows)))}`);
  console.log(`registered animals, ${t.known.photos} photos: recognised ${t.known.right}, wrong animal ${t.known.wrong}, missed ${t.known.missed}, can't tell ${t.known.unsure}`);
  console.log(`never registered, ${t.stranger.photos} photos: rightly no match ${t.stranger.right}, wrong match ${t.stranger.wrong}, can't tell ${t.stranger.unsure}`);
  console.log(`photographed again on another occasion, ${l.photos} photos of ${new Set(late.map((r) => r.animal)).size} animals: recognised ${l.right}, wrong animal ${l.wrong}, missed ${l.missed}, can't tell ${l.unsure}`); for (const a of new Set(late.map((r) => r.animal))) console.log('  ', a, late.filter((r) => r.animal === a).map((r) => r.ranked.find((c) => c.id === a).score).join(' '));
  for (const w of t.wrongOnes) console.log('wrong match:', w.photo, '->', w.named, w.score); for (const w of t.missedOnes) console.log('missed:', w.photo, w.score);
  console.log('All folders as they are:', good(t) ? 'reaches the goal.' : 'does not reach the goal.');
  if (!drawn) { const s = count(once(rows), MARKS); console.log(`Without folders that hold an animal twice: registered ${s.known.photos}: recognised ${s.known.right}, wrong animal ${s.known.wrong}, missed ${s.known.missed}, can't tell ${s.known.unsure}. ${new Set(once(rows).filter((r) => r.known).map((r) => r.animal)).size} animals. Never registered ${s.stranger.photos}: no match ${s.stranger.right}, wrong match ${s.stranger.wrong}, can't tell ${s.stranger.unsure}. ${good(s) ? 'Reaches the goal.' : 'Does not reach the goal.'}`); }
}
