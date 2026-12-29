import { useEffect, useRef, useState } from 'react';
import FitText from './FitText';
import { useOutput } from './useOutput';

function releaseVideo(video: HTMLVideoElement | null): void {
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}

export default function MainOut() {
  const { state, connected, socket } = useOutput('out-main');
  const videoA = useRef<HTMLVideoElement>(null);
  const videoB = useRef<HTMLVideoElement>(null);
  const activeSlot = useRef<0 | 1>(0);
  const shownUrl = useRef('');
  const [slot, setSlot] = useState<0 | 1>(0);
  const [shown, setShown] = useState(state.currentSlide?.text || '');
  const [textOpacity, setTextOpacity] = useState(1);
  const fade = state.transition === 'fade';
  const slide = state.currentSlide;
  const mediaUrl = state.layers.background ? slide?.mediaUrl || '' : '';
  const isVideo = Boolean(state.layers.background && slide?.mediaFile?.toLowerCase().endsWith('.mp4'));

  const activeVideo = () => (activeSlot.current === 0 ? videoA.current : videoB.current);
  const idleVideo = () => (activeSlot.current === 0 ? videoB.current : videoA.current);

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
    const nextUrl = isVideo ? mediaUrl : '';
    if (nextUrl === shownUrl.current) return;
    const previous = activeVideo();
    if (!nextUrl) {
      const wait = fade ? 500 : 0;
      const timer = window.setTimeout(() => {
        releaseVideo(videoA.current);
        releaseVideo(videoB.current);
        shownUrl.current = '';
      }, wait);
      return () => window.clearTimeout(timer);
    }

    const incoming = shownUrl.current ? idleVideo() : previous;
    const outgoing = shownUrl.current ? previous : null;
    if (!incoming) return;
    incoming.src = nextUrl;
    incoming.load();
    const reveal = () => {
      const nextSlot: 0 | 1 = incoming === videoA.current ? 0 : 1;
      activeSlot.current = nextSlot;
      shownUrl.current = nextUrl;
      setSlot(nextSlot);
      incoming.volume = state.mediaPlayback.volume;
      incoming.muted = state.mediaPlayback.muted;
      if (state.mediaPlayback.playing) void incoming.play().catch(() => undefined);
      if (!outgoing) return;
      const wait = fade ? 500 : 0;
      window.setTimeout(() => releaseVideo(outgoing), wait);
    };
    incoming.addEventListener('loadeddata', reveal, { once: true });
    return () => incoming.removeEventListener('loadeddata', reveal);
  }, [mediaUrl, isVideo, fade]);

  useEffect(() => {
    const video = activeVideo();
    if (!video || !shownUrl.current) return;
    video.volume = state.mediaPlayback.volume;
    video.muted = state.mediaPlayback.muted;
    if (Math.abs(video.currentTime - state.mediaPlayback.currentTime) > 0.6) {
      video.currentTime = state.mediaPlayback.currentTime;
    }
    if (state.mediaPlayback.playing) void video.play().catch(() => undefined);
    else video.pause();
  }, [state.mediaPlayback, slot]);

  useEffect(() => {
    const video = activeVideo();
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
  }, [socket, slot]);

  const style = slide?.style || 'center';
  const align = slide?.textAlign || 'center';
  const scale = slide?.fontSizeScale || 1;
  const alignClass = align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center';
  const imageUrl = !isVideo && state.layers.background ? slide?.mediaUrl || '' : '';

  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-white">
      {!connected && (
        <div className="absolute left-3 top-3 z-30 rounded bg-red-700 px-3 py-1 text-sm">다시 연결하는 중</div>
      )}

      <div className={`absolute inset-0 ${fade ? 'transition-opacity duration-500' : ''}`}>
        <video
          ref={videoA}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: isVideo && slot === 0 ? 1 : 0 }}
          playsInline
        />
        <video
          ref={videoB}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: isVideo && slot === 1 ? 1 : 0 }}
          playsInline
        />
        {imageUrl && <img className="absolute inset-0 h-full w-full object-cover" src={imageUrl} alt="" />}
      </div>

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
