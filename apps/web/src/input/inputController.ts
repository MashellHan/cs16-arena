import { PlayerInputState } from '@cs16/shared';

export interface InputCallbacks {
  onSelectSlot: (slot: 1 | 2 | 3 | 4 | 5) => void;
  onQuickSwitch: () => void;
  onCycleSlot: (delta: number) => void;
  onToggleBuyMenu: () => void;
  onScoreboardChange: (open: boolean) => void;
  onTogglePauseMenu: () => void;
  onUnlockAudio: () => void;
}

type WebkitDocument = Document & {
  webkitPointerLockElement?: Element | null;
  webkitExitPointerLock?: () => void;
};

type WebkitCanvas = HTMLCanvasElement & {
  webkitRequestPointerLock?: () => void;
};

export class InputController {
  private keys = new Set<string>();
  private yaw = Math.PI;
  private pitch = 0;
  private mouseFire = false;
  private mouseAltFire = false;
  private reloadQueued = false;
  private pointerLocked = false;
  private sensitivity = 0.0022;
  private menuOpen = true;

  // macOS WKWebView & trackpad smoothing state
  private lockWarmupEvents = 0;
  private wheelAccum = 0;
  private lastWheelAt = 0;

  constructor(private canvas: HTMLCanvasElement, private callbacks: InputCallbacks) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('webkitpointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
  }

  setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    if (open) {
      this.keys.clear();
      this.mouseFire = false;
      this.mouseAltFire = false;
      this.reloadQueued = false;
      this.wheelAccum = 0;
    }
  }

  setLookAngles(yaw: number, pitch: number): void {
    if (Number.isFinite(yaw)) {
      this.yaw = yaw;
    }
    if (Number.isFinite(pitch)) {
      this.pitch = Math.max(-1.48, Math.min(1.48, pitch));
    }
  }

  applyRecoil(pitchDelta: number, yawDelta: number): void {
    if (Number.isFinite(pitchDelta)) {
      this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch + pitchDelta));
    }
    if (Number.isFinite(yawDelta)) {
      this.yaw += yawDelta;
    }
  }

  requestPointerLock(): void {
    this.callbacks.onUnlockAudio();
    const doc = document as WebkitDocument;
    const lockedEl = document.pointerLockElement ?? doc.webkitPointerLockElement;
    if (lockedEl === this.canvas) return;

    const el = this.canvas as WebkitCanvas;
    const req = el.requestPointerLock ?? el.webkitRequestPointerLock;
    if (!req) return;

    try {
      const maybePromise = req.call(el) as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Ignore pointer lock rejection in automated/headless/WKWebView transitions
        });
      }
    } catch {
      // Ignore pointer lock errors
    }
  }

  exitPointerLock(): void {
    const doc = document as WebkitDocument;
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    } else if (doc.webkitPointerLockElement && doc.webkitExitPointerLock) {
      try {
        doc.webkitExitPointerLock();
      } catch {
        // Ignore
      }
    }
  }

  isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  setSensitivity(sens: number): void {
    if (!Number.isFinite(sens)) return;
    this.sensitivity = Math.max(0.0004, Math.min(0.01, sens));
  }

  getInputState(): PlayerInputState {
    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const reload = this.reloadQueued;
    this.reloadQueued = false;
    const alt = this.mouseAltFire;
    this.mouseAltFire = false;

    return {
      forward: this.menuOpen ? 0 : forward,
      strafe: this.menuOpen ? 0 : strafe,
      jump: !this.menuOpen && this.keys.has('Space'),
      crouch: !this.menuOpen && (this.keys.has('ControlLeft') || this.keys.has('ControlRight')),
      walk: !this.menuOpen && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')),
      fire: !this.menuOpen && this.mouseFire,
      altFire: !this.menuOpen && alt,
      reload: !this.menuOpen && reload,
      use: !this.menuOpen && this.keys.has('KeyE'),
      yaw: this.yaw,
      pitch: this.pitch,
    };
  }

  private isFormElement(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.callbacks.onUnlockAudio();
    if (this.isFormElement(e.target)) return;

    this.keys.add(e.code);

    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) this.callbacks.onScoreboardChange(true);
      return;
    }
    if (e.code === 'KeyB') {
      e.preventDefault();
      if (!e.repeat) this.callbacks.onToggleBuyMenu();
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) this.callbacks.onTogglePauseMenu();
      return;
    }

    if (this.menuOpen) return;

    if (
      e.code === 'Space' ||
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'KeyR' ||
      e.code === 'KeyE' ||
      e.code === 'KeyQ'
    ) {
      e.preventDefault();
    }

    if (e.repeat) return;

    if (e.code === 'Digit1') this.callbacks.onSelectSlot(1);
    else if (e.code === 'Digit2') this.callbacks.onSelectSlot(2);
    else if (e.code === 'Digit3') this.callbacks.onSelectSlot(3);
    else if (e.code === 'Digit4') this.callbacks.onSelectSlot(4);
    else if (e.code === 'Digit5') this.callbacks.onSelectSlot(5);
    else if (e.code === 'KeyQ') this.callbacks.onQuickSwitch();
    else if (e.code === 'KeyR') this.reloadQueued = true;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Tab') {
      this.callbacks.onScoreboardChange(false);
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked || this.menuOpen) return;

    const rawDx = e.movementX;
    const rawDy = e.movementY;
    const dx = Number.isFinite(rawDx) ? rawDx : 0;
    const dy = Number.isFinite(rawDy) ? rawDy : 0;

    // Filter macOS WKWebView / browser initial pointer-lock jump spikes
    if (this.lockWarmupEvents > 0) {
      this.lockWarmupEvents--;
      if (Math.abs(dx) > 120 || Math.abs(dy) > 120) return;
    }

    const clampedDx = Math.max(-220, Math.min(220, dx));
    const clampedDy = Math.max(-220, Math.min(220, dy));

    this.yaw -= clampedDx * this.sensitivity;
    this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch - clampedDy * this.sensitivity));
  };

  private onMouseDown = (e: MouseEvent): void => {
    this.callbacks.onUnlockAudio();
    if (this.menuOpen) return;
    if (!this.pointerLocked && e.target === this.canvas) {
      this.requestPointerLock();
    }
    if (e.button === 0) this.mouseFire = true;
    if (e.button === 2) {
      e.preventDefault();
      this.mouseAltFire = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseFire = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.menuOpen || !this.pointerLocked) return;
    if (!Number.isFinite(e.deltaY) || e.deltaY === 0) return;
    const now = performance.now();
    if (now - this.lastWheelAt < 90) return;

    this.wheelAccum += e.deltaY;
    if (Math.abs(this.wheelAccum) >= 36) {
      const dir = this.wheelAccum > 0 ? 1 : -1;
      this.wheelAccum = 0;
      this.lastWheelAt = now;
      this.callbacks.onCycleSlot(dir);
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.mouseFire = false;
    this.mouseAltFire = false;
    this.reloadQueued = false;
    this.wheelAccum = 0;
    this.callbacks.onScoreboardChange(false);
  };

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.onWindowBlur();
    }
  };

  private onPointerLockChange = (): void => {
    const doc = document as WebkitDocument;
    const locked = (document.pointerLockElement ?? doc.webkitPointerLockElement) === this.canvas;
    if (locked && !this.pointerLocked) {
      this.lockWarmupEvents = 2;
    }
    if (!locked) {
      this.keys.clear();
      this.mouseFire = false;
      this.mouseAltFire = false;
      this.reloadQueued = false;
      this.wheelAccum = 0;
      this.callbacks.onScoreboardChange(false);
    }
    this.pointerLocked = locked;
  };

  private onPointerLockError = (): void => {
    this.pointerLocked = false;
  };

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('webkitpointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
  }
}
