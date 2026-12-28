// 외부 연동 설정과 신호 기록의 모양입니다.

export type BridgeAction = 'next' | 'prev' | 'blackout' | 'goto';

export interface OscTarget {
  host: string;
  port: number;
}

export interface InboundRule {
  id: string;
  source: 'osc' | 'midi';
  address?: string;
  midiType?: 'note' | 'cc' | 'pc';
  channel?: number;
  number?: number;
  action: BridgeAction;
  cueId?: string;
  slideIndex?: number;
}

export interface OutboundRule {
  id: string;
  triggerValue: string;
  kind: 'osc' | 'midi';
  address?: string;
  args?: Array<string | number>;
  midiType?: 'note' | 'cc' | 'pc';
  channel?: number;
  number?: number;
  value?: number;
}

export interface BridgeMapping {
  enabled: boolean;
  osc: {
    listenPort: number;
    targets: OscTarget[];
  };
  midi: {
    inputName: string;
    outputName: string;
  };
  inboundRules: InboundRule[];
  outboundRules: OutboundRule[];
}

export interface BridgeLog {
  at: number;
  direction: 'in' | 'out' | 'blocked';
  kind: 'osc' | 'midi';
  text: string;
}

export interface BridgeStatus {
  enabled: boolean;
  osc: 'listening' | 'stopped' | 'error';
  oscPort: number;
  midi: 'ready' | 'unavailable';
  midiInputs: string[];
  midiOutputs: string[];
  mapping: BridgeMapping;
  logs: BridgeLog[];
  learned: LearnedSignal | null;
  learningUntil: number;
}

export interface LearnedSignal {
  source: 'osc' | 'midi';
  address?: string;
  midiType?: 'note' | 'cc' | 'pc';
  channel?: number;
  number?: number;
}
