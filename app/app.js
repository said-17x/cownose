import * as store from './store.js';
const $ = (s) => document.querySelector(s), main = $('#main'), W = 900, H = 720, ENGINE = 1; // raise ENGINE when nose.js changes what it reads
const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); e.append(...kids.flat().filter((c) => c != null && c !== false)); return e; };
const tag = (name, big) => h('span', { className: big ? 'tag big' : 'tag' }, name);

// ---- the worker
const worker = new Worker('worker.js', { type: 'module' }), waiting = new Map(); let next = 0;
worker.onmessage = ({ data: d }) => { const w = waiting.get(d.id); if (!w) return; if ('at' in d) return w.step?.(d.at, d.of); waiting.delete(d.id); if ('failed' in d) w.no(new Error(d.failed)); else w.ok(d.done); };
worker.onerror = () => { for (const w of waiting.values()) w.no(new Error('The page could not load completely. Open it again.')); waiting.clear(); };
const work = (job, input, step) => new Promise((ok, no) => { const id = next++; waiting.set(id, { ok, no, step }); worker.postMessage({ id, job, input }); });

// ---- the herd
let herd = [], here = 'check';
const forWork = () => herd.map(({ id, noses }) => ({ id, noses })), cow = (id) => herd.find((c) => c.id === id);
async function load() {
  herd = await store.all();
  for (const c of herd) if (c.engine !== ENGINE) { c.noses = []; for (const p of c.photos) c.noses.push((await readBlob(p)).nose); c.engine = ENGINE; await store.put(c); }
  $('#count').textContent = herd.length ? `(${herd.length})` : '';
}
let shown = []; const urls = [], url = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
function show(page, ...kids) { here = page; shown.forEach((u) => URL.revokeObjectURL(u)); shown = urls.splice(0); main.replaceChildren(...kids.flat().filter(Boolean)); for (const b of document.querySelectorAll('nav button')) b.dataset.go === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); scrollTo(0, 0); main.focus({ preventScroll: true }); }
const busy = (text) => { const bar = h('progress', { 'aria-label': text }); show(here, h('h2', {}, text), bar); return (at, of) => { bar.max = of; bar.value = at; }; };
const oops = (e) => { console.error(e); show(here, h('h2', {}, 'That did not work'), h('p', {}, e?.name === 'QuotaExceededError' ? 'This phone has no room left for more photos.' : e?.message ?? 'Try again.'), h('button', { className: 'go', onclick: () => go(here) }, 'Back')); };
const safely = (f) => (...a) => Promise.resolve().then(() => f(...a)).catch(oops);

// ---- photos
const canvas = (w, hh) => Object.assign(document.createElement('canvas'), { width: w, height: hh });
const toJpeg = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The photo could not be saved.'))), 'image/jpeg', 0.9));
async function openImage(blob) { const i = new Image(), u = URL.createObjectURL(blob); try { i.src = u; await i.decode(); } catch { URL.revokeObjectURL(u); throw new Error('This file could not be opened as a photo.'); } i.done = () => URL.revokeObjectURL(u); return i; }
const readCanvas = (c) => { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); return work('read', { rgba: d.data, w: c.width, h: c.height }); };
async function readBlob(blob) { const i = await openImage(blob), c = canvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); i.done(); return readCanvas(c); }
let chosen = null; $('#file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) chosen?.(f); });
/** Asks for a photo, lets the person fit the nose in the frame, and gives { photo, nose, why }. */
function takePhoto(camera, then, back) {
  const input = $('#file'); if (camera) input.setAttribute('capture', 'environment'); else input.removeAttribute('capture');
  chosen = safely(async (f) => fitNose(await openImage(f), then, back)); input.click();
}
function fitNose(img, then, back) {
  const iw = img.naturalWidth, ih = img.naturalHeight, fill = Math.max(W / iw, H / ih), fit = Math.min(W / iw, H / ih); let zoom = fill, x = iw / 2, y = ih / 2;
  const c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), top = fill * 8;
  const slider = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Zoom', oninput: () => { zoom = fit * (top / fit) ** (slider.value / 1000); draw(); } });
  const draw = () => { x = Math.max(0, Math.min(iw, x)); y = Math.max(0, Math.min(ih, y)); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(img, W / 2 - x * zoom, H / 2 - y * zoom, iw * zoom, ih * zoom); slider.value = 1000 * Math.log(zoom / fit) / Math.log(top / fit); };
  const fingers = new Map(), frame = h('div', { className: 'frame' }, c); frame.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 500 400" fill="none" stroke="#ffce1f" stroke-width="3" stroke-dasharray="9 8" aria-hidden="true"><ellipse cx="250" cy="200" rx="236" ry="184"/><ellipse cx="82" cy="165" rx="34" ry="52"/><ellipse cx="418" cy="165" rx="34" ry="52"/></svg>');
  const scale = () => W / frame.clientWidth;
  frame.addEventListener('pointerdown', (e) => { frame.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); });
  frame.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId); if (!was) return; const other = [...fingers].find(([k]) => k !== e.pointerId)?.[1];
    if (other) zoom = Math.max(fit, Math.min(top, zoom * Math.hypot(e.clientX - other[0], e.clientY - other[1]) / (Math.hypot(was[0] - other[0], was[1] - other[1]) || 1)));
    const k = scale() / zoom / fingers.size; x -= (e.clientX - was[0]) * k; y -= (e.clientY - was[1]) * k; fingers.set(e.pointerId, [e.clientX, e.clientY]); draw();
  });
  for (const t of ['pointerup', 'pointercancel']) frame.addEventListener(t, (e) => fingers.delete(e.pointerId));
  frame.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(fit, Math.min(top, zoom * Math.exp(-e.deltaY / 500))); draw(); }, { passive: false });
  const leave = (f) => { img.done(); f(); };
  show(here, h('h2', {}, 'Fit the nose in the frame'), h('p', { className: 'soft' }, 'Drag and zoom until the nose fills the dotted shape, nostrils at the sides.'), frame, slider,
    h('button', { className: 'go', onclick: safely(async () => { busy('Reading the nose'); const photo = await toJpeg(c), r = await readBlob(photo); leave(() => then({ photo, ...r })); }) }, 'Use this photo'), h('button', { className: 'plain', onclick: () => leave(back) }, 'Cancel'));
  draw();
}

const advice = {
  dark: ['Too dark', 'Move into the light, or turn the animal towards it.'], bright: ['Too bright', 'Keep the sun and the flash off the nose.'], flat: ['The pattern does not show', 'Wipe the nose and photograph it from the front, close up.'],
  blurred: ['The pattern is not sharp enough', 'Wipe the nose dry, come close, tap it on the screen to focus, hold still and try again.'],
  between: ['Not sure', 'Part of the pattern fits, but not enough of it. Wipe the nose and photograph it straight from the front.'], two: ['Two animals fit', 'Two registered animals look like this nose. Maybe one animal was registered twice.'],
};
const pickers = (then, back) => h('div', {}, h('button', { className: 'go', onclick: () => takePhoto(true, then, back) }, 'Photograph a nose'), h('div', { className: 'row' }, h('button', { onclick: () => takePhoto(false, then, back) }, 'Choose a photo')));

// ---- check
function checkPage() {
  const real = herd.filter((c) => !c.drawn).length;
  show('check', h('h2', {}, 'Whose nose is this?'), h('p', {}, real ? 'Photograph a nose to see which of your animals it is.' : 'Register an animal first. After that, one photo of a nose tells you which animal it is.'),
    h('p', { className: 'soft' }, 'This is an experiment. It works well on photos from the same sitting, but still misses most animals photographed again on another occasion.'),
    real ? pickers(safely(check), () => go('check')) : h('button', { className: 'go', onclick: () => go('register') }, 'Register an animal'),
    h('h3', {}, 'No cow nearby?'), h('p', { className: 'soft' }, 'Try it with three made-up cows. Their noses are drawn by the computer.'), h('button', { onclick: safely(demo) }, 'Try with drawn noses'));
}
async function check({ photo, nose, why }) {
  if (why) return unsure(why, photo);
  const r = await work('decide', { nose, herd: forWork() }, busy('Comparing')), c = cow(r.id);
  if (r.answer === 'match') {
    const pairs = r.ranked[0].pairs;
    show('check', h('p', {}, tag(c.name, true)), h('h2', {}, `This is the nose of ${c.name}`), h('p', {}, `${pairs.length} places in the pattern agree with a photo from when it was registered.`), await proof(photo, c.photos[r.ranked[0].photo], pairs, nose, c.noses[r.ranked[0].photo]),
      h('p', { className: 'soft' }, 'Left: this photo. Right: the registered photo. Lines join the same places. This shows that two photos are of the same nose. It does not prove who owns the animal, and it cannot tell a live nose from a printed photo.'), again(c.drawn));
  } else if (r.answer === 'none') show('check', h('h2', {}, 'No match'), h('p', {}, 'This nose does not look like any animal registered on this phone. That does not make it a new animal: in tests, most photos taken on another occasion than the registration were not recognised. Wipe the nose and try again.'), h('img', { className: 'proof', src: url(photo), alt: 'The photo that was checked' }), again(false), h('button', { onclick: () => registerPage({ photos: [photo], noses: [nose] }) }, 'Register this animal'));
  else unsure(r.why, photo, c && r.why === 'between' ? null : [c, cow(r.other)]);
}
/** Another go: back to the drawn noses, or to the start. */
const again = (drawn) => h('div', { className: 'row' }, h('button', { className: 'go', onclick: () => (drawn ? safely(demo)() : go('check')) }, 'Check another'));
function unsure(why, photo, two) { const [title, text] = advice[why]; show('check', h('h2', {}, 'Can’t tell'), h('p', {}, h('strong', {}, `${title}. `), text), two && h('p', {}, two.filter(Boolean).flatMap((c) => [tag(c.name), ' '])), h('img', { className: 'proof', src: url(photo), alt: 'The photo that was checked' }), pickers(safely(check), () => go('check'))); }
async function proof(a, b, pairs, na, nb) {
  const [A, B] = await Promise.all([openImage(a), openImage(b)]), c = canvas(1000, 400), g = c.getContext('2d'); g.drawImage(A, 0, 0, 496, 400); g.drawImage(B, 504, 0, 496, 400); A.done(); B.done(); g.strokeStyle = g.fillStyle = '#ffce1f'; g.lineWidth = 1;
  const some = pairs.length > 40 ? pairs.filter((_, i) => i % Math.ceil(pairs.length / 40) === 0) : pairs;
  for (const [x, y, X, Y] of some) { const p = x / na.w * 496, q = y / na.h * 400, P = 504 + X / nb.w * 496, Q = Y / nb.h * 400; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(p, q); g.lineTo(P, Q); g.stroke(); g.globalAlpha = 1; for (const [u, v] of [[p, q], [P, Q]]) { g.beginPath(); g.arc(u, v, 3, 0, 7); g.fill(); } }
  c.className = 'proof'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${pairs.length} places agree`); return c;
}

// ---- register
const PHOTOS = 3;
function registerPage(draft = { name: '', photos: [], noses: [] }, note) {
  const name = h('input', { type: 'text', id: 'name', maxLength: 40, value: draft.name ?? '', autocomplete: 'off', placeholder: 'Mimosa, or 0412', oninput: () => { draft.name = name.value; ready(); } });
  const save = h('button', { className: 'go', onclick: safely(async () => { await store.put({ id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: draft.name.trim(), at: Date.now(), engine: ENGINE, photos: draft.photos, noses: draft.noses }); navigator.storage?.persist?.(); await load(); herdPage(`${draft.name.trim()} is registered.`); }) }, 'Save');
  const ready = () => { save.disabled = !draft.name?.trim() || draft.photos.length < 1; }, back = () => registerPage(draft);
  const add = safely(async (p) => {
    if (p.why) return registerPage(draft, `${advice[p.why][0]}. ${advice[p.why][1]}`);
    const twin = (await work('decide', { nose: p.nose, herd: forWork() }, busy('Checking that it is new'))); if (twin.answer === 'match') return registerPage(draft, `This nose is already registered as ${cow(twin.id).name}.`);
    if (draft.noses.length) { const same = await work('decide', { nose: p.nose, herd: [{ id: 'draft', noses: draft.noses }] }); if (same.answer !== 'match') return registerPage(draft, 'This photo does not fit the first one. Take it again, or start over if the first one was bad.'); }
    draft.photos.push(p.photo); draft.noses.push(p.nose); registerPage(draft);
  });
  const slots = Array.from({ length: PHOTOS }, (_, i) => (draft.photos[i] ? h('img', { src: url(draft.photos[i]), alt: `Photo ${i + 1}` }) : h('button', { disabled: i > draft.photos.length, onclick: () => takePhoto(true, add, back) }, `Photo ${i + 1}`)));
  show('register', h('h2', {}, 'Register an animal'), h('p', {}, 'Wipe the nose dry. Take three photos from the front, each from a slightly different angle.'), note && h('p', { className: 'bad', role: 'alert' }, note),
    h('div', { className: 'slots' }, slots), draft.photos.length < PHOTOS && h('button', { className: 'plain', onclick: () => takePhoto(false, add, back) }, 'Choose a photo instead'), draft.photos.length > 0 && h('button', { className: 'plain', onclick: () => registerPage({ name: draft.name, photos: [], noses: [] }) }, 'Start over'),
    h('label', { htmlFor: 'name' }, 'Name or number'), name, save);
  ready();
}

// ---- herd
function herdPage(note) {
  const row = (c) => h('li', {}, h('img', { src: url(c.photos[0]), alt: '' }), h('div', { className: 'who' }, tag(c.name), h('p', { className: 'soft' }, `${c.drawn ? 'Drawn, not a real cow' : new Date(c.at).toLocaleDateString()}, ${c.photos.length} photo${c.photos.length > 1 ? 's' : ''}`)),
    h('button', { className: 'plain', 'aria-label': `Remove ${c.name}`, onclick: safely(async () => { if (!confirm(`Remove ${c.name} and its photos from this phone?`)) return; await store.remove(c.id); await load(); herdPage(); }) }, 'Remove'));
  show('herd', h('h2', {}, herd.length ? 'Your herd' : 'No animals yet'), note && h('p', { role: 'status' }, note), herd.length ? h('ul', { className: 'herd' }, herd.map(row)) : h('button', { className: 'go', onclick: () => go('register') }, 'Register an animal'),
    h('h3', {}, 'Backup'), h('p', { className: 'soft' }, 'The herd is kept only in this browser. If you clear the browser or lose the phone, it is gone. Save a copy.'),
    h('div', { className: 'row' }, h('button', { disabled: !herd.some((c) => !c.drawn), onclick: safely(async () => { const a = h('a', { href: URL.createObjectURL(await store.pack(herd.filter((c) => !c.drawn))), download: `cownose-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }) }, 'Save a copy'), h('button', { onclick: () => $('#backup').click() }, 'Open a copy')));
}
$('#backup').addEventListener('change', safely(async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; let cows; try { cows = store.unpack(await f.text()); } catch { throw new Error('This file is not a cownose backup.'); }
  const step = busy('Reading the noses'); let n = 0; for (const c of cows) { c.noses = []; for (const p of c.photos) c.noses.push((await readBlob(p)).nose); await store.put({ ...c, engine: ENGINE }); step(++n, cows.length); } await load(); herdPage(`${cows.length} animals opened from the copy.`);
}));

// ---- drawn noses, to try it without a cow
const DRAWN = [['Mimosa', 11], ['Estrela', 12], ['0412', 13]];
async function drawnPhoto(animal, photo) { const p = await work('draw', { animal, photo }), c = canvas(p.w, p.h); c.getContext('2d').putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0); return toJpeg(c); }
async function demo() {
  if (herd.filter((c) => c.drawn).length < DRAWN.length) { const step = busy('Drawing three cows'); let n = 0; for (const [name, a] of DRAWN) { const photos = [await drawnPhoto(a, 1), await drawnPhoto(a, 2)], noses = []; for (const p of photos) noses.push((await readBlob(p)).nose); await store.put({ id: `drawn-${a}`, name, at: Date.now(), drawn: true, engine: ENGINE, photos, noses }); step(++n, 4); } await load(); }
  const shots = []; for (const a of [12, 14, 11, 13]) shots.push(await drawnPhoto(a, 3));
  show('check', h('h2', {}, 'Tap a nose'), h('p', {}, 'Three cows are registered: ', DRAWN.map((d) => d[0]).join(', '), '. These are new pictures of them, and one of a cow that was never registered.'),
    h('div', { className: 'drawn' }, shots.map((b, i) => h('button', { 'aria-label': `Nose ${i + 1}`, onclick: safely(async () => { busy('Reading the nose'); const r = await readBlob(b); await check({ photo: b, ...r }); }) }, h('img', { src: url(b), alt: '' })))),
    h('div', { className: 'row' }, h('button', { onclick: safely(async () => { for (const [, a] of DRAWN) await store.remove(`drawn-${a}`); await load(); go('check'); }) }, 'Remove the drawn cows')));
}

const go = (p) => ({ check: checkPage, register: () => registerPage(), herd: () => herdPage() })[p]();
document.querySelector('nav').addEventListener('click', (e) => { const p = e.target.closest('button')?.dataset.go; if (p) go(p); });
safely(async () => { await load(); go('check'); })();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { $('#offline').textContent = 'Works offline'; }).catch(() => {});
