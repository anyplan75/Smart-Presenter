import { useEffect, useRef, useState } from 'react';
import FitText from './FitText';
import { useOutput } from './useOutput';

export default function MainOut() {
  const { state, connected, socket } = useOutput('out-main');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [shown, setShown] = useState(state.currentSlide?.text || '');
  const [textOpacity, setTextOpacity] = useState(1);
  const fade = state.transition === 'fade';

  useEffect(() => {
    const next = state.layers.text ? state.currentSlide?.text || '' : '';
    if (!fade) {
      setShown(next);
      setTextOpacity(1);
      return;
    }
    // 글자를 잠깐 지웠다가 다시 나타내 부드럽게 바꿉니다.
    setTextOpacity(0);
    const hide = window.setTimeout(() => {
      setShown(next);
      setTextOpacity(1);
    }, 220);
    return () => window.clearTimeout(hide);
  }, [state.currentSlide?.text, state.layers.text, fade]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = state.mediaPlayback.volume;
    video.muted = state.mediaPlayback.muted;
    if (Math.abs(video.currentTime - state.mediaPlayback.currentTime) > 0.6) {
      video.currentTime = state.mediaPlayback.currentTime;
    }
    if (state.mediaPlayback.playing) void video.play().catch(() => undefined);
    else video.pause();
  }, [state.mediaPlayback, state.currentSlide?.mediaUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !socket) return;
    const report = () => {
      socket.send('MEDIA_STATUS', {
        currentTime: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
      });
    };
    video.addEventListener('timeupdate', report);
    video.addEventListener('loadedmetadata', report);
    return () => {
      video.removeEventListener('timeupdate', report);
      video.removeEventListener('loadedmetadata', report);
    };
  }, [socket, state.currentSlide?.mediaUrl]);

  const slide = state.currentSlide;
  const isVideo = Boolean(slide?.mediaFile?.toLowerCase().endsWith('.mp4'));
  const style = slide?.style || 'center';
  const align = slide?.textAlign || 'center';
  const scale = slide?.fontSizeScale || 1;
  const alignClass = align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center';

  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-white">
      {!connected && (
        <div className="absolute left-3 top-3 z-30 rounded bg-red-700 px-3 py-1 text-sm">다시 연결하는 중</div>
      )}

      {state.layers.background && slide?.mediaUrl && (
        <div className={`absolute inset-0 ${fade ? 'transition-opacity duration-500' : ''}`}>
          {isVideo ? (
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              src={slide.mediaUrl}
              playsInline
            />
          ) : (
            <img className="h-full w-full object-cover" src={slide.mediaUrl} alt="" />
          )}
        </div>
      )}

      {state.layers.text && slide && (
        <div
          className={`absolute inset-0 z-10 flex p-10 ${
            style === 'broadcast2' ? 'items-end justify-center pb-16' : 'items-center justify-center'
          } ${style === 'scripture' ? 'px-24' : ''} ${fade ? 'transition-opacity duration-200' : ''}`}
          style={{ opacity: fade ? textOpacity : 1 }}
        >
          <FitText
            text={shown}
            maxPx={Math.round((style === 'broadcast2' ? 56 : 84) * scale)}
            className={`max-h-full w-full font-semibold drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] ${alignClass}`}
          />
        </div>
      )}

      {state.layers.alert && <div className="absolute inset-0 z-20 bg-black" />}
    </div>
  );
}
