import {
  ActorState,
  BotDifficulty,
  BUY_EQUIPMENT_PRICES,
  HudPort,
  MatchStateSnapshot,
  Team,
  WEAPON_SPECS,
  WeaponId,
  WeaponSlot,
} from '@cs16/shared';
import { DUST_ARENA_MAP } from '../engine/mapAndPhysics';
import { HUD_CSS } from './hudStyles';

export interface HudCallbacks {
  onStartMatch: (team: 'CT' | 'T', difficulty: 'easy' | 'normal' | 'hard', botsPerTeam: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onBuyWeapon: (weaponId: any) => void;
  onBuyEquipment: (item: 'kevlar' | 'kevlarHelmet' | 'defuseKit' | 'ammo') => void;
  onCloseBuyMenu: () => void;
  onSwitchTeam: (team: 'CT' | 'T') => void;
  onChangeDifficulty: (diff: 'easy' | 'normal' | 'hard') => void;
  onChangeBotCount: (count: number) => void;
}

interface BuyEntry {
  key: string;
  label: string;
  price: number;
  teamRestriction: Team | 'BOTH';
  kind: 'weapon' | 'equipment';
  weaponId?: WeaponId;
  equipId?: 'kevlar' | 'kevlarHelmet' | 'defuseKit' | 'ammo';
}

interface BuyCategory {
  catKey: string;
  title: string;
  items: BuyEntry[];
}

const BUY_CATEGORIES: BuyCategory[] = [
  {
    catKey: '1',
    title: '1. Pistols',
    items: [
      { key: '1', label: 'USP .45', price: WEAPON_SPECS.usp.price, teamRestriction: 'CT', kind: 'weapon', weaponId: 'usp' },
      { key: '2', label: 'Glock 18', price: WEAPON_SPECS.glock.price, teamRestriction: 'T', kind: 'weapon', weaponId: 'glock' },
      { key: '3', label: 'Desert Eagle', price: WEAPON_SPECS.deagle.price, teamRestriction: 'BOTH', kind: 'weapon', weaponId: 'deagle' },
    ],
  },
  {
    catKey: '2',
    title: '2. SMG',
    items: [
      { key: '1', label: 'MP5 Navy', price: WEAPON_SPECS.mp5.price, teamRestriction: 'BOTH', kind: 'weapon', weaponId: 'mp5' },
    ],
  },
  {
    catKey: '3',
    title: '3. Rifles',
    items: [
      { key: '1', label: 'CV-47 (AK-47)', price: WEAPON_SPECS.ak47.price, teamRestriction: 'T', kind: 'weapon', weaponId: 'ak47' },
      { key: '2', label: 'Maverick M4A1', price: WEAPON_SPECS.m4a1.price, teamRestriction: 'CT', kind: 'weapon', weaponId: 'm4a1' },
    ],
  },
  {
    catKey: '4',
    title: '4. Sniper',
    items: [
      { key: '1', label: 'AWP Magnum', price: WEAPON_SPECS.awp.price, teamRestriction: 'BOTH', kind: 'weapon', weaponId: 'awp' },
    ],
  },
  {
    catKey: '5',
    title: '5. Equipment',
    items: [
      { key: '1', label: 'Kevlar Vest', price: BUY_EQUIPMENT_PRICES.kevlar, teamRestriction: 'BOTH', kind: 'equipment', equipId: 'kevlar' },
      { key: '2', label: 'Kevlar + Helmet', price: BUY_EQUIPMENT_PRICES.kevlarHelmet, teamRestriction: 'BOTH', kind: 'equipment', equipId: 'kevlarHelmet' },
      { key: '3', label: 'Defuse Kit', price: BUY_EQUIPMENT_PRICES.defuseKit, teamRestriction: 'CT', kind: 'equipment', equipId: 'defuseKit' },
      { key: '4', label: 'Refill Ammo', price: 0, teamRestriction: 'BOTH', kind: 'equipment', equipId: 'ammo' },
    ],
  },
  {
    catKey: '6',
    title: '6. Grenades',
    items: [
      { key: '1', label: 'HE Grenade', price: WEAPON_SPECS.hegrenade.price, teamRestriction: 'BOTH', kind: 'weapon', weaponId: 'hegrenade' },
      { key: '2', label: 'Flashbang', price: WEAPON_SPECS.flashbang.price, teamRestriction: 'BOTH', kind: 'weapon', weaponId: 'flashbang' },
      { key: '3', label: 'Smoke Grenade', price: WEAPON_SPECS.smokegrenade.price, teamRestriction: 'BOTH', kind: 'weapon', weaponId: 'smokegrenade' },
    ],
  },
];

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export class GameHud implements HudPort {
  private root: HTMLElement | null = null;
  private styleEl: HTMLStyleElement | null = null;

  private lobbyDiff: BotDifficulty = 'normal';
  private lobbyBots = 5;
  private activeBuyCat: string | null = null;
  private lastSnapshot: MatchStateSnapshot | null = null;
  private lastKillFeedKey = '';
  private lastBuyRenderKey = '';
  private simClockSec = 0;
  private prevBrowserNowSec: number | null = null;
  private prevPhase: string = 'LOBBY';
  private prevPhaseRemaining = 0;

  constructor(private callbacks: HudCallbacks) {}

  mount(container: HTMLElement): void {
    this.root = container;

    if (!document.getElementById('cs16-hud-styles')) {
      this.styleEl = document.createElement('style');
      this.styleEl.id = 'cs16-hud-styles';
      this.styleEl.textContent = HUD_CSS;
      document.head.appendChild(this.styleEl);
    }

    this.root.innerHTML = `
      <div id="cs-hud-wrap">
        <div id="cs-flash-overlay"></div>

        <!-- Lobby -->
        <div id="cs-lobby">
          <div class="cs-vgui-panel cs-lobby-card">
            <h1 class="cs-lobby-title">COUNTER-STRIKE 1.6 ARENA</h1>
            <div class="cs-lobby-sub">de_dust_arena • Tactical 5v5 Bot Match</div>

            <div class="cs-lobby-row">
              <div class="cs-lobby-label">Bot Difficulty</div>
              <div class="cs-seg-group" id="lobby-diff-group">
                <button class="cs-vgui-btn" data-diff="easy">Easy (简单)</button>
                <button class="cs-vgui-btn active" data-diff="normal">Normal (普通)</button>
                <button class="cs-vgui-btn" data-diff="hard">Hard (困难)</button>
              </div>
            </div>

            <div class="cs-lobby-row">
              <div class="cs-lobby-label">Team Size</div>
              <div class="cs-seg-group" id="lobby-size-group">
                <button class="cs-vgui-btn" data-size="1">1v1</button>
                <button class="cs-vgui-btn" data-size="2">2v2</button>
                <button class="cs-vgui-btn" data-size="3">3v3</button>
                <button class="cs-vgui-btn" data-size="4">4v4</button>
                <button class="cs-vgui-btn active" data-size="5">5v5</button>
              </div>
            </div>

            <div class="cs-team-grid">
              <div class="cs-team-card ct" id="join-ct">
                <h3>[1] COUNTER-TERRORISTS</h3>
                <p>Defend Bomb Sites A &amp; B. Eliminate Terrorists or defuse the C4 explosive. Starting pistol: USP .45 Tactical.</p>
              </div>
              <div class="cs-team-card t" id="join-t">
                <h3>[2] TERRORISTS</h3>
                <p>Breach A or B and plant the C4 explosive, or eliminate all Counter-Terrorists. Starting pistol: Glock 18.</p>
              </div>
            </div>

            <div class="cs-controls-hint">
              <strong>Controls:</strong> WASD Move • Shift Walk • Ctrl Crouch • Space Jump • LMB Fire • RMB Scope/Silencer/Burst • R Reload • 1-5 Weapons • Q Last Weapon • B Buy Menu • 4+LMB Plant C4 • E Defuse C4 • Tab Scoreboard • Esc Pause
            </div>
          </div>
        </div>

        <!-- Radar -->
        <div id="cs-radar-wrap">
          <canvas id="cs-radar" width="172" height="172"></canvas>
        </div>

        <!-- Top Score & Timer -->
        <div id="cs-topbar">
          <div class="cs-score-strip">
            <span class="cs-score-ct" id="hud-ct-score">CT 0</span>
            <span class="cs-timer-box" id="hud-timer">0:00</span>
            <span class="cs-score-t" id="hud-t-score">0 T</span>
          </div>
          <div class="cs-round-sub" id="hud-round-sub">RND 1/16 • CT 5 vs T 5</div>
        </div>

        <!-- Kill Feed -->
        <div id="cs-killfeed"></div>

        <!-- Crosshair & Combat Feedback -->
        <div id="cs-crosshair">
          <div class="cs-ch-arm cs-ch-top" id="ch-top"></div>
          <div class="cs-ch-arm cs-ch-bot" id="ch-bot"></div>
          <div class="cs-ch-arm cs-ch-left" id="ch-left"></div>
          <div class="cs-ch-arm cs-ch-right" id="ch-right"></div>
        </div>
        <div id="cs-hitmarker"></div>
        <div id="cs-dmg-indicator"></div>
        <div id="cs-scope">
          <div class="cs-scope-h"></div>
          <div class="cs-scope-v"></div>
          <div class="cs-scope-dot"></div>
        </div>

        <!-- Banners & Action Bars -->
        <div id="cs-banner"></div>
        <div id="cs-action-bar">
          <div class="cs-action-text" id="cs-action-text"></div>
          <div class="cs-progress-wrap" id="cs-progress-wrap">
            <div class="cs-progress-fill" id="cs-progress-fill"></div>
          </div>
        </div>
        <div id="cs-dead-notice">YOU ARE DEAD — Spectating remaining round</div>

        <!-- Bottom Left Status -->
        <div id="cs-status-left">
          <div class="cs-money-row" id="hud-money">$800</div>
          <div class="cs-vitals-row">
            <span id="hud-hp">+ 100</span>
            <span id="hud-armor">🛡 0</span>
            <span id="hud-kit" class="cs-kit-badge" style="display:none;">KIT</span>
          </div>
        </div>

        <!-- Bottom Right Ammo & Slots -->
        <div id="cs-status-right">
          <div class="cs-slots-row" id="hud-slots"></div>
          <div class="cs-weapon-mode" id="hud-weapon-mode"></div>
          <div class="cs-ammo-row" id="hud-ammo">12 | 100</div>
        </div>

        <!-- Buy Menu -->
        <div id="cs-buy-menu" class="cs-vgui-panel">
          <div class="cs-buy-header">
            <div>
              <strong style="color:#ffb82e;font-size:16px;">BUY EQUIPMENT</strong>
              <span style="font-size:12px;color:#adb5a3;margin-left:10px;" id="buy-hint">Click item or press Category (1-6) then Item (1-4)</span>
            </div>
            <div style="display:flex;align-items:center;gap:12px;">
              <span id="buy-money" style="color:#6cd65c;font-weight:700;font-size:16px;">$800</span>
              <button class="cs-vgui-btn" id="buy-close-btn">Close [B/Esc]</button>
            </div>
          </div>
          <div class="cs-buy-cats" id="buy-cats"></div>
          <div class="cs-buy-grid" id="buy-items"></div>
        </div>

        <!-- Scoreboard -->
        <div id="cs-scoreboard" class="cs-vgui-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <strong style="color:#ffb82e;font-size:16px;">SCOREBOARD — de_dust_arena</strong>
            <span id="sb-score-summary" style="font-size:13px;color:#c5cbbd;">CT 0 : 0 T</span>
          </div>
          <div id="sb-body"></div>
        </div>

        <!-- Pause Menu -->
        <div id="cs-pause-menu" class="cs-vgui-panel">
          <h2 style="color:#ffb82e;margin-bottom:14px;font-size:18px;">GAME PAUSED</h2>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button class="cs-vgui-btn" id="pause-resume" style="text-align:center;">Resume Game [Esc]</button>
            <div class="cs-lobby-row" style="margin-bottom:0;">
              <div class="cs-lobby-label">Switch Team</div>
              <div class="cs-seg-group">
                <button class="cs-vgui-btn" id="pause-team-ct">Join CT</button>
                <button class="cs-vgui-btn" id="pause-team-t">Join T</button>
              </div>
            </div>
            <div class="cs-lobby-row" style="margin-bottom:0;">
              <div class="cs-lobby-label">Difficulty</div>
              <div class="cs-seg-group" id="pause-diff-group">
                <button class="cs-vgui-btn" data-pdiff="easy">Easy</button>
                <button class="cs-vgui-btn" data-pdiff="normal">Normal</button>
                <button class="cs-vgui-btn" data-pdiff="hard">Hard</button>
              </div>
            </div>
            <div class="cs-lobby-row" style="margin-bottom:0;">
              <div class="cs-lobby-label">Team Size</div>
              <div class="cs-seg-group" id="pause-size-group">
                <button class="cs-vgui-btn" data-psize="1">1v1</button>
                <button class="cs-vgui-btn" data-psize="2">2v2</button>
                <button class="cs-vgui-btn" data-psize="3">3v3</button>
                <button class="cs-vgui-btn" data-psize="4">4v4</button>
                <button class="cs-vgui-btn" data-psize="5">5v5</button>
              </div>
            </div>
            <button class="cs-vgui-btn" id="pause-restart" style="text-align:center;">Restart Match</button>
          </div>
        </div>

        <!-- Match End -->
        <div id="cs-match-end" class="cs-vgui-panel">
          <h2 id="me-title" style="color:#ffb82e;font-size:22px;margin-bottom:6px;">MATCH OVER</h2>
          <p id="me-sub" style="font-size:14px;color:#d8dccf;margin-bottom:14px;"></p>
          <div id="me-stats" style="font-size:12px;margin-bottom:16px;"></div>
          <button class="cs-vgui-btn" id="me-restart" style="width:100%;text-align:center;font-size:15px;">Play Again</button>
        </div>
      </div>
    `;

    this.bindEvents();
    window.addEventListener('keydown', this.onKeyDown);
  }

  private bindEvents(): void {
    if (!this.root) return;

    this.root.querySelectorAll('#lobby-diff-group button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const diff = (btn as HTMLElement).dataset.diff as BotDifficulty;
        this.lobbyDiff = diff;
        this.root?.querySelectorAll('#lobby-diff-group button').forEach((b) =>
          b.classList.toggle('active', (b as HTMLElement).dataset.diff === diff)
        );
      });
    });

    this.root.querySelectorAll('#lobby-size-group button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = Number((btn as HTMLElement).dataset.size);
        this.lobbyBots = size;
        this.root?.querySelectorAll('#lobby-size-group button').forEach((b) =>
          b.classList.toggle('active', Number((b as HTMLElement).dataset.size) === size)
        );
      });
    });

    this.root.querySelector('#join-ct')?.addEventListener('click', () => {
      this.callbacks.onStartMatch('CT', this.lobbyDiff, this.lobbyBots);
    });
    this.root.querySelector('#join-t')?.addEventListener('click', () => {
      this.callbacks.onStartMatch('T', this.lobbyDiff, this.lobbyBots);
    });

    this.root.querySelector('#buy-close-btn')?.addEventListener('click', () => {
      this.activeBuyCat = null;
      this.callbacks.onCloseBuyMenu();
    });

    this.root.querySelector('#pause-resume')?.addEventListener('click', () => {
      this.callbacks.onResume();
    });
    this.root.querySelector('#pause-restart')?.addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.root.querySelector('#pause-team-ct')?.addEventListener('click', () => {
      this.callbacks.onSwitchTeam('CT');
    });
    this.root.querySelector('#pause-team-t')?.addEventListener('click', () => {
      this.callbacks.onSwitchTeam('T');
    });
    this.root.querySelectorAll('#pause-diff-group button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const diff = (btn as HTMLElement).dataset.pdiff as BotDifficulty;
        this.callbacks.onChangeDifficulty(diff);
      });
    });
    this.root.querySelectorAll('#pause-size-group button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const count = Number((btn as HTMLElement).dataset.psize);
        this.callbacks.onChangeBotCount(count);
      });
    });

    this.root.querySelector('#me-restart')?.addEventListener('click', () => {
      this.callbacks.onRestart();
    });
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const snap = this.lastSnapshot;
    if (!snap) return;

    if (snap.phase === 'LOBBY') {
      if (e.code === 'Digit1') {
        this.callbacks.onStartMatch('CT', this.lobbyDiff, this.lobbyBots);
      } else if (e.code === 'Digit2') {
        this.callbacks.onStartMatch('T', this.lobbyDiff, this.lobbyBots);
      }
      return;
    }

    if (snap.buyMenuOpen) {
      const digitMatch = /^Digit([0-6])$/.exec(e.code);
      if (digitMatch) {
        const num = digitMatch[1];
        if (num === '0') {
          this.activeBuyCat = null;
          this.lastBuyRenderKey = '';
          return;
        }
        if (!this.activeBuyCat) {
          this.activeBuyCat = num;
          this.lastBuyRenderKey = '';
        } else {
          const cat = BUY_CATEGORIES.find((c) => c.catKey === this.activeBuyCat);
          const item = cat?.items.find((i) => i.key === num);
          if (item) {
            this.executeBuy(item);
            this.activeBuyCat = null;
            this.lastBuyRenderKey = '';
          }
        }
      } else if (e.code === 'Backspace') {
        this.activeBuyCat = null;
        this.lastBuyRenderKey = '';
      }
    }
  };

  private executeBuy(item: BuyEntry): void {
    if (item.kind === 'weapon' && item.weaponId) {
      this.callbacks.onBuyWeapon(item.weaponId);
    } else if (item.kind === 'equipment' && item.equipId) {
      this.callbacks.onBuyEquipment(item.equipId);
    }
  }

  render(snapshot: MatchStateSnapshot, player: ActorState | undefined, nowSec: number): void {
    if (!this.root) return;
    this.lastSnapshot = snapshot;

    // Keep HUD simulation clock synchronized with MatchEngine.nowSec
    const isFreshMatch =
      snapshot.phase === 'LOBBY' ||
      this.prevPhase === 'LOBBY' ||
      (snapshot.phase === 'FREEZE' &&
        snapshot.roundNumber === 1 &&
        snapshot.ctScore === 0 &&
        snapshot.tScore === 0 &&
        snapshot.phaseTimeRemainingSec > this.prevPhaseRemaining + 0.01);

    if (isFreshMatch) {
      this.simClockSec =
        snapshot.phase === 'FREEZE'
          ? Math.max(0, snapshot.settings.freezeTimeSec - snapshot.phaseTimeRemainingSec)
          : 0;
    } else if (
      this.prevBrowserNowSec !== null &&
      snapshot.phase !== 'LOBBY' &&
      snapshot.phase !== 'MATCH_END'
    ) {
      const dt = Math.min(0.05, Math.max(0.001, nowSec - this.prevBrowserNowSec));
      this.simClockSec += dt;
    }
    this.prevBrowserNowSec = nowSec;
    this.prevPhase = snapshot.phase;
    this.prevPhaseRemaining = snapshot.phaseTimeRemainingSec;

    const simNow = this.simClockSec;
    const inLobby = snapshot.phase === 'LOBBY';
    const matchEnd = snapshot.phase === 'MATCH_END';
    const showHud = !inLobby && !matchEnd;

    const setDisp = (id: string, val: string) => {
      const el = this.root?.querySelector(id) as HTMLElement | null;
      if (el) el.style.display = val;
    };

    setDisp('#cs-lobby', inLobby ? 'flex' : 'none');
    setDisp('#cs-radar-wrap', showHud ? 'block' : 'none');
    setDisp('#cs-topbar', showHud ? 'flex' : 'none');
    setDisp('#cs-killfeed', showHud ? 'flex' : 'none');
    setDisp('#cs-status-left', showHud && player?.alive ? 'flex' : 'none');
    setDisp('#cs-status-right', showHud && player?.alive ? 'flex' : 'none');
    setDisp('#cs-buy-menu', snapshot.buyMenuOpen && !inLobby ? 'block' : 'none');
    setDisp('#cs-scoreboard', snapshot.scoreboardOpen && !inLobby ? 'block' : 'none');
    setDisp('#cs-pause-menu', snapshot.pauseMenuOpen && !inLobby ? 'block' : 'none');
    setDisp('#cs-match-end', matchEnd ? 'block' : 'none');

    if (inLobby) return;

    this.renderTopBar(snapshot);
    this.renderKillFeed(snapshot, simNow);
    this.renderRadar(snapshot, player, simNow);
    this.renderCrosshairAndOverlays(snapshot, player, simNow);
    this.renderActionAndBanners(snapshot, player, simNow);

    if (player && player.alive) {
      this.renderPlayerStatus(player, simNow);
    }

    if (snapshot.buyMenuOpen && player) {
      this.renderBuyMenu(player);
    } else {
      this.activeBuyCat = null;
    }

    if (snapshot.scoreboardOpen) {
      this.renderScoreboard(snapshot);
    }

    if (snapshot.pauseMenuOpen) {
      this.renderPauseMenu(snapshot);
    }

    if (matchEnd) {
      this.renderMatchEnd(snapshot);
    }
  }

  private renderTopBar(snapshot: MatchStateSnapshot): void {
    const ctEl = this.root?.querySelector('#hud-ct-score');
    const tEl = this.root?.querySelector('#hud-t-score');
    const timerEl = this.root?.querySelector('#hud-timer') as HTMLElement | null;
    const subEl = this.root?.querySelector('#hud-round-sub');

    if (ctEl) ctEl.textContent = `CT ${snapshot.ctScore}`;
    if (tEl) tEl.textContent = `${snapshot.tScore} T`;

    if (timerEl) {
      if (snapshot.phase === 'BOMB_PLANTED') {
        timerEl.textContent = `C4 ${Math.ceil(snapshot.bomb.remainingSec)}s`;
        timerEl.classList.add('urgent');
      } else if (snapshot.phase === 'FREEZE') {
        timerEl.textContent = `BUY ${Math.ceil(snapshot.phaseTimeRemainingSec)}`;
        timerEl.classList.remove('urgent');
      } else {
        timerEl.textContent = formatClock(snapshot.phaseTimeRemainingSec);
        timerEl.classList.toggle('urgent', snapshot.phaseTimeRemainingSec < 10 && snapshot.phase === 'LIVE');
      }
    }

    if (subEl) {
      const aliveCT = snapshot.actors.filter((a) => a.team === 'CT' && a.alive).length;
      const aliveT = snapshot.actors.filter((a) => a.team === 'T' && a.alive).length;
      subEl.textContent = `RND ${snapshot.roundNumber}/${snapshot.settings.maxRounds} • CT ${aliveCT} vs T ${aliveT}`;
    }
  }

  private renderKillFeed(snapshot: MatchStateSnapshot, nowSec: number): void {
    const kf = this.root?.querySelector('#cs-killfeed');
    if (!kf) return;
    const visible = snapshot.killFeed.filter((e) => nowSec - e.timestamp < 8);
    const key = visible.map((e) => e.id).join(',');
    if (key === this.lastKillFeedKey) return;
    this.lastKillFeedKey = key;

    kf.innerHTML = visible
      .map((e) => {
        const kClass = e.killerTeam === 'CT' ? 'cs-ct-text' : 'cs-t-text';
        const vClass = e.victimTeam === 'CT' ? 'cs-ct-text' : 'cs-t-text';
        const wName = WEAPON_SPECS[e.weaponId]?.shortName ?? e.weaponId;
        const hs = e.headshot ? '<span class="cs-kf-hs">[HS]</span>' : '';
        return `<div class="cs-kf-item"><span class="${kClass}">${e.killerName}</span><span class="cs-kf-weapon">${wName}</span>${hs}<span class="${vClass}">${e.victimName}</span></div>`;
      })
      .join('');
  }

  private renderRadar(snapshot: MatchStateSnapshot, player: ActorState | undefined, nowSec: number): void {
    const canvas = this.root?.querySelector('#cs-radar') as HTMLCanvasElement | null;
    if (!canvas || !player) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 1.65;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.clip();

    // Crosshair grid lines
    ctx.strokeStyle = 'rgba(130, 175, 120, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();

    // FOV Cone
    ctx.fillStyle = 'rgba(160, 235, 160, 0.1)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, cx - 4, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    ctx.closePath();
    ctx.fill();

    const cosY = Math.cos(player.yaw);
    const sinY = Math.sin(player.yaw);
    const toRadar = (wx: number, wz: number): [number, number] => {
      const dx = wx - player.position.x;
      const dz = wz - player.position.z;
      const localRight = dx * cosY - dz * sinY;
      const localForward = -dx * sinY - dz * cosY;
      return [cx + localRight * scale, cy - localForward * scale];
    };

    // Map geometry silhouettes
    ctx.fillStyle = 'rgba(120, 148, 110, 0.34)';
    ctx.strokeStyle = 'rgba(170, 200, 160, 0.35)';
    for (const box of DUST_ARENA_MAP.colliders) {
      const pts = [
        toRadar(box.minX, box.minZ),
        toRadar(box.maxX, box.minZ),
        toRadar(box.maxX, box.maxZ),
        toRadar(box.minX, box.maxZ),
      ];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    }

    // Bomb site markers
    ctx.font = 'bold 11px Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const site of DUST_ARENA_MAP.bombSites) {
      const [sx, sy] = toRadar(site.center.x, site.center.z);
      ctx.fillStyle = 'rgba(255, 184, 46, 0.85)';
      ctx.fillText(site.id, sx, sy);
    }

    // Actors
    for (const a of snapshot.actors) {
      if (!a.alive || a.id === player.id) continue;
      const [ax, ay] = toRadar(a.position.x, a.position.z);
      if (a.team === player.team) {
        ctx.fillStyle = '#4ef058';
        ctx.beginPath();
        ctx.arc(ax, ay, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const dist = Math.hypot(a.position.x - player.position.x, a.position.z - player.position.z);
        const recentlyShot = nowSec - a.lastShotAt < 1.8;
        if (dist < 24 || recentlyShot) {
          ctx.fillStyle = '#ff3b30';
          ctx.beginPath();
          ctx.arc(ax, ay, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // C4 icon
    if (snapshot.bomb.planted && snapshot.bomb.position) {
      const [bx, by] = toRadar(snapshot.bomb.position.x, snapshot.bomb.position.z);
      ctx.fillStyle = Math.floor(nowSec * 4) % 2 === 0 ? '#ff3b30' : '#ffb82e';
      ctx.fillRect(bx - 4, by - 4, 8, 8);
    } else if (player.team === 'T') {
      const bombPos =
        snapshot.bomb.droppedPosition ??
        snapshot.actors.find((a) => a.id === snapshot.bomb.carrierId)?.position;
      if (bombPos) {
        const [bx, by] = toRadar(bombPos.x, bombPos.z);
        ctx.fillStyle = '#ffb82e';
        ctx.fillRect(bx - 3, by - 3, 6, 6);
      }
    }

    // Self dot at center
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderCrosshairAndOverlays(
    snapshot: MatchStateSnapshot,
    player: ActorState | undefined,
    nowSec: number
  ): void {
    const ch = this.root?.querySelector('#cs-crosshair') as HTMLElement | null;
    const scope = this.root?.querySelector('#cs-scope') as HTMLElement | null;
    const flash = this.root?.querySelector('#cs-flash-overlay') as HTMLElement | null;
    const hitMarker = this.root?.querySelector('#cs-hitmarker') as HTMLElement | null;
    const dmgInd = this.root?.querySelector('#cs-dmg-indicator') as HTMLElement | null;

    const menuBlocking = snapshot.buyMenuOpen || snapshot.pauseMenuOpen || snapshot.scoreboardOpen;
    const scoped = Boolean(player?.alive && (player?.scopeLevel ?? 0) > 0);

    if (scope) {
      scope.style.display = scoped && !menuBlocking ? 'block' : 'none';
    }

    if (ch) {
      const showCh = Boolean(player?.alive) && !menuBlocking && !scoped;
      ch.style.display = showCh ? 'block' : 'none';
      if (showCh) {
        const gap = Math.round(4 + snapshot.currentSpread * 520);
        const top = this.root?.querySelector('#ch-top') as HTMLElement | null;
        const bot = this.root?.querySelector('#ch-bot') as HTMLElement | null;
        const left = this.root?.querySelector('#ch-left') as HTMLElement | null;
        const right = this.root?.querySelector('#ch-right') as HTMLElement | null;
        if (top) top.style.top = `${-gap - 9}px`;
        if (bot) bot.style.top = `${gap}px`;
        if (left) left.style.left = `${-gap - 9}px`;
        if (right) right.style.left = `${gap}px`;
      }
    }

    if (flash) {
      const rem = player ? Math.max(0, player.flashBlindUntil - nowSec) : 0;
      flash.style.opacity = rem > 0 ? String(Math.min(0.96, rem / 1.4)) : '0';
    }

    if (hitMarker) {
      const showHit = nowSec < snapshot.hitMarkerUntil;
      hitMarker.style.display = showHit ? 'block' : 'none';
      hitMarker.classList.toggle('hs', snapshot.hitMarkerHeadshot);
    }

    if (dmgInd) {
      const showDmg = nowSec < snapshot.damageIndicatorUntil && snapshot.damageIndicatorAngle !== null;
      dmgInd.style.display = showDmg ? 'block' : 'none';
      if (showDmg && snapshot.damageIndicatorAngle !== null) {
        const deg = (-snapshot.damageIndicatorAngle * 180) / Math.PI;
        dmgInd.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      }
    }
  }

  private renderActionAndBanners(
    snapshot: MatchStateSnapshot,
    player: ActorState | undefined,
    nowSec: number
  ): void {
    const actionBar = this.root?.querySelector('#cs-action-bar') as HTMLElement | null;
    const actionText = this.root?.querySelector('#cs-action-text');
    const progWrap = this.root?.querySelector('#cs-progress-wrap') as HTMLElement | null;
    const progFill = this.root?.querySelector('#cs-progress-fill') as HTMLElement | null;
    const banner = this.root?.querySelector('#cs-banner') as HTMLElement | null;
    const deadNotice = this.root?.querySelector('#cs-dead-notice') as HTMLElement | null;

    if (actionBar && actionText && progWrap && progFill) {
      let text = '';
      let progress: number | null = null;

      if (snapshot.bomb.plantingActorId && snapshot.bomb.plantProgress > 0) {
        const pct = Math.round(snapshot.bomb.plantProgress * 100);
        text = `Planting C4... ${pct}%`;
        progress = pct;
      } else if (snapshot.bomb.defusingActorId && snapshot.bomb.defuseProgress > 0) {
        const pct = Math.round(snapshot.bomb.defuseProgress * 100);
        const defuser = snapshot.actors.find((a) => a.id === snapshot.bomb.defusingActorId);
        text = `Defusing C4${defuser?.hasDefuseKit ? ' (Kit)' : ''}... ${pct}%`;
        progress = pct;
      } else if (player && player.alive && snapshot.phase === 'LIVE' && player.team === 'T' && snapshot.bomb.carrierId === player.id) {
        const inSite = DUST_ARENA_MAP.bombSites.find(
          (s) =>
            player.position.x >= s.minX &&
            player.position.x <= s.maxX &&
            player.position.z >= s.minZ &&
            player.position.z <= s.maxZ
        );
        if (inSite) {
          text =
            player.activeSlot === 4
              ? `Bomb Site ${inSite.id} — Hold [Left Click] to Plant C4`
              : `Bomb Site ${inSite.id} — Press [4] to equip C4`;
        }
      } else if (
        player &&
        player.alive &&
        snapshot.phase === 'BOMB_PLANTED' &&
        player.team === 'CT' &&
        snapshot.bomb.position
      ) {
        const d = Math.hypot(
          player.position.x - snapshot.bomb.position.x,
          player.position.z - snapshot.bomb.position.z
        );
        if (d <= 2.8) {
          text = `Hold [E] to Defuse C4 (${player.hasDefuseKit ? '5s Kit' : '10s'})`;
        }
      }

      if (text) {
        actionBar.style.display = 'flex';
        actionText.textContent = text;
        progWrap.style.display = progress !== null ? 'block' : 'none';
        if (progress !== null) progFill.style.width = `${progress}%`;
      } else {
        actionBar.style.display = 'none';
      }
    }

    if (banner) {
      const showRoundEnd = snapshot.phase === 'ROUND_END' && snapshot.roundEndReason;
      const showRadio = snapshot.radioBanner && nowSec < snapshot.radioBanner.until;
      if (showRoundEnd) {
        banner.style.display = 'block';
        banner.textContent = snapshot.roundEndReason!;
        banner.style.color = snapshot.winnerTeam === 'CT' ? '#72aee8' : '#ffb82e';
      } else if (showRadio && snapshot.radioBanner) {
        banner.style.display = 'block';
        banner.textContent = snapshot.radioBanner.text;
        banner.style.color = '#ffb82e';
      } else {
        banner.style.display = 'none';
      }
    }

    if (deadNotice) {
      const isDead =
        player &&
        !player.alive &&
        snapshot.phase !== 'LOBBY' &&
        snapshot.phase !== 'ROUND_END' &&
        snapshot.phase !== 'MATCH_END';
      deadNotice.style.display = isDead ? 'block' : 'none';
    }
  }

  private renderPlayerStatus(player: ActorState, nowSec: number): void {
    const moneyEl = this.root?.querySelector('#hud-money');
    const hpEl = this.root?.querySelector('#hud-hp');
    const armorEl = this.root?.querySelector('#hud-armor');
    const kitEl = this.root?.querySelector('#hud-kit') as HTMLElement | null;
    const ammoEl = this.root?.querySelector('#hud-ammo');
    const modeEl = this.root?.querySelector('#hud-weapon-mode');
    const slotsEl = this.root?.querySelector('#hud-slots');

    if (moneyEl) moneyEl.textContent = `$${player.money}`;
    if (hpEl) {
      hpEl.textContent = `+ ${player.hp}`;
      hpEl.classList.toggle('low', player.hp <= 25);
    }
    if (armorEl) {
      armorEl.textContent = `🛡 ${player.armor}${player.hasHelmet ? ' [H]' : ''}`;
    }
    if (kitEl) {
      kitEl.style.display = player.team === 'CT' && player.hasDefuseKit ? 'inline-block' : 'none';
    }

    const active = player.weapons[player.activeSlot];
    if (ammoEl) {
      if (!active) {
        ammoEl.textContent = '--';
      } else {
        const spec = WEAPON_SPECS[active.id];
        if (spec.magazineSize === 0) {
          ammoEl.textContent = spec.shortName.toUpperCase();
        } else if (spec.fireMode === 'utility') {
          ammoEl.textContent = `${spec.shortName.toUpperCase()} x${active.ammoInMag}`;
        } else {
          ammoEl.textContent = `${active.ammoInMag} | ${active.ammoReserve}`;
        }
      }
    }

    if (modeEl) {
      const modes: string[] = [];
      if (active) {
        modes.push(WEAPON_SPECS[active.id].name);
        if (active.silenced) modes.push('[SILENCED]');
        if (active.burstMode) modes.push('[BURST]');
        if (player.scopeLevel === 1) modes.push('[1x ZOOM]');
        if (player.scopeLevel === 2) modes.push('[2x ZOOM]');
      }
      if (player.reloadingUntil > nowSec) modes.push('RELOADING...');
      modeEl.textContent = modes.join(' ');
    }

    if (slotsEl) {
      const pills: string[] = [];
      for (const s of [1, 2, 3, 4, 5] as WeaponSlot[]) {
        const w = player.weapons[s];
        if (!w) continue;
        const label = WEAPON_SPECS[w.id].shortName;
        pills.push(
          `<span class="cs-slot-pill ${player.activeSlot === s ? 'active' : ''}">[${s}] ${label}</span>`
        );
      }
      slotsEl.innerHTML = pills.join('');
    }
  }

  private renderBuyMenu(player: ActorState): void {
    const moneyEl = this.root?.querySelector('#buy-money');
    if (moneyEl) moneyEl.textContent = `$${player.money}`;

    const key = `${player.team}_${player.money}_${player.armor}_${player.hasHelmet}_${player.hasDefuseKit}_${this.activeBuyCat ?? 'all'}`;
    if (key === this.lastBuyRenderKey) return;
    this.lastBuyRenderKey = key;

    const catsEl = this.root?.querySelector('#buy-cats');
    const itemsEl = this.root?.querySelector('#buy-items');
    if (!catsEl || !itemsEl) return;

    catsEl.innerHTML = BUY_CATEGORIES.map(
      (cat) =>
        `<button class="cs-vgui-btn ${this.activeBuyCat === cat.catKey ? 'active' : ''}" data-bcat="${cat.catKey}" style="text-align:center;">${cat.title}</button>`
    ).join('');

    catsEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = (btn as HTMLElement).dataset.bcat ?? null;
        this.activeBuyCat = this.activeBuyCat === c ? null : c;
        this.lastBuyRenderKey = '';
      });
    });

    const visibleCats = this.activeBuyCat
      ? BUY_CATEGORIES.filter((c) => c.catKey === this.activeBuyCat)
      : BUY_CATEGORIES;

    const entries: Array<{ catTitle: string; entry: BuyEntry }> = [];
    for (const cat of visibleCats) {
      for (const entry of cat.items) {
        if (entry.teamRestriction !== 'BOTH' && entry.teamRestriction !== player.team) continue;
        entries.push({ catTitle: cat.title, entry });
      }
    }

    itemsEl.innerHTML = entries
      .map(({ catTitle, entry }, idx) => {
        const affordable = player.money >= entry.price;
        const prefix = this.activeBuyCat ? `[${entry.key}] ` : '';
        return `<button class="cs-vgui-btn cs-buy-item" data-bidx="${idx}" ${affordable ? '' : 'disabled'}>
          <span>${prefix}${entry.label} <small style="color:#8f9a86;">(${catTitle.slice(3)})</small></span>
          <span class="cs-buy-price">$${entry.price}</span>
        </button>`;
      })
      .join('');

    itemsEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.bidx);
        const picked = entries[idx]?.entry;
        if (picked) {
          this.executeBuy(picked);
          this.lastBuyRenderKey = '';
        }
      });
    });
  }

  private renderScoreboard(snapshot: MatchStateSnapshot): void {
    const sumEl = this.root?.querySelector('#sb-score-summary');
    const bodyEl = this.root?.querySelector('#sb-body');
    if (sumEl) sumEl.textContent = `CT ${snapshot.ctScore} : ${snapshot.tScore} T (Round ${snapshot.roundNumber})`;
    if (!bodyEl) return;

    const renderTeam = (team: Team, title: string, color: string) => {
      const list = snapshot.actors
        .filter((a) => a.team === team)
        .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      const rows = list
        .map((a) => {
          const tags: string[] = [];
          tags.push(a.alive ? 'ALIVE' : 'DEAD');
          if (snapshot.bomb.carrierId === a.id) tags.push('C4');
          if (a.hasDefuseKit) tags.push('KIT');
          return `<tr class="${a.isPlayer ? 'cs-sb-me' : ''}">
            <td style="color:${color};font-weight:${a.isPlayer ? '700' : '500'};">${a.name}${a.isPlayer ? ' (YOU)' : ''}</td>
            <td>${tags.join(' • ')}</td>
            <td>${a.kills}</td>
            <td>${a.deaths}</td>
            <td style="color:#6cd65c;">$${a.money}</td>
          </tr>`;
        })
        .join('');
      return `
        <div style="color:${color};font-weight:700;font-size:13px;margin:6px 0 4px;">${title}</div>
        <table class="cs-sb-table">
          <thead><tr><th>Name</th><th>Status</th><th>Kills</th><th>Deaths</th><th>Money</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>`;
    };

    bodyEl.innerHTML =
      renderTeam('CT', 'COUNTER-TERRORISTS', '#72aee8') +
      renderTeam('T', 'TERRORISTS', '#e89756');
  }

  private renderPauseMenu(snapshot: MatchStateSnapshot): void {
    const s = snapshot.settings;
    this.root?.querySelector('#pause-team-ct')?.classList.toggle('active', s.playerTeam === 'CT');
    this.root?.querySelector('#pause-team-t')?.classList.toggle('active', s.playerTeam === 'T');
    this.root?.querySelectorAll('#pause-diff-group button').forEach((b) =>
      b.classList.toggle('active', (b as HTMLElement).dataset.pdiff === s.difficulty)
    );
    this.root?.querySelectorAll('#pause-size-group button').forEach((b) =>
      b.classList.toggle('active', Number((b as HTMLElement).dataset.psize) === s.botsPerTeam)
    );
  }

  private renderMatchEnd(snapshot: MatchStateSnapshot): void {
    const titleEl = this.root?.querySelector('#me-title');
    const subEl = this.root?.querySelector('#me-sub');
    const statsEl = this.root?.querySelector('#me-stats');

    if (titleEl) {
      titleEl.textContent =
        snapshot.winnerTeam === 'CT'
          ? 'COUNTER-TERRORISTS WIN THE MATCH'
          : snapshot.winnerTeam === 'T'
            ? 'TERRORISTS WIN THE MATCH'
            : 'MATCH TIED';
    }
    if (subEl) subEl.textContent = snapshot.roundEndReason ?? '';
    if (statsEl) {
      const top = [...snapshot.actors]
        .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
        .slice(0, 6);
      statsEl.innerHTML = top
        .map(
          (a) =>
            `<div style="display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.08);">
              <span class="${a.team === 'CT' ? 'cs-ct-text' : 'cs-t-text'}">${a.name}${a.isPlayer ? ' (YOU)' : ''}</span>
              <span>${a.kills} K / ${a.deaths} D</span>
            </div>`
        )
        .join('');
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    if (this.root) this.root.innerHTML = '';
    if (this.styleEl) {
      this.styleEl.remove();
      this.styleEl = null;
    }
  }
}
