import { ActorState, HudPort, MatchStateSnapshot } from '@cs16/shared';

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

export class GameHud implements HudPort {
  private root: HTMLElement | null = null;

  constructor(private callbacks: HudCallbacks) {}

  mount(container: HTMLElement): void {
    this.root = container;
    this.root.innerHTML = `
      <div id="cs-lobby" style="pointer-events:auto;position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,14,18,0.88);color:#e6e2d5;">
        <div style="background:#1c2329;border:2px solid #8a9479;padding:28px;width:440px;">
          <h1 style="color:#f5b942;margin-bottom:12px;">CS 1.6 ARENA</h1>
          <p style="font-size:13px;color:#b8c0b4;margin-bottom:18px;">de_dust_arena • 5v5 Tactical Bot Match</p>
          <div style="display:flex;gap:12px;">
            <button id="join-ct" style="flex:1;padding:12px;background:#2f5580;color:#fff;border:1px solid #6c96c7;cursor:pointer;font-weight:bold;">JOIN CT (1)</button>
            <button id="join-t" style="flex:1;padding:12px;background:#8c542b;color:#fff;border:1px solid #d18b56;cursor:pointer;font-weight:bold;">JOIN T (2)</button>
          </div>
        </div>
      </div>
      <div id="cs-hud-bar" style="display:none;position:fixed;left:24px;right:24px;bottom:18px;justify-content:space-between;font-size:24px;font-weight:bold;color:#f5b942;text-shadow:1px 1px 2px #000;">
        <div id="hud-hp">+ 100 | AP 0</div>
        <div id="hud-money">$800 | 12 / 100</div>
      </div>
      <div id="cs-crosshair" style="display:none;position:fixed;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border:2px solid #4ef058;border-radius:50%;"></div>
    `;

    this.root.querySelector('#join-ct')?.addEventListener('click', () => {
      this.callbacks.onStartMatch('CT', 'normal', 5);
    });
    this.root.querySelector('#join-t')?.addEventListener('click', () => {
      this.callbacks.onStartMatch('T', 'normal', 5);
    });
  }

  render(snapshot: MatchStateSnapshot, player: ActorState | undefined, _nowSec: number): void {
    if (!this.root) return;
    const lobby = this.root.querySelector('#cs-lobby') as HTMLElement | null;
    const bar = this.root.querySelector('#cs-hud-bar') as HTMLElement | null;
    const crosshair = this.root.querySelector('#cs-crosshair') as HTMLElement | null;
    if (!lobby || !bar || !crosshair) return;

    const inLobby = snapshot.phase === 'LOBBY';
    lobby.style.display = inLobby ? 'flex' : 'none';
    bar.style.display = inLobby ? 'none' : 'flex';
    crosshair.style.display = inLobby || snapshot.buyMenuOpen ? 'none' : 'block';

    if (player) {
      const hpEl = this.root.querySelector('#hud-hp');
      const moneyEl = this.root.querySelector('#hud-money');
      const active = player.weapons[player.activeSlot];
      if (hpEl) hpEl.textContent = `+ ${player.hp} | AP ${player.armor}`;
      if (moneyEl) {
        moneyEl.textContent = `$${player.money} | ${active ? `${active.ammoInMag}/${active.ammoReserve}` : 'KNIFE'}`;
      }
    }
  }

  dispose(): void {
    if (this.root) this.root.innerHTML = '';
  }
}
