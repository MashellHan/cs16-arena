import { describe, it, expect } from 'vitest';
import { PlayerInputState } from '@cs16/shared';
import { BasicPhysicsEngine } from '../src/engine/mapAndPhysics';
import { MatchEngine } from '../src/gameplay/matchEngine';

const noopCallbacks = {
  onSound: () => {},
  onImpact: () => {},
  onRecoilKick: () => {},
};

function makeInput(overrides: Partial<PlayerInputState> = {}): PlayerInputState {
  return {
    forward: 0,
    strafe: 0,
    jump: false,
    crouch: false,
    walk: false,
    fire: false,
    altFire: false,
    reload: false,
    use: false,
    yaw: 0,
    pitch: 0,
    ...overrides,
  };
}

describe('MatchEngine state-machine boundary fixes', () => {
  it('blocks equipment purchase in LOBBY and MATCH_END phases', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);

    // Initially in LOBBY
    expect(engine.getSnapshot().phase).toBe('LOBBY');
    const lobbyRes = engine.buyEquipment('kevlar');
    expect(lobbyRes.ok).toBe(false);
    expect(lobbyRes.reason).toBe('Not in round');

    // Start a 1-round match and force MATCH_END
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, maxRounds: 1, freezeTimeSec: 0.05 });
    engine.toggleBuyMenu(true);
    engine.tick(0.1, makeInput(), noopCallbacks);
    expect(engine.getSnapshot().phase).toBe('LIVE');

    // Eliminate all Ts to end round 1 -> after 5s transitions to MATCH_END
    for (const a of engine.getSnapshot().actors) {
      if (a.team === 'T') {
        a.alive = false;
        a.hp = 0;
      }
    }
    engine.tick(0.1, makeInput(), noopCallbacks);
    expect(engine.getSnapshot().phase).toBe('ROUND_END');
    engine.tick(5.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    expect(snap.phase).toBe('MATCH_END');
    expect(snap.buyMenuOpen).toBe(false);
    expect(snap.pauseMenuOpen).toBe(false);
    expect(engine.buyEquipment('kevlar').ok).toBe(false);
  });

  it('drops C4 on ground instead of deleting it when bot count shrinks mid-LIVE round', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 3, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);
    expect(engine.getSnapshot().phase).toBe('LIVE');

    const snap = engine.getSnapshot();
    const tBots = snap.actors.filter((a) => a.team === 'T' && !a.isPlayer);
    const lastTBot = tBots[tBots.length - 1];
    // Force last T bot to be the C4 carrier so shrinking botsPerTeam removes it
    snap.bomb.carrierId = lastTBot.id;
    lastTBot.position = { x: 12, y: 0, z: -8 };

    engine.updateSettings({ botsPerTeam: 1 });
    expect(snap.bomb.carrierId).toBeNull();
    expect(snap.bomb.droppedPosition).toEqual({ x: 12, y: 0, z: -8 });
  });

  it('requires vertical proximity (dy <= 2.2) to defuse planted C4', () => {
    const physics = new BasicPhysicsEngine();
    const engine = new MatchEngine(physics);
    engine.startMatch({ playerTeam: 'CT', botsPerTeam: 1, freezeTimeSec: 0.05 });
    engine.tick(0.1, makeInput(), noopCallbacks);

    const snap = engine.getSnapshot();
    const player = snap.actors.find((a) => a.isPlayer)!;
    snap.phase = 'BOMB_PLANTED';
    snap.phaseTimeRemainingSec = 30;
    snap.bomb.planted = true;
    snap.bomb.position = { x: 0, y: 0, z: 0 };

    // Same XZ but far above (dy = 5) -> must NOT start defusing
    player.position = { x: 0, y: 5, z: 0 };
    engine.tick(0.05, makeInput({ use: true }), noopCallbacks);
    expect(snap.bomb.defusingActorId).toBeNull();

    // Same elevation -> defuse starts normally
    player.position = { x: 0, y: 0.5, z: 0 };
    engine.tick(0.05, makeInput({ use: true }), noopCallbacks);
    expect(snap.bomb.defusingActorId).toBe(player.id);
    expect(snap.bomb.defuseProgress).toBeGreaterThan(0);
  });
});
