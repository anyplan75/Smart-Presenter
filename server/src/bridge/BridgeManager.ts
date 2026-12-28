import type { Presenter } from '../presenter.js';
import { loadMapping, saveMapping } from './mapping.js';
import { MidiHandler } from './MidiHandler.js';
import { OscHandler } from './OscHandler.js';
import type { BridgeLog, BridgeMapping, BridgeStatus, InboundRule, LearnedSignal } from './types.js';

const DEBOUNCE_MS = 150;

// OSC와 MIDI를 받아 프리젠터를 움직이고, 슬라이드 꼬리표가 있으면 밖으로 보냅니다.
export class BridgeManager {
  private mapping: BridgeMapping = loadMapping();
  private osc = new OscHandler();
  private midi = new MidiHandler();
  private logs: BridgeLog[] = [];
  private lastSeen = new Map<string, number>();
  private learned: LearnedSignal | null = null;
  private learningUntil = 0;

  onSlideChange: (() => void) | null = null;

  constructor(private presenter: Presenter) {
    this.osc.onMessage((address, args) => this.onOsc(address, args));
    this.midi.onMessage((info) => this.onMidi(info));
  }

  async start(): Promise<void> {
    this.mapping = loadMapping();
    if (!this.mapping.enabled) {
      this.osc.stop();
      this.midi.stop();
      return;
    }
    this.osc.start(this.mapping.osc.listenPort);
    await this.midi.start(this.mapping.midi.inputName, this.mapping.midi.outputName);
  }

  status(): BridgeStatus {
    return {
      enabled: this.mapping.enabled,
      osc: this.osc.status,
      oscPort: this.mapping.osc.listenPort,
      midi: this.midi.status,
      midiInputs: this.midi.inputs,
      midiOutputs: this.midi.outputs,
      mapping: this.mapping,
      logs: this.logs,
      learned: this.learned,
      learningUntil: this.learningUntil,
    };
  }

  async update(next: BridgeMapping): Promise<BridgeStatus> {
    this.mapping = next;
    saveMapping(next);
    await this.start();
    return this.status();
  }

  listen(): BridgeStatus {
    this.learned = null;
    this.learningUntil = Date.now() + 5000;
    return this.status();
  }

  // 슬라이드가 바뀌면 그 장의 꼬리표와 맞는 규칙을 밖으로 보냅니다.
  sendTrigger(triggerValue: string): void {
    if (!this.mapping.enabled || !triggerValue) return;
    for (const rule of this.mapping.outboundRules) {
      if (rule.triggerValue !== triggerValue) continue;
      if (rule.kind === 'osc' && rule.address) {
        for (const target of this.mapping.osc.targets) {
          this.osc.send(rule.address, rule.args || [], target.host, target.port);
        }
        this.push('out', 'osc', `${rule.address} → ${triggerValue}`);
      }
      if (rule.kind === 'midi' && rule.midiType) {
        this.midi.send(rule.midiType, rule.channel || 1, rule.number || 0, rule.value ?? 127);
        this.push('out', 'midi', `${rule.midiType} ${rule.number ?? 0} → ${triggerValue}`);
      }
    }
  }

  testSend(kind: 'osc' | 'midi', address: string): void {
    if (kind === 'osc') {
      for (const target of this.mapping.osc.targets) this.osc.send(address || '/presenter/test', [1], target.host, target.port);
      this.push('out', 'osc', address || '/presenter/test');
      return;
    }
    this.midi.send('note', 1, 60, 127);
    this.push('out', 'midi', 'note 60');
  }

  private onOsc(address: string, args: unknown[]): void {
    this.remember({ source: 'osc', address });
    this.handleInbound(`osc:${address}`, 'osc', address, (rule) => rule.source === 'osc' && rule.address === address);
    void args;
  }

  private onMidi(info: { midiType: 'note' | 'cc' | 'pc'; channel: number; number: number }): void {
    this.remember({ source: 'midi', midiType: info.midiType, channel: info.channel, number: info.number });
    const text = `${info.midiType} ch${info.channel} ${info.number}`;
    this.handleInbound(
      `midi:${text}`,
      'midi',
      text,
      (rule) =>
        rule.source === 'midi' &&
        rule.midiType === info.midiType &&
        (rule.channel === undefined || rule.channel === info.channel) &&
        rule.number === info.number,
    );
  }

  private handleInbound(
    key: string,
    kind: 'osc' | 'midi',
    text: string,
    match: (rule: InboundRule) => boolean,
  ): void {
    if (!this.mapping.enabled) return;
    const now = Date.now();
    const last = this.lastSeen.get(key) || 0;
    if (now - last < DEBOUNCE_MS) return;
    this.lastSeen.set(key, now);

    const rule = this.mapping.inboundRules.find(match);
    if (!rule) {
      this.push('in', kind, text);
      return;
    }
    if (this.presenter.externalSyncLocked) {
      console.log(`[BLOCKED] ${kind} ${text}`);
      this.push('blocked', kind, text);
      return;
    }
    const before = `${this.presenter.liveCueId}:${this.presenter.liveSlideIndex}`;
    this.apply(rule);
    const after = `${this.presenter.liveCueId}:${this.presenter.liveSlideIndex}`;
    if (before !== after) this.onSlideChange?.();
    this.push('in', kind, text);
  }

  private apply(rule: InboundRule): void {
    if (rule.action === 'next') this.presenter.step(1);
    if (rule.action === 'prev') this.presenter.step(-1);
    if (rule.action === 'blackout') this.presenter.setLayer('alert', !this.presenter.layers.alert);
    if (rule.action === 'goto' && rule.cueId) this.presenter.goto(rule.cueId, rule.slideIndex || 0);
  }

  private remember(signal: LearnedSignal): void {
    if (this.learningUntil < Date.now() || this.learned) return;
    this.learned = signal;
    this.learningUntil = 0;
  }

  private push(direction: BridgeLog['direction'], kind: BridgeLog['kind'], text: string): void {
    this.logs = [{ at: Date.now(), direction, kind, text }, ...this.logs].slice(0, 20);
  }
}
