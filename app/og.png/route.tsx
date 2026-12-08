import { ImageResponse } from 'next/og';
import { SITE_NAME, SITE_TAGLINE } from '@/lib/seo';

// Share preview for every page, at /og.png (a real extension, so static hosts serve it as an image). No external fonts or requests.
const size = { width: 1200, height: 630 };
export const dynamic = 'force-static';  // the same image everywhere; also required by the static export

export function GET() {
  const bars = [18, 34, 52, 30, 64, 42, 24, 48, 70, 36, 20, 44, 58, 28];
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, color: '#f4f4f4',
      background: 'radial-gradient(ellipse 70% 80% at 85% 100%, rgba(241,194,27,0.35), rgba(8,189,186,0.3) 35%, rgba(15,98,254,0.35) 60%, #0b0d12 85%)', backgroundColor: '#0b0d12' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
        {bars.map((h, i) => <div key={i} style={{ width: 10, height: h, borderRadius: 5, background: '#4589ff' }} />)}
        <div style={{ marginLeft: 24, fontSize: 44, fontWeight: 700 }}>{SITE_NAME}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -2, lineHeight: 1.05 }}>Test your voice agents the way callers use them.</div>
        <div style={{ fontSize: 32, color: "#c6c6c6" }}>{`${SITE_TAGLINE} · open source · self-hosted · your data stays yours`}</div>
      </div>
    </div>,
    size,
  );
}
