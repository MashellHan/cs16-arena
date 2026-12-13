import { describe, expect, it } from 'vitest';
import { BasicPhysicsEngine } from '../src/engine/mapAndPhysics';
import { MatchEngine } from '../src/gameplay/matchEngine';

describe('scaffold smoke test', () => {
  it('spawns 5v5 actors and transitions from LOBBY to FREEZE', () => {
    const physics = new BasicPhysicsEngine();
    const match = new MatchEngine(physics);
    expect(match.getSnapshot().phase).toBe('LOBBY');
    match.startMatch({ playerTeam: 'CT', botsPerTeam: 5 });
    const snap = match.getSnapshot();
    expect(snap.phase).toBe('FREEZE');
    expect(snap.actors.filter((a) => a.team === 'CT')).toHaveLength(5);
    expect(snap.actors.filter((a) => a.team === 'T')).toHaveLength(5);
  });
});
