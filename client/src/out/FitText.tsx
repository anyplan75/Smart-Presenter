import { useLayoutEffect, useRef, type CSSProperties } from 'react';

// 글자가 칸을 넘치면 크기를 줄여 화면 안에 맞춥니다.
export default function FitText({
  text,
  className,
  maxPx,
  nowrapLines = false,
  textStyle,
}: {
  text: string;
  className?: string;
  maxPx: number;
  nowrapLines?: boolean;
  textStyle?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let size = maxPx;
    el.style.fontSize = `${size}px`;
    while (size > 16 && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) {
      size -= 2;
      el.style.fontSize = `${size}px`;
    }
  }, [text, maxPx, nowrapLines, textStyle]);

  return (
    <div
      ref={ref}
      className={className}
      style={{ fontSize: maxPx, lineHeight: 1.25, whiteSpace: nowrapLines ? 'pre' : 'pre-wrap', ...textStyle }}
    >
      {text}
    </div>
  );
}
