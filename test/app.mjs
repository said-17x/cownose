// Uses the whole page at phone size: the drawn cows, registering from files, a backup, and everything again without a connection.
//   node test/app.mjs            Chromium      BROWSER=webkit node test/app.mjs   the engine of the iPhone browser
import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdirSync, readFileSync } from 'node:fs'; import * as pw from 'playwright'; import sharp from 'sharp'; import { drawNose, drawPhoto } from '../app/drawn.js';
const which = process.env.BROWSER ?? 'chromium', port = process.env.BROWSER === 'webkit' ? 5394 : 5393, out = 'test/out'; mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['serve.mjs'], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((ok) => server.stdout.once('data', ok));
const jpeg = async (a, i, o = {}) => { const p = drawPhoto(drawNose(a), a * 100 + i, { hard: 0.6, ...o }); return { name: `${a}-${i}.jpg`, mimeType: 'image/jpeg', buffer: await sharp(Buffer.from(p.rgba), { raw: { width: p.w, height: p.h, channels: 4 } }).jpeg({ quality: 92 }).toBuffer() }; };
const browser = await pw[which].launch(), context = await browser.newContext({ viewport: { width: 375, height: 740 }, deviceScaleFactor: 2, hasTouch: true, acceptDownloads: true }), page = await context.newPage(), bad = [], asked = [];
page.setDefaultTimeout(20000); page.on('pageerror', (e) => bad.push(String(e))); page.on('console', (m) => m.type() === 'error' && bad.push(m.text())); page.on('request', (r) => { if (!r.url().startsWith(`http://localhost:${port}/`) && !/^(blob|data):/.test(r.url())) asked.push(r.url()); }); page.on('dialog', (d) => d.accept());
const button = (n) => page.getByRole('button', { name: n, exact: true }), title = (t) => page.getByRole('heading', { name: t }).waitFor(), tab = (n) => page.locator(`nav [data-go=${n}]`).click();
const shot = async (n) => { await page.screenshot({ path: `${out}/${which}-${n}.png`, fullPage: true }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n} is wider than the phone`); };
const give = async (b, f) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), button(b).click()]); await c.setFiles(f); await title('Fit the nose in the frame'); };
const use = () => button('Use this photo').click();
let done = 0; const ok = (t) => { done++; console.log('ok', t); };
try {
  await page.goto(`http://localhost:${port}/`); await title('Whose nose is this?'); await shot('1-empty'); await page.getByText('Works offline').waitFor(); ok('opens, and is kept for offline use');

  await button('Try with drawn noses').click(); await title('Tap a nose'); await shot('2-drawn');
  await button('Nose 1').click(); await title('This is the nose of Estrela'); await shot('3-match'); ok('drawn cow recognised from another picture');
  await button('Check another').click(); await title('Tap a nose'); await button('Nose 2').click(); await title('No match'); await shot('4-none'); ok('a cow that was never registered gets no match');
  await button('Check another').click(); await title('Whose nose is this?');

  await tab('register'); await give('Photo 1', await jpeg(21, 1)); await shot('5-frame'); await use(); await page.getByAltText('Photo 1').waitFor();
  await give('Photo 2', await jpeg(22, 1)); await use(); await page.getByText('does not fit the first one').waitFor(); ok('refuses a second photo of another nose');
  await give('Photo 2', await jpeg(21, 2)); await use(); await page.getByAltText('Photo 2').waitFor(); await give('Photo 3', await jpeg(21, 3)); await use(); await page.getByAltText('Photo 3').waitFor();
  await page.getByLabel('Name or number').fill('Rosa'); await shot('6-register'); await page.getByLabel('Name or number').fill('Rosa <b>1</b>'); await button('Save').click(); await title('Your herd'); await shot('7-herd'); ok('registers from three photos');
  await tab('register'); await give('Photo 1', await jpeg(21, 5)); await use(); await page.getByText('already registered as Rosa').waitFor(); ok('says when an animal is already registered');
  await tab('check'); await give('Choose a photo', await jpeg(21, 6, { blur: 16 })); await use(); await title('Can’t tell'); await shot('8-cant-tell'); ok('refuses a blurred photo');

  await tab('herd'); const [d] = await Promise.all([page.waitForEvent('download'), button('Save a copy').click()]), copy = readFileSync(await d.path()); assert.equal(JSON.parse(copy).cows.length, 1);
  await button('Remove Rosa <b>1</b>').click(); await page.getByText('Rosa').waitFor({ state: 'detached' });
  let [c] = await Promise.all([page.waitForEvent('filechooser'), button('Open a copy').click()]); await c.setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"cownose":1,"cows":[{"id":"a"}]}') }); await page.getByText('not a cownose backup').waitFor(); await button('Back').click();
  [c] = await Promise.all([page.waitForEvent('filechooser'), button('Open a copy').click()]); await c.setFiles({ name: 'copy.json', mimeType: 'application/json', buffer: copy }); await page.getByText('1 animals opened').waitFor(); ok('the backup brings the herd back, and a broken one is refused');

  server.kill(); await new Promise((r) => server.once('exit', r)); await assert.rejects(fetch(`http://localhost:${port}/`));
  bad.length = 0; await page.reload(); await title('Whose nose is this?'); await give('Choose a photo', await jpeg(21, 7)); await use(); await title('This is the nose of Rosa <b>1</b>'); ok('with the server gone: opens, reads and recognises');
  assert.deepEqual(asked, []); ok('nothing was asked of any other address');
  assert.deepEqual(bad.filter((b) => !/ERR_CONNECTION_REFUSED|Failed to load resource|sw\.js|ServiceWorker/i.test(b)), []); ok('no errors on the page');
  console.log(`${which}: ${done} checks passed`);
} catch (e) { await page.screenshot({ path: `${out}/${which}-failed.png`, fullPage: true }).catch(() => {}); console.error(e, bad); process.exitCode = 1; } finally { await browser.close(); server.kill(); }
