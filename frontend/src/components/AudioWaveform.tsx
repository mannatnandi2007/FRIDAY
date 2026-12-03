import { useEffect, useRef } from 'react';
import type { OrbState } from '../types/friday';

interface AudioWaveformProps {
  state: OrbState;
  audioLevel: number;
  frequencyData?: Uint8Array | null;
}

export function AudioWaveform({
  state,
  audioLevel,
  frequencyData,
}: AudioWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ state, audioLevel, frequencyData });
  propsRef.current = { state, audioLevel, frequencyData };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 520;
    const height = 64;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let phase = 0;
    const barCount = 44;

    const draw = () => {
      phase += 0.08;
      ctx.clearRect(0, 0, width, height);

      const { state: st, audioLevel: lvl, frequencyData: freq } = propsRef.current;
      const isDark = document.documentElement.classList.contains('dark');
      const barWidth = 5;
      const gap = (width - barCount * barWidth) / (barCount - 1);
      const centerY = height / 2;

      for (let i = 0; i < barCount; i++) {
        let amplitude = 0.08;

        if (st === 'listening' && freq && freq.length > 0) {
          const binIndex = Math.floor((i / barCount) * (freq.length * 0.65));
          amplitude = Math.max(0.08, (freq[binIndex] || 0) / 255);
        } else if (st === 'listening' || st === 'speaking') {
          const envelope = Math.sin((i / (barCount - 1)) * Math.PI);
          const wave =
            0.45 +
            0.55 * Math.sin(phase * 1.8 + i * 0.42) * Math.cos(phase * 0.9 - i * 0.2);
          amplitude = Math.max(0.1, envelope * (0.28 + lvl * 0.72) * Math.abs(wave));
        } else if (st === 'processing') {
          const wave = Math.sin(phase * 2.2 - i * 0.32);
          amplitude = 0.14 + Math.max(0, wave) * 0.35;
        } else {
          amplitude = 0.07 + Math.abs(Math.sin(phase * 0.4 + i * 0.25)) * 0.06;
        }

        const barHeight = Math.max(4, amplitude * (height - 10));
        const x = i * (barWidth + gap);
        const y = centerY - barHeight / 2;

        if (st === 'processing' || st === 'error') {
          ctx.fillStyle = isDark
            ? 'rgba(245, 158, 11, 0.78)'
            : 'rgba(217, 119, 6, 0.8)';
        } else if (st === 'idle') {
          ctx.fillStyle = isDark
            ? 'rgba(148, 163, 184, 0.35)'
            : 'rgba(100, 116, 139, 0.35)';
        } else {
          ctx.fillStyle = isDark
            ? 'rgba(34, 211, 238, 0.85)'
            : 'rgba(8, 145, 178, 0.85)';
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2.5);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="w-full max-w-[520px] mx-auto">
      <canvas
        ref={canvasRef}
        className="w-full h-16 block"
        aria-label="Real-time audio waveform visualizer"
      />
    </div>
  );
}
