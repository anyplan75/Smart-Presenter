// 2~3초 단위로 소리를 모아, 너무 조용하면 보내지 않습니다.
export function startWhisperCapture(
  stream: MediaStream,
  url: string,
  onText: (text: string) => void,
  onError: (message: string) => void,
): { stop: () => void } {
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  let silentMs = 0;
  const audio = new AudioContext();
  const source = audio.createMediaStreamSource(stream);
  const analyser = audio.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);

  const meter = window.setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const value of data) {
      const v = (value - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);
    silentMs = rms < 0.02 ? silentMs + 200 : 0;
  }, 200);

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.onstop = () => {
    const blob = new Blob(chunks.splice(0, chunks.length), { type: recorder.mimeType || 'audio/webm' });
    if (silentMs >= 2000 || blob.size < 800) return;
    void blob.arrayBuffer().then(async (buffer) => {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (const value of bytes) binary += String.fromCharCode(value);
      try {
        const res = await fetch('/api/ai/whisper', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, mime: blob.type, audio: btoa(binary) }),
        });
        const body = (await res.json()) as { text?: string; error?: string };
        if (!res.ok) {
          onError(body.error || '로컬 인식 서버에 닿지 못했습니다.');
          return;
        }
        if (body.text) onText(body.text);
      } catch {
        onError('로컬 인식 서버에 닿지 못했습니다.');
      }
    });
  };

  const tick = window.setInterval(() => {
    if (recorder.state === 'recording') recorder.stop();
    if (recorder.state === 'inactive') recorder.start();
  }, 2500);
  recorder.start();

  return {
    stop: () => {
      window.clearInterval(tick);
      window.clearInterval(meter);
      if (recorder.state !== 'inactive') recorder.stop();
      void audio.close();
    },
  };
}
