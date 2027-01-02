import { useEffect, useMemo, useState } from 'react';
import FitText from './FitText';
import { fontCss, lookOf, splitTitleBody, vhPx } from './look';
import { useOutput } from './useOutput';

// 한 줄이 다시 접히지 않게 짧게 자르고, 두 줄씩 묶습니다.
function twoLinePages(text: string): string[] {
  const limit = 18;
  const lines = text.split('\n').flatMap((line) => {
    const words = line.trim();
    if (!words) return [];
    if (words.length <= limit) return [words];
    const parts: string[] = [];
    for (let i = 0; i < words.length; i += limit) parts.push(words.slice(i, i + limit));
    return parts;
  });
  const pages: string[] = [];
  for (let i = 0; i < lines.length; i += 2) pages.push(lines.slice(i, i + 2).join('\n'));
  return pages.length > 0 ? pages : [''];
}

export default function BroadcastOut() {
  const { state, connected } = useOutput('out-broadcast');
  const chroma = new URLSearchParams(window.location.search).get('chroma');
  const background = chroma === 'green' ? '#00b140' : chroma === 'blue' ? '#0047bb' : 'transparent';
  const look = lookOf(state.currentSlide, state.globalStyle);
  const ceremony = look.template === 'ceremony';
  const pages = useMemo(() => {
    const text = state.layers.text ? state.currentSlide?.text || '' : '';
    return twoLinePages(text);
  }, [state.currentSlide?.text, state.layers.text]);
  const [page, setPage] = useState(0);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    setPage(0);
    if (pages.length <= 1) return;
    const timer = window.setInterval(() => {
      setPage((prev) => (prev + 1) % pages.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [pages]);

  useEffect(() => {
    setShown(false);
    const timer = window.setTimeout(() => setShown(true), 20);
    return () => window.clearTimeout(timer);
  }, [state.currentSlide?.cueId, state.currentSlide?.slideIndex, state.currentSlide?.text]);

  const text = pages[page] || '';
  const parts = splitTitleBody(state.layers.text ? state.currentSlide?.text || '' : '');
  const align = look.textAlign || 'center';
  const alignClass = align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center';
  const textStyle = {
    fontFamily: fontCss(look.fontFamily),
    fontWeight: look.fontWeight === 'bold' ? 700 : 400,
    color: look.textColor,
    wordBreak: 'keep-all' as const,
  };

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background }}>
      {!connected && (
        <div className="absolute left-3 top-3 rounded bg-red-700 px-3 py-1 text-sm text-white">다시 연결하는 중</div>
      )}
      {state.layers.alert && <div className="absolute inset-0 bg-black" />}
      {!state.layers.alert && ceremony && (parts.title || parts.subtitle) && (
        <div
          className="absolute transition-transform duration-300"
          style={{
            left: '5%',
            bottom: '7%',
            transform: shown ? 'translateY(0)' : 'translateY(24px)',
            opacity: shown ? 1 : 0,
          }}
        >
          <div
            className="max-w-[70vw] px-4 py-3"
            style={{
              background: 'rgba(15, 20, 30, 0.82)',
              borderLeft: `5px solid ${look.accentColor}`,
            }}
          >
            {parts.title && (
              <FitText text={parts.title} maxPx={vhPx(Math.min(4.5, Math.max(4, look.titleSize * 0.48)))} nowrapLines textStyle={textStyle} className="w-full" />
            )}
            {parts.subtitle && (
              <FitText
                text={parts.subtitle.split('\n').slice(0, 1).join('\n')}
                maxPx={vhPx(Math.min(3.2, Math.max(3, look.subtitleSize * 0.65)))}
                nowrapLines
                textStyle={textStyle}
                className="mt-1 w-full"
              />
            )}
          </div>
        </div>
      )}
      {!state.layers.alert && !ceremony && text && (
        <div className="absolute inset-x-0 bottom-0 flex h-[28%] items-end justify-center px-10 pb-8">
          <FitText
            text={text}
            maxPx={vhPx(look.subtitleSize)}
            nowrapLines
            textStyle={textStyle}
            className={`w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${alignClass}`}
          />
        </div>
      )}
    </div>
  );
}
