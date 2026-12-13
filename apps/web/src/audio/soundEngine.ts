import { AudioPort, SoundEvent, SoundEventType, Vec3 } from '@cs16/shared';

export class SynthAudioEngine implements AudioPort {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private volume = 0.65;
  private lastRadioAt = 0;

  async unlock(): Promise<void> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffers();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  private buildNoiseBuffers(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const len = sr * 2;

    const white = this.ctx.createBuffer(1, len, sr);
    const wData = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = white;

    const brown = this.ctx.createBuffer(1, len, sr);
    const bData = brown.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * w) / 1.04;
      bData[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
    }
    this.brownNoiseBuffer = brown;
  }

  setMasterVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  play(event: SoundEvent, listenerPos?: Vec3, listenerYaw?: number): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const spatial = this.computeSpatial(event, listenerPos, listenerYaw);
    if (spatial.gain <= 0.01) return;

    const out = this.createSpatialOutput(spatial.gain, spatial.pan);
    const now = this.ctx.currentTime;
    const type = event.type;

    switch (type) {
      case 'shoot_usp':
        this.playNoiseBurst(now, 0.09, 1400, 'bandpass', 1.2, 0.55, out);
        this.playTone(now, 'triangle', 240, 62, 0.08, 0.45, out);
        break;

      case 'shoot_usp_silenced':
        this.playNoiseBurst(now, 0.065, 2200, 'bandpass', 2.4, 0.28, out);
        this.playTone(now, 'sine', 360, 110, 0.05, 0.2, out);
        break;

      case 'shoot_glock':
        this.playNoiseBurst(now, 0.08, 1750, 'bandpass', 1.4, 0.46, out);
        this.playTone(now, 'sawtooth', 290, 75, 0.07, 0.3, out);
        break;

      case 'shoot_deagle':
        this.playNoiseBurst(now, 0.22, 1150, 'lowpass', 0.8, 0.9, out);
        this.playTone(now, 'sawtooth', 195, 38, 0.17, 0.72, out);
        this.playTone(now, 'sine', 95, 32, 0.2, 0.65, out);
        break;

      case 'shoot_mp5':
        this.playNoiseBurst(now, 0.07, 1650, 'bandpass', 1.3, 0.48, out);
        this.playTone(now, 'triangle', 210, 78, 0.06, 0.35, out);
        break;

      case 'shoot_ak47':
        this.playNoiseBurst(now, 0.16, 1250, 'lowpass', 0.9, 0.85, out);
        this.playTone(now, 'sawtooth', 168, 44, 0.13, 0.65, out);
        this.playNoiseBurst(now + 0.01, 0.12, 2600, 'bandpass', 1.0, 0.35, out);
        break;

      case 'shoot_m4a1':
        this.playNoiseBurst(now, 0.13, 1850, 'bandpass', 1.0, 0.72, out);
        this.playTone(now, 'sawtooth', 225, 58, 0.1, 0.48, out);
        break;

      case 'shoot_m4a1_silenced':
        this.playNoiseBurst(now, 0.075, 2100, 'bandpass', 2.2, 0.26, out);
        this.playTone(now, 'sine', 280, 95, 0.055, 0.22, out);
        break;

      case 'shoot_awp':
        this.playNoiseBurst(now, 0.38, 920, 'lowpass', 0.7, 1.0, out);
        this.playTone(now, 'sawtooth', 145, 28, 0.28, 0.85, out);
        this.playNoiseBurst(now + 0.04, 0.32, 420, 'lowpass', 0.6, 0.55, out);
        // Bolt-action cycle click-clack
        this.playTone(now + 0.42, 'square', 920, 420, 0.035, 0.12, out);
        this.playTone(now + 0.54, 'square', 1180, 560, 0.04, 0.12, out);
        break;

      case 'knife_slash':
        this.playNoiseBurst(now, 0.11, 2400, 'highpass', 1.5, 0.32, out);
        this.playTone(now, 'sine', 540, 180, 0.09, 0.12, out);
        break;

      case 'reload':
        this.playTone(now, 'square', 680, 320, 0.04, 0.16, out);
        this.playNoiseBurst(now + 0.02, 0.05, 1900, 'bandpass', 2.0, 0.18, out);
        this.playTone(now + 0.46, 'square', 840, 460, 0.045, 0.18, out);
        this.playNoiseBurst(now + 0.48, 0.06, 2200, 'bandpass', 1.8, 0.2, out);
        break;

      case 'dryfire':
        this.playTone(now, 'square', 1450, 900, 0.022, 0.18, out);
        break;

      case 'scope':
        this.playTone(now, 'triangle', 1200, 740, 0.035, 0.2, out);
        break;

      case 'footstep_sand': {
        const pitchJitter = 0.88 + Math.random() * 0.24;
        this.playNoiseBurst(now, 0.065, 680 * pitchJitter, 'bandpass', 1.2, 0.24, out);
        this.playTone(now, 'sine', 110 * pitchJitter, 55, 0.05, 0.12, out);
        break;
      }

      case 'hit_flesh':
        this.playNoiseBurst(now, 0.07, 520, 'lowpass', 1.0, 0.4, out);
        this.playTone(now, 'sine', 140, 55, 0.06, 0.32, out);
        break;

      case 'hit_headshot':
        // Classic CS 1.6 metallic helmet dink!
        this.playTone(now, 'triangle', 2350, 1780, 0.13, 0.48, out);
        this.playTone(now, 'sine', 3420, 2600, 0.11, 0.34, out);
        this.playNoiseBurst(now, 0.05, 1800, 'bandpass', 1.5, 0.35, out);
        break;

      case 'bomb_beep':
        this.playTone(now, 'sine', 1420, 1420, 0.09, 0.36, out);
        this.playTone(now, 'triangle', 2840, 2840, 0.07, 0.1, out);
        break;

      case 'bomb_plant':
        this.playTone(now, 'square', 1050, 1050, 0.04, 0.22, out);
        this.playTone(now + 0.08, 'square', 1320, 1320, 0.05, 0.22, out);
        this.playNoiseBurst(now + 0.14, 0.09, 400, 'lowpass', 1.0, 0.3, out);
        break;

      case 'bomb_defuse_start':
        this.playTone(now, 'triangle', 920, 1350, 0.08, 0.22, out);
        break;

      case 'bomb_defused':
        this.playTone(now, 'triangle', 660, 660, 0.08, 0.25, out);
        this.playTone(now + 0.1, 'triangle', 880, 880, 0.14, 0.28, out);
        break;

      case 'bomb_explode':
        this.playExplosion(now, 1.45, 1.0, out);
        break;

      case 'grenade_explode':
        this.playExplosion(now, 0.85, 0.9, out);
        break;

      case 'flash_ring':
        this.playNoiseBurst(now, 0.18, 1200, 'lowpass', 0.8, 0.65, out);
        this.playTone(now + 0.02, 'sine', 3650, 3520, 2.2, 0.24, out);
        break;

      case 'smoke_hiss':
        this.playNoiseBurst(now, 1.15, 2900, 'highpass', 0.7, 0.36, out);
        break;

      case 'buy_item':
        this.playTone(now, 'triangle', 980, 1460, 0.05, 0.22, out);
        this.playTone(now + 0.055, 'square', 520, 340, 0.04, 0.16, out);
        break;

      case 'radio_fire_in_the_hole':
      case 'radio_bomb_planted':
      case 'radio_ct_win':
      case 'radio_t_win':
      case 'radio_bomb_defused':
        this.playRadioCallout(type, now, out);
        break;
    }
  }

  private computeSpatial(
    event: SoundEvent,
    listenerPos?: Vec3,
    listenerYaw?: number
  ): { gain: number; pan: number } {
    const baseVol = event.volume ?? 0.85;
    if (!event.position || !listenerPos) {
      return { gain: baseVol, pan: 0 };
    }

    const dx = event.position.x - listenerPos.x;
    const dy = event.position.y - listenerPos.y;
    const dz = event.position.z - listenerPos.z;
    const dist = event.distance ?? Math.hypot(dx, dy, dz);

    const maxRange = event.type === 'bomb_explode' ? 140 : 85;
    if (dist > maxRange) return { gain: 0, pan: 0 };

    const atten = 1 / (1 + dist * 0.085);
    const gain = baseVol * Math.min(1, atten);

    let pan = 0;
    if (listenerYaw !== undefined && dist > 0.3) {
      const rightX = Math.cos(listenerYaw);
      const rightZ = -Math.sin(listenerYaw);
      const horizLen = Math.hypot(dx, dz) || 1;
      pan = Math.max(-0.9, Math.min(0.9, (dx * rightX + dz * rightZ) / horizLen));
    }

    return { gain, pan };
  }

  private createSpatialOutput(gainVal: number, panVal: number): AudioNode {
    const ctx = this.ctx!;
    const gainNode = ctx.createGain();
    gainNode.gain.value = gainVal;

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = panVal;
      gainNode.connect(panner);
      panner.connect(this.masterGain!);
    } else {
      gainNode.connect(this.masterGain!);
    }
    return gainNode;
  }

  private playTone(
    startTime: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
    dest: AudioNode
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }

    g.gain.setValueAtTime(Math.max(0.0001, peakGain), startTime);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoiseBurst(
    startTime: number,
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    q: number,
    peakGain: number,
    dest: AudioNode,
    useBrown = false
  ): void {
    const ctx = this.ctx!;
    const buf = useBrown ? this.brownNoiseBuffer : this.whiteNoiseBuffer;
    if (!buf) return;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, peakGain), startTime);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);

    src.start(startTime, Math.random() * 0.5);
    src.stop(startTime + duration + 0.02);
  }

  private playExplosion(startTime: number, duration: number, intensity: number, dest: AudioNode): void {
    this.playTone(startTime, 'sine', 95, 22, duration * 0.7, 0.9 * intensity, dest);
    this.playNoiseBurst(startTime, duration, 480, 'lowpass', 0.7, 0.95 * intensity, dest, true);
    this.playNoiseBurst(startTime + 0.02, duration * 0.55, 1600, 'bandpass', 0.8, 0.6 * intensity, dest);
  }

  private playRadioCallout(type: SoundEventType, now: number, dest: AudioNode): void {
    // Walkie-talkie squelch beep
    this.playNoiseBurst(now, 0.045, 2400, 'bandpass', 2.0, 0.16, dest);
    this.playTone(now + 0.04, 'sine', 1580, 1580, 0.04, 0.18, dest);

    const phraseMap: Partial<Record<SoundEventType, string>> = {
      radio_fire_in_the_hole: 'Fire in the hole!',
      radio_bomb_planted: 'The bomb has been planted.',
      radio_ct_win: 'Counter-Terrorists win!',
      radio_t_win: 'Terrorists win!',
      radio_bomb_defused: 'The bomb has been defused.',
    };
    const phrase = phraseMap[type];
    if (!phrase) return;

    const perfNow = performance.now();
    if (perfNow - this.lastRadioAt < 650) return;
    this.lastRadioAt = perfNow;

    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
        const synth = window.speechSynthesis;
        if (synth.speaking) synth.cancel();
        const utt = new SpeechSynthesisUtterance(phrase);
        utt.lang = 'en-US';
        utt.rate = 1.12;
        utt.pitch = 0.88;
        utt.volume = Math.min(1, this.volume * 0.85);
        synth.speak(utt);
        return;
      }
    } catch {
      // Fallback radio cadence if speechSynthesis unavailable
    }

    this.playTone(now + 0.12, 'triangle', 740, 620, 0.09, 0.14, dest);
    this.playTone(now + 0.24, 'triangle', 860, 720, 0.11, 0.14, dest);
  }

  dispose(): void {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.whiteNoiseBuffer = null;
      this.brownNoiseBuffer = null;
    }
  }
}
