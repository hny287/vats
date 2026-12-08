// Types for React Bits' PixelBlast (components/PixelBlast.jsx, added with `npx shadcn@latest add @react-bits/PixelBlast-JS-CSS`).
import type { CSSProperties, FC } from 'react';

declare const PixelBlast: FC<{
  variant?: string;
  pixelSize?: number;
  color?: string;
  accentColor?: string;
  className?: string;
  style?: CSSProperties;
  patternScale?: number;
  patternDensity?: number;
  pixelSizeJitter?: number;
  enableRipples?: boolean;
  rippleIntensityScale?: number;
  rippleThickness?: number;
  rippleSpeed?: number;
  autoPauseOffscreen?: boolean;
  speed?: number;
  transparent?: boolean;
  edgeFade?: number;
  noiseAmount?: number;
  softness?: number;
  smoothing?: number;
  glow?: number;
  twinkle?: number;
  drift?: number;
  driftAngle?: number;
  hoverEffect?: string;
  hoverRadius?: number;
  autoRipple?: number;
  tiltX?: number;
  tiltY?: number;
  intro?: boolean;
  variation?: number;
  lightMode?: boolean;
  dpr?: number;
}>;
export default PixelBlast;
