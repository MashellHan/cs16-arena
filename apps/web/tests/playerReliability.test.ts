import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { InputController } from '../src/input/inputController';
import { SynthAudioEngine } from '../src/audio/soundEngine';
import { computeReloadAnimDuration } from '../src/engine/renderer';
import { HUD_CSS } from '../src/ui/hudStyles';
import { getEffectiveBuyEntryPrice } from '../src/ui/hud';

class FakeEventTarget {
  private listeners = new Map<string, Set<(ev: any) => void>>();

  addEventListener(type: string, cb: (ev: any) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(cb);
  }

  removeEventListener(type: string, cb: (ev: any) => void): void {
    this.listeners.get(type)?.delete(cb);
  }

  dispatch(type: string, ev: any = {}): void {
    for (const cb of this.listeners.get(type) ?? []) {
      cb(ev);
    }
  }
}

describe('InputController player reliability (focus/visibility/pointer-lock)', () => {
  const origWindow = (globalThis as any).window;
  const origDocument = (globalThis as any).document;
  const origHTMLElement = (globalThis as any).HTMLElement;

  let fakeWindow: FakeEventTarget;
  let fakeDocument: FakeEventTarget & {
    pointerLockElement: any;
    visibilityState: string;
    exitPointerLock: ReturnType<typeof vi.fn>;
  };
  let fakeCanvas: any;

  beforeEach(() => {
    fakeWindow = new FakeEventTarget();
    fakeDocument = Object.assign(new FakeEventTarget(), {
      pointerLockElement: null as any,
      visibilityState: 'visible',
      exitPointerLock: vi.fn(),
    });
    fakeCanvas = {
      requestPointerLock: vi.fn(),
    };
    (globalThis as any).window = fakeWindow;
    (globalThis as any).document = fakeDocument;
    (globalThis as any).HTMLElement = class FakeHTMLElement {};
  });

  afterEach(() => {
    (globalThis as any).window = origWindow;
    (globalThis as any).document = origDocument;
    (globalThis as any).HTMLElement = origHTMLElement;
  });

  it('releases sticky movement/fire keys when pointer lock drops, menu opens, or tab hides', () => {
    const onScoreboardChange = vi.fn();
    const ctrl = new InputController(fakeCanvas as HTMLCanvasElement, {
      onSelectSlot: vi.fn(),
      onQuickSwitch: vi.fn(),
      onCycleSlot: vi.fn(),
      onToggleBuyMenu: vi.fn(),
      onScoreboardChange,
      onTogglePauseMenu: vi.fn(),
      onUnlockAudio: vi.fn(),
    });

    ctrl.setMenuOpen(false);
    fakeDocument.pointerLockElement = fakeCanvas;
    fakeDocument.dispatch('pointerlockchange');
    expect(ctrl.isPointerLocked()).toBe(true);

    // Hold W + Left Mouse
    fakeWindow.dispatch('keydown', { code: 'KeyW', preventDefault: vi.fn(), target: null });
    fakeWindow.dispatch('mousedown', { button: 0, target: fakeCanvas, preventDefault: vi.fn() });
    let state = ctrl.getInputState();
    expect(state.forward).toBe(1);
    expect(state.fire).toBe(true);

    // Pointer lock drops (e.g. Esc) -> keys & fire must be cleared
    fakeDocument.pointerLockElement = null;
    fakeDocument.dispatch('pointerlockchange');
    state = ctrl.getInputState();
    expect(ctrl.isPointerLocked()).toBe(false);
    expect(state.forward).toBe(0);
    expect(state.fire).toBe(false);

    // Hold D then open menu -> closing menu must NOT leave D stuck
    fakeWindow.dispatch('keydown', { code: 'KeyD', preventDefault: vi.fn(), target: null });
    expect(ctrl.getInputState().strafe).toBe(1);
    ctrl.setMenuOpen(true);
    ctrl.setMenuOpen(false);
    expect(ctrl.getInputState().strafe).toBe(0);

    // Hold W then hide tab (visibilitychange = hidden) -> W must be cleared
    fakeWindow.dispatch('keydown', { code: 'KeyW', preventDefault: vi.fn(), target: null });
    expect(ctrl.getInputState().forward).toBe(1);
    fakeDocument.visibilityState = 'hidden';
    fakeDocument.dispatch('visibilitychange');
    expect(ctrl.getInputState().forward).toBe(0);
    expect(onScoreboardChange).toHaveBeenCalledWith(false);

    // Non-finite sensitivity, look angles, and recoil deltas must never produce NaN look state
    ctrl.setLookAngles(1.25, 0.25);
    ctrl.setSensitivity(Number.NaN);
    ctrl.setLookAngles(Number.NaN, Number.POSITIVE_INFINITY);
    ctrl.applyRecoil(Number.NaN, Number.NEGATIVE_INFINITY);
    // Non-finite mousemove & wheel deltas must never poison yaw/pitch or wheel accumulation
    fakeDocument.pointerLockElement = fakeCanvas;
    fakeDocument.dispatch('pointerlockchange');
    fakeWindow.dispatch('mousemove', { movementX: Number.NaN, movementY: Number.POSITIVE_INFINITY });
    fakeWindow.dispatch('wheel', { deltaY: Number.NaN });
    const look = ctrl.getInputState();
    expect(look.yaw).toBeCloseTo(1.25, 6);
    expect(look.pitch).toBeCloseTo(0.25, 6);

    ctrl.dispose();
  });
});

describe('SynthAudioEngine unlock & mute reliability', () => {
  const origWindow = (globalThis as any).window;

  afterEach(() => {
    (globalThis as any).window = origWindow;
  });

  it('recovers from suspended/interrupted resume rejection and respects mute toggle', async () => {
    const resumeMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValueOnce(undefined);

    const gainNode = {
      gain: { value: 0 },
      connect: vi.fn(),
    };

    const fakeCtx = {
      state: 'interrupted',
      sampleRate: 8000,
      destination: {},
      currentTime: 0,
      createGain: vi.fn(() => gainNode),
      createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(16000) })),
      resume: resumeMock,
      close: vi.fn(),
    };

    (globalThis as any).window = {
      AudioContext: vi.fn(function () {
        return fakeCtx;
      }),
    };

    const audio = new SynthAudioEngine();

    // First unlock rejects (autoplay blocked) -> must not throw unhandled rejection
    await expect(audio.unlock()).resolves.toBeUndefined();
    expect(resumeMock).toHaveBeenCalledTimes(1);

    // Muting sets master gain to 0; unmuting restores configured volume
    audio.setMasterVolume(0.5);
    expect(gainNode.gain.value).toBe(0.5);
    audio.setMuted(true);
    expect(audio.isMuted()).toBe(true);
    expect(gainNode.gain.value).toBe(0);
    audio.setMuted(false);
    expect(audio.isMuted()).toBe(false);
    expect(gainNode.gain.value).toBe(0.5);

    // Non-finite master volume must be ignored instead of poisoning gain with NaN
    audio.setMasterVolume(Number.NaN);
    audio.setMasterVolume(Number.POSITIVE_INFINITY);
    expect(gainNode.gain.value).toBe(0.5);

    // Second unlock succeeds cleanly
    await expect(audio.unlock()).resolves.toBeUndefined();
    expect(resumeMock).toHaveBeenCalledTimes(2);

    audio.dispose();
  });

  it('computes accurate weapon reload animation duration and enables vertical scrolling on short viewports', () => {
    expect(computeReloadAnimDuration('glock')).toBe(2.1);
    expect(computeReloadAnimDuration('awp')).toBe(3.3);
    expect(computeReloadAnimDuration('knife')).toBe(2.2);
    expect(computeReloadAnimDuration(undefined)).toBe(2.2);

    expect(HUD_CSS).toContain('#cs-lobby');
    expect(HUD_CSS).toContain('overflow-y: auto');
    expect(HUD_CSS).toContain('max-height: 92vh');
  });

  it('computes dynamic Buy Menu equipment pricing and owned/full disabled states accurately', () => {
    const baseWeapons = {
      2: { id: 'usp' as const, ammoInMag: 12, ammoReserve: 100 },
    };

    // Full Kevlar without helmet -> helmet upgrade is $350 (matches MatchEngine)
    expect(
      getEffectiveBuyEntryPrice(
        { kind: 'equipment', price: 1000, equipId: 'kevlarHelmet' },
        { armor: 100, hasHelmet: false, hasDefuseKit: false, weapons: baseWeapons }
      )
    ).toEqual({ price: 350, disabledReason: null });

    // Damaged Kevlar with existing helmet -> replenish is $650
    expect(
      getEffectiveBuyEntryPrice(
        { kind: 'equipment', price: 1000, equipId: 'kevlarHelmet' },
        { armor: 65, hasHelmet: true, hasDefuseKit: false, weapons: baseWeapons }
      )
    ).toEqual({ price: 650, disabledReason: null });

    // Full Kevlar + Helmet -> OWNED
    expect(
      getEffectiveBuyEntryPrice(
        { kind: 'equipment', price: 1000, equipId: 'kevlarHelmet' },
        { armor: 100, hasHelmet: true, hasDefuseKit: true, weapons: baseWeapons }
      )
    ).toEqual({ price: 1000, disabledReason: 'OWNED' });

    // Full ammo -> FULL; partial reserve -> enabled
    expect(
      getEffectiveBuyEntryPrice(
        { kind: 'equipment', price: 0, equipId: 'ammo' },
        { armor: 0, hasHelmet: false, hasDefuseKit: false, weapons: baseWeapons }
      )
    ).toEqual({ price: 0, disabledReason: 'FULL' });

    expect(
      getEffectiveBuyEntryPrice(
        { kind: 'equipment', price: 0, equipId: 'ammo' },
        {
          armor: 0,
          hasHelmet: false,
          hasDefuseKit: false,
          weapons: { 2: { id: 'usp', ammoInMag: 12, ammoReserve: 50 } },
        }
      )
    ).toEqual({ price: 0, disabledReason: null });

    // Already-owned full-ammo weapon -> OWNED; partially spent weapon -> re-buyable
    expect(
      getEffectiveBuyEntryPrice(
        { kind: 'weapon', price: 3100, weaponId: 'm4a1' },
        {
          armor: 0,
          hasHelmet: false,
          hasDefuseKit: false,
          weapons: { 1: { id: 'm4a1', ammoInMag: 30, ammoReserve: 90 } },
        }
      )
    ).toEqual({ price: 3100, disabledReason: 'OWNED' });

    expect(
      getEffectiveBuyEntryPrice(
        { kind: 'weapon', price: 3100, weaponId: 'm4a1' },
        {
          armor: 0,
          hasHelmet: false,
          hasDefuseKit: false,
          weapons: { 1: { id: 'm4a1', ammoInMag: 20, ammoReserve: 90 } },
        }
      )
    ).toEqual({ price: 3100, disabledReason: null });
  });
});
