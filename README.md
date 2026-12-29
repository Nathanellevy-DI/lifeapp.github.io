# LifeApp (iPhone Duo · React Native Web)

A sleek, offline-first personal **Shopping List** and **Army Contacts CRM** engineered specifically for the **Apple iPhone Duo** (folded 5.4″ outer display, unfolded 7.6″ inner display, Book posture, and Tabletop posture) using **React Native Web** and **Vite**.

## iPhone Duo Optimizations

- **Outer Display (`466 × 678` CSS px)**: Single-pane thumb-friendly layout with a compact bottom tab bar, Dynamic Island safe-area insets, and quick one-handed check-off / one-tap calling.
- **Inner Display (`890 × 626` CSS px)**: Follows Apple HIG for iPhone Duo with a **64 px vertical left navigation rail** (preserving vertical height) and a **fold-aligned dual-pane split** so no button or text ever crosses the center crease.
- **Duo Split Mode**: View Shopping List on the left half of the fold and Army Contacts CRM on the right half simultaneously.
- **Book & Tabletop Postures**: Supports Safari 27.1+'s **Device Posture API** and **Viewport Segments API** with an automatic responsive fallback.
- **Star White & Night Sky Themes**: Crisp solid surfaces (no glassmorphism, no purple) with automatic iOS `prefers-color-scheme` sync.
- **Standalone PWA**: Offline-first service worker, local on-device storage, JSON backup/restore, and `.vcf` vCard export.

## Local Development

```bash
npm install
npm run dev
```

## Build & GitHub Pages (`gh-pages`)

Every push to `main` runs `.github/workflows/deploy.yml`, which builds the React Native Web production bundle and pushes all static files (including `.nojekyll`, `404.html`, `manifest.webmanifest`, and `sw.js`) to the `gh-pages` branch automatically.

You can also deploy manually from your machine:

```bash
npm run deploy
```
