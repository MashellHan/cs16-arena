import './style.css';
import { SynthAudioEngine } from './audio/soundEngine';
import { BasicPhysicsEngine } from './engine/mapAndPhysics';
import { ArenaRenderer } from './engine/renderer';
import { MatchEngine } from './gameplay/matchEngine';
import { InputController } from './input/inputController';
import { GameHud } from './ui/hud';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

const physics = new BasicPhysicsEngine();
const renderer = new ArenaRenderer(canvas, physics.getMap());
const audio = new SynthAudioEngine();
const match = new MatchEngine(physics);

let input: InputController;

const hud = new GameHud({
  onStartMatch: (team, difficulty, botsPerTeam) => {
    void audio.unlock();
    match.startMatch({ playerTeam: team, difficulty, botsPerTeam });
    const player = match.getSnapshot().actors.find((a) => a.isPlayer);
    if (player) input.setLookAngles(player.yaw, player.pitch);
    input.setMenuOpen(false);
    input.requestPointerLock();
  },
  onResume: () => {
    match.setPauseMenuOpen(false);
    input.setMenuOpen(false);
    input.requestPointerLock();
  },
  onRestart: () => {
    match.restartMatch();
    const player = match.getSnapshot().actors.find((a) => a.isPlayer);
    if (player) input.setLookAngles(player.yaw, player.pitch);
    input.setMenuOpen(false);
    input.requestPointerLock();
  },
  onBuyWeapon: (weaponId) => {
    const res = match.buyWeapon(weaponId);
    if (res.ok) audio.play({ type: 'buy_item' });
  },
  onBuyEquipment: (item) => {
    const res = match.buyEquipment(item);
    if (res.ok) audio.play({ type: 'buy_item' });
  },
  onCloseBuyMenu: () => {
    match.toggleBuyMenu(false);
    input.setMenuOpen(false);
    input.requestPointerLock();
  },
  onSwitchTeam: (team) => {
    match.setPlayerTeam(team);
    const player = match.getSnapshot().actors.find((a) => a.isPlayer);
    if (player) input.setLookAngles(player.yaw, player.pitch);
    input.setMenuOpen(false);
    input.requestPointerLock();
  },
  onChangeDifficulty: (diff) => {
    match.setDifficulty(diff);
  },
  onChangeBotCount: (count) => {
    match.updateSettings({ botsPerTeam: count });
  },
});

input = new InputController(canvas, {
  onSelectSlot: (slot) => match.selectSlot(slot),
  onQuickSwitch: () => match.quickSwitchSlot(),
  onCycleSlot: (delta) => match.cycleSlot(delta),
  onToggleBuyMenu: () => {
    const snap = match.getSnapshot();
    if (snap.phase === 'LOBBY' || snap.phase === 'MATCH_END') return;
    match.toggleBuyMenu();
    const open = match.getSnapshot().buyMenuOpen;
    input.setMenuOpen(open || match.getSnapshot().pauseMenuOpen);
    if (open) input.exitPointerLock();
    else input.requestPointerLock();
  },
  onScoreboardChange: (open) => match.setScoreboardOpen(open),
  onTogglePauseMenu: () => {
    const snap = match.getSnapshot();
    if (snap.phase === 'LOBBY' || snap.phase === 'MATCH_END') return;
    if (snap.buyMenuOpen) {
      match.toggleBuyMenu(false);
      input.setMenuOpen(false);
      input.requestPointerLock();
      return;
    }
    match.setPauseMenuOpen(!snap.pauseMenuOpen);
    const paused = match.getSnapshot().pauseMenuOpen;
    input.setMenuOpen(paused);
    if (paused) input.exitPointerLock();
    else input.requestPointerLock();
  },
  onUnlockAudio: () => {
    void audio.unlock();
  },
});

hud.mount(hudRoot);

let lastTime = performance.now();
let rafId = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  const snap = match.getSnapshot();
  const menuOpen =
    snap.phase === 'LOBBY' || snap.phase === 'MATCH_END' || snap.buyMenuOpen || snap.pauseMenuOpen;
  input.setMenuOpen(menuOpen);
  if (snap.phase === 'MATCH_END' && input.isPointerLocked()) {
    input.exitPointerLock();
  }

  const playerInput = input.getInputState();
  match.tick(dt, playerInput, {
    onSound: (ev) => {
      const p = match.getSnapshot().actors.find((a) => a.isPlayer);
      audio.play(ev, p?.position, p?.yaw);
    },
    onImpact: (fx) => renderer.spawnImpact(fx),
    onRecoilKick: (pitchDelta, yawDelta) => input.applyRecoil(pitchDelta, yawDelta),
  });

  const latest = match.getSnapshot();
  const player = latest.actors.find((a) => a.isPlayer);
  const activeWeapon = player ? player.weapons[player.activeSlot] : undefined;
  renderer.setViewmodelWeapon(activeWeapon?.id, activeWeapon?.silenced);
  renderer.syncActors(
    latest.actors,
    player?.id ?? 'player',
    player?.scopeLevel ?? 0,
    latest.bomb.position ?? latest.bomb.droppedPosition
  );
  renderer.syncGrenadesAndSmokes(match.getGrenades(), match.getSmokeClouds());
  renderer.render();
  hud.render(latest, player, now / 1000);

  rafId = requestAnimationFrame(frame);
}

rafId = requestAnimationFrame(frame);

window.addEventListener('beforeunload', () => {
  cancelAnimationFrame(rafId);
  input.dispose();
  hud.dispose();
  renderer.dispose();
  audio.dispose();
});

// Non-intrusive QA inspection hook enabled only when ?qa=1 is passed
if (new URLSearchParams(window.location.search).get('qa') === '1') {
  (window as unknown as { __cs16QA?: unknown }).__cs16QA = {
    getSnapshot: () => match.getSnapshot(),
    grantMoney: (amount: number) => {
      const p = match.getSnapshot().actors.find((a) => a.isPlayer);
      if (p) p.money = Math.min(16000, amount);
    },
    giveWeapon: (weaponId: any) => {
      const p = match.getSnapshot().actors.find((a) => a.isPlayer);
      if (p) {
        p.money = 16000;
        match.buyWeapon(weaponId);
      }
    },
    setPlayerPose: (x: number, y: number, z: number, yaw: number, pitch = 0) => {
      const p = match.getSnapshot().actors.find((a) => a.isPlayer);
      if (p) {
        p.position.x = x;
        p.position.y = y;
        p.position.z = z;
        p.yaw = yaw;
        p.pitch = pitch;
        input.setLookAngles(yaw, pitch);
      }
    },
    stageBotSightline: () => {
      const snap = match.getSnapshot();
      const p = snap.actors.find((a) => a.isPlayer);
      if (!p) return;
      const enemies = snap.actors.filter((a) => a.team !== p.team && a.alive);
      if (enemies[0]) {
        enemies[0].position = { x: p.position.x - 1.5, y: p.position.y, z: p.position.z + 11 };
        enemies[0].yaw = Math.PI;
      }
      if (enemies[1]) {
        enemies[1].position = { x: p.position.x + 2.2, y: p.position.y, z: p.position.z + 14 };
        enemies[1].yaw = Math.PI;
      }
    },
  };
}
