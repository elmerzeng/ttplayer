# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

TTPlayer — a 千千静听-style music player built with React 17 + TypeScript and the Web Audio API. The playlist is hardcoded in `src/constants.ts`; tracks are streamed from a remote CDN (currently `https://files.elmle.qzz.io/`).

## Commands

All scripts are defined in `package.json` and run via `pnpm` (CI uses yarn, pinned to Node 16.14.0 — update the workflow to `pnpm` if migrating).

- `pnpm start` — run the dev server (react-scripts) on `http://localhost:3000`
- `pnpm test` — run Jest tests via react-scripts (`pnpm test -- --watchAll=false` for a single CI run; pass a filename pattern to run one test)
- `pnpm build` — production build into `build/`
- `pnpm deploy` — `predeploy` builds, then `gh-pages -d build` publishes to GitHub Pages
- `pnpm eject` — one-way eject from CRA (do not run unless explicitly asked)

Deployment is automated by `.github/workflows/deploy.yml` on push to `main` (Node 16.14.0, `yarn` install, `yarn build`, then `peaceiris/actions-gh-pages`).

## Architecture

Entry: `src/index.tsx` renders `<App />` into `#root`.

`src/App.tsx` is the single page-level component and owns the playback state:
- `playList` (sourced from `defaultPlayList` in `src/constants.ts`) and `playIndex`
- A `useRef<HTMLAudioElement>` for the audio element and a `useRef<NodeJS.Timer>` for the 1-second tick that auto-advances tracks
- `curtAudio = playList[playIndex]` is passed down as the active item
- On `onPlay` it captures the audio element's `MediaStream` (`captureStream` / `mozCaptureStream`) and hands it to the visualizer; on `onPause` it resets the canvas
- A lot of legacy state and an `onUpload` file-picker flow are commented out — leave them as-is unless restoring

Components (each in its own folder with a co-located `styles.module.scss`):
- `components/Header/index.tsx` — bare wrapper that renders `<header>` with `children`
- `components/Player/index.tsx` — the `<audio>` element wrapped via `React.forwardRef` so `App` can grab the ref. The `<canvas id="canvas">` selector here is the target of the visualizer. `crossOrigin="anonymous"` is required for `captureStream` to work cross-origin
- `components/PlayList/index.tsx` — renders the playlist `<ul>`, marks the active item, and calls `setPlayIndex` on click

Hooks:
- `hooks/useAudioVisualization/index.ts` — sets up `AudioContext` + `AnalyserNode` from a `MediaStream`, then runs a `requestAnimationFrame` loop calling the draw helpers. Exposes `visualize(stream)`, `stopVisualize()`, `resetCanvas()`. The `#canvas` selector and bar count (`length`, default 50) come from `App`
- `hooks/useAudioVisualization/drawUtils.ts` — pure 2D-canvas draw functions (`drawBars`, `drawFloats`, `clearCanvas`, `clearFloats`). Note `floats` is module-level mutable state shared across renders — `clearFloats` must be called between sessions to reset the floating-bar fall animation

Cross-cutting conventions:
- All styles are CSS Modules (`*.module.scss`) — never import a `.scss` file without the `.module` suffix
- Classnames are accessed as `styles.<name>`; undefined classes resolve to `undefined`, which React tolerates
- The `PlayListItem` type (`{ name; url }`) in `src/constants.ts` is the contract between the data source and every component that touches a track
- Track URLs in `constants.ts` all share the same host — if the CDN host changes, use a single `Edit` with `replace_all: true` to swap the domain
