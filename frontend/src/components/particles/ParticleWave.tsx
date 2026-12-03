import { useEffect, useRef } from 'react';
import { heartbeatAudio } from '../../utils/heartbeatAudio';

export type ParticleWaveMode =
  | 'dormant'
  | 'initializing'
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'understand'
  | 'act'
  | 'evolve'
  | 'complete';

interface ParticleWaveProps {
  mode: ParticleWaveMode;
  resolvedTheme: 'dark' | 'light';
  audioLevel?: number;
  frequencyData?: Uint8Array | null;
  heartbeatProgress?: number; // 0..1 during Scene 02 heartbeat sequence
  scrollProgress?: number; // 0..1 continuous scroll influence
  className?: string;
}

interface Particle {
  u: number;
  layer: number;
  seedA: number;
  seedB: number;
  colorIdx: number;
  baseSize: number;
  // Persistent interpolated coordinates for smooth morphing between scenes
  x: number;
  y: number;
  alpha: number;
  r: number;
}

const DARK_PALETTE = [
  '255, 92, 141', // Stellar Strawberry #FF5C8D
  '115, 37, 83', // Pico Eggplant #732553
  '233, 216, 200', // Siesta Tan #E9D8C8
  '133, 163, 178', // Grauzone #85A3B2
];

const LIGHT_PALETTE = [
  '115, 37, 83', // Pico Eggplant #732553
  '255, 92, 141', // Stellar Strawberry #FF5C8D
  '30, 52, 66', // Blue Whale #1E3442
  '133, 163, 178', // Grauzone #85A3B2
];

export function ParticleWave({
  mode,
  resolvedTheme,
  audioLevel = 0,
  frequencyData = null,
  heartbeatProgress = 0,
  scrollProgress = 0,
  className = '',
}: ParticleWaveProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    mode,
    resolvedTheme,
    audioLevel,
    frequencyData,
    heartbeatProgress,
    scrollProgress,
  });
  stateRef.current = {
    mode,
    resolvedTheme,
    audioLevel,
    frequencyData,
    heartbeatProgress,
    scrollProgress,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: Particle[] = [];
    let isVisible = true;
    let rafId = 0;
    let phase = 0;
    let lastMode: ParticleWaveMode = stateRef.current.mode;
    let transitionBoost = 0;

    const buildParticles = (w: number, h: number) => {
      const count = w < 640 ? 144 : w < 1024 ? 220 : 288;
      const cx = w * 0.5;
      const cy = h * 0.5;

      particles = Array.from({ length: count }, (_, i) => {
        const u = i / (count - 1);
        const sA =
          Math.sin(i * 12.9898) * 43758.5453 -
          Math.floor(Math.sin(i * 12.9898) * 43758.5453);
        const sB =
          Math.cos(i * 78.233) * 19341.123 -
          Math.floor(Math.cos(i * 78.233) * 19341.123);
        return {
          u,
          layer: i % 3,
          seedA: sA,
          seedB: sB,
          colorIdx: i % 4,
          baseSize: 1.15 + (i % 3) * 0.65,
          x: cx + (u - 0.5) * w * 0.2,
          y: cy,
          alpha: 0.25,
          r: 1.5,
        };
      });
    };

    const resize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const nextW = Math.max(1, rect.width);
      const nextH = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(nextW * dpr);
      canvas.height = Math.floor(nextH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const needInit = particles.length === 0 || Math.abs(nextW - width) > 120;
      width = nextW;
      height = nextH;
      if (needInit) {
        buildParticles(width, height);
      }
    };

    resize();
    const resizeObs = new ResizeObserver(resize);
    resizeObs.observe(canvas);

    const interObs = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible && !prefersReduced && !rafId) {
          rafId = requestAnimationFrame(render);
        }
      },
      { threshold: 0.02 },
    );
    interObs.observe(canvas);

    const render = () => {
      rafId = 0;
      if (!isVisible && !prefersReduced) return;

      const {
        mode: currentMode,
        resolvedTheme: theme,
        audioLevel: level,
        frequencyData: freq,
        heartbeatProgress: hb,
        scrollProgress: sp,
      } = stateRef.current;

      if (currentMode !== lastMode) {
        lastMode = currentMode;
        transitionBoost = 1;
      } else {
        transitionBoost = Math.max(0, transitionBoost - 0.035);
      }

      phase +=
        currentMode === 'thinking'
          ? 0.044
          : currentMode === 'speaking'
            ? 0.048
            : currentMode === 'listening'
              ? 0.034
              : currentMode === 'act'
                ? 0.042
                : 0.02;

      ctx.clearRect(0, 0, width, height);
      const palette = theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
      const cx = width * 0.5;
      const cy = height * 0.5;
      const maxSpanX = width * 0.86;
      const maxAmpY = Math.min(height * 0.34, 120);

      // Live SFX analysis during heartbeat initialization
      const sfx =
        currentMode === 'initializing'
          ? heartbeatAudio.sampleSfxAnalysis()
          : null;

      // Fallback visual envelope when audio is muted/blocked
      let fallbackPulseBurst = 0;
      let fallbackImpact = 0;
      if (currentMode === 'initializing' && (!sfx || !sfx.active)) {
        const b1 = Math.exp(-Math.pow((hb - 0.14) / 0.05, 2));
        const b2 = Math.exp(-Math.pow((hb - 0.34) / 0.045, 2));
        const b3 = Math.exp(-Math.pow((hb - 0.51) / 0.04, 2));
        const b4 = Math.exp(-Math.pow((hb - 0.65) / 0.035, 2));
        fallbackImpact = Math.exp(-Math.pow((hb - 0.82) / 0.07, 2)) * 1.45;
        fallbackPulseBurst = Math.max(b1, b2, b3, b4, fallbackImpact);
      }

      const activeEnergy =
        sfx && sfx.active ? sfx.energy : fallbackPulseBurst;
      const isImpactActive =
        sfx && sfx.active ? sfx.isImpact : fallbackImpact > 0.35;

      const lerpFactor = prefersReduced
        ? 1
        : currentMode === 'initializing' || currentMode === 'listening'
          ? 0.36
          : 0.11;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const layerDepth = p.layer === 0 ? 1 : p.layer === 1 ? 0.72 : 0.48;
        const spreadX = (p.u - 0.5) * maxSpanX;

        let tx = cx + spreadX;
        let ty = cy;
        let tAlpha = 0.38 + layerDepth * 0.54;
        let tr = p.baseSize;

        if (currentMode === 'dormant') {
          const convergence = Math.min(1, sp * 5);
          tx = cx + spreadX * (0.28 + convergence * 0.22);
          ty =
            cy +
            Math.sin(p.u * 6 + phase * 0.5 + p.layer) * (8 + convergence * 12) +
            (p.seedA - 0.5) * (24 - convergence * 12);
          tAlpha = 0.16 + convergence * 0.22;
        } else if (currentMode === 'initializing') {
          if (sfx && sfx.active && sfx.freqBins && sfx.timeWave) {
            // Match particle wave frequency, wavelength, and amplitude directly to live SFX
            const binIdx = Math.min(
              sfx.freqBins.length - 1,
              Math.floor(p.u * sfx.freqBins.length * 0.65),
            );
            const waveIdx = Math.min(
              sfx.timeWave.length - 1,
              Math.floor(p.u * sfx.timeWave.length),
            );
            const binAmp = (sfx.freqBins[binIdx] || 0) / 255;
            const pcmSample = (sfx.timeWave[waveIdx] - 128) / 128;

            // Spatial frequency / wavelength scales dynamically with SFX spectral centroid
            const waveCycles = 5.5 + sfx.dominantFreqRatio * 14 + hb * 4;
            const spanScale = isImpactActive
              ? 0.96 + sfx.energy * 0.18
              : 0.22 + hb * 0.72 + sfx.energy * 0.14;
            const envelope = Math.sin(p.u * Math.PI);
            const amp =
              (isImpactActive ? 1.45 : 0.75) *
              maxAmpY *
              (0.18 + binAmp * 0.95 + sfx.energy * 0.6) *
              layerDepth;

            tx = cx + spreadX * spanScale;
            ty =
              cy +
              (Math.sin(p.u * waveCycles - phase * 1.5 + p.layer * 0.6) * amp +
                pcmSample * maxAmpY * (isImpactActive ? 0.85 : 0.45)) *
                (0.28 + envelope * 0.72);
            tAlpha = 0.45 + sfx.energy * 0.5 + (isImpactActive ? 0.2 : 0);
            tr =
              p.baseSize *
              (0.9 + binAmp * 0.65 + (isImpactActive ? sfx.energy * 0.85 : 0));
          } else {
            // Visual-only fallback synchronized to accelerating beat + impact timeline
            const waveCycles = 6 + hb * 11;
            const spanScale = 0.18 + hb * 0.78 + activeEnergy * 0.22;
            const envelope = Math.sin(p.u * Math.PI);
            const amp =
              maxAmpY * (0.2 + activeEnergy * (isImpactActive ? 1.35 : 0.85)) * layerDepth;
            tx = cx + spreadX * spanScale;
            ty =
              cy +
              Math.sin(p.u * waveCycles - phase * 1.4 + p.layer * 0.6) *
                amp *
                (0.3 + envelope * 0.7);
            tAlpha = 0.4 + activeEnergy * 0.55;
            tr = p.baseSize * (0.85 + activeEnergy * 0.75);
          }
        } else if (currentMode === 'understand') {
          const scatterAmp = 0.35 * (1 - Math.sin(phase * 0.5) * 0.3);
          const coherent =
            Math.sin(p.u * 8 - phase + p.layer * 0.65) *
            (maxAmpY * 0.56) *
            layerDepth;
          tx = cx + spreadX * (0.88 + (p.seedB - 0.5) * 0.1);
          ty = cy + coherent + (p.seedA - 0.5) * maxAmpY * 1.1 * scatterAmp;
        } else if (currentMode === 'thinking') {
          const lane = (p.layer - 1) * (maxAmpY * 0.48) * Math.sin(p.u * Math.PI);
          const branch =
            Math.sin(p.u * 14 + phase * 1.35 + p.layer * 1.8) * (maxAmpY * 0.34) +
            Math.cos(p.u * 7 - phase * 0.85) * (maxAmpY * 0.2);
          ty = cy + lane + branch * layerDepth;
        } else if (currentMode === 'act') {
          const flowU = (p.u + phase * 0.12) % 1;
          const funnel = 1 - flowU * 0.82;
          tx = cx + (flowU - 0.5) * maxSpanX;
          ty =
            cy +
            (p.layer - 1) * (maxAmpY * 0.44) * funnel +
            Math.sin(flowU * 10 - phase) * (maxAmpY * 0.26) * funnel;
          tAlpha = 0.35 + flowU * 0.6;
        } else if (currentMode === 'evolve') {
          const stableWave =
            Math.sin(p.u * 9 - phase + p.layer * 0.4) *
            (maxAmpY * 0.58) *
            layerDepth *
            Math.sin(p.u * Math.PI);
          ty = cy + stableWave + Math.cos(p.u * 18 + phase) * 5;
        } else if (currentMode === 'listening') {
          // Real AnalyserNode frequency reaction when mic is active
          let binEnergy = level;
          if (freq && freq.length > 0) {
            const idx = Math.min(
              freq.length - 1,
              Math.floor(p.u * freq.length * 0.7),
            );
            binEnergy = Math.max(level * 0.5, (freq[idx] || 0) / 255);
          }
          const envelope = Math.sin(p.u * Math.PI);
          const amp = (0.18 + binEnergy * 1.25) * maxAmpY * layerDepth;
          ty =
            cy +
            Math.sin(p.u * 10 - phase * 1.2 + p.layer * 0.6) *
              amp *
              (0.3 + envelope * 0.7);
          tAlpha = 0.45 + binEnergy * 0.5;
          tr = p.baseSize * (1 + binEnergy * 0.5);
        } else if (currentMode === 'speaking') {
          // Speech-activity envelope synced to TTS playback state
          const speechEnergy = Math.max(0.15, level);
          const envelope = Math.sin(p.u * Math.PI);
          const amp = (0.28 + speechEnergy * 0.95) * maxAmpY * layerDepth;
          ty =
            cy +
            (Math.sin(p.u * 9 - phase * 1.4 + p.layer * 0.55) +
              0.35 * Math.cos(p.u * 17 + phase)) *
              amp *
              (0.35 + envelope * 0.65);
          tAlpha = 0.5 + speechEnergy * 0.45;
        } else {
          // idle & complete
          const ampMult = currentMode === 'complete' ? 0.65 : 0.4;
          const envelope = Math.sin(p.u * Math.PI);
          const primary =
            Math.sin(p.u * 8.5 - phase + p.layer * 0.65) *
            (maxAmpY * ampMult) *
            layerDepth;
          const harmonic =
            Math.cos(p.u * 15 + phase * 0.7) * (maxAmpY * 0.14) * layerDepth;
          ty = cy + (primary + harmonic) * (0.35 + envelope * 0.65);
        }

        // Subtle scatter impulse during scene morph transitions
        if (transitionBoost > 0.05) {
          ty += (p.seedA - 0.5) * 46 * transitionBoost;
          tx += (p.seedB - 0.5) * 28 * transitionBoost;
        }

        p.x += (tx - p.x) * lerpFactor;
        p.y += (ty - p.y) * lerpFactor;
        p.alpha += (Math.min(0.96, Math.max(0.08, tAlpha)) - p.alpha) * lerpFactor;
        p.r += (tr - p.r) * lerpFactor;
      }

      // Draw fine connecting lines on primary layer
      ctx.lineWidth = 0.75;
      for (let i = 0; i < particles.length - 3; i += 3) {
        const a = particles[i];
        const b = particles[i + 3];
        if (!b) continue;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (dist < 48) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(${palette[a.colorIdx]}, ${a.alpha * 0.25})`;
          ctx.stroke();
        }
      }

      // Draw particles
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${palette[pt.colorIdx]}, ${pt.alpha})`;
        ctx.fill();
      }

      if (!prefersReduced && isVisible) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      interObs.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`w-full h-full block pointer-events-none ${className}`}
    />
  );
}
