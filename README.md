# cownose

A cow's nose print is as personal as your fingerprint. Register an animal with three photos of its nose, then check another photo to see which animal it is. This is an experiment, with [measured results](#how-well-it-works) on real cattle photos: good within one sitting, weak on another occasion.

![Three pages of the app, shown with drawn noses: a match, registering an animal, and no match](docs/pages.png)

It runs in the browser of a phone, works without a connection once opened, and never sends a photo anywhere.

```
node serve.mjs        # http://localhost:5392
```

No cow nearby? "Try with drawn noses" registers three made-up cows and lets you check new pictures of them.

## Three answers

- **Match:** the name of the animal, with lines that show which places in the two photos agree.
- **No match:** the nose does not look like any registered animal.
- **Can't tell:** the photo is too blurred, dark or dirty, or the pattern fits only in part. It says what to do better.

## How well it works

**In short: it named no wrong animal once errors in the photo set were set aside, and it is good at photos from one sitting. It still misses most animals that are photographed again on another occasion. So it is an experiment, not yet a tool for a farm.**

Measured on photos of real cattle: the [Beef Cattle Muzzle/Noseprint database](https://zenodo.org/records/6324361), 4,923 photos in 268 folders, one per animal. These are beef cattle from one place in the United States, photographed with a good camera and already cut to the nose. They are not African herds, and not phone photos.

The goal and the way animals are divided were written down before any photo was opened (`test/protocol.mjs`). Three details were changed on the practice animals, each noted there. 94 animals were for practice. The other 174 were kept for one final run, and about a quarter of the animals were never registered.

| Final run | Photos | Recognised | Wrong animal | Missed | Can't tell |
|---|---|---|---|---|---|
| Registered animals (123) | 594 | 560 (94%) | 0 | 15 | 19 |
| of these, from the same sitting | 578 | 557 (96%) | 0 | 3 | 18 |
| Animals that were never registered | 212 | | 0 | | 21 |
| **Registered animals, on another occasion (6)** | 38 | **3** | 0 | 29 | 6 |

The other 191 photos of animals that were never registered rightly got no match. The last row includes 22 extra photos that are not in the rows above, because such cases are rare in this set. On the practice animals 7 of 9 such photos were recognised, from 2 animals, so it varies a lot from animal to animal.

**Folders that show an animal twice.** These numbers leave out 8 folders whose animal is also in the set under another name. With every folder left as it is, 541 of 612 photos were recognised, 1 got another name and 15 of 227 photos of "never registered" animals matched someone, which misses the goal set beforehand. We looked at each of those 16 wrong matches, and each shows one animal in two folders: the same straw, stains, freckles or cracks in the same spots. The matching found them, so they were taken out after the scores were known. The list, with photo names, is in `test/protocol.mjs`. The highest score of any other wrong pair was 24, and 26 is needed for a match.

**Why the other occasion matters.** Photos from one sitting share the same sweat drops and dirt, which makes them easy. Going by the camera's file numbers, 258 of the 268 animals were photographed in one sitting only, so any high score on it says little about finding an animal again weeks later. That takes photos of the same animals on different days, with wiped noses.

## How it works

1. **Reading** (`app/nose.js`). The photo is made grey and small. Sweat drops, glints and bits of straw are smoothed away, and light and shade are evened out. Then it finds up to 700 bumps and junctions and describes the ridges around each one. This is the [SIFT](https://doi.org/10.1023/B:VISI.0000029664.99615.94) method, written here from scratch.
2. **Comparing.** Two photos show the same nose when many places look alike and lie in the same arrangement. It then looks again more closely, and subtracts what luck alone would give by doing the same with one nose pushed aside.
3. **Answering** (`app/decide.js`). 26 places or more is a match, fewer than 16 is no match, and in between it can't tell. If two animals pass, nobody is named.

There is no trained model and nothing to download. The whole app is about 70 KB.

## Privacy

Photos and patterns stay in this browser. The page is locked to its own address, so it cannot send them elsewhere. Clearing the browser also clears the herd, so use "Save a copy" on the Herd page. That file holds the photos and names, so keep it safe.

## Limits

- It does not prove who owns an animal. It only says whether two photos show the same nose.
- It cannot tell a live nose from a printed photo of one.
- You fit the nose in the frame yourself. It does not find the nose in the photo.
- It misses most animals photographed again on another occasion (see above).
- It has not been tried on a real phone with real cows yet, nor on calves as they grow.

## Tests

| Command | What it does |
|---|---|
| `npm test` | the matching and the counting, on drawn noses |
| `npm run test:app` | uses the whole page at phone size, also with the server switched off. `BROWSER=webkit` for the engine of the iPhone browser |
| `npm run measure -- data/photos/BeefCattle_Muzzle_Individualized` | the practice animals. Add `--final` for the final ones |

The tests need `npm install`; the app itself needs no packages. For the measurements, unpack the photo set below into `data/photos`.

## Credits

Measured on the [Beef Cattle Muzzle/Noseprint database](https://zenodo.org/records/6324361) by Yijie Xiong, Guoming Li and Galen Erickson, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its photos are not in this repository.

## Licence

MIT
