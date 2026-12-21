import GlassSurface from '@/components/GlassSurface';
import { cn } from '@/lib/utils';

/**
 * Liquid glass from react-bits GlassSurface: real refraction (SVG displacement, WebGL fallback), a plain blur where
 * browsers can't refract. The inner layer carries a light tint so text stays readable over busy backgrounds.
 */
export function Glass({ children, className, radius = 10 }: { children: React.ReactNode; className?: string; radius?: number }) {
  return (
    <GlassSurface width="100%" height="auto" borderRadius={radius} brightness={60} opacity={0.9} blur={12} backgroundOpacity={0.08} distortionScale={-150}
      className="[&_.glass-surface__content]:block [&_.glass-surface__content]:p-0">
      <div className={cn('relative w-full bg-white/75 [--border:rgba(15,23,42,0.12)] dark:bg-[#0b0d12]/65 dark:[--border:rgba(255,255,255,0.12)]', className)} style={{ borderRadius: radius }}>
        {children}
      </div>
    </GlassSurface>
  );
}
