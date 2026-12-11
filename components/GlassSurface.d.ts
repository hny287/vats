// Types for the react-bits GlassSurface JS component (the project has allowJs off).
import type { CSSProperties, FC, ReactNode, RefObject } from 'react';
declare const GlassSurface: FC<{
  children?: ReactNode; width?: number | string; height?: number | string; borderRadius?: number; borderWidth?: number;
  brightness?: number; opacity?: number; blur?: number; displace?: number; backgroundOpacity?: number; saturation?: number;
  distortionScale?: number; redOffset?: number; greenOffset?: number; blueOffset?: number; xChannel?: 'R' | 'G' | 'B'; yChannel?: 'R' | 'G' | 'B';
  mixBlendMode?: CSSProperties['mixBlendMode']; refraction?: boolean; renderer?: 'auto' | 'svg' | 'webgl' | 'mirror';
  backdrop?: HTMLElement | RefObject<HTMLElement | null> | null; shape?: unknown; className?: string; style?: CSSProperties;
}>;
export default GlassSurface;
