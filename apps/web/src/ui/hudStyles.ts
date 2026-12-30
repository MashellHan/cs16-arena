export const HUD_CSS = `
#cs-hud-wrap {
  position: fixed;
  inset: 0;
  font-family: "Tahoma", "Verdana", "Arial", "PingFang SC", sans-serif;
  color: #e2e5dc;
  pointer-events: none;
  z-index: 20;
}

/* Authentic CS 1.6 VGUI Olive-Green Translucent Surface */
.cs-vgui-panel {
  background: rgba(64, 74, 57, 0.88);
  border-top: 1px solid #96a388;
  border-left: 1px solid #96a388;
  border-right: 1px solid #22281e;
  border-bottom: 1px solid #22281e;
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.72);
}

.cs-vgui-inset {
  background: rgba(24, 29, 21, 0.74);
  border-top: 1px solid #22281e;
  border-left: 1px solid #22281e;
  border-right: 1px solid #8a967e;
  border-bottom: 1px solid #8a967e;
}

.cs-vgui-titlebar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  background: rgba(45, 53, 40, 0.92);
  border-bottom: 1px solid #2a3125;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.9px;
  color: #e4b143;
  text-transform: uppercase;
}

.cs-vgui-btn {
  background: rgba(74, 86, 66, 0.85);
  color: #e5e8df;
  border-top: 1px solid #97a48a;
  border-left: 1px solid #97a48a;
  border-right: 1px solid #23291f;
  border-bottom: 1px solid #23291f;
  padding: 7px 11px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.1s, color 0.1s;
  text-align: left;
  font-family: inherit;
}
.cs-vgui-btn:hover:not(:disabled) {
  background: rgba(98, 114, 86, 0.94);
  color: #ffd15c;
}
.cs-vgui-btn:active:not(:disabled) {
  border-top-color: #23291f;
  border-left-color: #23291f;
  border-right-color: #97a48a;
  border-bottom-color: #97a48a;
}
.cs-vgui-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.cs-vgui-btn.active {
  background: rgba(110, 118, 72, 0.95);
  color: #ffd15c;
  border-color: #d6a438;
}

/* ==================== LOBBY (CLASSIC CS 1.6 COVER + VGUI) ==================== */
#cs-lobby {
  pointer-events: auto;
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding: 20px 14px;
  overflow-y: auto;
  overflow-x: hidden;
  z-index: 50;
  background: #1c1f15;
}
.cs-cover-bg {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
}
.cs-lobby-shell {
  position: relative;
  z-index: 2;
  width: 1020px;
  max-width: 96vw;
  margin: auto 0;
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 24px;
  align-items: end;
}
.cs-brand-header {
  position: absolute;
  top: 26px;
  right: 36px;
  z-index: 2;
  text-align: right;
  pointer-events: none;
}
.cs-brand-title {
  font-size: 30px;
  font-weight: 900;
  letter-spacing: 3px;
  color: #f3c64f;
  text-shadow: 0 3px 10px rgba(0, 0, 0, 0.9);
}
.cs-brand-sub {
  font-size: 12px;
  letter-spacing: 2px;
  color: #cfd6be;
  text-transform: uppercase;
  text-shadow: 0 1px 4px #000;
}
.cs-main-menu-rail {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-bottom: 12px;
}
.cs-menu-link {
  background: transparent;
  border: none;
  color: #e4e8d7;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.8px;
  text-align: left;
  padding: 6px 8px;
  cursor: pointer;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.95);
  font-family: inherit;
}
.cs-menu-link:hover,
.cs-menu-link.highlight {
  color: #ffd15c;
}
.cs-menu-meta {
  margin-top: 8px;
  padding: 10px 12px;
  font-size: 11px;
  color: #c2cab4;
  line-height: 1.55;
}
.cs-team-window {
  width: 100%;
}
.cs-team-window-body {
  padding: 14px 16px;
  display: grid;
  grid-template-columns: 260px 1fr;
  gap: 14px;
}
.cs-team-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.cs-team-choice {
  padding: 10px 12px;
  font-size: 13px;
  font-weight: 700;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.cs-team-choice.ct-choice:hover,
.cs-team-choice.ct-choice.selected {
  border-color: #6ea5e8;
  color: #8cc2ff;
  background: rgba(38, 62, 92, 0.82);
}
.cs-team-choice.t-choice:hover,
.cs-team-choice.t-choice.selected {
  border-color: #e0924d;
  color: #ffbd80;
  background: rgba(96, 56, 26, 0.82);
}
.cs-config-block {
  margin-top: 6px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.cs-config-label {
  font-size: 11px;
  color: #b7c2aa;
  text-transform: uppercase;
  letter-spacing: 0.6px;
}
.cs-seg-group {
  display: flex;
  gap: 4px;
}
.cs-seg-group .cs-vgui-btn {
  flex: 1;
  text-align: center;
  padding: 5px 4px;
  font-size: 11px;
}
.cs-briefing-pane {
  padding: 14px;
  display: grid;
  grid-template-columns: 155px 1fr;
  gap: 12px;
  align-items: center;
}
.cs-operative-svg {
  width: 150px;
  height: 170px;
  display: block;
}
.cs-briefing-text h3 {
  font-size: 15px;
  color: #ffd15c;
  margin-bottom: 6px;
}
.cs-briefing-text p {
  font-size: 12px;
  color: #cfd6c5;
  line-height: 1.5;
  margin-bottom: 8px;
}
.cs-briefing-specs {
  font-size: 11px;
  color: #9fad92;
  line-height: 1.55;
  border-top: 1px solid #3c4636;
  padding-top: 6px;
}

/* ==================== RADAR (TOP-LEFT CLASSIC CS 1.6) ==================== */
#cs-radar-wrap {
  position: fixed;
  top: 14px;
  left: 16px;
  width: 166px;
  height: 166px;
  border-radius: 50%;
  border: 2px solid rgba(154, 194, 146, 0.68);
  background: rgba(14, 42, 18, 0.62);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5), inset 0 0 18px rgba(0, 12, 0, 0.65);
  overflow: hidden;
  display: none;
}
#cs-radar {
  display: block;
  width: 166px;
  height: 166px;
}

/* ==================== TOP SCORE STRIP ==================== */
#cs-topbar {
  position: fixed;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.cs-score-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 14px;
  background: rgba(20, 26, 18, 0.72);
  border: 1px solid rgba(138, 150, 124, 0.45);
  font-weight: 700;
}
.cs-score-ct {
  color: #74aff2;
  font-size: 15px;
  min-width: 48px;
  text-align: center;
}
.cs-score-t {
  color: #ec964d;
  font-size: 15px;
  min-width: 48px;
  text-align: center;
}
.cs-round-mid {
  color: #d6dccb;
  font-size: 12px;
  letter-spacing: 0.7px;
}
.cs-round-sub {
  font-size: 11px;
  color: #c2cab7;
  text-shadow: 1px 1px 2px #000;
}

/* ==================== KILL FEED (TOP-RIGHT WITH WEAPON SVG) ==================== */
#cs-killfeed {
  position: fixed;
  top: 14px;
  right: 18px;
  display: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}
.cs-kf-item {
  padding: 2px 8px;
  background: rgba(12, 16, 12, 0.42);
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 7px;
  text-shadow: 1px 1px 2px #000;
}
.cs-ct-text { color: #7cb8f8; font-weight: 700; }
.cs-t-text { color: #f09c56; font-weight: 700; }
.cs-kf-weapon-svg {
  height: 15px;
  width: auto;
  color: #e5e8df;
  filter: drop-shadow(1px 1px 1px rgba(0, 0, 0, 0.9));
}
.cs-kf-hs-svg {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}

/* ==================== BOTTOM HUD (AMBER CS 1.6 NUMBERS) ==================== */
.cs-hud-amber {
  color: #ffa61e;
  text-shadow: 0 0 8px rgba(255, 166, 30, 0.35), 1px 2px 2px rgba(0, 0, 0, 0.95);
  font-family: "SF Mono", "Consolas", "Courier New", monospace;
  font-variant-numeric: tabular-nums;
}
.cs-hud-icon {
  width: 24px;
  height: 24px;
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}

/* Bottom-Left Health & Armor */
#cs-status-left {
  position: fixed;
  left: 24px;
  bottom: 18px;
  display: none;
  flex-direction: column;
  gap: 6px;
}
.cs-vitals-row {
  display: flex;
  align-items: center;
  gap: 24px;
  font-size: 38px;
  font-weight: 800;
  line-height: 1;
}
.cs-vital-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}
.cs-vital-cell.low {
  color: #ff3b30;
  text-shadow: 0 0 10px rgba(255, 59, 48, 0.55), 1px 2px 2px #000;
}
.cs-kit-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #5ee66c;
  font-size: 13px;
  font-weight: 700;
  text-shadow: 1px 1px 2px #000;
}
.cs-kit-pill .cs-hud-icon {
  width: 18px;
  height: 18px;
}

/* Bottom-Center Round Timer */
#cs-bottom-timer {
  position: fixed;
  left: 50%;
  bottom: 20px;
  transform: translateX(-50%);
  display: none;
  align-items: center;
  gap: 8px;
  font-size: 32px;
  font-weight: 800;
  line-height: 1;
}
#cs-bottom-timer.urgent {
  color: #ff3b30;
  animation: cs-pulse 0.55s infinite alternate;
}
#cs-bottom-timer .cs-hud-icon {
  width: 24px;
  height: 24px;
}

/* Bottom-Right Money & Ammo */
#cs-status-right {
  position: fixed;
  right: 24px;
  bottom: 18px;
  display: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}
.cs-money-row {
  font-size: 26px;
  font-weight: 800;
  color: #5ee664;
  text-shadow: 0 0 6px rgba(94, 230, 100, 0.35), 1px 2px 2px #000;
  font-family: "SF Mono", "Consolas", "Courier New", monospace;
  font-variant-numeric: tabular-nums;
}
.cs-ammo-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 38px;
  font-weight: 800;
  line-height: 1;
}
.cs-ammo-sep {
  width: 2px;
  height: 26px;
  background: rgba(255, 166, 30, 0.55);
}
.cs-ammo-reserve {
  font-size: 28px;
  opacity: 0.92;
}
.cs-slots-row {
  display: flex;
  gap: 5px;
}
.cs-slot-pill {
  font-size: 11px;
  padding: 2px 6px;
  background: rgba(24, 30, 22, 0.65);
  border: 1px solid rgba(132, 146, 118, 0.4);
  color: #b4beaa;
}
.cs-slot-pill.active {
  border-color: #ffa61e;
  color: #ffa61e;
  background: rgba(74, 58, 22, 0.8);
}
.cs-weapon-mode {
  font-size: 11px;
  color: #ffb82e;
  letter-spacing: 0.7px;
  text-shadow: 1px 1px 2px #000;
}

/* ==================== CROSSHAIR & AWP CLASSIC SCOPE ==================== */
#cs-crosshair {
  position: fixed;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  display: none;
}
.cs-ch-arm {
  position: absolute;
  background: #4ef058;
  box-shadow: 0 0 1px 1px rgba(0, 0, 0, 0.75);
}
.cs-ch-top { width: 2px; height: 9px; left: -1px; }
.cs-ch-bot { width: 2px; height: 9px; left: -1px; }
.cs-ch-left { height: 2px; width: 9px; top: -1px; }
.cs-ch-right { height: 2px; width: 9px; top: -1px; }

#cs-hitmarker {
  position: fixed;
  left: 50%;
  top: 50%;
  width: 22px;
  height: 22px;
  margin: -11px 0 0 -11px;
  display: none;
  pointer-events: none;
}
#cs-hitmarker::before,
#cs-hitmarker::after {
  content: '';
  position: absolute;
  left: 10px;
  top: 0;
  width: 2px;
  height: 22px;
  background: #ffffff;
  box-shadow: 0 0 2px #000;
}
#cs-hitmarker::before { transform: rotate(45deg); }
#cs-hitmarker::after { transform: rotate(-45deg); }
#cs-hitmarker.hs::before,
#cs-hitmarker.hs::after {
  background: #ff3b30;
}

#cs-scope {
  position: fixed;
  inset: 0;
  display: none;
  pointer-events: none;
  background: radial-gradient(circle at center, transparent 0%, transparent 36%, rgba(0, 0, 0, 0.98) 36.4%);
}
.cs-scope-h {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1.5px;
  background: #050505;
}
.cs-scope-v {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1.5px;
  background: #050505;
}
.cs-scope-ticks-h {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 260px;
  height: 10px;
  margin: -5px 0 0 -130px;
  background: repeating-linear-gradient(90deg, transparent 0, transparent 24px, #050505 24px, #050505 26px);
}
.cs-scope-ticks-v {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 10px;
  height: 260px;
  margin: -130px 0 0 -5px;
  background: repeating-linear-gradient(180deg, transparent 0, transparent 24px, #050505 24px, #050505 26px);
}
.cs-scope-dot {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 4px;
  height: 4px;
  margin: -2px 0 0 -2px;
  border-radius: 50%;
  background: #ff2525;
}

#cs-flash-overlay {
  position: fixed;
  inset: 0;
  background: #ffffff;
  opacity: 0;
  pointer-events: none;
  z-index: 15;
}
#cs-dmg-indicator {
  position: fixed;
  left: 50%;
  top: 50%;
  width: 220px;
  height: 220px;
  margin: -110px 0 0 -110px;
  border-radius: 50%;
  border-top: 8px solid rgba(255, 42, 32, 0.85);
  border-left: 8px solid transparent;
  border-right: 8px solid transparent;
  border-bottom: 8px solid transparent;
  display: none;
  pointer-events: none;
}

/* ==================== BANNERS & PROGRESS ==================== */
#cs-action-bar {
  position: fixed;
  left: 50%;
  bottom: 92px;
  transform: translateX(-50%);
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}
.cs-progress-wrap {
  width: 240px;
  height: 12px;
  background: rgba(16, 20, 14, 0.86);
  border: 1px solid #8a967e;
  padding: 2px;
}
.cs-progress-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #e09c2b, #5ee66c);
}
.cs-action-text {
  font-size: 12px;
  font-weight: 700;
  color: #ffd15c;
  background: rgba(20, 24, 18, 0.82);
  padding: 4px 12px;
  border: 1px solid rgba(138, 150, 124, 0.55);
}

#cs-banner {
  position: fixed;
  left: 50%;
  top: 20%;
  transform: translateX(-50%);
  display: none;
  text-align: center;
  padding: 9px 22px;
  background: rgba(24, 29, 21, 0.86);
  border: 1px solid #8a967e;
  color: #ffd15c;
  font-size: 17px;
  font-weight: 700;
  text-shadow: 0 2px 4px #000;
}

#cs-dead-notice {
  position: fixed;
  left: 50%;
  bottom: 64px;
  transform: translateX(-50%);
  display: none;
  padding: 5px 14px;
  background: rgba(22, 16, 16, 0.78);
  border: 1px solid rgba(220, 90, 80, 0.5);
  color: #f3b5af;
  font-size: 12px;
}

/* ==================== VGUI BUY MENU (3-COLUMN CLASSIC) ==================== */
#cs-buy-menu {
  pointer-events: auto;
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 820px;
  max-width: 96vw;
  max-height: 92vh;
  overflow-y: auto;
  display: none;
  z-index: 40;
}
.cs-buy-body {
  padding: 14px;
  display: grid;
  grid-template-columns: 175px 250px 1fr;
  gap: 12px;
}
.cs-buy-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cs-buy-col-title {
  font-size: 11px;
  color: #b7c2aa;
  text-transform: uppercase;
  letter-spacing: 0.7px;
  margin-bottom: 2px;
}
.cs-buy-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
}
.cs-buy-price {
  color: #6cd65c;
  font-weight: 700;
  font-size: 12px;
}
.cs-buy-preview {
  padding: 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 280px;
}
.cs-preview-art {
  height: 112px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid #353f30;
  margin-bottom: 10px;
}
.cs-weapon-svg {
  max-width: 90%;
  max-height: 82px;
  color: #d8decb;
  filter: drop-shadow(0 0 6px rgba(214, 164, 56, 0.25));
}
.cs-stat-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: #bcc6b0;
  margin-bottom: 5px;
}
.cs-stat-label {
  width: 92px;
}
.cs-stat-bar {
  flex: 1;
  height: 7px;
  background: rgba(12, 16, 11, 0.9);
  border: 1px solid #414c3b;
}
.cs-stat-fill {
  height: 100%;
  background: linear-gradient(90deg, #c98f28, #f2c34e);
}
.cs-buy-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 14px;
  border-top: 1px solid #485341;
  background: rgba(42, 50, 38, 0.75);
  font-size: 12px;
}

/* ==================== CLASSIC TAB SCOREBOARD ==================== */
#cs-scoreboard {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 700px;
  max-width: 94vw;
  max-height: 88vh;
  overflow-y: auto;
  display: none;
  z-index: 35;
  background: rgba(20, 24, 18, 0.84);
  border: 1px solid #8a967e;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.75);
}
.cs-sb-body {
  padding: 12px 16px;
}
.cs-sb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  margin-bottom: 10px;
}
.cs-sb-table th {
  text-align: left;
  padding: 4px 8px;
  border-bottom: 1px solid #596350;
  font-size: 11px;
  text-transform: uppercase;
  color: #aeb8a2;
}
.cs-sb-table td {
  padding: 4px 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.cs-sb-me {
  background: rgba(255, 184, 46, 0.14);
}

/* Pause & Match End */
#cs-pause-menu,
#cs-match-end {
  pointer-events: auto;
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 490px;
  max-width: 92vw;
  display: none;
  z-index: 45;
}
.cs-modal-body {
  padding: 16px 18px;
}

@keyframes cs-pulse {
  from { opacity: 1; }
  to { opacity: 0.45; }
}

@media (max-width: 960px) {
  .cs-brand-header {
    position: relative;
    top: auto;
    right: auto;
    text-align: center;
    margin-bottom: 12px;
  }
  .cs-lobby-shell {
    grid-template-columns: 1fr;
  }
  .cs-main-menu-rail {
    display: none;
  }
  .cs-team-window-body {
    grid-template-columns: 1fr;
  }
  .cs-briefing-pane {
    grid-template-columns: 1fr;
    justify-items: center;
  }
  .cs-buy-body {
    grid-template-columns: 145px 1fr;
  }
  .cs-buy-preview {
    grid-column: 1 / -1;
    min-height: 200px;
  }
}
`;
