import fs from 'node:fs';
import path from 'node:path';
import { DATA } from '../paths.js';
import type { BridgeMapping } from './types.js';

export const MAPPING_PATH = path.join(DATA, 'bridge-mapping.json');

export function defaultMapping(): BridgeMapping {
  return {
    enabled: true,
    osc: {
      listenPort: 42910,
      targets: [{ host: '127.0.0.1', port: 43710 }],
    },
    midi: { inputName: '', outputName: '' },
    inboundRules: [
      { id: 'osc-next', source: 'osc', address: '/presenter/next', action: 'next' },
      { id: 'osc-prev', source: 'osc', address: '/presenter/prev', action: 'prev' },
      { id: 'osc-blackout', source: 'osc', address: '/presenter/blackout', action: 'blackout' },
    ],
    outboundRules: [
      { id: 'scene-1', triggerValue: '장면1', kind: 'osc', address: '/lighting/scene', args: [1] },
    ],
  };
}

export function loadMapping(): BridgeMapping {
  fs.mkdirSync(DATA, { recursive: true });
  if (!fs.existsSync(MAPPING_PATH)) {
    const created = defaultMapping();
    fs.writeFileSync(MAPPING_PATH, JSON.stringify(created, null, 2), 'utf8');
    return created;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(MAPPING_PATH, 'utf8')) as BridgeMapping;
    const base = defaultMapping();
    return {
      ...base,
      ...raw,
      osc: { ...base.osc, ...(raw.osc || {}) },
      midi: { ...base.midi, ...(raw.midi || {}) },
      inboundRules: Array.isArray(raw.inboundRules) ? raw.inboundRules : base.inboundRules,
      outboundRules: Array.isArray(raw.outboundRules) ? raw.outboundRules : base.outboundRules,
    };
  } catch {
    return defaultMapping();
  }
}

export function saveMapping(mapping: BridgeMapping): void {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(MAPPING_PATH, JSON.stringify(mapping, null, 2), 'utf8');
}
