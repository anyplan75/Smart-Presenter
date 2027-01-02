import type { CueItem, GlobalStyle, MediaFile } from '../types';
import { defaultGlobalStyle } from '../types';
import { FONT_CHOICES, FONT_GROUPS, canonicalFontFamily } from '../out/look';

const TEMPLATES: { id: GlobalStyle['template']; label: string }[] = [
  { id: 'ceremony', label: '기념식·행사형' },
  { id: 'main_center', label: '일반 자막(중앙)형' },
  { id: 'broadcast_lower', label: '방송 하단 2줄형' },
];

export default function StylePanel({
  tab,
  onTab,
  globalStyle,
  selected,
  media,
  onGlobal,
  onItem,
}: {
  tab: 'global' | 'item';
  onTab: (tab: 'global' | 'item') => void;
  globalStyle: GlobalStyle;
  selected: CueItem | null;
  media: MediaFile[];
  onGlobal: (patch: Partial<GlobalStyle>) => void;
  onItem: (patch: Partial<CueItem>) => void;
}) {
  const base = { ...defaultGlobalStyle(), ...(globalStyle || {}) };
  const look = selected?.useOverride ? { ...base, ...(selected.overrideStyle || {}) } : base;

  const fields = (style: GlobalStyle, change: (patch: Partial<GlobalStyle>) => void, locked: boolean) => (
    <div className={locked ? 'pointer-events-none opacity-50' : ''}>
      <div className="mb-2 text-sm text-neutral-400">서식</div>
      {TEMPLATES.map((item) => (
        <button
          key={item.id}
          className={`mb-2 block w-full rounded px-3 py-2 text-left ${style.template === item.id ? 'bg-teal-400 text-black' : 'bg-neutral-900'}`}
          onClick={() => change({ template: item.id })}
        >
          {item.label}
        </button>
      ))}
      <label className="mb-2 block text-sm">
        글꼴
        <select
          size={1}
          className="mt-1 h-9 w-full rounded border border-neutral-700 bg-black px-2 py-1"
          value={canonicalFontFamily(style.fontFamily)}
          onChange={(event) => change({ fontFamily: event.target.value })}
        >
          {FONT_GROUPS.map((group) => (
            <optgroup key={group} label={group}>
              {FONT_CHOICES.filter((font) => font.group === group).map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="mb-2 block text-sm">
        제목 크기 {style.titleSize.toFixed(1)}vh
        <input
          type="range"
          min={5}
          max={14}
          step={0.1}
          value={style.titleSize}
          className="w-full"
          onChange={(event) => change({ titleSize: Number(event.target.value) })}
        />
      </label>
      <label className="mb-2 block text-sm">
        부제·본문 크기 {style.subtitleSize.toFixed(1)}vh
        <input
          type="range"
          min={2.5}
          max={7}
          step={0.1}
          value={style.subtitleSize}
          className="w-full"
          onChange={(event) => change({ subtitleSize: Number(event.target.value) })}
        />
      </label>
      <div className="mb-2 flex gap-1">
        {(['normal', 'bold'] as const).map((weight) => (
          <button
            key={weight}
            className={`flex-1 rounded py-1 text-sm ${style.fontWeight === weight ? 'bg-teal-400 text-black' : 'bg-neutral-900'}`}
            onClick={() => change({ fontWeight: weight })}
          >
            {weight === 'bold' ? '굵게' : '보통'}
          </button>
        ))}
      </div>
      <label className="mb-2 flex items-center justify-between text-sm">
        글자 색
        <input type="color" value={style.textColor} onChange={(event) => change({ textColor: event.target.value })} />
      </label>
      <label className="mb-2 flex items-center justify-between text-sm">
        포인트 색
        <input type="color" value={style.accentColor} onChange={(event) => change({ accentColor: event.target.value })} />
      </label>
      <label className="mb-2 block text-sm">
        행사명
        <input
          className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2"
          value={style.eventTitle}
          onChange={(event) => change({ eventTitle: event.target.value })}
        />
      </label>
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={style.showEventTitle} onChange={(event) => change({ showEventTitle: event.target.checked })} />
        행사명 표시
      </label>
      <div className="mb-2 flex gap-1">
        {(['left', 'center', 'right'] as const).map((align) => (
          <button
            key={align}
            className={`flex-1 rounded py-1 text-sm ${style.textAlign === align ? 'bg-teal-400 text-black' : 'bg-neutral-900'}`}
            onClick={() => change({ textAlign: align })}
          >
            {align === 'left' ? '왼쪽' : align === 'right' ? '오른쪽' : '가운데'}
          </button>
        ))}
      </div>
      <button
        className="mb-3 w-full rounded bg-neutral-900 py-2 text-sm"
        onClick={() => change({ transition: style.transition === 'cut' ? 'fade' : 'cut' })}
      >
        전환 {style.transition === 'cut' ? '즉시' : '페이드'}
      </button>
      <div className="mb-1 text-sm text-neutral-400">배경</div>
      <div className="grid grid-cols-2 gap-2">
        {media.map((file) => (
          <button
            key={file.name}
            className={`overflow-hidden rounded border ${style.backgroundMediaUrl === file.name ? 'border-amber-400' : 'border-neutral-800'}`}
            onClick={() => change({ backgroundMediaUrl: file.name })}
          >
            <img src={file.thumbUrl || file.url} alt={file.name} className="h-16 w-full object-cover" />
            <div className="truncate px-1 py-1 text-xs">{file.name}</div>
          </button>
        ))}
      </div>
      {style.backgroundMediaUrl && (
        <button className="mt-2 text-sm text-neutral-400" onClick={() => change({ backgroundMediaUrl: null })}>
          배경 빼기
        </button>
      )}
    </div>
  );

  return (
    <div>
      <div className="mb-3 flex gap-1">
        <button className={`flex-1 rounded py-2 text-sm ${tab === 'global' ? 'bg-teal-400 text-black' : 'bg-neutral-900'}`} onClick={() => onTab('global')}>
          행사 전체 스타일
        </button>
        <button className={`flex-1 rounded py-2 text-sm ${tab === 'item' ? 'bg-teal-400 text-black' : 'bg-neutral-900'}`} onClick={() => onTab('item')}>
          선택 항목 개별 스타일
        </button>
      </div>
      {tab === 'global' ? (
        fields(base, onGlobal, false)
      ) : (
        <div>
          <label className="mb-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(selected?.useOverride)}
              onChange={(event) =>
                onItem({
                  useOverride: event.target.checked,
                  overrideStyle: event.target.checked ? selected?.overrideStyle || { ...base } : selected?.overrideStyle,
                })
              }
            />
            이 항목만 개별 스타일 사용
          </label>
          <button
            className="mb-3 w-full rounded border border-neutral-700 py-2 text-sm"
            onClick={() => onItem({ useOverride: false })}
          >
            전체 스타일로 되돌리기
          </button>
          {fields(
            look,
            (patch) => onItem({ useOverride: true, overrideStyle: { ...(selected?.overrideStyle || base), ...patch } }),
            !selected?.useOverride,
          )}
        </div>
      )}
    </div>
  );
}
