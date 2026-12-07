import { readFileSync } from 'node:fs';
import Link from 'next/link';
import { ComponentsLink } from '@/components/vats/settings-forms';
import { RoomServiceClient } from 'livekit-server-sdk';
import { RoomsForm } from '@/components/vats/settings-forms';
import { Row, Section } from '@/components/vats/settings-ui';
import { can, requirePage } from '@/lib/server/auth';
import { setting } from '@/lib/server/settings';

export const metadata = { title: 'Room server · Settings · VATS' };

const read = (f: string) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };

export default async function RoomServerPage() {
  const u = await requirePage('settings', 'read');
  // From the files that run the container, so this page can't drift from what is deployed.
  const image = read('docker-compose.yml').match(/image:\s*(livekit\/\S+)/)?.[1] ?? 'unknown';
  const lk = read('docker/livekit/livekit.yaml');
  const ports = [lk.match(/port_range_start:\s*(\d+)/)?.[1], lk.match(/port_range_end:\s*(\d+)/)?.[1]];
  const { maxRooms } = await setting('rooms');
  const e = process.env;
  const open = e.LIVEKIT_URL && e.LIVEKIT_API_KEY && e.LIVEKIT_API_SECRET
    ? await new RoomServiceClient(e.LIVEKIT_URL.replace(/^ws/, 'http'), e.LIVEKIT_API_KEY, e.LIVEKIT_API_SECRET).listRooms().then((r) => r.length).catch(() => null) : null;
  const v = (s: string) => <span className="font-mono text-sm break-all">{s}</span>;
  return (
    <>
    <RoomsForm maxRooms={maxRooms} open={open} canEdit={can(u, 'settings', 'manage')} />
    <Section title="Room server" description={<>Every run happens in a LiveKit room on this server; each side has its own track. To use a different room server, swap it in <ComponentsLink hash="room">Components</ComponentsLink>.</>}
      footer={<p className="text-sm text-muted-foreground">Set in the server&apos;s .env and docker-compose.yml. <Link href="/rooms" className="text-primary underline-offset-4 hover:underline">See live rooms</Link></p>}>
      <Row label="Container image">{v(image)}</Row>
      <Row label="Server URL" hint="LIVEKIT_URL">{v(process.env.LIVEKIT_URL ?? 'not set')}</Row>
      <Row label="API key" hint="LIVEKIT_API_KEY">{v(process.env.LIVEKIT_API_KEY ?? 'not set')}</Row>
      <Row label="API secret" hint="LIVEKIT_API_SECRET. Never shown.">{v(process.env.LIVEKIT_API_SECRET ? 'set' : 'not set')}</Row>
      <Row label="Media ports (UDP)" hint="Must be open in the firewall.">{v(ports[0] && ports[1] ? `${ports[0]}–${ports[1]}` : 'unknown')}</Row>
    </Section>
    </>
  );
}
