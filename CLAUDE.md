# bike-fit-studio

Static bike-fit web apps on GitHub Pages. The repository is **public**.

- Live: https://crtvo.github.io/bike-fit-studio/ and https://crtvo.github.io/bike-fit-studio/transfer.html
- Pages deploys from `main`, so a push to `main` is a production release.
- Architecture, fit math and major UI design are decided by the owner in a separate planning chat. Work here covers git, wiring, audits, backups and deployment.

## Architecture
- Single-file HTML/CSS/JS apps. No build step, bundler or package dependencies. Use relative paths (`./`) because the site lives under a subpath.
- `index.html`: personal CAD studio, anchored to the verified 3-bike envelope (HongFu FM238-S, LightCarbon LCR018-D 520, Trek Madone SLR 52cm). Its Tailwind CSS is compiled and inlined in `<style id="tailwind-compiled">`. Only the web fonts load from a CDN; offline it falls back to system fonts.
- `transfer.html`: Fit Transfer Studio, Bike A (donor) to Bike B (new build). `#transfer=` share links must only ever add a rider, never replace saved state.
- `BikeArt` in `transfer.html` draws the calibration guides (Bike A) and the solver tab's Bike A and Bike B overlay from the bikes' numbers and `computeKinematics`. It only draws: tube shapes, bar drop and similar are illustrative. The overlay takes Bike A from `getTargetKinematics`, so it uses the tape readings and crank compensation and agrees with the delta strip. A guide with an `art` function uses it and falls back to its plain `svg`.
- `frames-db.json`: frame library shared by both apps. `index.html` lists it under "Add a frame from the library", together with the frames saved in `transfer.html` (it reads that `localStorage` key and never writes it). In `transfer.html` it overrides `BUILTIN_FRAMES` entries with the same id, and the user's own frames override both. When a frame is in both places, change both. Never invent geometry: every entry needs a `source`.
- `worker/`: Cloudflare Worker for the shared AI importer. It has its own `package.json`; the site itself stays dependency-free. Deploying it is separate from Pages (steps in `README.md`). Secrets `GEMINI_API_KEY` and `FRIEND_PASSCODE` live only in Cloudflare.
- `sync-worker/`: Cloudflare Worker and D1 database (`bikefit-sync`) behind the Sync button in `transfer.html`. It only stores versioned, encrypted items; all merging is in section 10 of `transfer.html`. Rows are never deleted, because `rev` is also the cursor. A build missing from a device is fetched again: only the Delete buttons delete elsewhere (`markDeleted`), so call that from any new delete action. `index.html` does not sync yet.
- `tailwind.config.js`: only for regenerating the inlined CSS. After using a Tailwind class in `index.html` that was not there before, run `npx tailwindcss@3.4.17 -c tailwind.config.js -i in.css -o out.css --minify` (`in.css` holds the three `@tailwind` directives; keep both files out of the repo) and replace the contents of that style block.
- `manifest.json` and `sw.js`: PWA support. Both pages register `sw.js`.
- `sw.js` is cache-first, except `frames-db.json`, which is network-first: **bump the version in `CACHE_NAME` on every deploy**, and add new pages to `ASSETS`. Keep the `bikefit-cad-studio-` prefix; cleanup only touches caches that have it.
- Theme: dark CAD, `#0ea5e9` accent. `transfer.html` follows the look of `index.html`: its CSS variables hold the same colors as the `cad` palette in `tailwind.config.js` (background `#070b12`). Keep the two pages matched, and keep form text at 16px on phones in `transfer.html` so iOS does not zoom in on a tapped field.

## Math and sign conventions (never alter without explicit instruction)
- All geometry is normalized to each bike's bottom bracket `(0, 0)`.
- BikeGeoCalc signs: positive `stemAngle` (`+8`, `+10`) angles **downward** from perpendicular to the steerer; negative `stemToHoodsAngle` (`-5.0`) angles **upward** toward the hood pocket.
- Integrated cockpit modifiers: conical bearing cover height, recessed steerer pocket depth, built-in bar sweep rise.
- One-piece bars: `onePieceBar.stems` lists the lengths sold, and the solvers never change their angle. With `fromReach` and `aboveStack` (Avenger Y-Bar) the bar is placed from the maker's chart instead of the stem model. The values are `AVENGER_Y_BAR` in both apps and `onePieceBar` in `frames-db.json`; change all three together.
- `transfer.html` matches saddles at their center, not the nose.
- One-piece bar charts often give their angle from level, not from a right angle to the steerer. The LightCarbon's The One Pro bar says 10° but is `stemAngle` 0 here, confirmed by the owner's tape measurements. The HB-038 (HongFu, Avenger) is different: its sheet draws -10° below square to the steerer, so it is `stemAngle` 10.
- `onePieceBar.lengthToRaisedTops` (Voyager, HBR17): the maker measures stem length square to the steerer, up to the raised tops, so the slanted part is shorter.
- `index.html` "Apply to Bike" sets spacers, saddle height, saddle position and the custom shifter (used for every bike) from the tape readings, using the bike's `fittedSaddle`. In `transfer.html` the measured hoods of Bike A correct Bike B too when both have the same shifter (`hoodOffset`).
- Nose to hoods is taped diagonally to one hood. Both apps store the tape reading with `hoodsDiagonal` and `hoodWidth` (in `physicalA` and `calibrations`) and convert it to side-on. Readings without `hoodsDiagonal` are side-on.
- `index.html` corrects factory numbers in saved browser data through `DATA_CORRECTIONS`: add a new batch, never edit an old one.

## localStorage keys (never rename or break)
- `bikefit_cad_studio_v2_state`: `index.html` state
- `bikefit_transfer_studio_v1`: `transfer.html` state
- `bikefit_transfer_gemini_key`: Gemini API key. Keep it out of the state object, so exports, snapshots and share links cannot contain it.
- `bikefit_transfer_passcode`: friend passcode for the shared AI importer. Keep it out of the state object for the same reason.
- `bikefit_transfer_sync`: sync code and what was last synced. Keep it out of the state object for the same reason.

## Rule 1: back up before every change
Before editing or pushing to `main`:
1. Push a backup branch from the current `main` HEAD, named `backup/<YYYY-MM-DD>-<short-label>`:
   `git fetch origin; git push origin origin/main:refs/heads/backup/<YYYY-MM-DD>-<short-label>`
2. Copy the files being modified to `./backups/<short-label>/`.
3. Confirm `backups/` is still in `.gitignore`.

### Rolling back
Restore the backed-up files as a new commit (no force-push, history kept):

    git switch main; git pull; git restore --source=origin/backup/<name> --staged --worktree .; git commit -m "Roll back to backup/<name>"; git push

After a rollback, set `CACHE_NAME` to a new, unused version so browsers drop the rolled-back files.

## Rule 2: zero secrets
Never commit API keys, tokens or `.env` files. Scan `git diff --cached` before every commit, and confirm nothing from `backups/` is staged.

## Rule 3: preserve working behavior
Do not break fit math, sign conventions, CAD calculations or existing `localStorage` keys.

## Roadmap (do not build until the owner asks)
- Phase 2A (importing `geometrygeeks.bike` URLs) was dropped: their terms ban automated access without written consent.
