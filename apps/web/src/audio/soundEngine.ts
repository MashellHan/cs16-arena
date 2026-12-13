import { AudioPort, SoundEvent, Vec3 } from '@cs16/shared';

export class SynthAudioEngine implements AudioPort {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.6;

  async unlock(): Promise<void> {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  setMasterVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  play(event: SoundEvent, _listenerPos?: Vec3, _listenerYaw?: number): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const isShot = event.type.startsWith('shoot_');
    osc.type = isShot ? 'sawtooth' : event.type === 'bomb_beep' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(
      event.type === 'bomb_beep' ? 1320 : isShot ? 160 : 520,
      now
    );
    if (isShot) {
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    }

    const peak = (event.volume ?? 0.5) * (isShot ? 0.35 : 0.2);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isShot ? 0.11 : 0.08));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
