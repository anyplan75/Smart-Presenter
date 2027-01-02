import { useEffect, useRef, useState } from 'react';
import FitText from './FitText';
import { fontCss, lookOf, splitTitleBody, vhPx } from './look';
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
  const canvasRef = useRef<HTMLCanvasElement>(null);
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

  // 스위처의 창 없는 브라우저는 video 그림을 못 가져갈 때가 있습니다.
  // 같은 장면을 canvas에 그려 두면 현장 화면과 스위처가 같은 배경을 봅니다.
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const video = activeSlot.current === 0 ? videoA.current : videoB.current;
      if (canvas && isVideo && video && video.readyState >= 2 && video.videoWidth > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
      } else if (canvas && !isVideo && canvas.width > 0) {
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      }
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [isVideo, slot]);

  const style = slide?.style || 'center';
  const look = lookOf(slide, state.globalStyle);
  const align = look.textAlign || slide?.textAlign || 'center';
  const alignClass = align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center';
  const imageUrl = !isVideo && state.layers.background ? slide?.mediaUrl || '' : '';
  const ceremony = look.template === 'ceremony';
  const parts = splitTitleBody(shown);
  const titleTrack = parts.title.replace(/\s/g, '').length > 0 && parts.title.replace(/\s/g, '').length <= 4 ? '0.25em' : '0';
  const textStyle = {
    fontFamily: fontCss(look.fontFamily),
    fontWeight: look.fontWeight === 'bold' ? 700 : 400,
    color: look.textColor,
    wordBreak: 'keep-all' as const,
    textShadow: '0 2px 18px rgba(0,0,0,0.75)',
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-white">
      {!connected && (
        <div className="absolute left-3 top-3 z-30 rounded bg-red-700 px-3 py-1 text-sm">다시 연결하는 중</div>
      )}

      <div className={`absolute inset-0 ${fade ? 'transition-opacity duration-500' : ''}`}>
        <video
          ref={videoA}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: 0 }}
          playsInline
        />
        <video
          ref={videoB}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: 0 }}
          playsInline
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: isVideo ? 1 : 0 }}
        />
        {imageUrl && <img className="absolute inset-0 h-full w-full object-cover" src={imageUrl} alt="" />}
      </div>

      {ceremony && <div className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.18)_0%,rgba(0,0,0,0.62)_100%)]" />}

      {state.layers.text && slide && ceremony && (
        <div
          className={`absolute left-0 right-0 top-[45%] z-10 -translate-y-1/2 px-10 ${fade ? 'transition-opacity duration-200' : ''}`}
          style={{ opacity: fade ? textOpacity : 1 }}
          data-ceremony-block="true"
        >
          {look.showEventTitle && look.eventTitle && (
            <div
              className={`absolute bottom-full left-10 right-10 mb-[3vh] opacity-70 ${alignClass}`}
              style={{ ...textStyle, fontSize: `${Math.max(14, vhPx(look.subtitleSize) * 0.7)}px` }}
            >
              {look.eventTitle}
            </div>
          )}
          <FitText
            text={parts.title || shown}
            maxPx={vhPx(look.titleSize)}
            textStyle={{ ...textStyle, letterSpacing: titleTrack }}
            className={`w-full ${alignClass}`}
          />
          {parts.subtitle && (
            <FitText
              text={parts.subtitle}
              maxPx={vhPx(look.subtitleSize)}
              textStyle={textStyle}
              className={`mt-[1.2vh] w-full ${alignClass}`}
            />
          )}
        </div>
      )}

      {state.layers.text && slide && !ceremony && (
        <div
          className={`absolute inset-0 z-10 flex px-10 ${
            style === 'broadcast2' ? 'items-end justify-center pb-16' : 'items-center justify-center'
          } ${style === 'scripture' ? 'px-24' : ''} ${fade ? 'transition-opacity duration-200' : ''}`}
          style={{ opacity: fade ? textOpacity : 1 }}
        >
          <FitText
            text={shown}
            maxPx={vhPx(look.titleSize)}
            textStyle={textStyle}
            className={`max-h-full w-full ${alignClass}`}
          />
        </div>
      )}

      {state.layers.alert && <div className="absolute inset-0 z-20 bg-black" />}
    </div>
  );
}
