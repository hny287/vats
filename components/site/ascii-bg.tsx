'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import GradientASCII from '@/components/GradientASCII';

/* IBM Blue, teal, light blue and gold. The footer is always dark; the rest follow the theme. */
const LIGHT = ['#0f62fe', '#08bdba', '#f1c21b', '#78a9ff'];
const DARK = ['#002d9c', '#0f62fe', '#08bdba', '#f1c21b', '#a6c8ff'];

type Variant = 'hero' | 'band' | 'footer' | 'shell';
const GLOW: Record<Variant, string> = {
  hero: 'bg-[radial-gradient(ellipse_75%_60%_at_50%_100%,rgba(241,194,27,0.35),rgba(8,189,186,0.28)_30%,rgba(15,98,254,0.25)_55%,transparent_80%)]',
  band: 'bg-[radial-gradient(ellipse_60%_90%_at_85%_60%,rgba(8,189,186,0.18),rgba(15,98,254,0.14)_45%,transparent_75%)]',
  footer: 'bg-[radial-gradient(ellipse_60%_100%_at_80%_50%,rgba(15,98,254,0.25),rgba(8,189,186,0.12)_50%,transparent_80%)]',
  shell: 'bg-[radial-gradient(ellipse_120%_80%_at_50%_100%,rgba(241,194,27,0.22),rgba(8,189,186,0.18)_30%,rgba(15,98,254,0.14)_55%,transparent_80%)]',
};
const PRESET: Record<Variant, { shape: 'rise' | 'horizon' | 'pinch'; cellSize: number; glyphOpacity: number; gradientOpacity: number; density: number; click: 'wave' | 'none'; scale: number; softness: number }> = {
  hero: { shape: 'rise', cellSize: 16, glyphOpacity: 0.9, gradientOpacity: 0.75, density: 0.8, click: 'wave', scale: 1.45, softness: 0.25 },
  band: { shape: 'horizon', cellSize: 14, glyphOpacity: 0.55, gradientOpacity: 0.45, density: 0.7, click: 'none', scale: 1.5, softness: 0.35 },
  shell: { shape: 'rise', cellSize: 12, glyphOpacity: 0.9, gradientOpacity: 0.75, density: 0.8, click: 'none', scale: 1.2, softness: 0.25 },
  footer: { shape: 'pinch', cellSize: 14, glyphOpacity: 0.6, gradientOpacity: 0.5, density: 0.7, click: 'none', scale: 1.6, softness: 0.35 },
};

/** Decorative ASCII gradient behind a section. Absolutely positioned; the parent must be `relative`. */
export function AsciiBg({ variant, className = '' }: { variant: Variant; className?: string }) {
  const { resolvedTheme } = useTheme();
  const [font, setFont] = useState<string>();
  const ref = useRef<HTMLDivElement>(null);
  // next/font gives Plex Mono a generated family name; read it from the CSS variable for the canvas.
  useEffect(() => setFont(ref.current ? getComputedStyle(ref.current).getPropertyValue('--font-geist-mono').trim() || undefined : undefined), []);
  const dark = variant === 'footer' || resolvedTheme === 'dark';
  const p = PRESET[variant];
  return (
    <div ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 -z-10 ${className}`}>
      {/* Server-rendered glow in the same colours: visible at first paint, before the canvas script runs. */}
      <div className={`absolute inset-0 ${GLOW[variant]}`} />
      <GradientASCII
        colors={dark ? DARK : LIGHT}
        lightMode={!dark}
        shape={p.shape}
        cellSize={p.cellSize}
        glyphOpacity={dark ? p.glyphOpacity : Math.min(1, p.glyphOpacity + 0.25)}
        gradientOpacity={dark ? p.gradientOpacity : Math.min(1, p.gradientOpacity + 0.25)}
        density={p.density}
        clickEffect={p.click}
        scale={p.scale}
        softness={p.softness}
        flow={0.7}
        glow={dark ? 0.3 : 0.12}
        grain={0.04}
        fontFamily={font}
      />
    </div>
  );
}
