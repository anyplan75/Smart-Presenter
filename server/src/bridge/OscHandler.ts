import osc from 'osc';

type MessageHandler = (address: string, args: unknown[]) => void;

// OSC는 UDP로 받고, 여러 대상에게 같은 신호를 보냅니다.
export class OscHandler {
  private port: InstanceType<typeof osc.UDPPort> | null = null;
  private handler: MessageHandler | null = null;
  status: 'listening' | 'stopped' | 'error' = 'stopped';
  listenPort = 42910;

  onMessage(handler: MessageHandler): void {
    this.handler = handler;
  }

  start(listenPort: number): void {
    this.stop();
    this.listenPort = listenPort;
    try {
      const port = new osc.UDPPort({
        localAddress: '0.0.0.0',
        localPort: listenPort,
        metadata: true,
      });
      port.on('message', (message: { address?: string; args?: unknown[] }) => {
        this.handler?.(String(message.address || ''), message.args || []);
      });
      port.on('error', () => {
        this.status = 'error';
      });
      port.on('ready', () => {
        this.status = 'listening';
      });
      port.open();
      this.port = port;
      this.status = 'listening';
    } catch {
      this.status = 'error';
      this.port = null;
    }
  }

  send(address: string, args: Array<string | number>, host: string, port: number): void {
    if (!this.port) return;
    try {
      this.port.send(
        {
          address,
          args: args.map((value) =>
            typeof value === 'number' ? { type: 'f', value } : { type: 's', value: String(value) },
          ),
        },
        host,
        port,
      );
    } catch {
      // 한 대상이 실패해도 서버는 계속 둡니다.
    }
  }

  stop(): void {
    try {
      this.port?.close();
    } catch {
      // 이미 닫힌 포트는 무시합니다.
    }
    this.port = null;
    this.status = 'stopped';
  }
}
