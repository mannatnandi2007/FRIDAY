import speedupSfxUrl from '../assets/audio/heart-beat-speeds-up.mp3';
import spatialImpactSfxUrl from '../assets/audio/spatial-single-heart-beat.mp3';

export interface SfxAnalysisSnapshot {
  active: boolean;
  isImpact: boolean;
  energy: number; // 0..1 overall RMS energy
  dominantFreqRatio: number; // 0..1 spectral centroid / wavelength driver
  freqBins: Uint8Array | null;
  timeWave: Uint8Array | null;
}

/**
 * Web Audio playback and real-time AnalyserNode engine for FRIDAY's
 * awakening SFX:
 *   1. heart-beat-speeds-up.mp3 (accelerating heartbeat buildup)
 *   2. spatial-single-heart-beat.mp3 (final impact on SYSTEM ONLINE)
 */
class HeartbeatAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;

  private speedupBuffer: AudioBuffer | null = null;
  private impactBuffer: AudioBuffer | null = null;
  private loadingPromise: Promise<void> | null = null;

  private activeSources: AudioBufferSourceNode[] = [];
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private timeWave: Uint8Array<ArrayBuffer> | null = null;

  private sequencePlaying = false;
  private impactWindowStart = 0;
  private impactWindowEnd = 0;
  private sequenceEnd = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.62;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeWave = new Uint8Array(this.analyser.fftSize);
    }
    return this.ctx;
  }

  async preload(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.speedupBuffer && this.impactBuffer) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      try {
        const [r1, r2] = await Promise.all([
          fetch(speedupSfxUrl),
          fetch(spatialImpactSfxUrl),
        ]);
        const [b1, b2] = await Promise.all([
          r1.arrayBuffer(),
          r2.arrayBuffer(),
        ]);
        const [d1, d2] = await Promise.all([
          ctx.decodeAudioData(b1),
          ctx.decodeAudioData(b2),
        ]);
        this.speedupBuffer = d1;
        this.impactBuffer = d2;
      } catch {
        // Keep buffers null on decode/network failure
      }
    })();

    return this.loadingPromise;
  }

  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.preload().catch(() => {});
    if ((ctx.state as AudioContextState) === 'running') return true;
    try {
      await Promise.race([
        ctx.resume(),
        new Promise<void>((resolve) => window.setTimeout(resolve, 140)),
      ]);
      return (ctx.state as AudioContextState) === 'running';
    } catch {
      return false;
    }
  }

  stopActive(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeSources = [];
    this.sequencePlaying = false;
  }

  /**
   * Plays heart-beat-speeds-up.mp3 for ~2.65s (accelerating cleanly into the climax),
   * followed immediately by spatial-single-heart-beat.mp3 (~0.75s impact).
   * Total sequence duration: ~3.4s.
   */
  async playInitializationSequence(muted: boolean): Promise<boolean> {
    this.stopActive();
    if (muted) return true;

    const unlocked = await this.unlock();
    await this.preload();

    const ctx = this.ctx;
    const masterGain = this.masterGain;
    if (!unlocked || !ctx || !masterGain || !this.speedupBuffer || !this.impactBuffer) {
      return false;
    }

    const now = ctx.currentTime;
    const speedupDuration = 2.65;
    const impactStart = now + speedupDuration - 0.04;
    const impactDuration = this.impactBuffer.duration || 0.72;

    // 1. Speeding-up heartbeat track (accelerating from 1.0x to 1.85x with clean fade-out)
    const speedupSrc = ctx.createBufferSource();
    speedupSrc.buffer = this.speedupBuffer;
    speedupSrc.playbackRate.setValueAtTime(1.0, now);
    speedupSrc.playbackRate.exponentialRampToValueAtTime(
      1.85,
      now + speedupDuration,
    );

    const speedupGain = ctx.createGain();
    speedupGain.gain.setValueAtTime(0.9, now);
    speedupGain.gain.setValueAtTime(0.95, now + speedupDuration - 0.18);
    speedupGain.gain.linearRampToValueAtTime(0.0001, now + speedupDuration);

    speedupSrc.connect(speedupGain);
    speedupGain.connect(masterGain);

    // 2. Spatial single heartbeat impact track
    const impactSrc = ctx.createBufferSource();
    impactSrc.buffer = this.impactBuffer;

    const impactGain = ctx.createGain();
    impactGain.gain.setValueAtTime(1.0, impactStart);

    impactSrc.connect(impactGain);
    impactGain.connect(masterGain);

    this.activeSources = [speedupSrc, impactSrc];
    this.sequencePlaying = true;
    this.impactWindowStart = impactStart;
    this.impactWindowEnd = impactStart + impactDuration;
    this.sequenceEnd = impactStart + impactDuration + 0.1;

    impactSrc.onended = () => {
      this.sequencePlaying = false;
    };

    speedupSrc.start(now, 0, speedupDuration * 1.45);
    speedupSrc.stop(now + speedupDuration + 0.02);
    impactSrc.start(impactStart);

    return true;
  }

  /**
   * Samples live Web Audio AnalyserNode frequency & waveform data while
   * the heartbeat SFX is playing so ParticleWave matches its frequency & wavelength.
   */
  sampleSfxAnalysis(): SfxAnalysisSnapshot {
    if (
      !this.sequencePlaying ||
      !this.ctx ||
      !this.analyser ||
      !this.freqBins ||
      !this.timeWave
    ) {
      return {
        active: false,
        isImpact: false,
        energy: 0,
        dominantFreqRatio: 0.3,
        freqBins: null,
        timeWave: null,
      };
    }

    const now = this.ctx.currentTime;
    if (now > this.sequenceEnd) {
      this.sequencePlaying = false;
      return {
        active: false,
        isImpact: false,
        energy: 0,
        dominantFreqRatio: 0.3,
        freqBins: null,
        timeWave: null,
      };
    }

    this.analyser.getByteFrequencyData(this.freqBins);
    this.analyser.getByteTimeDomainData(this.timeWave);

    let sumSq = 0;
    let weightedSum = 0;
    let magSum = 0;
    for (let i = 0; i < this.freqBins.length; i++) {
      const val = this.freqBins[i] / 255;
      sumSq += val * val;
      weightedSum += val * i;
      magSum += val;
    }
    const energy = Math.min(1, Math.sqrt(sumSq / this.freqBins.length) * 1.85);
    const centroid =
      magSum > 0.001 ? weightedSum / (magSum * (this.freqBins.length - 1)) : 0.2;

    const isImpact = now >= this.impactWindowStart && now <= this.impactWindowEnd;

    return {
      active: true,
      isImpact,
      energy,
      dominantFreqRatio: Math.min(1, Math.max(0.05, centroid)),
      freqBins: this.freqBins,
      timeWave: this.timeWave,
    };
  }

  dispose(): void {
    this.stopActive();
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.analyser = null;
    this.masterGain = null;
  }
}

export const heartbeatAudio = new HeartbeatAudioEngine();
