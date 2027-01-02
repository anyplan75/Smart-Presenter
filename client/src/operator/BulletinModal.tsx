import { useState } from 'react';
import type { CueItem } from '../types';

interface DraftCue {
  kind: CueItem['kind'];
  title: string;
  text: string;
  unlinked: boolean;
  source: string;
  mediaFile?: string | null;
  likelyHeader?: boolean;
  included?: boolean;
}

const ACCEPT = '.txt,.pdf,.docx,.hwp,.hwpx,.jpg,.jpeg,.png,.webp';

function withInclude(drafts: DraftCue[]): DraftCue[] {
  return drafts.map((draft) => ({
    ...draft,
    included: draft.likelyHeader ? false : draft.included !== false,
  }));
}

export default function BulletinModal({
  onClose,
  onApplied,
}: {
  onClose: () => void;
  onApplied: () => void;
}) {
  const [tab, setTab] = useState<'text' | 'file'>('text');
  const [text, setText] = useState('서귀포여자고등학교\n<식 순>\n개회\n축하영상\n시상\n폐회');
  const [drafts, setDrafts] = useState<DraftCue[] | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const previewText = async () => {
    setBusy(true);
    setNote('');
    try {
      const res = await fetch('/api/import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json()) as { drafts?: DraftCue[]; error?: string };
      if (!res.ok) throw new Error(data.error || '미리보기를 만들지 못했습니다.');
      setDrafts(withInclude(data.drafts || []));
    } catch (error) {
      setNote(error instanceof Error ? error.message : '미리보기를 만들지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const previewFile = async (file: File) => {
    setBusy(true);
    setNote('');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch('/api/import/preview', { method: 'POST', body });
      const data = (await res.json()) as { drafts?: DraftCue[]; error?: string };
      if (!res.ok) throw new Error(data.error || '파일을 읽지 못했습니다.');
      setDrafts(withInclude(data.drafts || []));
    } catch (error) {
      setNote(error instanceof Error ? error.message : '파일을 읽지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!drafts) return;
    const kept = drafts.filter((draft) => draft.included !== false);
    if (kept.length === 0) {
      setNote('넣을 항목을 하나 이상 남겨 주세요.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/import/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drafts: kept, mode: 'replace' }),
      });
      if (!res.ok) throw new Error('순서표에 넣지 못했습니다.');
      onApplied();
      onClose();
    } catch (error) {
      setNote(error instanceof Error ? error.message : '순서표에 넣지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const mergeWithNext = (index: number) => {
    if (!drafts || index >= drafts.length - 1) return;
    const current = drafts[index];
    const next = drafts[index + 1];
    const merged: DraftCue = {
      ...current,
      title: current.title,
      text: [current.text, next.text].filter(Boolean).join('\n'),
      source: `${current.source} / ${next.source}`,
      unlinked: current.unlinked && next.unlinked,
      included: current.included !== false || next.included !== false,
    };
    const copy = [...drafts];
    copy.splice(index, 2, merged);
    setDrafts(copy);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-16" onClick={onClose}>
      <div
        className="max-h-[86vh] w-[760px] overflow-auto rounded-xl border border-neutral-700 bg-neutral-950 p-4"
        onClick={(event) => event.stopPropagation()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) void previewFile(file);
        }}
      >
        <h2 className="mb-3 text-lg font-semibold text-teal-300">문서로 순서 생성</h2>
        <div className="mb-3 flex gap-2">
          <button className={`rounded px-3 py-1 ${tab === 'text' ? 'bg-teal-400 text-black' : 'bg-neutral-800'}`} onClick={() => setTab('text')}>
            글 붙여넣기
          </button>
          <button className={`rounded px-3 py-1 ${tab === 'file' ? 'bg-teal-400 text-black' : 'bg-neutral-800'}`} onClick={() => setTab('file')}>
            파일 올리기
          </button>
        </div>
        {tab === 'text' ? (
          <textarea
            className="mb-3 h-40 w-full rounded border border-neutral-700 bg-black p-3"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        ) : (
          <label className="mb-3 flex h-40 cursor-pointer flex-col items-center justify-center rounded border border-dashed border-neutral-600 text-sm text-neutral-300">
            여기로 끌어다 놓거나 눌러서 고릅니다.
            <span className="mt-2 text-neutral-500">허용: .txt, .pdf, .docx, .hwp, .hwpx, .jpg, .jpeg, .png, .webp</span>
            <input
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void previewFile(file);
                event.target.value = '';
              }}
            />
          </label>
        )}
        <div className="mb-3 flex gap-2">
          {tab === 'text' && (
            <button className="rounded bg-teal-400 px-3 py-2 text-black" disabled={busy} onClick={() => void previewText()}>
              미리보기
            </button>
          )}
          <button className="rounded border border-neutral-600 px-3 py-2" onClick={onClose}>
            닫기
          </button>
        </div>
        {note && <p className="mb-2 text-sm text-amber-300">{note}</p>}
        {drafts && (
          <div>
            <p className="mb-2 text-sm text-neutral-400">
              적용하기 전에는 지금 순서표가 바뀌지 않습니다. 머리말은 체크를 끄고, 항목은 합치거나 고친 뒤 적용합니다.
            </p>
            {drafts.map((draft, index) => (
              <div key={`${draft.source}-${index}`} className="mb-2 rounded border border-neutral-800 p-2">
                <div className="mb-1 flex items-center gap-2">
                  <label className="flex items-center gap-1 text-xs text-neutral-400">
                    <input
                      type="checkbox"
                      checked={draft.included !== false}
                      onChange={(event) => {
                        const next = [...drafts];
                        next[index] = { ...draft, included: event.target.checked };
                        setDrafts(next);
                      }}
                    />
                    넣기
                  </label>
                  <input
                    className="flex-1 rounded border border-neutral-700 bg-black px-2 py-1"
                    value={draft.title}
                    onChange={(event) => {
                      const next = [...drafts];
                      next[index] = { ...draft, title: event.target.value };
                      setDrafts(next);
                    }}
                  />
                  {draft.likelyHeader && <span className="rounded bg-neutral-700 px-2 py-1 text-xs">머리말</span>}
                  {draft.unlinked && <span className="rounded bg-amber-500 px-2 py-1 text-xs text-black">미연결</span>}
                  {index < drafts.length - 1 && (
                    <button className="rounded border border-neutral-600 px-2 py-1 text-xs" onClick={() => mergeWithNext(index)}>
                      아래와 합치기
                    </button>
                  )}
                </div>
                <textarea
                  className="h-16 w-full rounded border border-neutral-800 bg-black p-2 text-sm"
                  value={draft.text}
                  onChange={(event) => {
                    const next = [...drafts];
                    next[index] = { ...draft, text: event.target.value, unlinked: event.target.value.trim() ? false : draft.unlinked };
                    setDrafts(next);
                  }}
                />
              </div>
            ))}
            <button className="rounded bg-amber-400 px-4 py-2 font-semibold text-black" disabled={busy} onClick={() => void apply()}>
              큐시트에 적용
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
