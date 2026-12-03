import { useEffect, useRef } from 'react';

interface ParticleTransitionProps {
  transitionId: number;
  origin: { x: number; y: number } | null;
  targetTheme: 'dark' | 'light';
}

const TRANSITION_COLORS_DARK = [
  '255, 92, 141', // Stellar Strawberry
  '115, 37, 83', // Pico Eggplant
  '233, 216, 200', // Siesta Tan
  '133, 163, 178', // Grauzone
];

const TRANSITION_COLORS_LIGHT = [
  '115, 37, 83', // Pico Eggplant
  '255, 92, 141', // Stellar Strawberry
  '30, 52, 66', // Blue Whale
  '133, 163, 178', // Grauzone
];

export function ParticleTransition({
  transitionId,
  origin,
  targetTheme,
}: ParticleTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (transitionId === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const ox = origin?.x ?? w - 60;
    const oy = origin?.y ?? 32;
    const maxDist = Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy));
    const palette =
      targetTheme === 'dark' ? TRANSITION_COLORS_DARK : TRANSITION_COLORS_LIGHT;

    const particles = Array.from({ length: 130 }, (_, i) => {
      const angle = (i / 130) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const speed = 0.45 + Math.random() * 0.75;
      return {
        angle,
        speed,
        size: 1.5 + Math.random() * 2.2,
        color: palette[i % palette.length],
        offset: Math.random() * 0.14,
      };
    });

    const startTime = performance.now();
    const duration = 560;
    let rafId = 0;

    const frame = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        const localT = Math.max(0, Math.min(1, (t - p.offset) / (1 - p.offset)));
        const eased = 1 - Math.pow(1 - localT, 3);
        const dist = eased * maxDist * p.speed;
        const x = ox + Math.cos(p.angle) * dist;
        const y = oy + Math.sin(p.angle) * dist;
        const alpha = (1 - localT) * 0.85;

        if (alpha > 0.01) {
          ctx.beginPath();
          ctx.arc(x, y, p.size * (1 - localT * 0.35), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${p.color}, ${alpha})`;
          ctx.fill();
        }
      }

      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [transitionId, origin, targetTheme]);

  if (transitionId === 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-[60]"
    />
  );
}
