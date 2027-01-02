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
import {
  BuyIconId,
  HUD_ICONS,
  LOBBY_COVER_SVG,
  renderWeaponSvg,
  TEAM_PREVIEW_ART,
} from './csIcons';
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
  iconId: BuyIconId;
  caliber: string;
  damagePct: number;
  ratePct: number;
  accuracyPct: number;
  penPct: number;
  capacityText: string;
  specialNote: string;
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
      {
        key: '1',
        label: 'USP .45 Tactical',
        price: WEAPON_SPECS.usp.price,
        teamRestriction: 'CT',
        kind: 'weapon',
        weaponId: 'usp',
        iconId: 'usp',
        caliber: '.45 ACP • Heckler & Koch',
        damagePct: 42,
        ratePct: 55,
        accuracyPct: 82,
        penPct: 51,
        capacityText: '12 / 100',
        specialNote: 'Right-Click: Attach / Remove Silencer',
      },
      {
        key: '2',
        label: 'Glock 18 Select Fire',
        price: WEAPON_SPECS.glock.price,
        teamRestriction: 'T',
        kind: 'weapon',
        weaponId: 'glock',
        iconId: 'glock',
        caliber: '9x19mm • Austria',
        damagePct: 32,
        ratePct: 62,
        accuracyPct: 76,
        penPct: 47,
        capacityText: '20 / 120',
        specialNote: 'Right-Click: Semi-Auto / 3-Round Burst',
      },
      {
        key: '3',
        label: 'Desert Eagle .50 AE',
        price: WEAPON_SPECS.deagle.price,
        teamRestriction: 'BOTH',
        kind: 'weapon',
        weaponId: 'deagle',
        iconId: 'deagle',
        caliber: '.50 Action Express • Magnum',
        damagePct: 74,
        ratePct: 42,
        accuracyPct: 84,
        penPct: 93,
        capacityText: '7 / 35',
        specialNote: '1-Tap Headshot Through Helmet',
      },
    ],
  },
  {
    catKey: '2',
    title: '2. SMG',
    items: [
      {
        key: '1',
        label: 'MP5 Navy',
        price: WEAPON_SPECS.mp5.price,
        teamRestriction: 'BOTH',
        kind: 'weapon',
        weaponId: 'mp5',
        iconId: 'mp5',
        caliber: '9x19mm • Submachine Gun',
        damagePct: 38,
        ratePct: 92,
        accuracyPct: 70,
        penPct: 50,
        capacityText: '30 / 120',
        specialNote: '$600 Kill Award • High Mobility',
      },
    ],
  },
  {
    catKey: '3',
    title: '3. Rifles',
    items: [
      {
        key: '1',
        label: 'CV-47 (AK-47)',
        price: WEAPON_SPECS.ak47.price,
        teamRestriction: 'T',
        kind: 'weapon',
        weaponId: 'ak47',
        iconId: 'ak47',
        caliber: '7.62x39mm • Kalashnikov',
        damagePct: 68,
        ratePct: 78,
        accuracyPct: 86,
        penPct: 78,
        capacityText: '30 / 90',
        specialNote: '1-Tap Headshot vs Helmet',
      },
      {
        key: '2',
        label: 'Maverick M4A1',
        price: WEAPON_SPECS.m4a1.price,
        teamRestriction: 'CT',
        kind: 'weapon',
        weaponId: 'm4a1',
        iconId: 'm4a1',
        caliber: '5.56x45mm NATO • Carbine',
        damagePct: 60,
        ratePct: 84,
        accuracyPct: 90,
        penPct: 70,
        capacityText: '30 / 90',
        specialNote: 'Right-Click: Silencer Toggle',
      },
    ],
  },
  {
    catKey: '4',
    title: '4. Sniper',
    items: [
      {
        key: '1',
        label: 'Magnum Sniper (AWP)',
        price: WEAPON_SPECS.awp.price,
        teamRestriction: 'BOTH',
        kind: 'weapon',
        weaponId: 'awp',
        iconId: 'awp',
        caliber: '.338 Lapua Magnum • Bolt-Action',
        damagePct: 100,
        ratePct: 18,
        accuracyPct: 99,
        penPct: 98,
        capacityText: '10 / 30',
        specialNote: 'Right-Click: 1x / 2x Zoom Scope',
      },
    ],
  },
  {
    catKey: '5',
    title: '5. Equipment',
    items: [
      {
        key: '1',
        label: 'Kevlar Vest',
        price: BUY_EQUIPMENT_PRICES.kevlar,
        teamRestriction: 'BOTH',
        kind: 'equipment',
        equipId: 'kevlar',
        iconId: 'kevlar',
        caliber: 'Ballistic Body Armor',
        damagePct: 0,
        ratePct: 0,
        accuracyPct: 0,
        penPct: 65,
        capacityText: '100 AP',
        specialNote: 'Reduces Chest & Stomach Bullet Damage',
      },
      {
        key: '2',
        label: 'Kevlar + Helmet',
        price: BUY_EQUIPMENT_PRICES.kevlarHelmet,
        teamRestriction: 'BOTH',
        kind: 'equipment',
        equipId: 'kevlarHelmet',
        iconId: 'kevlarHelmet',
        caliber: 'Full Body + Cranial Protection',
        damagePct: 0,
        ratePct: 0,
        accuracyPct: 0,
        penPct: 100,
        capacityText: '100 AP + H',
        specialNote: 'Protects Against Rifle & Pistol Headshots',
      },
      {
        key: '3',
        label: 'Defuse Kit',
        price: BUY_EQUIPMENT_PRICES.defuseKit,
        teamRestriction: 'CT',
        kind: 'equipment',
        equipId: 'defuseKit',
        iconId: 'defuseKit',
        caliber: 'CT EOD Bomb Disposal Tool',
        damagePct: 0,
        ratePct: 0,
        accuracyPct: 0,
        penPct: 100,
        capacityText: '5.0s Defuse',
        specialNote: 'Halves C4 Defusal Time (10s -> 5s)',
      },
      {
        key: '4',
        label: 'Refill Ammo',
        price: 0,
        teamRestriction: 'BOTH',
        kind: 'equipment',
        equipId: 'ammo',
        iconId: 'ammo',
        caliber: 'Primary & Secondary Ammunition',
        damagePct: 0,
        ratePct: 0,
        accuracyPct: 0,
        penPct: 100,
        capacityText: 'MAX RESERVE',
        specialNote: 'Refills Reserve Magazines to Capacity',
      },
    ],
  },
  {
    catKey: '6',
    title: '6. Grenades',
    items: [
      {
        key: '1',
        label: 'HE Grenade',
        price: WEAPON_SPECS.hegrenade.price,
        teamRestriction: 'BOTH',
        kind: 'weapon',
        weaponId: 'hegrenade',
        iconId: 'hegrenade',
        caliber: 'High-Explosive Fragmentation',
        damagePct: 88,
        ratePct: 25,
        accuracyPct: 75,
        penPct: 65,
        capacityText: 'Max 1',
        specialNote: 'Area Splash Damage • Press [5] to Equip',
      },
      {
        key: '2',
        label: 'Flashbang',
        price: WEAPON_SPECS.flashbang.price,
        teamRestriction: 'BOTH',
        kind: 'weapon',
        weaponId: 'flashbang',
        iconId: 'flashbang',
        caliber: 'M84 Stun Grenade',
        damagePct: 5,
        ratePct: 25,
        accuracyPct: 80,
        penPct: 0,
        capacityText: 'Max 2',
        specialNote: 'Blinds Enemies Looking Toward Detonation',
      },
      {
        key: '3',
        label: 'Smoke Grenade',
        price: WEAPON_SPECS.smokegrenade.price,
        teamRestriction: 'BOTH',
        kind: 'weapon',
        weaponId: 'smokegrenade',
        iconId: 'smokegrenade',
        caliber: 'M18 Obscuration Screen',
        damagePct: 0,
        ratePct: 25,
        accuracyPct: 80,
        penPct: 0,
        capacityText: '15s Cloud',
        specialNote: 'Blocks Bot AI Sight & Covers Crossings',
      },
    ],
  },
];

export function escapeHudHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatClock(sec: number): string {
  const safeSec = Number.isFinite(sec) ? sec : 0;
  const s = Math.max(0, Math.ceil(safeSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export function getEffectiveBuyEntryPrice(
  entry: {
    kind: 'weapon' | 'equipment';
    price: number;
    weaponId?: WeaponId;
    equipId?: 'kevlar' | 'kevlarHelmet' | 'defuseKit' | 'ammo';
  },
  player: Pick<ActorState, 'armor' | 'hasHelmet' | 'hasDefuseKit' | 'weapons'>
): { price: number; disabledReason: string | null } {
  if (entry.kind === 'weapon' && entry.weaponId) {
    const spec = WEAPON_SPECS[entry.weaponId];
    if (spec && spec.slot !== 5) {
      const existing = player.weapons[spec.slot];
      if (
        existing &&
        existing.id === entry.weaponId &&
        existing.ammoInMag >= spec.magazineSize &&
        existing.ammoReserve >= spec.reserveMax
      ) {
        return { price: entry.price, disabledReason: 'OWNED' };
      }
    }
  }
  if (entry.kind === 'equipment') {
    if (entry.equipId === 'kevlar') {
      if (player.armor >= 100) return { price: entry.price, disabledReason: 'FULL' };
      return { price: entry.price, disabledReason: null };
    }
    if (entry.equipId === 'kevlarHelmet') {
      if (player.armor >= 100 && player.hasHelmet) {
        return { price: entry.price, disabledReason: 'OWNED' };
      }
      if (player.armor >= 100) {
        return { price: 350, disabledReason: null };
      }
      if (player.hasHelmet) {
        return { price: BUY_EQUIPMENT_PRICES.kevlar, disabledReason: null };
      }
      return { price: entry.price, disabledReason: null };
    }
    if (entry.equipId === 'defuseKit') {
      if (player.hasDefuseKit) return { price: entry.price, disabledReason: 'OWNED' };
      return { price: entry.price, disabledReason: null };
    }
    if (entry.equipId === 'ammo') {
      const needsAmmo = ([1, 2] as WeaponSlot[]).some((slot) => {
        const w = player.weapons[slot];
        return Boolean(w && w.ammoReserve < WEAPON_SPECS[w.id].reserveMax);
      });
      return { price: 0, disabledReason: needsAmmo ? null : 'FULL' };
    }
  }
  return { price: entry.price, disabledReason: null };
}

export class GameHud implements HudPort {
  private root: HTMLElement | null = null;
  private styleEl: HTMLStyleElement | null = null;

  private lobbyDiff: BotDifficulty = 'normal';
  private lobbyBots = 5;
  private lobbyPreviewTeam: Team = 'CT';
  private selectedBuyCat = '3';
  private buyKeyStep: 'root' | 'category' = 'root';
  private previewEntry: BuyEntry = BUY_CATEGORIES[2].items[1];

  private lastSnapshot: MatchStateSnapshot | null = null;
  private lastKillFeedKey = '';
  private lastBuyRenderKey = '';
  private simClockSec = 0;
  private prevBrowserNowSec: number | null = null;
  private prevPhase = 'LOBBY';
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

        <!-- Classic CS 1.6 Tactical Cover + VGUI Team Select Lobby -->
        <div id="cs-lobby">
          ${LOBBY_COVER_SVG}
          <div class="cs-brand-header">
            <div class="cs-brand-title">COUNTER-STRIKE 1.6</div>
            <div class="cs-brand-sub">ARENA EDITION • de_dust2 TACTICAL BOT MATCH</div>
          </div>

          <div class="cs-lobby-shell">
            <div class="cs-main-menu-rail">
              <button class="cs-menu-link highlight" id="menu-quick-play">New Game</button>
              <button class="cs-menu-link" id="menu-join-ct">Play as CT (SAS)</button>
              <button class="cs-menu-link" id="menu-join-t">Play as Terrorist</button>
              <div class="cs-vgui-panel cs-menu-meta">
                <div><strong>Map:</strong> de_dust2 (1:1 Arena)</div>
                <div><strong>Rules:</strong> MR15 • First to 9 Wins</div>
                <div><strong>Economy:</strong> $800 Start • Loss Bonus</div>
                <div style="margin-top:6px;color:#ffd15c;">Press [1] CT or [2] T to Deploy</div>
              </div>
            </div>

            <div class="cs-vgui-panel cs-team-window">
              <div class="cs-vgui-titlebar">
                <span>CHOOSE A TEAM — de_dust2</span>
                <span>VGUI 1.6</span>
              </div>
              <div class="cs-team-window-body">
                <div class="cs-team-list">
                  <button class="cs-vgui-btn cs-team-choice ct-choice selected" id="join-ct">
                    <span>1. Counter-Terrorists</span>
                    <span style="font-size:11px;opacity:0.8;">[CT]</span>
                  </button>
                  <button class="cs-vgui-btn cs-team-choice t-choice" id="join-t">
                    <span>2. Terrorists</span>
                    <span style="font-size:11px;opacity:0.8;">[T]</span>
                  </button>
                  <button class="cs-vgui-btn cs-team-choice" id="join-auto">
                    <span>5. Auto-Select</span>
                    <span style="font-size:11px;opacity:0.8;">[RND]</span>
                  </button>

                  <div class="cs-vgui-inset cs-config-block">
                    <div class="cs-config-label">Bot Difficulty</div>
                    <div class="cs-seg-group" id="lobby-diff-group">
                      <button class="cs-vgui-btn" data-diff="easy">Easy</button>
                      <button class="cs-vgui-btn active" data-diff="normal">Normal</button>
                      <button class="cs-vgui-btn" data-diff="hard">Hard</button>
                    </div>
                    <div class="cs-config-label" style="margin-top:4px;">Match Size</div>
                    <div class="cs-seg-group" id="lobby-size-group">
                      <button class="cs-vgui-btn" data-size="1">1v1</button>
                      <button class="cs-vgui-btn" data-size="2">2v2</button>
                      <button class="cs-vgui-btn" data-size="3">3v3</button>
                      <button class="cs-vgui-btn" data-size="4">4v4</button>
                      <button class="cs-vgui-btn active" data-size="5">5v5</button>
                    </div>
                  </div>
                </div>

                <div class="cs-vgui-inset cs-briefing-pane" id="lobby-briefing"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Top-Left Classic Green Radar -->
        <div id="cs-radar-wrap">
          <canvas id="cs-radar" width="166" height="166"></canvas>
        </div>

        <!-- Top-Center Score Strip -->
        <div id="cs-topbar">
          <div class="cs-score-strip">
            <span class="cs-score-ct" id="hud-ct-score">CT 0</span>
            <span class="cs-round-mid" id="hud-round-mid">RND 1/16</span>
            <span class="cs-score-t" id="hud-t-score">0 T</span>
          </div>
          <div class="cs-round-sub" id="hud-round-sub">CT 5 vs T 5</div>
        </div>

        <!-- Top-Right Kill Feed with Weapon Silhouettes -->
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
          <div class="cs-scope-ticks-h"></div>
          <div class="cs-scope-ticks-v"></div>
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

        <!-- Bottom-Left Classic Amber Health & Armor -->
        <div id="cs-status-left">
          <div id="hud-kit" class="cs-kit-pill" style="display:none;">
            ${HUD_ICONS.kit}
            <span>DEFUSE KIT</span>
          </div>
          <div class="cs-vitals-row cs-hud-amber">
            <div class="cs-vital-cell" id="hud-hp-cell">
              ${HUD_ICONS.health}
              <span id="hud-hp">100</span>
            </div>
            <div class="cs-vital-cell" id="hud-armor-cell">
              <span id="hud-armor-icon">${HUD_ICONS.armor}</span>
              <span id="hud-armor">0</span>
            </div>
          </div>
        </div>

        <!-- Bottom-Center Classic Round Timer -->
        <div id="cs-bottom-timer" class="cs-hud-amber">
          <span id="hud-timer-icon">${HUD_ICONS.clock}</span>
          <span id="hud-timer">1:55</span>
        </div>

        <!-- Bottom-Right Money & Ammo -->
        <div id="cs-status-right">
          <div class="cs-slots-row" id="hud-slots"></div>
          <div class="cs-weapon-mode" id="hud-weapon-mode"></div>
          <div class="cs-money-row" id="hud-money">$ 800</div>
          <div class="cs-ammo-row cs-hud-amber" id="hud-ammo-wrap">
            <span id="hud-ammo-mag">12</span>
            <span class="cs-ammo-sep" id="hud-ammo-sep"></span>
            <span class="cs-ammo-reserve" id="hud-ammo-res">100</span>
            ${HUD_ICONS.bullet}
          </div>
        </div>

        <!-- Classic 3-Column VGUI Buy Menu -->
        <div id="cs-buy-menu" class="cs-vgui-panel" role="dialog" aria-modal="true" aria-label="Buy Equipment">
          <div class="cs-vgui-titlebar">
            <span>BUY EQUIPMENT — VGUI MENU</span>
            <span id="buy-money" style="color:#6cd65c;font-size:13px;">$800</span>
          </div>
          <div class="cs-buy-body">
            <div class="cs-buy-col">
              <div class="cs-buy-col-title">Categories [1-6]</div>
              <div id="buy-cats" class="cs-buy-col"></div>
              <button class="cs-vgui-btn" id="buy-close-btn" style="margin-top:auto;">0. Exit [B / Esc]</button>
            </div>
            <div class="cs-buy-col">
              <div class="cs-buy-col-title" id="buy-items-title">Items [1-4]</div>
              <div id="buy-items" class="cs-buy-col"></div>
            </div>
            <div class="cs-vgui-inset cs-buy-preview" id="buy-preview"></div>
          </div>
          <div class="cs-buy-footer">
            <span id="buy-hint" style="color:#c5cbb8;">Press [1-6] Category -> [1-4] Buy • Or Click Any Item</span>
            <span style="color:#ffd15c;">[0] Back • [B / Esc] Close</span>
          </div>
        </div>

        <!-- Classic Tab Scoreboard -->
        <div id="cs-scoreboard">
          <div class="cs-vgui-titlebar">
            <span>SCOREBOARD — de_dust2</span>
            <span id="sb-score-summary">CT 0 : 0 T</span>
          </div>
          <div class="cs-sb-body" id="sb-body"></div>
        </div>

        <!-- Pause Menu -->
        <div id="cs-pause-menu" class="cs-vgui-panel" role="dialog" aria-modal="true" aria-label="Game Paused">
          <div class="cs-vgui-titlebar">
            <span>GAME PAUSED</span>
            <span>CS 1.6 ARENA</span>
          </div>
          <div class="cs-modal-body" style="display:flex;flex-direction:column;gap:10px;">
            <button class="cs-vgui-btn" id="pause-resume" style="text-align:center;">Resume Game [Esc]</button>
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="cs-config-label" style="width:92px;">Switch Team</div>
              <div class="cs-seg-group" style="flex:1;">
                <button class="cs-vgui-btn" id="pause-team-ct">Join CT</button>
                <button class="cs-vgui-btn" id="pause-team-t">Join T</button>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="cs-config-label" style="width:92px;">Difficulty</div>
              <div class="cs-seg-group" id="pause-diff-group" style="flex:1;">
                <button class="cs-vgui-btn" data-pdiff="easy">Easy</button>
                <button class="cs-vgui-btn" data-pdiff="normal">Normal</button>
                <button class="cs-vgui-btn" data-pdiff="hard">Hard</button>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="cs-config-label" style="width:92px;">Team Size</div>
              <div class="cs-seg-group" id="pause-size-group" style="flex:1;">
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
        <div id="cs-match-end" class="cs-vgui-panel" role="dialog" aria-modal="true" aria-label="Match Over">
          <div class="cs-vgui-titlebar">
            <span id="me-title">MATCH OVER</span>
            <span>FINAL RESULTS</span>
          </div>
          <div class="cs-modal-body">
            <p id="me-sub" style="font-size:13px;color:#ffd15c;margin-bottom:12px;"></p>
            <div id="me-stats" class="cs-vgui-inset" style="padding:10px;font-size:12px;margin-bottom:14px;"></div>
            <button class="cs-vgui-btn" id="me-restart" style="width:100%;text-align:center;font-size:14px;">Play Again</button>
          </div>
        </div>
      </div>
    `;

    this.renderLobbyBriefing();
    this.bindEvents();
    window.addEventListener('keydown', this.onKeyDown);
  }

  private renderLobbyBriefing(): void {
    const el = this.root?.querySelector('#lobby-briefing');
    if (!el) return;
    const isCT = this.lobbyPreviewTeam === 'CT';
    el.innerHTML = isCT
      ? `${TEAM_PREVIEW_ART.CT}
        <div class="cs-briefing-text">
          <h3>COUNTER-TERRORIST FORCE</h3>
          <p>Elite tactical counter-terrorism unit tasked with securing Bomb Sites A &amp; B on de_dust2.</p>
          <div class="cs-briefing-specs">
            <div><strong>Sidearm:</strong> USP .45 Tactical (Silenced)</div>
            <div><strong>Exclusive Rifle:</strong> Maverick M4A1 ($3100)</div>
            <div><strong>Special Gear:</strong> Defuse Kit ($200 — 5s Defuse)</div>
            <div><strong>Objective:</strong> Eliminate T or Defuse C4</div>
          </div>
        </div>`
      : `${TEAM_PREVIEW_ART.T}
        <div class="cs-briefing-text">
          <h3>TERRORIST FORCE</h3>
          <p>Insurgent strike squad infiltrating de_dust2 to detonate the C4 explosive at Site A or B.</p>
          <div class="cs-briefing-specs">
            <div><strong>Sidearm:</strong> Glock 18 (Burst / Semi)</div>
            <div><strong>Exclusive Rifle:</strong> CV-47 AK-47 ($2500)</div>
            <div><strong>Special Gear:</strong> C4 Explosive (Slot 4)</div>
            <div><strong>Objective:</strong> Plant &amp; Detonate C4 or Eliminate CT</div>
          </div>
        </div>`;

    this.root?.querySelector('#join-ct')?.classList.toggle('selected', isCT);
    this.root?.querySelector('#join-t')?.classList.toggle('selected', !isCT);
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

    const joinCtBtn = this.root.querySelector('#join-ct');
    const joinTBtn = this.root.querySelector('#join-t');

    joinCtBtn?.addEventListener('mouseenter', () => {
      this.lobbyPreviewTeam = 'CT';
      this.renderLobbyBriefing();
    });
    joinTBtn?.addEventListener('mouseenter', () => {
      this.lobbyPreviewTeam = 'T';
      this.renderLobbyBriefing();
    });

    joinCtBtn?.addEventListener('click', () => {
      this.callbacks.onStartMatch('CT', this.lobbyDiff, this.lobbyBots);
    });
    joinTBtn?.addEventListener('click', () => {
      this.callbacks.onStartMatch('T', this.lobbyDiff, this.lobbyBots);
    });
    this.root.querySelector('#join-auto')?.addEventListener('click', () => {
      const team: Team = Math.random() < 0.5 ? 'CT' : 'T';
      this.callbacks.onStartMatch(team, this.lobbyDiff, this.lobbyBots);
    });

    this.root.querySelector('#menu-quick-play')?.addEventListener('click', () => {
      this.callbacks.onStartMatch(this.lobbyPreviewTeam, this.lobbyDiff, this.lobbyBots);
    });
    this.root.querySelector('#menu-join-ct')?.addEventListener('click', () => {
      this.callbacks.onStartMatch('CT', this.lobbyDiff, this.lobbyBots);
    });
    this.root.querySelector('#menu-join-t')?.addEventListener('click', () => {
      this.callbacks.onStartMatch('T', this.lobbyDiff, this.lobbyBots);
    });

    this.root.querySelector('#buy-close-btn')?.addEventListener('click', () => {
      this.buyKeyStep = 'root';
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
      if (e.code === 'Digit1' || e.code === 'Numpad1') {
        this.callbacks.onStartMatch('CT', this.lobbyDiff, this.lobbyBots);
      } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
        this.callbacks.onStartMatch('T', this.lobbyDiff, this.lobbyBots);
      } else if (e.code === 'Digit5' || e.code === 'Numpad5') {
        this.callbacks.onStartMatch(Math.random() < 0.5 ? 'CT' : 'T', this.lobbyDiff, this.lobbyBots);
      }
      return;
    }

    if (snap.phase === 'MATCH_END') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.callbacks.onRestart();
      }
      return;
    }

    if (snap.buyMenuOpen) {
      const digitMatch = /^(?:Digit|Numpad)([0-6])$/.exec(e.code);
      if (digitMatch) {
        e.preventDefault();
        const num = digitMatch[1];
        if (num === '0') {
          if (this.buyKeyStep === 'category') {
            this.buyKeyStep = 'root';
            this.lastBuyRenderKey = '';
          } else {
            this.callbacks.onCloseBuyMenu();
          }
          return;
        }
        if (this.buyKeyStep === 'root') {
          this.selectedBuyCat = num;
          this.buyKeyStep = 'category';
          const cat = BUY_CATEGORIES.find((c) => c.catKey === num);
          const player = snap.actors.find((a) => a.isPlayer);
          const firstValid = cat?.items.find(
            (i) => i.teamRestriction === 'BOTH' || i.teamRestriction === player?.team
          );
          if (firstValid) this.previewEntry = firstValid;
          this.lastBuyRenderKey = '';
        } else {
          const cat = BUY_CATEGORIES.find((c) => c.catKey === this.selectedBuyCat);
          const player = snap.actors.find((a) => a.isPlayer);
          const visibleItems =
            cat?.items.filter(
              (i) => i.teamRestriction === 'BOTH' || i.teamRestriction === player?.team
            ) ?? [];
          const item = visibleItems[Number(num) - 1];
          if (item) {
            this.previewEntry = item;
            this.executeBuy(item);
            this.buyKeyStep = 'root';
            this.lastBuyRenderKey = '';
          }
        }
      } else if (e.code === 'Backspace') {
        e.preventDefault();
        this.buyKeyStep = 'root';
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
      Number.isFinite(nowSec) &&
      this.prevBrowserNowSec !== null &&
      snapshot.phase !== 'LOBBY' &&
      snapshot.phase !== 'MATCH_END'
    ) {
      const dt = Math.min(0.05, Math.max(0.001, nowSec - this.prevBrowserNowSec));
      this.simClockSec += dt;
    }
    if (Number.isFinite(nowSec)) {
      this.prevBrowserNowSec = nowSec;
    }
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
    setDisp('#cs-bottom-timer', showHud ? 'flex' : 'none');
    setDisp('#cs-status-left', showHud && player?.alive ? 'flex' : 'none');
    setDisp('#cs-status-right', showHud && player?.alive ? 'flex' : 'none');
    setDisp('#cs-buy-menu', snapshot.buyMenuOpen && !inLobby ? 'block' : 'none');
    setDisp('#cs-scoreboard', snapshot.scoreboardOpen && !inLobby ? 'block' : 'none');
    setDisp('#cs-pause-menu', snapshot.pauseMenuOpen && !inLobby ? 'block' : 'none');
    setDisp('#cs-match-end', matchEnd ? 'block' : 'none');

    if (inLobby) return;

    this.renderTopBarAndTimer(snapshot);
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
      this.buyKeyStep = 'root';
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

  private renderTopBarAndTimer(snapshot: MatchStateSnapshot): void {
    const ctEl = this.root?.querySelector('#hud-ct-score');
    const tEl = this.root?.querySelector('#hud-t-score');
    const roundMidEl = this.root?.querySelector('#hud-round-mid');
    const subEl = this.root?.querySelector('#hud-round-sub');
    const timerWrap = this.root?.querySelector('#cs-bottom-timer') as HTMLElement | null;
    const timerIcon = this.root?.querySelector('#hud-timer-icon');
    const timerEl = this.root?.querySelector('#hud-timer');

    if (ctEl) ctEl.textContent = `CT ${snapshot.ctScore}`;
    if (tEl) tEl.textContent = `${snapshot.tScore} T`;
    if (roundMidEl) {
      roundMidEl.textContent =
        snapshot.phase === 'FREEZE'
          ? `BUY TIME`
          : `RND ${snapshot.roundNumber}/${snapshot.settings.maxRounds}`;
    }

    if (subEl) {
      const aliveCT = snapshot.actors.filter((a) => a.team === 'CT' && a.alive).length;
      const aliveT = snapshot.actors.filter((a) => a.team === 'T' && a.alive).length;
      subEl.textContent = `CT ${aliveCT} alive • T ${aliveT} alive`;
    }

    if (timerWrap && timerEl && timerIcon) {
      if (snapshot.phase === 'BOMB_PLANTED') {
        timerIcon.innerHTML = HUD_ICONS.bomb;
        timerEl.textContent = formatClock(snapshot.bomb.remainingSec);
        timerWrap.classList.add('urgent');
      } else {
        timerIcon.innerHTML = HUD_ICONS.clock;
        timerEl.textContent = formatClock(snapshot.phaseTimeRemainingSec);
        timerWrap.classList.toggle(
          'urgent',
          snapshot.phase === 'LIVE' && snapshot.phaseTimeRemainingSec < 10
        );
      }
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
        const wSvg = renderWeaponSvg(e.weaponId, 'cs-kf-weapon-svg');
        const hs = e.headshot ? HUD_ICONS.headshot : '';
        return `<div class="cs-kf-item"><span class="${kClass}">${escapeHudHtml(e.killerName)}</span>${wSvg}${hs}<span class="${vClass}">${escapeHudHtml(e.victimName)}</span></div>`;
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
    const scale = 1.6;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.clip();

    // Inner range ring + crosshairs (classic CS 1.6 radar aesthetic)
    ctx.strokeStyle = 'rgba(135, 195, 130, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, cx * 0.52, 0, Math.PI * 2);
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();

    // FOV cone
    ctx.fillStyle = 'rgba(160, 238, 160, 0.11)';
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
    ctx.fillStyle = 'rgba(130, 168, 120, 0.32)';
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
      ctx.fillStyle = 'rgba(255, 184, 46, 0.9)';
      ctx.fillText(site.id, sx, sy);
    }

    // Actors
    for (const a of snapshot.actors) {
      if (!a.alive || a.id === player.id) continue;
      const [ax, ay] = toRadar(a.position.x, a.position.z);
      if (a.team === player.team) {
        ctx.fillStyle = '#5cf266';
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

    // C4 marker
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
        ctx.fillStyle = '#ffd15c';
        ctx.fillRect(bx - 3, by - 3, 6, 6);
      }
    }

    // Self dot at center
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.3, 0, Math.PI * 2);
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
      const rem = player && player.alive ? Math.max(0, player.flashBlindUntil - nowSec) : 0;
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
      } else if (
        player &&
        player.alive &&
        snapshot.phase === 'LIVE' &&
        player.team === 'T' &&
        snapshot.bomb.carrierId === player.id
      ) {
        const inSite = DUST_ARENA_MAP.bombSites.find(
          (s) =>
            player.position.x >= s.minX &&
            player.position.x <= s.maxX &&
            player.position.y >= s.minY &&
            player.position.y <= s.maxY &&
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
        const dy = Math.abs(player.position.y - snapshot.bomb.position.y);
        if (d <= 2.8 && dy <= 2.2) {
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
        banner.style.color = snapshot.winnerTeam === 'CT' ? '#7cb8f8' : '#ffd15c';
      } else if (showRadio && snapshot.radioBanner) {
        banner.style.display = 'block';
        banner.textContent = snapshot.radioBanner.text;
        banner.style.color = '#ffd15c';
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
    const hpCell = this.root?.querySelector('#hud-hp-cell');
    const armorEl = this.root?.querySelector('#hud-armor');
    const armorIconEl = this.root?.querySelector('#hud-armor-icon');
    const kitEl = this.root?.querySelector('#hud-kit') as HTMLElement | null;
    const ammoMagEl = this.root?.querySelector('#hud-ammo-mag');
    const ammoSepEl = this.root?.querySelector('#hud-ammo-sep') as HTMLElement | null;
    const ammoResEl = this.root?.querySelector('#hud-ammo-res');
    const modeEl = this.root?.querySelector('#hud-weapon-mode');
    const slotsEl = this.root?.querySelector('#hud-slots');

    if (moneyEl) moneyEl.textContent = `$ ${player.money}`;
    if (hpEl && hpCell) {
      hpEl.textContent = String(player.hp);
      hpCell.classList.toggle('low', player.hp <= 25);
    }
    if (armorEl && armorIconEl) {
      armorEl.textContent = String(player.armor);
      armorIconEl.innerHTML = player.hasHelmet ? HUD_ICONS.armorHelmet : HUD_ICONS.armor;
    }
    if (kitEl) {
      kitEl.style.display = player.team === 'CT' && player.hasDefuseKit ? 'inline-flex' : 'none';
    }

    const active = player.weapons[player.activeSlot];
    if (ammoMagEl && ammoSepEl && ammoResEl) {
      if (!active) {
        ammoMagEl.textContent = '--';
        ammoSepEl.style.display = 'none';
        ammoResEl.textContent = '';
      } else {
        const spec = WEAPON_SPECS[active.id];
        if (spec.magazineSize === 0) {
          ammoMagEl.textContent = spec.shortName.toUpperCase();
          ammoSepEl.style.display = 'none';
          ammoResEl.textContent = '';
        } else if (spec.fireMode === 'utility') {
          ammoMagEl.textContent = spec.shortName.toUpperCase();
          ammoSepEl.style.display = 'inline-block';
          ammoResEl.textContent = `x${active.ammoInMag}`;
        } else {
          ammoMagEl.textContent = String(active.ammoInMag);
          ammoSepEl.style.display = 'inline-block';
          ammoResEl.textContent = String(active.ammoReserve);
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
    if (moneyEl) moneyEl.textContent = `$ ${player.money}`;

    const ammoKey = `${player.weapons[1]?.id ?? ''}:${player.weapons[1]?.ammoInMag ?? 0}/${player.weapons[1]?.ammoReserve ?? 0}|${player.weapons[2]?.id ?? ''}:${player.weapons[2]?.ammoInMag ?? 0}/${player.weapons[2]?.ammoReserve ?? 0}`;
    const key = `${player.team}_${player.money}_${player.armor}_${player.hasHelmet}_${player.hasDefuseKit}_${ammoKey}_${this.selectedBuyCat}_${this.buyKeyStep}_${this.previewEntry.label}`;
    if (key === this.lastBuyRenderKey) return;
    this.lastBuyRenderKey = key;

    const catsEl = this.root?.querySelector('#buy-cats');
    const itemsTitleEl = this.root?.querySelector('#buy-items-title');
    const itemsEl = this.root?.querySelector('#buy-items');
    if (!catsEl || !itemsEl) return;

    catsEl.innerHTML = BUY_CATEGORIES.map(
      (cat) =>
        `<button class="cs-vgui-btn ${this.selectedBuyCat === cat.catKey ? 'active' : ''}" data-bcat="${cat.catKey}">${cat.title}</button>`
    ).join('');

    catsEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = (btn as HTMLElement).dataset.bcat ?? '1';
        this.selectedBuyCat = c;
        this.buyKeyStep = 'category';
        const cat = BUY_CATEGORIES.find((x) => x.catKey === c);
        const firstValid = cat?.items.find(
          (i) => i.teamRestriction === 'BOTH' || i.teamRestriction === player.team
        );
        if (firstValid) this.previewEntry = firstValid;
        this.lastBuyRenderKey = '';
      });
    });

    const activeCat = BUY_CATEGORIES.find((c) => c.catKey === this.selectedBuyCat) ?? BUY_CATEGORIES[0];
    const items = activeCat.items.filter(
      (i) => i.teamRestriction === 'BOTH' || i.teamRestriction === player.team
    );

    if (itemsTitleEl) {
      itemsTitleEl.textContent = `${activeCat.title.slice(3)} — Click or Press [1-${items.length}]`;
    }

    if (!items.some((i) => i.label === this.previewEntry.label) && items[0]) {
      this.previewEntry = items[0];
    }

    itemsEl.innerHTML = items
      .map((entry, idx) => {
        const { price: effPrice, disabledReason } = getEffectiveBuyEntryPrice(entry, player);
        const affordable = !disabledReason && player.money >= effPrice;
        const selected = this.previewEntry.label === entry.label;
        const priceLabel = disabledReason ?? `$${effPrice}`;
        return `<button class="cs-vgui-btn cs-buy-item ${selected ? 'active' : ''}" data-bidx="${idx}" ${affordable ? '' : 'disabled'}>
          <span>[${idx + 1}] ${entry.label}</span>
          <span class="cs-buy-price">${priceLabel}</span>
        </button>`;
      })
      .join('');

    itemsEl.querySelectorAll('button').forEach((btn) => {
      const idx = Number((btn as HTMLElement).dataset.bidx);
      const picked = items[idx];
      if (!picked) return;
      btn.addEventListener('mouseenter', () => {
        if (this.previewEntry.label !== picked.label) {
          this.previewEntry = picked;
          this.renderBuyPreview(picked, player);
        }
      });
      btn.addEventListener('click', () => {
        this.previewEntry = picked;
        this.executeBuy(picked);
        this.lastBuyRenderKey = '';
      });
    });

    this.renderBuyPreview(this.previewEntry, player);
  }

  private renderBuyPreview(entry: BuyEntry, player: ActorState): void {
    const previewEl = this.root?.querySelector('#buy-preview');
    if (!previewEl) return;

    const { price: effPrice, disabledReason } = getEffectiveBuyEntryPrice(entry, player);
    const affordable = !disabledReason && player.money >= effPrice;
    const priceText = disabledReason ?? `$${effPrice}`;
    const barRow = (label: string, pct: number) =>
      pct > 0
        ? `<div class="cs-stat-row"><span class="cs-stat-label">${label}</span><div class="cs-stat-bar"><div class="cs-stat-fill" style="width:${pct}%"></div></div></div>`
        : '';

    previewEl.innerHTML = `
      <div>
        <div class="cs-preview-art">
          ${renderWeaponSvg(entry.iconId, 'cs-weapon-svg')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;">
          <strong style="color:#ffd15c;font-size:15px;">${entry.label}</strong>
          <span style="color:${affordable ? '#6cd65c' : '#ff453a'};font-weight:700;">${priceText}</span>
        </div>
        <div style="font-size:11px;color:#9fad92;margin-bottom:10px;">${entry.caliber}</div>
        ${barRow('DAMAGE', entry.damagePct)}
        ${barRow('FIRE RATE', entry.ratePct)}
        ${barRow('ACCURACY', entry.accuracyPct)}
        ${barRow('ARMOR PEN', entry.penPct)}
      </div>
      <div style="border-top:1px solid #353f30;padding-top:8px;font-size:11px;color:#c7d0ba;line-height:1.5;">
        <div><strong>CAPACITY:</strong> ${entry.capacityText}</div>
        <div style="color:#e6ba52;">${entry.specialNote}</div>
      </div>
    `;
  }

  private renderScoreboard(snapshot: MatchStateSnapshot): void {
    const sumEl = this.root?.querySelector('#sb-score-summary');
    const bodyEl = this.root?.querySelector('#sb-body');
    if (sumEl) {
      sumEl.textContent = `CT ${snapshot.ctScore} : ${snapshot.tScore} T  •  Round ${snapshot.roundNumber}/${snapshot.settings.maxRounds}`;
    }
    if (!bodyEl) return;

    const renderTeam = (team: Team, title: string, color: string) => {
      const list = snapshot.actors
        .filter((a) => a.team === team)
        .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      const rows = list
        .map((a) => {
          const tags: string[] = [];
          tags.push(a.alive ? 'ALIVE' : 'DEAD');
          if (snapshot.bomb.carrierId === a.id) tags.push('BOMB');
          if (a.hasDefuseKit) tags.push('KIT');
          const ping = a.isPlayer ? '5' : 'BOT';
          return `<tr class="${a.isPlayer ? 'cs-sb-me' : ''}">
            <td style="color:${color};font-weight:${a.isPlayer ? '700' : '500'};">${escapeHudHtml(a.name)}${a.isPlayer ? ' (YOU)' : ''}</td>
            <td>${tags.join(' • ')}</td>
            <td>${a.kills}</td>
            <td>${a.deaths}</td>
            <td style="color:#6cd65c;">$${a.money}</td>
            <td style="color:#9aa38e;">${ping}</td>
          </tr>`;
        })
        .join('');
      return `
        <div style="color:${color};font-weight:700;font-size:12px;margin:4px 0;">${title} (${list.length})</div>
        <table class="cs-sb-table">
          <thead><tr><th>Player</th><th>Status</th><th>Score</th><th>Deaths</th><th>Money</th><th>Ping</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>`;
    };

    bodyEl.innerHTML =
      renderTeam('CT', 'COUNTER-TERRORISTS', '#7cb8f8') +
      renderTeam('T', 'TERRORISTS', '#f09c56');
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
              <span class="${a.team === 'CT' ? 'cs-ct-text' : 'cs-t-text'}">${escapeHudHtml(a.name)}${a.isPlayer ? ' (YOU)' : ''}</span>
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
