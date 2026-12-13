# CS 1.6 Arena

A browser & native macOS first-person tactical shooter inspired by **Counter-Strike 1.6**, built with **TypeScript + Three.js + Web Audio** and packaged into a native **Swift + WKWebView macOS Desktop App (`CS 1.6 Arena.app`)** with zero external asset dependencies.

## Features

- **Classic Tactical Map (`de_dust_arena`)**: Original industrial-desert layout paying homage to `de_dust2` — T Spawn, CT Spawn, Mid & Mid Doors, Catwalk, A Long, A Site, B Tunnels, B Site, crates, cover, ramps, elevated decks, and bomb site markings.
- **Full 5v5 Bot Match & CS 1.6 Rules**:
  - Choose **CT** or **T**, adjust team size (**1v1** to **5v5**) and Bot difficulty (**Easy / Normal / Hard**) from Lobby or Pause Menu.
  - Round lifecycle: **Freeze Time** (`BUY`) → **Live** (`1:55`) → **Bomb Planted** (`40s` C4 fuse) → **Round End** → **Match End** (MR15 / First to 9).
  - Classic Economy: `$800` pistol round start, kill awards per weapon, win/plant/defuse bonuses, escalating loss-streak compensation (`$1400` → `$3400`), `$16,000` cap.
- **12 Authentic Weapons & Equipment (`B` Buy Menu)**:
  - **Pistols**: USP .45 Tactical (silencer toggle), Glock 18 (3-round burst toggle), Desert Eagle .50 AE
  - **SMG / Rifles / Sniper**: MP5 Navy, CV-47 (AK-47), Maverick M4A1 (silencer toggle), AWP Magnum (1x/2x zoom scope)
  - **Utility & Gear**: Kevlar, Kevlar + Helmet, Defuse Kit (`5s` vs `10s`), HE Grenade, Flashbang, Smoke Grenade, C4 Explosive, Knife
- **Tactical Combat & Procedural Audio/Visuals**:
  - Hitbox zones (Head, Chest, Stomach, Limb), armor penetration & helmet checks, penetrable wooden crates/doors, dynamic crosshair spread, recoil patterns, muzzle flashes, tracers, bullet decals, and procedural Web Audio gunshots/footsteps/C4 beeps/radio callouts.
  - VGUI-inspired HUD with live rotating radar minimap, kill feed, scoreboard (`Tab`), buy menu (`B`), and pause menu (`Esc`).
- **Dual-Platform Delivery**:
  - **Web Client**: Vite + TypeScript + Three.js (`apps/web/dist`).
  - **macOS Native App**: `dist/CS 1.6 Arena.app` — Swift + `WKWebView` with an embedded `127.0.0.1` loopback HTTP server (`Network.framework`), native Pointer Lock / `CGAssociateMouseAndMouseCursorPosition` mouse-delta bridge, automatic Web Audio unlock, `Cmd+F` fullscreen toggle, and `Esc`/`Tab` key forwarding without system beeps.

---

## Screenshots

### Web Client — Lobby & Team Selection
![Web Lobby](docs/screenshots/web-lobby.png)

### Web Client — 3D Arena & VGUI HUD
![Web Gameplay](docs/screenshots/web-gameplay.png)

### Web Client — Buy Menu (`B`), Scoreboard (`Tab`) & Pause (`Esc`)
| Buy Menu | Scoreboard | Pause Menu |
| :---: | :---: | :---: |
| ![Buy Menu](docs/screenshots/web-buymenu.png) | ![Scoreboard](docs/screenshots/web-scoreboard.png) | ![Pause Menu](docs/screenshots/web-pause.png) |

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
- **Development server** (HMR at `http://127.0.0.1:5173`):
  ```bash
  pnpm dev
  ```
- **Production build & preview** (served at `http://127.0.0.1:4173`):
  ```bash
  bash scripts/start-web.sh
  ```

### 3. Run or Build macOS Native App
- **Double-click to launch** the pre-built bundle:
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
| `B` | Open / Close Buy Menu (press `1-6` then `1-4` for quick-buy) |
| `Tab` (hold) | View Scoreboard |
| `Esc` | Close Buy Menu / Open Pause Menu (Switch Team, Difficulty, Bot Count) |
| `Cmd + F` (macOS App) | Toggle Full Screen |

---

## Project Structure

```text
cs16-arena/
├── packages/shared/       # Shared TypeScript types, weapon specs, economy rules, port contracts
├── apps/web/              # Vite + Three.js engine, gameplay, AI, Web Audio, VGUI HUD & Vitest suite
│   ├── src/engine/        # Dust2-inspired map geometry, AABB/hitbox physics, procedural 3D renderer
│   ├── src/gameplay/      # Match state machine, damage/spread math, bot AI navigation
│   ├── src/audio/         # Procedural Web Audio synthesizer (weapons, C4, radio, footsteps)
│   ├── src/ui/            # CS 1.6 VGUI-style HUD, radar, buy menu, scoreboard
│   └── tests/             # Vitest automated unit tests
├── apps/macos/            # Native Swift + WKWebView wrapper & loopback HTTP server
├── scripts/
│   ├── start-web.sh       # Build & launch Web preview server
│   └── build-mac.sh       # Build Web bundle, generate AppIcon.icns, compile & sign .app
└── docs/screenshots/      # Real runtime verification screenshots
```

---

## Verification & Tests

Run the full validation suite:

```bash
pnpm typecheck && pnpm test && pnpm build && bash scripts/build-mac.sh
```

Latest verified checks:
- `pnpm typecheck` — `@cs16/shared` and `@cs16/web` TypeScript type-check passed (`tsc --noEmit`).
- `pnpm test` — 5 Vitest suites, **24 tests passed** (weapon specs, damage/armor/headshot math, economy & loss-streak escalation, AABB collision/raycast/smoke LOS, map waypoint connectivity, C4 plant/defuse/explosion lifecycle, Bot AI sight & navigation).
- `pnpm build` — Vite production bundle built cleanly to `apps/web/dist`.
- `bash scripts/build-mac.sh` — Compiled and signed `dist/CS 1.6 Arena.app` (`codesign --verify --deep --strict` passed).
- Headless Chromium & live macOS `WKWebView` / `CS16Arena` verification — Verified WebGL canvas rendering, Lobby → CT match start, Buy Menu (`B`), Scoreboard (`Tab`), Pause Menu (`Esc`), `127.0.0.1` loopback HTTP server, and zero JS page errors.
