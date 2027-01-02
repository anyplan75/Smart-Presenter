import { useEffect, useState } from 'react';
import type { BibleHit, CueItem } from '../types';
import { newId, parseLyrics } from '../socket';

export default function SearchModal({
  items,
  worshipOn,
  onClose,
  onGo,
  onInsert,
}: {
  items: CueItem[];
  worshipOn: boolean;
  onClose: () => void;
  onGo: (item: CueItem) => void;
  onInsert: (item: CueItem) => void;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<BibleHit[]>([]);
  const [libSongs, setLibSongs] = useState<{ title: string; text: string }[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!q.trim()) {
        setHits([]);
        setLibSongs([]);
        return;
      }
      if (worshipOn) {
        void fetch(`/api/bibles/search?q=${encodeURIComponent(q.trim())}`)
          .then((res) => res.json())
          .then((data: { hits: BibleHit[] }) => setHits(data.hits || []))
          .catch(() => setHits([]));
        void fetch(`/api/library/search?q=${encodeURIComponent(q.trim())}`)
          .then((res) => res.json())
          .then((data: { hymns?: { title: string; text: string }[]; songs?: { title: string; text: string }[] }) =>
            setLibSongs([...(data.hymns || []), ...(data.songs || [])]),
          )
          .catch(() => setLibSongs([]));
      } else {
        setHits([]);
        setLibSongs([]);
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [q, worshipOn]);

  const songs = items.filter((item) => item.title.includes(q.trim()) && q.trim());

  const bibleItem = (hit: BibleHit): CueItem => ({
    id: newId('cue'),
    kind: 'bible',
    title: hit.ref,
    style: 'scripture',
    mediaFile: null,
    slides: parseLyrics(hit.text).length
      ? parseLyrics(`${hit.ref}\n${hit.text}`)
      : [{ id: newId('slide'), section: '', text: `${hit.ref}\n${hit.text}` }],
  });

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-24" onClick={onClose}>
      <div
        className="w-[640px] rounded-xl border border-neutral-700 bg-neutral-950 p-4 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <input
          autoFocus
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={worshipOn ? '성경 장절 또는 곡 제목 예: 시편 23:1' : '순서 제목 검색'}
          className="mb-3 w-full rounded-lg border border-neutral-700 bg-black px-3 py-3 text-lg outline-none"
        />
        <div className="max-h-80 overflow-auto">
          {libSongs.map((item) => (
            <div key={`lib-${item.title}`} className="flex items-center justify-between border-b border-neutral-800 py-2">
              <span>자료 · {item.title}</span>
              <button
                className="rounded bg-amber-500 px-3 py-1 text-black"
                onClick={() =>
                  onGo({
                    id: newId('cue'),
                    kind: 'song',
                    title: item.title,
                    style: 'center',
                    mediaFile: null,
                    slides: parseLyrics(item.text),
                  })
                }
              >
                바로 송출
              </button>
            </div>
          ))}
          {songs.map((item) => (
            <div key={item.id} className="flex items-center justify-between border-b border-neutral-800 py-2">
              <span>순서 · {item.title}</span>
              <button className="rounded bg-amber-500 px-3 py-1 text-black" onClick={() => onGo(item)}>
                바로 송출
              </button>
            </div>
          ))}
          {hits.map((hit) => (
            <div key={`${hit.file}-${hit.ref}`} className="border-b border-neutral-800 py-2">
              <div className="font-semibold text-teal-300">{hit.ref}</div>
              <div className="text-sm text-neutral-300">{hit.text}</div>
              <div className="mt-2 flex gap-2">
                <button className="rounded bg-amber-500 px-3 py-1 text-black" onClick={() => onGo(bibleItem(hit))}>
                  바로 송출
                </button>
                <button className="rounded border border-neutral-600 px-3 py-1" onClick={() => onInsert(bibleItem(hit))}>
                  순서에 넣기
                </button>
              </div>
            </div>
          ))}
          {q.trim() && songs.length === 0 && hits.length === 0 && libSongs.length === 0 && (
            <p className="py-6 text-center text-neutral-500">찾는 결과가 없습니다.</p>
          )}
        </div>
        <p className="mt-3 text-xs text-neutral-500">Esc 로 닫습니다.</p>
      </div>
    </div>
  );
}
