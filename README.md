# BikeFit CAD Studio v2

Interactive BB-normalized `(0, 0)` vector kinematics and geometry comparison studio built for sub-0.1 mm frame and integrated cockpit analysis, physical tape-measure calibration, and BikeGeoCalc JSON import/export.

## Live App & Storage Behavior
- **GitHub Pages URL:** `https://<your-username>.github.io/bike-fit-studio/`
- **Automatic Local Save:** All edits, custom frames, and Tab 4 physical tape-measure inputs auto-save to your browser's `localStorage` on the device you use.
- **Cross-Device Backup:** Use **Tab 5 -> Export Full Workspace JSON** to save a portable backup file or transfer your calibrated measurements between desktop and phone.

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
- `manifest.json` — Web App Manifest for "Add to Home Screen" / desktop app installation
- `sw.js` — Offline cache service worker for reliable garage access
- `bike-fit-baseline-workspace.json` — Verified 3-bike + candidate frame baseline backup
- `physical-calibration-worksheet.csv` — Printable 9-point tape-measure & plumb-line garage log
