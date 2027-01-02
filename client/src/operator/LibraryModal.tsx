import { useEffect, useState } from 'react';

interface LibraryStatus {
  config: { biblesPath: string; hymnsPath: string; songsPath: string };
  hymnCount: number;
  songCount: number;
  bibleFiles: string[];
}

export default function LibraryModal({ onClose }: { onClose: () => void }) {
  const [biblesPath, setBiblesPath] = useState('data/library/bibles');
  const [hymnsPath, setHymnsPath] = useState('data/library/hymns');
  const [songsPath, setSongsPath] = useState('data/library/songs');
  const [note, setNote] = useState('');

  const load = () => {
    void fetch('/api/library')
      .then((res) => res.json())
      .then((data: LibraryStatus) => {
        setBiblesPath(data.config.biblesPath);
        setHymnsPath(data.config.hymnsPath);
        setSongsPath(data.config.songsPath);
        setNote(`성경 ${data.bibleFiles.length}개 · 찬송 ${data.hymnCount}곡 · 찬양 ${data.songCount}곡`);
      })
      .catch(() => setNote('폴더 설정을 읽지 못했습니다.'));
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    const res = await fetch('/api/library', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ biblesPath, hymnsPath, songsPath }),
    });
    const data = (await res.json()) as LibraryStatus;
    setNote(`저장했습니다. 성경 ${data.bibleFiles.length}개 · 찬송 ${data.hymnCount}곡 · 찬양 ${data.songCount}곡`);
  };

  const scan = async () => {
    const res = await fetch('/api/library/scan', { method: 'POST' });
    const data = (await res.json()) as LibraryStatus;
    setNote(`다시 읽었습니다. 성경 ${data.bibleFiles.length}개 · 찬송 ${data.hymnCount}곡 · 찬양 ${data.songCount}곡`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-20" onClick={onClose}>
      <div className="w-[560px] rounded-xl border border-neutral-700 bg-neutral-950 p-4" onClick={(event) => event.stopPropagation()}>
        <h2 className="mb-3 text-lg font-semibold text-teal-300">자료 폴더 설정</h2>
        <label className="mb-2 block text-sm">
          성경 폴더
          <input className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2" value={biblesPath} onChange={(event) => setBiblesPath(event.target.value)} />
        </label>
        <label className="mb-2 block text-sm">
          찬송가 폴더
          <input className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2" value={hymnsPath} onChange={(event) => setHymnsPath(event.target.value)} />
        </label>
        <label className="mb-3 block text-sm">
          찬양 폴더
          <input className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2" value={songsPath} onChange={(event) => setSongsPath(event.target.value)} />
        </label>
        <div className="flex gap-2">
          <button className="rounded bg-teal-400 px-3 py-2 text-black" onClick={() => void save()}>
            저장
          </button>
          <button className="rounded border border-neutral-600 px-3 py-2" onClick={() => void scan()}>
            폴더 다시 스캔
          </button>
          <button className="rounded border border-neutral-600 px-3 py-2" onClick={onClose}>
            닫기
          </button>
        </div>
        {note && <p className="mt-3 text-sm text-neutral-300">{note}</p>}
      </div>
    </div>
  );
}
