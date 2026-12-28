# CS 1.6 Arena

English | [简体中文](./README.zh-CN.md)

A browser & native macOS first-person tactical shooter inspired by **Counter-Strike 1.6**, delivering **two playable Web experiences** (**V3 Classic GoldSrc WASM** at `http://127.0.0.1:4174` and **V2 Remaster Three.js** at `http://127.0.0.1:4173`) alongside a native **Swift + WKWebView macOS Desktop App (`CS 1.6 Arena.app`)** powered by V3 Classic WASM.

---

## V3 Classic — Authentic CS 1.6 GoldSrc WASM (`apps/web-classic`, Port `4174`)

Powered by **Xash3D-FWGS (`xash.wasm` + `libref_webgl2.wasm`)**, **`cs16-client` (`client_emscripten_wasm32.wasm`)**, and **`cs_emscripten_wasm32.wasm` (ReGameDLL + ZBot)** — running authentic CS 1.6 `.bsp` maps, original `.mdl` character & first-person V-Model weapons, original Buy Menu (`B`), radio commands (`Z`/`X`/`C`), and 5v5 ZBot tactical combat directly in the browser with zero backend required.

### V3 Classic Screenshots (`de_dust2` + WebGL2 + ZBot 5v5)

| Classic VGUI Launcher (25 Maps) | CT Spawn (`de_dust2`, USP `.45`, HUD & Radar) |
| :---: | :---: |
| ![Classic Launcher](docs/screenshots/classic-launcher.png) | ![Classic In-Game Spawn](docs/screenshots/classic-ingame.png) |

| Classic Buy Menu (`B`) | First-Person V-Model (`de_dust2`) | Live Combat & Kill Feed |
| :---: | :---: | :---: |
| ![Classic Buy Menu](docs/screenshots/classic-buymenu.png) | ![Classic Viewmodel](docs/screenshots/classic-viewmodel.png) | ![Classic Combat](docs/screenshots/classic-combat.png) |

### V3 Classic Asset Setup (`valve.zip`)

> Proprietary Counter-Strike 1.6 / Half-Life assets are **never committed** to git (`.gitignore` excludes `game-assets/` and `*.zip`).

1. **Fetch local original assets automatically** (macOS ARM64 `DepotDownloader` -> packs `apps/web-classic/public/game-assets/valve.zip`):
   ```bash
   # Anonymous Valve HLDS CS 1.6 dedicated server depot pull (free, no Steam login required):
   bash scripts/fetch-cs16-assets.sh --anonymous-hlds

   # Or pull from your own Steam account (includes client textures/models):
   bash scripts/fetch-cs16-assets.sh --steam-user <STEAM_USERNAME>
   ```
   Or drag-and-drop your existing `valve.zip` / `cstrike` + `valve` folder directly into the Launcher (cached persistently in browser IndexedDB).
2. **Launch V3 Classic (`http://127.0.0.1:4174`)**:
   ```bash
   # Build & serve preview at http://127.0.0.1:4174
   bash scripts/start-web-classic.sh

   # Or run Vite HMR dev server
   pnpm dev:classic
   ```

---

## Features (V2 Three.js Remaster, Port `4173`)

- **1:1 `de_dust2`-Inspired Tactical Arena (`de_dust_arena`)**:
  - Full classic layout: **T Spawn Terrace & Steps**, **Mid & Iconic Penetrable Wooden Mid Doors (with sniper gap)**, **Mid Xbox & Catwalk (A Short)**, **A Long Doors / Long / Pit / Car**, **A Site Elevated Deck & Ramps**, **B Tunnels**, **B Site**, **CT Spawn**, arches, windows, parapets, palm trees, and baked-style shadows.
  - Procedural PBR sandstone, brick, concrete, wood crate, metal crate, and door textures with normal/roughness detail.
- **Detailed First-Person Viewmodels & Tactical Hands**:
  - Articulated gloved hands and camo sleeves holding detailed 3D weapons (**AK-47** wood stock & curved mag, **M4A1** carry handle & detachable silencer, **AWP** olive chassis & telescopic scope, **USP .45**, **Glock 18**, **Desert Eagle**, **MP5**, **Knife**, **C4**, **HE / Flash / Smoke Grenades**).
  - Draw, walk-bob, fire recoil, muzzle flash, brass shell ejection, and reload tilt animations.
- **Skeletal CT/T Character Models & Multi-Layer Audio**:
  - Distinct CT (SAS navy armor + PASGT helmet + visor) and T (desert tactical vest + red bandana/wrap) rigs with walk, crouch, aim, and death animations.
  - Weapon-specific multi-layer Web Audio gunshots, dryfire, reload clicks, footsteps, C4 beeps, and synthesized radio callouts.
- **Classic CS 1.6 VGUI Lobby, 3-Column Buy Menu & Amber HUD**:
  - Authentic VGUI olive-green translucent Lobby with Team Preview (`CT` / `T` / `Auto-Select`), Bot Difficulty (`Easy` / `Normal` / `Hard`), and Match Size (`1v1`–`5v5`).
  - 3-Column VGUI Buy Menu (`B` key) with category tree (`1-6`), quick-buy number keys, and right-hand weapon silhouette + ballistic stats preview.
  - Classic amber HUD (Health, Armor + Helmet icon, Defuse Kit badge, Round Timer, Money, Magazine/Reserve Ammo), green circular radar, weapon-silhouette Kill Feed, `Tab` scoreboard, and AWP 1x/2x zoom scope reticle.
- **Full CS 1.6 Rules, Economy & Bot AI**:
  - Freeze Time → Live (`1:55`) → C4 Plant (`40s` fuse) → Defuse (`5s` with Kit / `10s` without) → MR15 (First to 9).
  - `$800` pistol start, weapon kill awards, win/plant/defuse bonuses, escalating loss-streak compensation, `$16,000` cap, and waypoint + line-of-sight Bot AI.
- **Optional Asset Pack / Xash3D Extension Hook**:
  - `packages/shared/src/contracts.ts` defines `AssetPackManifest` and `EngineAssetPackHook` (`xash3dCompatible?: boolean`) so external user-supplied texture/sound packs can be registered cleanly without bundling proprietary assets.
- **Dual-Platform Delivery**:
  - **Web Client**: Vite + TypeScript + Three.js (`apps/web/dist`).
  - **macOS Native App**: `dist/CS 1.6 Arena.app` — Swift + `WKWebView` with an embedded `127.0.0.1` loopback HTTP server (`Network.framework`), native Pointer Lock / `CGAssociateMouseAndMouseCursorPosition` delta bridge, automatic audio unlock, `Cmd+F` fullscreen toggle, and `Esc`/`Tab` forwarding without system beeps.

---

## Screenshots (V2 Remaster)

### Classic VGUI Lobby & Team Select
![VGUI Lobby](docs/screenshots/web-lobby.png)

### `de_dust2` Mid Doors, Tactical Hands & Amber HUD
![Web Gameplay](docs/screenshots/web-gameplay.png)

### First-Person Weapons & AWP Scope
| M4A1 Silenced (CT) | CV-47 / AK-47 (T) | AWP Magnum | AWP Scope (1x Zoom) |
| :---: | :---: | :---: | :---: |
| ![M4A1](docs/screenshots/web-m4a1.png) | ![AK-47](docs/screenshots/web-ak47.png) | ![AWP](docs/screenshots/web-awp.png) | ![AWP Scope](docs/screenshots/web-awp-scope.png) |

### Bot Combat, VGUI Buy Menu, Scoreboard & Pause
| Mid Bot Combat | 3-Column VGUI Buy Menu (`B`) | Scoreboard (`Tab`) | Pause Menu (`Esc`) |
| :---: | :---: | :---: | :---: |
| ![Bot Combat](docs/screenshots/web-combat.png) | ![Buy Menu](docs/screenshots/web-buymenu.png) | ![Scoreboard](docs/screenshots/web-scoreboard.png) | ![Pause Menu](docs/screenshots/web-pause.png) |

### macOS Native Desktop App (`CS 1.6 Arena.app`)
![macOS App](docs/screenshots/mac-app.png)

---

## Quick Start

### Prerequisites
- **Node.js** >= 20 and **pnpm** >= 9
- **macOS** 13.0+ with Xcode / Swift toolchain (`swiftc`, `sips`, `iconutil`, `codesign`) for building the `.app` bundle

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Run Web Client
- **Production build & preview (V3 Classic GoldSrc WASM, `http://127.0.0.1:4174`)**:
  ```bash
  bash scripts/start-web-classic.sh
  ```
- **Development server (V2 Three.js Remaster, `http://127.0.0.1:5173`)**:
  ```bash
  pnpm dev
  ```
- **Production build & preview (V2 Three.js Remaster, `http://127.0.0.1:4173`)**:
  ```bash
  bash scripts/start-web.sh
  ```

### 3. Run or Build macOS Native App
- **Double-click or open** the pre-built bundle:
  ```bash
  open "dist/CS 1.6 Arena.app"
  ```
- **Rebuild the `.app` bundle from source**:
  ```bash
  bash scripts/build-mac.sh
  ```
  Outputs a self-contained, ad-hoc signed application at `dist/CS 1.6 Arena.app`.

---

## Controls

| Key / Input | Action |
| :--- | :--- |
| `W` `A` `S` `D` | Move Forward / Strafe Left / Back / Strafe Right |
| `Shift` (hold) | Silent Walk (no footsteps) |
| `Ctrl` (hold) | Crouch (lower hitbox, tighter spread) |
| `Space` | Jump |
| `Mouse` | Aim (Pointer Lock) |
| `Left Click` | Fire / Throw Grenade / Hold with `[4]` on Site to Plant C4 |
| `Right Click` | AWP Scope (`0x → 1x → 2x`), USP/M4A1 Silencer, Glock Burst Mode |
| `R` | Reload |
| `1` `2` `3` `4` `5` | Select Primary / Secondary / Knife / C4 / Grenades (press `5` again to cycle grenades) |
| `Q` / `Mouse Wheel` | Quick-Switch Last Weapon / Cycle Slots |
| `E` (hold) | Defuse Planted C4 (`5s` with Defuse Kit, `10s` without) |
| `B` | Open / Close VGUI Buy Menu (`1-6` category, `1-4` item) |
| `Tab` (hold) | View Scoreboard |
| `Esc` | Close Buy Menu / Open Pause Menu (Switch Team, Difficulty, Bot Count) |
| `Cmd + F` (macOS App) | Toggle Full Screen |

---

## Project Structure

```text
cs16-arena/
├── packages/shared/       # Shared TypeScript types, weapon specs, economy rules, port & asset-pack contracts
├── apps/web-classic/      # V3 Classic: Xash3D-FWGS + cs16-client + CSBot WASM runtime & VGUI Launcher
│   ├── public/engine/     # Prebuilt Xash3D-FWGS, WebGL2/Soft renderers, cs16-client & ReGameDLL/CSBot WASM
│   ├── src/engine/        # Virtual FS mounting, Pointer Lock bridge, chunked IndexedDB archive cache
│   └── src/ui/            # Classic VGUI Launcher, 25-map mission catalog, floating console & keybinds
├── apps/web/              # V2 Remaster: Vite + Three.js engine, gameplay, AI, Web Audio, VGUI HUD & Vitest suite
│   ├── src/engine/        # Dust2 architecture, map decor, AABB/hitbox physics, PBR textures, viewmodel
│   ├── src/gameplay/      # Match state machine, damage/spread math, bot AI navigation
│   ├── src/audio/         # Procedural Web Audio synthesizer (weapons, C4, radio, footsteps)
│   ├── src/ui/            # Classic CS 1.6 VGUI lobby, 3-column buy menu, amber HUD, SVG icons
│   └── tests/             # Vitest automated unit tests
├── apps/macos/            # Native Swift + WKWebView wrapper & loopback HTTP server
├── scripts/
│   ├── fetch-cs16-assets.sh   # Pull & pack local GoldSrc valve.zip via DepotDownloader (gitignored)
│   ├── start-web-classic.sh   # Build & launch V3 Classic at http://127.0.0.1:4174
│   ├── verify-web-classic.mjs # Headless Chromium WebGL2 E2E test & 5-scene classic screenshot check
│   ├── start-web.sh           # Build & launch V2 Remaster Web preview server (port 4173)
│   ├── build-mac.sh           # Build bundle, generate AppIcon.icns, compile & sign .app
│   ├── verify-mac.sh          # Codesign & loopback HTTP verification for CS 1.6 Arena.app
│   └── verify-v2.mjs          # Headless Chromium WebGL multi-scene screenshot & zero-error check
└── docs/screenshots/      # Real runtime verification screenshots (classic-*.png, web-*.png, mac-app.png)
```

---

## Verification & Tests

Run the full validation suite:

```bash
pnpm typecheck && pnpm build && pnpm build:classic && pnpm test
```

Latest verified checks:
- `pnpm typecheck` — `@cs16/shared`, `@cs16/web`, and `@cs16/web-classic` TypeScript type-check passed (`tsc --noEmit`).
- `pnpm test` — **6 Vitest suites, 26 tests passed** (weapon specs, V2 viewmodels & `de_dust2` architecture, damage/armor/headshot math, economy & loss-streak escalation, AABB collision/raycast/smoke LOS, waypoint connectivity, C4 plant/defuse/explosion lifecycle, Bot AI sight & navigation).
- `pnpm build && pnpm build:classic` — Vite production bundles built cleanly to `apps/web/dist` and `apps/web-classic/dist`.
- `node scripts/verify-web-classic.mjs` — Headless Chromium WebGL2 E2E verification on `apps/web-classic/dist` (isolated QA port `4189`) verified 25 maps in Launcher, `de_dust2` + ZBot 5v5 boot, CT spawn holding USP `.45`, Buy Menu (`B`), first-person V-Model movement, and live fire/kill feed with `0` console errors, `0` page errors, and `0` HTTP errors.
- `bash scripts/build-mac.sh` & `bash scripts/verify-mac.sh` — Compiled, ad-hoc signed (`codesign --verify --deep --strict`), launched `dist/CS 1.6 Arena.app`, and verified loopback `127.0.0.1` asset serving with zero errors.
- `node scripts/verify-v2.mjs` — Verified all 10 V2 WebGL scenes with `0` console errors, `0` page errors, and `0` HTTP errors.
