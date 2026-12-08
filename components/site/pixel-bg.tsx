'use client';

import { useTheme } from 'next-themes';
import PixelBlast from '@/components/PixelBlast';

/** React Bits PixelBlast as a section background, in the site's colours (IBM blue and teal over the hero's glow); follows the theme. Parent must be `relative`. */
export function PixelBg({ className = '' }: { className?: string }) {
  const { resolvedTheme } = useTheme();
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 -z-10 ${className}`}>
      {/* The site's glow (the hero's gold, teal and IBM blue) under the pixels, so the section matches the rest of the site. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_75%_at_70%_100%,rgba(241,194,27,0.28),rgba(8,189,186,0.22)_32%,rgba(15,98,254,0.2)_58%,transparent_82%)]" />
      <PixelBlast variant="square" pixelSize={4} color="#0f62fe" accentColor="#08bdba" patternScale={2.5} patternDensity={1}
        enableRipples speed={0.4} edgeFade={0.3} glow={0.45} twinkle={0.3} lightMode={resolvedTheme !== 'dark'} transparent />
    </div>
  );
}
