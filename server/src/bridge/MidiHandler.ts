type MidiHandlerFn = (info: { midiType: 'note' | 'cc' | 'pc'; channel: number; number: number; value: number }) => void;

type MidiModule = {
  Input: new () => {
    getPortCount(): number;
    getPortName(index: number): string;
    openPort(index: number): void;
    closePort(): void;
    on(event: 'message', handler: (delta: number, message: number[]) => void): void;
  };
  Output: new () => {
    getPortCount(): number;
    getPortName(index: number): string;
    openPort(index: number): void;
    closePort(): void;
    sendMessage(message: number[]): void;
  };
};

// MIDI 장치가 없거나 모듈을 열 수 없어도 서버는 멈추지 않습니다.
export class MidiHandler {
  status: 'ready' | 'unavailable' = 'unavailable';
  inputs: string[] = [];
  outputs: string[] = [];
  private input: InstanceType<MidiModule['Input']> | null = null;
  private output: InstanceType<MidiModule['Output']> | null = null;
  private midi: MidiModule | null = null;
  private handler: MidiHandlerFn | null = null;

  onMessage(handler: MidiHandlerFn): void {
    this.handler = handler;
  }

  async start(inputName: string, outputName: string): Promise<void> {
    this.stop();
    try {
      const loaded = (await import('@julusian/midi')) as unknown as { default?: MidiModule } & MidiModule;
      this.midi = loaded.default ?? loaded;
      const input = new this.midi.Input();
      const output = new this.midi.Output();
      this.inputs = names(input);
      this.outputs = names(output);
      const inIndex = this.inputs.findIndex((name) => name === inputName);
      const outIndex = this.outputs.findIndex((name) => name === outputName);
      if (inIndex >= 0) {
        input.openPort(inIndex);
        input.on('message', (_delta, message) => this.read(message));
        this.input = input;
      } else {
        input.closePort();
      }
      if (outIndex >= 0) {
        output.openPort(outIndex);
        this.output = output;
      } else {
        output.closePort();
      }
      // 장치가 하나도 없으면 목록은 비우고 상태만 사용 불가로 둡니다.
      this.status = this.inputs.length > 0 || this.outputs.length > 0 ? 'ready' : 'unavailable';
    } catch {
      this.status = 'unavailable';
      this.inputs = [];
      this.outputs = [];
    }
  }

  send(midiType: 'note' | 'cc' | 'pc', channel: number, number: number, value: number): void {
    if (!this.output) return;
    const ch = Math.max(0, Math.min(15, channel - 1));
    try {
      if (midiType === 'note') this.output.sendMessage([0x90 + ch, number, value]);
      if (midiType === 'cc') this.output.sendMessage([0xb0 + ch, number, value]);
      if (midiType === 'pc') this.output.sendMessage([0xc0 + ch, number]);
    } catch {
      // 송신 실패는 상태만 유지합니다.
    }
  }

  stop(): void {
    try {
      this.input?.closePort();
      this.output?.closePort();
    } catch {
      // 닫기 실패는 무시합니다.
    }
    this.input = null;
    this.output = null;
  }

  private read(message: number[]): void {
    if (!this.handler || message.length < 2) return;
    const status = message[0];
    const command = status & 0xf0;
    const channel = (status & 0x0f) + 1;
    if (command === 0x90 && (message[2] || 0) > 0) this.handler({ midiType: 'note', channel, number: message[1], value: message[2] || 0 });
    if (command === 0xb0) this.handler({ midiType: 'cc', channel, number: message[1], value: message[2] || 0 });
    if (command === 0xc0) this.handler({ midiType: 'pc', channel, number: message[1], value: 0 });
  }
}

function names(port: { getPortCount(): number; getPortName(index: number): string }): string[] {
  const list: string[] = [];
  for (let i = 0; i < port.getPortCount(); i += 1) list.push(port.getPortName(i));
  return list;
}
