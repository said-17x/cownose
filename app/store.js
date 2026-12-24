// The herd, kept in this browser (IndexedDB). A cow: { id, name, at, drawn, engine, photos: [Blob], noses: [nose] }.
let db; const open = () => (db ??= new Promise((ok, no) => { const r = indexedDB.open('cownose', 1); r.onupgradeneeded = () => r.result.createObjectStore('cows', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; }));
const run = async (mode, f) => { const t = (await open()).transaction('cows', mode), r = f(t.objectStore('cows')); return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
// Photos are kept as plain bytes: Safari cannot always keep a Blob.
export const all = async () => (await run('readonly', (s) => s.getAll())).map((c) => ({ ...c, photos: c.photos.map((b) => new Blob([b], { type: 'image/jpeg' })) })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
export const put = async (cow) => { const photos = await Promise.all(cow.photos.map((b) => b.arrayBuffer())); return run('readwrite', (s) => s.put({ ...cow, photos })); };
export const remove = (id) => run('readwrite', (s) => s.delete(id));

const toUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const toBlob = (url) => { const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(url); if (!m) throw new Error('not a photo'); return new Blob([Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }); };
/** The whole herd as one file. The patterns are left out, they are read again from the photos. */
export const pack = async (cows) => new Blob([JSON.stringify({ cownose: 1, cows: await Promise.all(cows.map(async (c) => ({ id: c.id, name: c.name, at: c.at, photos: await Promise.all(c.photos.map(toUrl)) }))) })], { type: 'application/json' });
export function unpack(text) {
  const d = JSON.parse(text); if (d?.cownose !== 1 || !Array.isArray(d.cows)) throw new Error('not a backup');
  return d.cows.map((c) => { if (!/^[\w-]{1,64}$/.test(c.id) || typeof c.name !== 'string' || !Array.isArray(c.photos) || !c.photos.length) throw new Error('not a backup'); return { id: c.id, name: c.name.slice(0, 40), at: Number(c.at) || Date.now(), photos: c.photos.slice(0, 6).map(toBlob) }; });
}
