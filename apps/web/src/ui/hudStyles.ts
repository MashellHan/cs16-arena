export const HUD_CSS = `
#cs-hud-wrap {
  position: fixed;
  inset: 0;
  font-family: "Tahoma", "Verdana", "PingFang SC", sans-serif;
  color: #e6e2d5;
  pointer-events: none;
  z-index: 20;
}

.cs-vgui-panel {
  background: rgba(24, 29, 23, 0.9);
  border-top: 1px solid #8a9479;
  border-left: 1px solid #8a9479;
  border-right: 1px solid #2b3328;
  border-bottom: 1px solid #2b3328;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.65);
}

.cs-vgui-btn {
  background: rgba(45, 53, 41, 0.92);
  color: #e6e2d5;
  border-top: 1px solid #7f8a6e;
  border-left: 1px solid #7f8a6e;
  border-right: 1px solid #22291f;
  border-bottom: 1px solid #22291f;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
  text-align: left;
}
.cs-vgui-btn:hover:not(:disabled) {
  background: rgba(74, 88, 66, 0.95);
  color: #ffb82e;
}
.cs-vgui-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.cs-vgui-btn.active {
  background: rgba(96, 108, 72, 0.96);
  color: #ffb82e;
  border-color: #d6a438;
}

/* Lobby */
#cs-lobby {
  pointer-events: auto;
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at center, rgba(22, 28, 22, 0.85), rgba(8, 11, 10, 0.95));
  z-index: 50;
}
.cs-lobby-card {
  width: 620px;
  max-width: 94vw;
  padding: 26px 28px;
}
.cs-lobby-title {
  font-size: 26px;
  letter-spacing: 2px;
  color: #ffb82e;
  text-shadow: 0 2px 6px rgba(0,0,0,0.8);
  margin-bottom: 4px;
}
.cs-lobby-sub {
  font-size: 12px;
  color: #a9b39f;
  margin-bottom: 18px;
  letter-spacing: 0.8px;
}
.cs-lobby-row {
  display: flex;
  gap: 14px;
  margin-bottom: 14px;
  align-items: center;
}
.cs-lobby-label {
  width: 110px;
  font-size: 12px;
  color: #b7c0ae;
  text-transform: uppercase;
  letter-spacing: 0.8px;
}
.cs-seg-group {
  display: flex;
  gap: 6px;
  flex: 1;
}
.cs-seg-group .cs-vgui-btn {
  flex: 1;
  text-align: center;
  padding: 7px 6px;
}
.cs-team-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 16px;
}
.cs-team-card {
  padding: 16px;
  cursor: pointer;
  border: 1px solid #596350;
  transition: transform 0.12s, border-color 0.12s;
}
.cs-team-card:hover {
  transform: translateY(-2px);
}
.cs-team-card.ct {
  background: linear-gradient(180deg, rgba(32, 58, 92, 0.85), rgba(19, 32, 51, 0.92));
  border-color: #5f90c7;
}
.cs-team-card.t {
  background: linear-gradient(180deg, rgba(112, 66, 30, 0.85), rgba(56, 33, 15, 0.92));
  border-color: #d4884a;
}
.cs-team-card h3 {
  font-size: 16px;
  margin-bottom: 6px;
  color: #fff;
}
.cs-team-card p {
  font-size: 12px;
  color: #cfd6dc;
  line-height: 1.45;
}
.cs-controls-hint {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid #444d3e;
  font-size: 11px;
  color: #9ba593;
  line-height: 1.6;
}

/* Radar */
#cs-radar-wrap {
  position: fixed;
  top: 14px;
  left: 16px;
  width: 172px;
  height: 172px;
  border-radius: 50%;
  border: 2px solid rgba(138, 158, 122, 0.72);
  background: rgba(12, 30, 16, 0.72);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.55), inset 0 0 18px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  display: none;
}
#cs-radar {
  display: block;
  width: 172px;
  height: 172px;
}

/* Top Bar */
#cs-topbar {
  position: fixed;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.cs-score-strip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 5px 14px;
  background: rgba(18, 22, 18, 0.78);
  border: 1px solid rgba(138, 148, 121, 0.5);
  font-weight: 700;
}
.cs-score-ct {
  color: #68a5ea;
  font-size: 18px;
  min-width: 52px;
  text-align: center;
}
.cs-score-t {
  color: #e59352;
  font-size: 18px;
  min-width: 52px;
  text-align: center;
}
.cs-timer-box {
  color: #ffb82e;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
  min-width: 84px;
  text-align: center;
  text-shadow: 0 1px 4px #000;
}
.cs-timer-box.urgent {
  color: #ff453a;
  animation: cs-pulse 0.6s infinite alternate;
}
.cs-round-sub {
  font-size: 11px;
  color: #c5cbbd;
  background: rgba(14, 18, 14, 0.68);
  padding: 2px 10px;
  letter-spacing: 0.7px;
}

/* Kill Feed */
#cs-killfeed {
  position: fixed;
  top: 14px;
  right: 16px;
  display: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}
.cs-kf-item {
  background: rgba(16, 20, 16, 0.74);
  border: 1px solid rgba(130, 142, 114, 0.35);
  padding: 4px 10px;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  text-shadow: 1px 1px 1px #000;
}
.cs-ct-text { color: #72aee8; font-weight: 700; }
.cs-t-text { color: #e89756; font-weight: 700; }
.cs-kf-weapon { color: #d8dccf; font-size: 11px; padding: 1px 5px; background: rgba(255,255,255,0.08); }
.cs-kf-hs { color: #ff4b3e; font-weight: 800; font-size: 11px; }

/* Bottom Left Status */
#cs-status-left {
  position: fixed;
  left: 24px;
  bottom: 18px;
  display: none;
  flex-direction: column;
  gap: 6px;
  text-shadow: 0 2px 4px rgba(0,0,0,0.95);
}
.cs-money-row {
  font-size: 24px;
  font-weight: 700;
  color: #6cd65c;
  font-variant-numeric: tabular-nums;
}
.cs-vitals-row {
  display: flex;
  align-items: baseline;
  gap: 20px;
  color: #ffb82e;
  font-size: 36px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.cs-vitals-row .low {
  color: #ff453a;
}
.cs-kit-badge {
  font-size: 14px;
  color: #5ee66c;
  border: 1px solid #5ee66c;
  padding: 2px 6px;
  background: rgba(18, 42, 20, 0.65);
}

/* Bottom Right Weapons */
#cs-status-right {
  position: fixed;
  right: 24px;
  bottom: 18px;
  display: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  text-shadow: 0 2px 4px rgba(0,0,0,0.95);
}
.cs-slots-row {
  display: flex;
  gap: 6px;
}
.cs-slot-pill {
  font-size: 11px;
  padding: 3px 7px;
  background: rgba(16, 20, 16, 0.72);
  border: 1px solid rgba(128, 138, 114, 0.45);
  color: #adb5a3;
}
.cs-slot-pill.active {
  border-color: #ffb82e;
  color: #ffb82e;
  background: rgba(66, 54, 22, 0.85);
}
.cs-weapon-mode {
  font-size: 12px;
  color: #ffb82e;
  letter-spacing: 0.8px;
}
.cs-ammo-row {
  font-size: 36px;
  font-weight: 800;
  color: #ffb82e;
  font-variant-numeric: tabular-nums;
}

/* Crosshair */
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
  box-shadow: 0 0 1px 1px rgba(0, 0, 0, 0.72);
}
.cs-ch-top { width: 2px; height: 9px; left: -1px; }
.cs-ch-bot { width: 2px; height: 9px; left: -1px; }
.cs-ch-left { height: 2px; width: 9px; top: -1px; }
.cs-ch-right { height: 2px; width: 9px; top: -1px; }

/* Hit Marker */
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

/* Scope Overlay */
#cs-scope {
  position: fixed;
  inset: 0;
  display: none;
  pointer-events: none;
  background: radial-gradient(circle at center, transparent 0%, transparent 34%, rgba(0, 0, 0, 0.96) 35%);
}
.cs-scope-h {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1.5px;
  background: rgba(10, 10, 10, 0.92);
}
.cs-scope-v {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1.5px;
  background: rgba(10, 10, 10, 0.92);
}
.cs-scope-dot {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 5px;
  height: 5px;
  margin: -2.5px 0 0 -2.5px;
  border-radius: 50%;
  background: #ff2e2e;
}

/* Flashbang & Damage Indicator */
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

/* Center Action & Radio Banners */
#cs-action-bar {
  position: fixed;
  left: 50%;
  bottom: 112px;
  transform: translateX(-50%);
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.cs-progress-wrap {
  width: 240px;
  height: 14px;
  background: rgba(12, 16, 12, 0.85);
  border: 1px solid #8a9479;
  padding: 2px;
}
.cs-progress-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #e09c2b, #5ee66c);
}
.cs-action-text {
  font-size: 13px;
  font-weight: 700;
  color: #ffb82e;
  background: rgba(14, 18, 14, 0.78);
  padding: 4px 12px;
  border: 1px solid rgba(138, 148, 121, 0.45);
}

#cs-banner {
  position: fixed;
  left: 50%;
  top: 22%;
  transform: translateX(-50%);
  display: none;
  text-align: center;
  padding: 10px 24px;
  background: rgba(18, 22, 17, 0.84);
  border: 1px solid #8a9479;
  color: #ffb82e;
  font-size: 18px;
  font-weight: 700;
  text-shadow: 0 2px 4px #000;
}

#cs-dead-notice {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  display: none;
  padding: 6px 16px;
  background: rgba(20, 14, 14, 0.78);
  border: 1px solid rgba(220, 90, 80, 0.5);
  color: #f3b5af;
  font-size: 13px;
}

/* Buy Menu */
#cs-buy-menu {
  pointer-events: auto;
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 720px;
  max-width: 95vw;
  max-height: 88vh;
  overflow-y: auto;
  padding: 18px 20px;
  display: none;
  z-index: 40;
}
.cs-buy-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #596350;
  padding-bottom: 10px;
  margin-bottom: 12px;
}
.cs-buy-cats {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 6px;
  margin-bottom: 14px;
}
.cs-buy-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
.cs-buy-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
}
.cs-buy-price {
  color: #6cd65c;
  font-weight: 700;
}

/* Scoreboard */
#cs-scoreboard {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 680px;
  max-width: 94vw;
  padding: 16px 20px;
  display: none;
  z-index: 35;
}
.cs-sb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  margin-bottom: 12px;
}
.cs-sb-table th {
  text-align: left;
  padding: 5px 8px;
  border-bottom: 1px solid #596350;
  font-size: 11px;
  text-transform: uppercase;
  color: #b7c0ae;
}
.cs-sb-table td {
  padding: 5px 8px;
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
  width: 480px;
  max-width: 92vw;
  padding: 22px 24px;
  display: none;
  z-index: 45;
}

@keyframes cs-pulse {
  from { opacity: 1; }
  to { opacity: 0.45; }
}
`;
