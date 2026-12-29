import type { CueItem, GlobalStyle, MediaFile } from '../types';
import { defaultGlobalStyle } from '../types';

const TEMPLATES: { id: GlobalStyle['template']; label: string }[] = [
  { id: 'main_center', label: '현장 중앙형' },
  { id: 'broadcast_lower', label: '방송 하단형' },
  { id: 'bible_margin', label: '말씀 여백형' },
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
  const look = selected?.useOverride ? { ...globalStyle, ...selected.overrideStyle } : globalStyle;

  const fields = (style: GlobalStyle, change: (patch: Partial<GlobalStyle>) => void, locked: boolean) => (
    <div className={locked ? 'pointer-events-none opacity-50' : ''}>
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
        글자 크기 {style.fontSizeScale.toFixed(2)}
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.05}
          value={style.fontSizeScale}
          className="w-full"
          onChange={(event) => change({ fontSizeScale: Number(event.target.value) })}
        />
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
        전환 {style.transition === 'cut' ? '즉시' : '겹침'}
      </button>
      <div className="grid grid-cols-2 gap-2">
        {media.map((file) => (
          <button
            key={file.name}
            className={`overflow-hidden rounded border ${style.backgroundMediaUrl === file.name ? 'border-amber-400' : 'border-neutral-800'}`}
            onClick={() => change({ backgroundMediaUrl: file.name })}
          >
            {file.kind === 'image' ? (
              <img src={file.url} alt={file.name} className="h-16 w-full object-cover" />
            ) : (
              <div className="flex h-16 items-center justify-center bg-neutral-900 text-xs">영상</div>
            )}
            <div className="truncate px-1 py-1 text-xs">{file.name}</div>
          </button>
        ))}
      </div>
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
        fields(globalStyle || defaultGlobalStyle(), onGlobal, false)
      ) : (
        <div>
          <label className="mb-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(selected?.useOverride)}
              onChange={(event) =>
                onItem({
                  useOverride: event.target.checked,
                  overrideStyle: event.target.checked ? selected?.overrideStyle || { ...globalStyle } : selected?.overrideStyle,
                })
              }
            />
            이 항목만 개별 스타일 사용
          </label>
          {fields(
            look,
            (patch) => onItem({ useOverride: true, overrideStyle: { ...(selected?.overrideStyle || globalStyle), ...patch } }),
            !selected?.useOverride,
          )}
        </div>
      )}
    </div>
  );
}
