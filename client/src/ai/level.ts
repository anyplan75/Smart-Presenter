// 입력 소리 크기를 0~1로 바꿉니다.
export function startLevelMeter(stream: MediaStream, onLevel: (level: number) => void): () => void {
  const audio = new AudioContext();
  const source = audio.createMediaStreamSource(stream);
  const analyser = audio.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  const timer = window.setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const value of data) {
      const v = (value - 128) / 128;
      sum += v * v;
    }
    onLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
  }, 120);
  return () => {
    window.clearInterval(timer);
    void audio.close();
  };
}
