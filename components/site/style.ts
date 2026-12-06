import { Bricolage_Grotesque, Geist_Mono } from 'next/font/google';

/* Shared look of the public site and the login page. The app keeps IBM Plex and the IBM palette. */
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-site', display: 'swap' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });

/** Font variables only, for the root layout: the app's headings use Bricolage too. */
export const SITE_FONTS = `${bricolage.variable} ${geistMono.variable}`;

/** Fonts plus the site's colour tokens, for the root element of a site page. */
export const SITE_THEME = `${bricolage.variable} ${geistMono.variable} min-h-svh bg-background font-[family-name:var(--font-site)] [&_[data-slot=button]]:rounded-[10px] [&_h1]:font-semibold [&_h1]:text-balance [&_h2]:text-balance [&_h1]:tracking-[-0.02em] [&_h2]:font-semibold [&_h2]:tracking-[-0.015em] [&_h3]:font-medium text-foreground [--font-plex-mono:var(--font-geist-mono)] [--font-heading:var(--font-site)] [--muted:#edf5ff] [--accent:#edf5ff] [--border:#cdd2dc] [--muted-foreground:#3d4452] [--tester:#0b0d12] dark:[--background:#0b0d12] dark:[--card:#0b0d12] dark:[--muted:#161a26] dark:[--accent:#161a26] dark:[--border:#3a4258] dark:[--muted-foreground:#c9cfdb] dark:[--tester:#f2f4f8]`;

/** Liquid-glass approximation (not Apple's material, which has no web version). */
export const GLASS = 'relative overflow-hidden rounded-[10px] border border-white/60 bg-white/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_24px_60px_-24px_rgba(15,98,254,0.35)] backdrop-blur-xl backdrop-saturate-150 [--border:rgba(15,23,42,0.12)] dark:border-white/15 dark:bg-[#0b0d12]/60 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_24px_60px_-24px_rgba(0,0,0,0.7)] dark:[--border:rgba(255,255,255,0.12)] [@media(prefers-reduced-transparency:reduce)]:bg-background [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none';
