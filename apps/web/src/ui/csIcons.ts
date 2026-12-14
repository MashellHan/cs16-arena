import { WeaponId } from '@cs16/shared';

export type BuyIconId = WeaponId | 'kevlar' | 'kevlarHelmet' | 'defuseKit' | 'ammo';

const WEAPON_PATHS: Record<BuyIconId, { viewBox: string; body: string }> = {
  ak47: {
    viewBox: '0 0 120 40',
    body: '<path d="M8 21h14l4-4h32l4-4h4v4h24l2-3h3v3h14l2 2h-16v2h-6l-1 4h-8l-3 11h-6l2-11H50l-4 10h-5l3-10H28l-16 5-3-4 12-4-13-1z" fill="currentColor"/>',
  },
  m4a1: {
    viewBox: '0 0 120 40',
    body: '<path d="M6 19h16v-3h8l3-4h18l2 4h14v-3h4v3h22l1-2h3v2h16v3H96v2H72v12h-6V21H54l-3 10h-5l2-10H32l-4 7h-5l3-7H6v-2z" fill="currentColor"/><rect x="97" y="15.5" width="16" height="4" rx="1" fill="currentColor"/>',
  },
  awp: {
    viewBox: '0 0 130 40',
    body: '<path d="M6 21h18l6-3h14v-5h22v4h4v1h52v2.5H72l-2 3.5H56l-1 8h-7l1-8H36l-4 8-12 2-14-3 3-8-3-2z" fill="currentColor"/><rect x="40" y="9" width="28" height="4.5" rx="1" fill="currentColor"/><rect x="76" y="21" width="16" height="2.2" transform="rotate(28 76 21)" fill="currentColor"/>',
  },
  mp5: {
    viewBox: '0 0 100 40',
    body: '<path d="M10 18h14v-3h32l2-3h5v3h18v3H68v2h-6l-4 14h-6l3-14H42l-3 9h-5l2-9H22l-10 4-2-4 10-2z" fill="currentColor"/>',
  },
  deagle: {
    viewBox: '0 0 80 40',
    body: '<path d="M14 12h44l3 4v4H42l-3 4H30l-4 11H16l5-15h-7v-8z" fill="currentColor"/>',
  },
  usp: {
    viewBox: '0 0 84 40',
    body: '<path d="M12 13h38v7H34l-3 4h-6l-4 11h-8l4-15h-5v-7z" fill="currentColor"/><rect x="52" y="14" width="22" height="5" rx="1" fill="currentColor"/>',
  },
  glock: {
    viewBox: '0 0 76 40',
    body: '<path d="M14 13h40v6H36l-2 4h-7l-4 12h-9l4-16h-4v-6z" fill="currentColor"/>',
  },
  knife: {
    viewBox: '0 0 80 32',
    body: '<path d="M12 18h18v-3h4v3l34-6c-4 6-12 9-22 9H34v3h-4v-3H12v-3z" fill="currentColor"/>',
  },
  c4: {
    viewBox: '0 0 64 40',
    body: '<rect x="14" y="10" width="36" height="22" rx="2" fill="currentColor"/><rect x="20" y="14" width="14" height="8" fill="#1a2117"/><circle cx="42" cy="17" r="2.2" fill="#ff3b30"/><path d="M24 10V5h3v5" stroke="currentColor" stroke-width="2" fill="none"/>',
  },
  hegrenade: {
    viewBox: '0 0 48 40',
    body: '<path d="M20 7h8v4h-8zM16 13c0-2 3-3 8-3s8 1 8 3v12c0 5-3 8-8 8s-8-3-8-8V13z" fill="currentColor"/><path d="M26 7l7 3-2 4" stroke="currentColor" stroke-width="2" fill="none"/>',
  },
  flashbang: {
    viewBox: '0 0 48 40',
    body: '<rect x="18" y="10" width="12" height="22" rx="3" fill="currentColor"/><rect x="20" y="6" width="8" height="4" fill="currentColor"/><circle cx="24" cy="18" r="2" fill="#1a2117"/><circle cx="24" cy="25" r="2" fill="#1a2117"/>',
  },
  smokegrenade: {
    viewBox: '0 0 48 40',
    body: '<rect x="17" y="11" width="14" height="21" rx="2" fill="currentColor"/><rect x="20" y="6" width="8" height="5" fill="currentColor"/><path d="M17 18h14" stroke="#1a2117" stroke-width="2"/>',
  },
  kevlar: {
    viewBox: '0 0 64 48',
    body: '<path d="M18 8h8l2 5h8l2-5h8l6 10-5 5v17H17V23l-5-5 6-10z" fill="currentColor"/>',
  },
  kevlarHelmet: {
    viewBox: '0 0 64 48',
    body: '<path d="M22 14c0-6 4-10 10-10s10 4 10 10v3H22v-3zM18 20h28l5 7-4 4v11H17V31l-4-4 5-7z" fill="currentColor"/>',
  },
  defuseKit: {
    viewBox: '0 0 64 48',
    body: '<path d="M20 10l8 12-10 16h5l8-13 8 13h5L34 22l8-12h-5l-5 8-5-8h-7z" fill="currentColor"/>',
  },
  ammo: {
    viewBox: '0 0 64 48',
    body: '<path d="M16 18h6v18h-6zM17 12l2-5 2 5h-4zM29 18h6v18h-6zM30 12l2-5 2 5h-4zM42 18h6v18h-6zM43 12l2-5 2 5h-4z" fill="currentColor"/>',
  },
};

export function renderWeaponSvg(id: BuyIconId, className = 'cs-weapon-svg'): string {
  const def = WEAPON_PATHS[id] ?? WEAPON_PATHS.knife;
  return `<svg class="${className}" viewBox="${def.viewBox}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${def.body}</svg>`;
}

export const HUD_ICONS = {
  health:
    '<svg viewBox="0 0 24 24" class="cs-hud-icon" aria-hidden="true"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" fill="currentColor"/></svg>',
  armor:
    '<svg viewBox="0 0 24 24" class="cs-hud-icon" aria-hidden="true"><path d="M12 2L4 5v6c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V5l-8-3z" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
  armorHelmet:
    '<svg viewBox="0 0 24 24" class="cs-hud-icon" aria-hidden="true"><path d="M12 2L4 5v6c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V5l-8-3z" fill="currentColor" opacity="0.28"/><path d="M12 2L4 5v6c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V5l-8-3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 9c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5H7z" fill="currentColor"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" class="cs-hud-icon" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>',
  bomb:
    '<svg viewBox="0 0 24 24" class="cs-hud-icon" aria-hidden="true"><rect x="4" y="7" width="16" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15" cy="13" r="2" fill="currentColor"/><path d="M9 7V4h3v3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  kit:
    '<svg viewBox="0 0 24 24" class="cs-hud-icon" aria-hidden="true"><path d="M7 4l4 7-5 9h3l3.5-6 3.5 6h3l-5-9 4-7h-3l-2.5 4.5L10 4H7z" fill="currentColor"/></svg>',
  headshot:
    '<svg viewBox="0 0 24 24" class="cs-kf-hs-svg" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="#ff3b30" stroke-width="2"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="#ff3b30" stroke-width="2"/><circle cx="12" cy="12" r="2.2" fill="#ff3b30"/></svg>',
  bullet:
    '<svg viewBox="0 0 18 24" class="cs-hud-icon" aria-hidden="true"><path d="M6 10h6v11H6zM6.5 9L9 2l2.5 7h-5z" fill="currentColor"/></svg>',
};

export const TEAM_PREVIEW_ART = {
  CT: `<svg viewBox="0 0 200 220" class="cs-operative-svg" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="ctGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#6fa8e8"/>
        <stop offset="100%" stop-color="#223b5c"/>
      </linearGradient>
    </defs>
    <circle cx="100" cy="110" r="86" fill="rgba(48,84,132,0.16)" stroke="#4c7cb8" stroke-width="1" stroke-dasharray="4 4"/>
    <!-- Helmet + Goggles -->
    <path d="M74 58c0-16 11-26 26-26s26 10 26 26v12H74V58z" fill="url(#ctGrad)" stroke="#92bef0" stroke-width="1.5"/>
    <rect x="78" y="54" width="44" height="11" rx="3" fill="#131e2c" stroke="#7fb2ea" stroke-width="1"/>
    <rect x="82" y="56.5" width="16" height="6" rx="1.5" fill="#2c5f94"/>
    <rect x="102" y="56.5" width="16" height="6" rx="1.5" fill="#2c5f94"/>
    <!-- Tactical Vest & Shoulders -->
    <path d="M52 104c4-18 18-26 48-26s44 8 48 26l8 56H44l8-56z" fill="url(#ctGrad)" stroke="#7fb2ea" stroke-width="1.5"/>
    <rect x="72" y="96" width="56" height="46" rx="4" fill="#1a2c44" stroke="#5b8cc4" stroke-width="1"/>
    <path d="M78 112h44M78 126h44" stroke="#4875a8" stroke-width="2"/>
    <!-- Rifle silhouette across chest -->
    <path d="M34 134h128v6H98l-4 14h-9l3-14H34v-6z" fill="#0d141d" stroke="#7fa6d1" stroke-width="1"/>
    <rect x="148" y="132" width="22" height="5" fill="#0d141d" stroke="#7fa6d1" stroke-width="0.8"/>
    <text x="100" y="198" text-anchor="middle" fill="#82b5ee" font-size="11" font-family="Tahoma, sans-serif" letter-spacing="2">SEAL TEAM 6 / SAS</text>
  </svg>`,
  T: `<svg viewBox="0 0 200 220" class="cs-operative-svg" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="tGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e39d5c"/>
        <stop offset="100%" stop-color="#5c3618"/>
      </linearGradient>
    </defs>
    <circle cx="100" cy="110" r="86" fill="rgba(168,94,38,0.16)" stroke="#c87b3e" stroke-width="1" stroke-dasharray="4 4"/>
    <!-- Head / Balaclava / Bandana -->
    <path d="M77 56c0-15 10-24 23-24s23 9 23 24v16H77V56z" fill="#2b211a" stroke="#d99457" stroke-width="1.4"/>
    <path d="M76 50h48v8H76z" fill="#a8442a"/>
    <rect x="83" y="59" width="34" height="6" rx="2" fill="#cfa27a"/>
    <!-- Tactical Jacket & Harness -->
    <path d="M52 104c4-18 18-26 48-26s44 8 48 26l8 56H44l8-56z" fill="url(#tGrad)" stroke="#e6a66a" stroke-width="1.5"/>
    <path d="M74 82l12 74M126 82l-12 74" stroke="#362214" stroke-width="6"/>
    <!-- AK-47 silhouette -->
    <path d="M30 135h136v6h-48l-6 18h-9l4-18H30v-6z" fill="#17100b" stroke="#d49359" stroke-width="1"/>
    <text x="100" y="198" text-anchor="middle" fill="#e6a66a" font-size="11" font-family="Tahoma, sans-serif" letter-spacing="2">PHOENIX CONNEXION</text>
  </svg>`,
};

export const LOBBY_COVER_SVG = `<svg viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" class="cs-cover-bg" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgSky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3b3e28"/>
      <stop offset="48%" stop-color="#605b34"/>
      <stop offset="100%" stop-color="#191c12"/>
    </linearGradient>
    <radialGradient id="amberGlow" cx="0.68" cy="0.38" r="0.52">
      <stop offset="0%" stop-color="rgba(235,176,56,0.34)"/>
      <stop offset="65%" stop-color="rgba(130,115,48,0.12)"/>
      <stop offset="100%" stop-color="rgba(16,18,12,0)"/>
    </radialGradient>
    <pattern id="gridPat" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(190,205,150,0.05)" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="720" fill="url(#bgSky)"/>
  <rect width="1200" height="720" fill="url(#amberGlow)"/>
  <rect width="1200" height="720" fill="url(#gridPat)"/>
  <!-- Dust architecture silhouette -->
  <path d="M0 540 L180 540 L180 440 L310 440 L310 510 L470 510 L470 400 L640 400 L640 520 L830 520 L830 430 L1020 430 L1020 480 L1200 480 L1200 720 L0 720 Z" fill="rgba(18,20,14,0.68)"/>
  <!-- Hero Operative Foreground Silhouette (homage to classic CS 1.6 cover pose) -->
  <g transform="translate(650, 95)" fill="rgba(14,17,11,0.88)">
    <!-- Helmet + NVG -->
    <path d="M210 58c0-34 25-56 58-56s58 22 58 56v24H210V58z"/>
    <rect x="218" y="42" width="98" height="22" rx="4" fill="rgba(24,29,18,0.95)"/>
    <circle cx="246" cy="53" r="6" fill="rgba(210,165,64,0.45)"/>
    <circle cx="288" cy="53" r="6" fill="rgba(210,165,64,0.45)"/>
    <!-- Torso & Gear -->
    <path d="M135 162c12-46 54-68 132-68s118 22 132 68l36 220H98l37-220z"/>
    <!-- Rifle Held Ready -->
    <path d="M40 232h325v18H210l-12 48h-26l8-48H40v-18z" fill="rgba(10,12,8,0.95)"/>
    <rect x="330" y="226" width="84" height="12" fill="rgba(10,12,8,0.95)"/>
    <rect x="155" y="210" width="76" height="14" rx="2" fill="rgba(10,12,8,0.95)"/>
  </g>
  <!-- Secondary Operative Silhouette -->
  <g transform="translate(430, 210)" fill="rgba(22,25,16,0.52)">
    <circle cx="145" cy="48" r="34"/>
    <path d="M84 115c10-28 32-38 61-38s52 10 61 38l18 150H66l18-150z"/>
    <path d="M20 165h230v12H20z"/>
  </g>
</svg>`;
