import { AudioPort, SoundEvent, SoundEventType, Vec3 } from '@cs16/shared';

export class SynthAudioEngine implements AudioPort {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private spatialBuses = new WeakMap<AudioNode, { count: number; cleanup: () => void }>();
  private volume = 0.68;
  private muted = false;
  private lastRadioAt = 0;

  async unlock(): Promise<void> {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.buildNoiseBuffers();
      }
      if (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') {
        await this.ctx.resume();
      }
    } catch {
      // Ignore autoplay policy or interrupted audio resume failures until next user gesture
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
    if (!Number.isFinite(volume)) return;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
    if (this.muted) {
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(event: SoundEvent, listenerPos?: Vec3, listenerYaw?: number): void {
    if (this.muted || this.volume <= 0) return;
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const spatial = this.computeSpatial(event, listenerPos, listenerYaw);
    if (spatial.gain <= 0.01) return;

    const out = this.createSpatialOutput(spatial.gain, spatial.pan);
    const now = this.ctx.currentTime;
    const type = event.type;

    switch (type) {
      case 'shoot_usp':
        this.playNoiseBurst(now, 0.095, 1600, 'bandpass', 1.1, 0.58, out);
        this.playTone(now, 'triangle', 260, 62, 0.08, 0.45, out);
        this.playTone(now + 0.012, 'square', 1100, 520, 0.025, 0.12, out);
        break;

      case 'shoot_usp_silenced':
        // Iconic CS 1.6 USP-S crisp muffled thwip
        this.playNoiseBurst(now, 0.058, 2400, 'bandpass', 2.4, 0.28, out);
        this.playTone(now, 'sine', 380, 125, 0.045, 0.22, out);
        this.playTone(now + 0.008, 'triangle', 980, 440, 0.02, 0.08, out);
        break;

      case 'shoot_glock':
        this.playNoiseBurst(now, 0.085, 1850, 'bandpass', 1.3, 0.5, out);
        this.playTone(now, 'sawtooth', 310, 76, 0.075, 0.32, out);
        this.playTone(now + 0.01, 'square', 1240, 620, 0.02, 0.09, out);
        break;

      case 'shoot_deagle':
        // Heavy .50 AE hand-cannon punch + desert canyon echo
        this.playNoiseBurst(now, 0.24, 1200, 'lowpass', 0.85, 0.92, out);
        this.playTone(now, 'sawtooth', 210, 38, 0.18, 0.75, out);
        this.playTone(now, 'sine', 105, 30, 0.22, 0.72, out);
        this.playNoiseBurst(now + 0.09, 0.18, 720, 'bandpass', 0.7, 0.16, out);
        break;

      case 'shoot_mp5':
        this.playNoiseBurst(now, 0.072, 1750, 'bandpass', 1.3, 0.5, out);
        this.playTone(now, 'triangle', 220, 82, 0.06, 0.36, out);
        this.playTone(now + 0.008, 'square', 980, 480, 0.018, 0.08, out);
        break;

      case 'shoot_ak47':
        // Heavy 7.62x39 bark + bolt clack + desert canyon tail
        this.playNoiseBurst(now, 0.17, 1320, 'lowpass', 0.9, 0.88, out);
        this.playTone(now, 'sawtooth', 175, 42, 0.14, 0.68, out);
        this.playNoiseBurst(now + 0.01, 0.12, 2750, 'bandpass', 1.0, 0.38, out);
        this.playTone(now + 0.015, 'square', 1120, 460, 0.024, 0.12, out);
        this.playNoiseBurst(now + 0.085, 0.16, 680, 'lowpass', 0.7, 0.14, out);
        break;

      case 'shoot_m4a1':
        this.playNoiseBurst(now, 0.14, 1950, 'bandpass', 1.0, 0.75, out);
        this.playTone(now, 'sawtooth', 235, 58, 0.105, 0.5, out);
        this.playTone(now + 0.012, 'square', 1280, 580, 0.02, 0.1, out);
        this.playNoiseBurst(now + 0.08, 0.14, 780, 'lowpass', 0.8, 0.12, out);
        break;

      case 'shoot_m4a1_silenced':
        // Classic CS 1.6 M4A1-S punchy muffled snap
        this.playNoiseBurst(now, 0.075, 2150, 'bandpass', 2.2, 0.28, out);
        this.playTone(now, 'sine', 295, 95, 0.055, 0.24, out);
        this.playTone(now + 0.01, 'triangle', 840, 380, 0.022, 0.08, out);
        break;

      case 'shoot_awp':
        // Thunderous .338 magnum blast + reverb tail + crisp bolt-action cycle
        this.playNoiseBurst(now, 0.42, 960, 'lowpass', 0.7, 1.0, out);
        this.playTone(now, 'sawtooth', 150, 26, 0.3, 0.88, out);
        this.playTone(now, 'sine', 88, 24, 0.34, 0.82, out);
        this.playNoiseBurst(now + 0.09, 0.36, 480, 'lowpass', 0.6, 0.35, out);
        // Bolt-action cycle
        this.playTone(now + 0.44, 'square', 940, 440, 0.035, 0.14, out);
        this.playNoiseBurst(now + 0.45, 0.045, 2400, 'bandpass', 1.8, 0.12, out);
        this.playTone(now + 0.57, 'square', 1220, 580, 0.04, 0.14, out);
        break;

      case 'knife_slash':
        this.playNoiseBurst(now, 0.11, 2500, 'highpass', 1.5, 0.34, out);
        this.playTone(now, 'sine', 560, 180, 0.09, 0.12, out);
        break;

      case 'reload':
        this.playTone(now, 'square', 720, 340, 0.04, 0.18, out);
        this.playNoiseBurst(now + 0.02, 0.05, 2000, 'bandpass', 2.0, 0.2, out);
        this.playTone(now + 0.48, 'square', 880, 480, 0.048, 0.2, out);
        this.playNoiseBurst(now + 0.5, 0.06, 2300, 'bandpass', 1.8, 0.22, out);
        break;

      case 'dryfire':
        this.playTone(now, 'square', 1480, 920, 0.024, 0.18, out);
        break;

      case 'scope':
        this.playTone(now, 'triangle', 1250, 760, 0.035, 0.22, out);
        break;

      case 'footstep_sand':
        this.playMaterialFootstep(now, event.position, out);
        break;

      case 'hit_flesh':
        this.playNoiseBurst(now, 0.07, 520, 'lowpass', 1.0, 0.42, out);
        this.playTone(now, 'sine', 145, 55, 0.06, 0.34, out);
        break;

      case 'hit_headshot':
        this.playTone(now, 'triangle', 2400, 1820, 0.13, 0.52, out);
        this.playTone(now, 'sine', 3480, 2650, 0.11, 0.36, out);
        this.playNoiseBurst(now, 0.05, 1850, 'bandpass', 1.5, 0.36, out);
        break;

      case 'bomb_beep':
        this.playTone(now, 'sine', 1480, 1480, 0.09, 0.38, out);
        this.playTone(now, 'triangle', 2960, 2960, 0.07, 0.12, out);
        break;

      case 'bomb_plant':
        this.playTone(now, 'square', 1050, 1050, 0.04, 0.22, out);
        this.playTone(now + 0.08, 'square', 1320, 1320, 0.05, 0.22, out);
        this.playNoiseBurst(now + 0.14, 0.09, 400, 'lowpass', 1.0, 0.3, out);
        break;

      case 'bomb_defuse_start':
        this.playTone(now, 'triangle', 920, 1350, 0.08, 0.24, out);
        break;

      case 'bomb_defused':
        this.playTone(now, 'triangle', 660, 660, 0.08, 0.26, out);
        this.playTone(now + 0.1, 'triangle', 880, 880, 0.14, 0.28, out);
        break;

      case 'bomb_explode':
        this.playExplosion(now, 1.5, 1.0, out);
        break;

      case 'grenade_explode':
        this.playExplosion(now, 0.88, 0.92, out);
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

    const bus = this.spatialBuses.get(out);
    if (bus && bus.count === 0) {
      this.spatialBuses.delete(out);
      bus.cleanup();
    }
  }

  private playMaterialFootstep(now: number, pos: Vec3 | undefined, out: AudioNode): void {
    const jitter = 0.88 + Math.random() * 0.24;
    const inTunnelOrHouse =
      pos &&
      ((pos.x >= -52 && pos.x <= -24 && pos.z >= -18 && pos.z <= 35) ||
        (pos.x >= 20 && pos.x <= 42 && pos.z >= 22 && pos.z <= 36));
    const onWoodOrPlatform =
      pos &&
      ((pos.x >= 10 && pos.x <= 17 && pos.z >= -26 && pos.z <= 18) ||
        (pos.x >= 24 && pos.x <= 50 && pos.z >= -48 && pos.z <= -26));

    if (inTunnelOrHouse) {
      // Hard stone/concrete slab tap inside B tunnels or Long House
      this.playNoiseBurst(now, 0.045, 980 * jitter, 'bandpass', 1.6, 0.22, out);
      this.playTone(now, 'triangle', 165 * jitter, 72, 0.04, 0.14, out);
    } else if (onWoodOrPlatform) {
      // Crisp plank/stone step on Catwalk / A Site
      this.playNoiseBurst(now, 0.055, 780 * jitter, 'bandpass', 1.4, 0.24, out);
      this.playTone(now, 'sine', 135 * jitter, 65, 0.045, 0.16, out);
    } else {
      // Classic Dust2 sand/gravel crunch
      this.playNoiseBurst(now, 0.068, 660 * jitter, 'bandpass', 1.15, 0.25, out);
      this.playTone(now, 'sine', 105 * jitter, 52, 0.05, 0.12, out);
    }
  }

  private computeSpatial(
    event: SoundEvent,
    listenerPos?: Vec3,
    listenerYaw?: number
  ): { gain: number; pan: number } {
    const rawVol = event.volume ?? 0.85;
    const baseVol = Number.isFinite(rawVol) ? Math.max(0, Math.min(1.5, rawVol)) : 0.85;
    if (
      !event.position ||
      !listenerPos ||
      !Number.isFinite(event.position.x) ||
      !Number.isFinite(event.position.y) ||
      !Number.isFinite(event.position.z) ||
      !Number.isFinite(listenerPos.x) ||
      !Number.isFinite(listenerPos.y) ||
      !Number.isFinite(listenerPos.z)
    ) {
      return { gain: baseVol, pan: 0 };
    }

    const dx = event.position.x - listenerPos.x;
    const dy = event.position.y - listenerPos.y;
    const dz = event.position.z - listenerPos.z;
    const dist =
      event.distance !== undefined && Number.isFinite(event.distance) && event.distance >= 0
        ? event.distance
        : Math.hypot(dx, dy, dz);

    const maxRange = event.type === 'bomb_explode' ? 140 : 88;
    if (!Number.isFinite(dist) || dist > maxRange) return { gain: 0, pan: 0 };

    const atten = 1 / (1 + dist * 0.082);
    const gain = baseVol * Math.min(1, atten);

    let pan = 0;
    if (listenerYaw !== undefined && Number.isFinite(listenerYaw) && dist > 0.3) {
      const rightX = Math.cos(listenerYaw);
      const rightZ = -Math.sin(listenerYaw);
      const horizLen = Math.hypot(dx, dz) || 1;
      pan = Math.max(-0.92, Math.min(0.92, (dx * rightX + dz * rightZ) / horizLen));
    }

    return { gain, pan };
  }

  private createSpatialOutput(gainVal: number, panVal: number): AudioNode {
    const ctx = this.ctx!;
    const gainNode = ctx.createGain();
    gainNode.gain.value = Number.isFinite(gainVal) ? gainVal : 0;

    let panner: StereoPannerNode | null = null;
    if (typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.value = Number.isFinite(panVal) ? panVal : 0;
      gainNode.connect(panner);
      panner.connect(this.masterGain!);
    } else {
      gainNode.connect(this.masterGain!);
    }
    this.spatialBuses.set(gainNode, {
      count: 0,
      cleanup: () => {
        try {
          gainNode.disconnect?.();
          panner?.disconnect?.();
        } catch {
          // Ignore disconnect errors on torn-down contexts
        }
      },
    });
    return gainNode;
  }

  private attachNodeCleanup(
    source: { onended: ((ev: Event) => unknown) | null },
    nodes: Array<{ disconnect?: () => void }>,
    dest: AudioNode
  ): void {
    const bus = this.spatialBuses.get(dest);
    if (bus) bus.count += 1;
    source.onended = () => {
      for (const node of nodes) {
        try {
          node.disconnect?.();
        } catch {
          // Ignore already-disconnected nodes
        }
      }
      const activeBus = this.spatialBuses.get(dest);
      if (activeBus) {
        activeBus.count -= 1;
        if (activeBus.count <= 0) {
          this.spatialBuses.delete(dest);
          activeBus.cleanup();
        }
      }
    };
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
    this.attachNodeCleanup(osc, [osc, g], dest);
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
    this.attachNodeCleanup(src, [src, filter, g], dest);

    src.start(startTime, Math.random() * 0.5);
    src.stop(startTime + duration + 0.02);
  }

  private playExplosion(startTime: number, duration: number, intensity: number, dest: AudioNode): void {
    this.playTone(startTime, 'sine', 95, 22, duration * 0.7, 0.9 * intensity, dest);
    this.playNoiseBurst(startTime, duration, 480, 'lowpass', 0.7, 0.95 * intensity, dest, true);
    this.playNoiseBurst(startTime + 0.02, duration * 0.55, 1600, 'bandpass', 0.8, 0.6 * intensity, dest);
  }

  private playRadioCallout(type: SoundEventType, now: number, dest: AudioNode): void {
    this.playNoiseBurst(now, 0.045, 2400, 'bandpass', 2.0, 0.18, dest);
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
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined'
      ) {
        const synth = window.speechSynthesis;
        if (synth.speaking) synth.cancel();
        const utt = new SpeechSynthesisUtterance(phrase);
        utt.lang = 'en-US';
        utt.rate = 1.1;
        utt.pitch = 0.86;
        utt.volume = Math.min(1, this.volume * 0.85);
        synth.speak(utt);
        return;
      }
    } catch {
      // Fallback radio cadence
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
      try {
        void Promise.resolve(this.ctx.close()).catch(() => {});
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
      this.masterGain = null;
      this.whiteNoiseBuffer = null;
      this.brownNoiseBuffer = null;
    }
  }
}
