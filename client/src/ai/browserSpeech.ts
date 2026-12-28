type SpeechCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

// 브라우저 기본 음성 인식입니다. 권한이 없으면 호출한 쪽에 알립니다.
export function startBrowserSpeech(
  onText: (text: string) => void,
  onError: (message: string) => void,
): { stop: () => void } | null {
  const host = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  const Ctor = host.SpeechRecognition || host.webkitSpeechRecognition;
  if (!Ctor) {
    onError('이 브라우저는 기본 음성 인식을 지원하지 않습니다.');
    return null;
  }
  const recog = new Ctor();
  recog.lang = 'ko-KR';
  recog.continuous = true;
  recog.interimResults = false;
  let stopped = false;
  recog.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (result?.isFinal) onText(result[0]?.transcript || '');
    }
  };
  recog.onerror = (event) => {
    onError(event.error === 'not-allowed' ? '마이크 권한을 받지 못했습니다.' : '음성 인식을 이어가지 못했습니다.');
  };
  recog.onend = () => {
    if (!stopped) {
      try {
        recog.start();
      } catch {
        // 다시 시작하지 못하면 듣기만 멈춥니다.
      }
    }
  };
  try {
    recog.start();
  } catch {
    onError('음성 인식을 시작하지 못했습니다.');
    return null;
  }
  return {
    stop: () => {
      stopped = true;
      recog.stop();
    },
  };
}
