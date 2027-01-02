// 로컬에서 OSC로 다음 슬라이드 신호를 보냅니다.
// 사용: npx tsx server/scripts/test-osc.ts
import osc from 'osc';

const port = Number(process.env.OSC_PORT || 42910);
const udp = new osc.UDPPort({
  localAddress: '0.0.0.0',
  localPort: 0,
  remoteAddress: '127.0.0.1',
  remotePort: port,
  metadata: true,
});

udp.on('ready', () => {
  udp.send({ address: '/presenter/next', args: [] });
  console.log(`OSC /presenter/next 를 127.0.0.1:${port} 로 보냈습니다.`);
  setTimeout(() => udp.close(), 200);
});

udp.open();
