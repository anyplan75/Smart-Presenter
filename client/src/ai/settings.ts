import { defaultAiSettings, type AiClientSettings } from './types';

const KEY = 'smart-presenter-ai';

export function loadAiSettings(): AiClientSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultAiSettings();
    return { ...defaultAiSettings(), ...(JSON.parse(raw) as Partial<AiClientSettings>) };
  } catch {
    return defaultAiSettings();
  }
}

export function saveAiSettings(settings: AiClientSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
}

export async function listAudioInputs(): Promise<{ id: string; label: string }[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === 'audioinput')
    .map((device, index) => ({ id: device.deviceId, label: device.label || `입력 ${index + 1}` }));
}
