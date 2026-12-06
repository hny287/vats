// Self-check: the Retell WebRTC media path against a local echo peer (no Retell). A 440 Hz tone goes out as Opus/RTP
// over DTLS-SRTP and must come back decoded with most of its energy.
import assert from 'node:assert/strict';
import { MediaStreamTrack, RTCPeerConnection } from 'werift';
import { webrtcSession } from '../lib/adapters/platform/retell';

const echo = new RTCPeerConnection({});
const back = new MediaStreamTrack({ kind: 'audio' });
echo.addTransceiver(back, { direction: 'sendrecv' });
echo.onTrack.subscribe((t) => t.onReceiveRtp.subscribe((rtp) => back.writeRtp(rtp)));
echo.onDataChannel.subscribe(() => {});

const s = await webrtcSession('local', [], {
  offer: async (sdp) => {
    await echo.setRemoteDescription({ type: 'offer', sdp });
    await echo.setLocalDescription(await echo.createAnswer());
    await new Promise((r) => setTimeout(r, 300));
    return { session_id: 'x', sdp: echo.localDescription!.sdp };
  },
  hangUp: async () => {},
});
let got = 0, energy = 0;
s.onAudio((f) => { got++; for (const v of f) energy += v * v; });
for (let n = 0; n < 100; n++) {                        // 2 s of 440 Hz
  const f = new Int16Array(320);
  for (let k = 0; k < 320; k++) f[k] = Math.round(8000 * Math.sin((2 * Math.PI * 440 * (n * 320 + k)) / 16000));
  s.send(f);
  await new Promise((r) => setTimeout(r, 20));
}
await new Promise((r) => setTimeout(r, 500));
const rms = Math.sqrt(energy / Math.max(1, got * 320));
console.log(`frames back: ${got}, rms ${Math.round(rms)} (sent ~5657)`);
assert.ok(got >= 80, 'most frames came back');
assert.ok(rms > 2000, 'audio survived the Opus round trip');
await s.close(); await echo.close();
console.log('webrtc check ok');
process.exit(0);
