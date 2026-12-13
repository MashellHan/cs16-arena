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

  constructor(private canvas: HTMLCanvasElement, private callbacks: InputCallbacks) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    if (open) {
      this.mouseFire = false;
      this.mouseAltFire = false;
    }
  }

  setLookAngles(yaw: number, pitch: number): void {
    this.yaw = yaw;
    this.pitch = Math.max(-1.48, Math.min(1.48, pitch));
  }

  applyRecoil(pitchDelta: number, yawDelta: number): void {
    this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch + pitchDelta));
    this.yaw += yawDelta;
  }

  requestPointerLock(): void {
    this.callbacks.onUnlockAudio();
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        void (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined);
      } catch {
        // Ignore pointer lock rejection in automated/headless environments
      }
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  setSensitivity(sens: number): void {
    this.sensitivity = sens;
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

  private onKeyDown = (e: KeyboardEvent): void => {
    this.callbacks.onUnlockAudio();
    this.keys.add(e.code);

    if (e.code === 'Tab') {
      e.preventDefault();
      this.callbacks.onScoreboardChange(true);
      return;
    }
    if (e.code === 'KeyB') {
      e.preventDefault();
      this.callbacks.onToggleBuyMenu();
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      this.callbacks.onTogglePauseMenu();
      return;
    }
    if (this.menuOpen) return;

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
    this.yaw -= e.movementX * this.sensitivity;
    this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch - e.movementY * this.sensitivity));
  };

  private onMouseDown = (e: MouseEvent): void => {
    this.callbacks.onUnlockAudio();
    if (this.menuOpen) return;
    if (!this.pointerLocked && e.target === this.canvas) {
      this.requestPointerLock();
    }
    if (e.button === 0) this.mouseFire = true;
    if (e.button === 2) this.mouseAltFire = true;
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseFire = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.menuOpen || !this.pointerLocked) return;
    if (e.deltaY > 0) this.callbacks.onCycleSlot(1);
    else if (e.deltaY < 0) this.callbacks.onCycleSlot(-1);
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }
}
