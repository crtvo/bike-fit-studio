# BikeFit CAD Studio v2

Interactive BB-normalized `(0, 0)` vector kinematics and geometry comparison studio built for sub-0.1 mm frame and integrated cockpit analysis, physical tape-measure calibration, and BikeGeoCalc JSON import/export.

## Live App & Storage Behavior
- **GitHub Pages URL:** `https://crtvo.github.io/bike-fit-studio/`
- **Fit Transfer Studio:** `https://crtvo.github.io/bike-fit-studio/transfer.html`
- **Automatic Local Save:** All edits, custom frames, and Tab 4 physical tape-measure inputs auto-save to your browser's `localStorage` on the device you use.
- **Cross-Device Backup:** Use **Tab 5 -> Export Full Workspace JSON** to save a portable backup file or transfer your calibrated measurements between desktop and phone.

## BikeFit Transfer Studio (`transfer.html`)
Sub-app for transferring a rider's fit from **Bike A (Donor)** to **Bike B (New Build)**. Switch between the two apps from the top bar.

- Rider profiles, a frame library (shared `frames-db.json` plus your own frames, with import/export) and a multi-size screener
- Geometry intake: library picker, smart-paste tables (auto `cm -> mm`), AI screenshot/prompt import, BikeGeoCalc JSON
- Smart Paste and AI imports open an editable review table first. Values that were not found stay blank and are never guessed.
- Crank-length compensation, a top-3 shop-parts solver, `±25 mm` saddle rail gauge, BB-normalized overlay, physical calibration and a printable build sheet
- **Gemini API key (optional):** entered in the app and kept only in that browser's `localStorage`. It is never included in exports, snapshots or share links. Use **Clear Key** to remove it.
- **Device sync (optional):** **Sync** gives the first device a private code; enter it on the others. Riders and your own frames then sync by themselves. If two devices change the same rider, both versions are kept. Everything still works offline.
- **Share links:** opening one adds the shared fit as an extra rider. Riders already saved in that browser are kept.

### Roadmap
- **Phase 1:** `transfer.html` as a static, offline-capable sub-app
- **Phase 2:** shared AI image importer (`worker/`) and repo-backed `frames-db.json`. Geometry Geeks URL import was dropped because their terms do not allow automated access.

### Shared AI importer (`worker/`)
A small Cloudflare Worker that sends a chart image to Gemini, so friends need a passcode instead of their own API key. In `worker/`:

    npm install
    npx wrangler login
    npx wrangler deploy
    npx wrangler secret put GEMINI_API_KEY
    npx wrangler secret put FRIEND_PASSCODE

Then set `DEFAULT_WORKER_URL` in `transfer.html` to the address `wrangler deploy` prints (no trailing slash), bump `CACHE_NAME` in `sw.js` and publish. The shared option stays hidden until that address is set.

- Use a Gemini key from a Google project with billing off, and a long passcode. To shut out everyone at once, set a new `FRIEND_PASSCODE`.
- `GET /health` shows whether both secrets are set.

### Device sync (`sync-worker/`)
A Cloudflare Worker with a D1 database. `transfer.html` encrypts each rider and frame with the sync code before upload, so the database holds nothing readable. In `sync-worker/`:

    npm install
    npx wrangler login
    npx wrangler d1 migrations apply bikefit-sync --remote
    npx wrangler deploy

It needs no secrets. To run it locally, add `--local` to the migration and use `npx wrangler dev`.

## Personal 3-Bike Verified Fit Envelope
Derived from your three owned bikes (**HongFu FM238-S**, **LightCarbon LCR018-D 520**, and **Trek Madone SLR 52cm** equipped with the **Rolling Stone Manta 80x380** integrated cockpit):

| Metric (Relative to Bottom Bracket) | Verified Window |
| :--- | :--- |
| **Bar Top Height (`Bar Top Y - BB Y`)** | `609.4 – 615.8 mm` (`6.4 mm` window) |
| **Bar Center Reach (`Bar Ctr X - BB X`)** | `444.8 – 455.3 mm` (`10.5 mm` window) |
| **Hoods Reach (`Hoods X - BB X`)** | `557.4 – 565.9 mm` (`8.5 mm` window) |
| **Saddle Setback (`BB X - Saddle Back X`)** | `303.0 – 306.4 mm` (`3.4 mm` window) |
| **Saddle Height (`BB to Saddle Top`)** | `682.7 – 683.0 mm` |

## BikeGeoCalc Sign Conventions Used
- **`stemAngle`**: Positive values (`+8`, `+10`) angle **downward** from perpendicular to the steerer tube (standard `-8°` and `-10°` stems); negative values (`-6`) angle **upward**.
- **`stemToHoodsAngle`**: Negative values (`-5.0`) angle **upward** from horizontal toward the shifter hood rest pocket.
- **Origin Normalization**: All comparisons anchor at each bike's Bottom Bracket `(0, 0)` to eliminate `offsetX`, `offsetY`, and tire-radius artifacts.

## Repository Files
- `index.html` — Single-file BikeFit CAD Studio v2 web application
- `transfer.html` — Single-file BikeFit Transfer Studio v1.0 (Bike A → Bike B)
- `manifest.json` — Web App Manifest for "Add to Home Screen" / desktop app installation
- `frames-db.json` — Shared frame library loaded by `transfer.html`; each entry names its source
- `worker/` — Cloudflare Worker for the shared AI importer (not part of the static site)
- `sync-worker/` — Cloudflare Worker and database for device sync (not part of the static site)
- `sw.js` — Offline cache service worker for reliable garage access
- `bike-fit-baseline-workspace.json` — Verified 3-bike + candidate frame baseline backup
- `physical-calibration-worksheet.csv` — Printable 9-point tape-measure & plumb-line garage log
