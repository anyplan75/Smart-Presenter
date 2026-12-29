import { useEffect, useState } from 'react';
import FitText from './FitText';
import { useOutput } from './useOutput';

function clock(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function PrompterOut() {
  const { state, connected } = useOutput('out-prompter');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const alert = state.stageAlert && state.stageAlert.until > Date.now() ? state.stageAlert : null;
  const alertBg = alert?.level === 'warn' || alert?.level === 'warning' ? '#c2410c' : '#b91c1c';
  const slide = state.currentSlide;
  const scale = slide?.fontSizeScale || 1;
  const align = slide?.textAlign || 'center';
  const alignClass = align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center';

  return (
    <div className="flex h-full w-full flex-col bg-black text-white">
      <header className="flex h-[15%] items-center justify-between border-b border-neutral-800 px-6 text-2xl">
        <span>{now.toLocaleTimeString('ko-KR', { hour12: false })}</span>
        <span className="text-amber-300">{clock(state.timer.remainingSec)}</span>
        <span className="truncate text-right text-neutral-300">
          {slide ? `${slide.cueTitle}${slide.section ? ` · ${slide.section}` : ''}` : '대기'}
        </span>
        {!connected && <span className="ml-3 text-sm text-red-400">재연결</span>}
      </header>

      <section className="flex h-[55%] items-center justify-center px-8">
        <FitText
          text={state.layers.text ? slide?.text || '' : ''}
          maxPx={Math.round(96 * scale)}
          className={`max-h-full w-full font-bold text-white ${alignClass}`}
        />
      </section>

      <section className="flex h-[20%] items-center justify-center border-t border-neutral-900 px-8">
        <FitText
          text={state.nextSlide?.text || ''}
          maxPx={40}
          className="max-h-full w-full text-center text-neutral-500"
        />
      </section>

      <footer
        className="flex h-[10%] items-center justify-center px-6 text-2xl font-semibold"
        style={{ background: alert ? alertBg : '#111' }}
      >
        {alert ? alert.message : ''}
      </footer>
    </div>
  );
}
