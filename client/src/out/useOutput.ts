import { useEffect, useState } from 'react';
import { PresenterSocket } from '../socket';
import type { PresenterState } from '../types';
import { emptyState } from '../types';

// 출력 화면 공통: 상태 수신, 화면 꺼짐 방지, 2초 뒤 커서 숨김
export function useOutput(role: string) {
  const preview = new URLSearchParams(window.location.search).get('preview') === '1';
  const helloRole = preview ? 'preview' : role;
  const [state, setState] = useState<PresenterState>(emptyState());
  const [connected, setConnected] = useState(false);
  const [socket, setSocket] = useState<PresenterSocket | null>(null);

  useEffect(() => {
    const link = new PresenterSocket(helloRole);
    setSocket(link);
    const stop = link.subscribe((next, ok) => {
      setState(next);
      setConnected(ok);
    });
    link.connect();
    return () => {
      stop();
      link.close();
    };
  }, [helloRole]);

  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        if ('wakeLock' in navigator) {
          lock = await navigator.wakeLock.request('screen');
          document.documentElement.dataset.wakeLock = lock ? 'held' : 'none';
        } else {
          document.documentElement.dataset.wakeLock = 'unsupported';
        }
      } catch {
        // 브라우저가 거절해도 송출은 계속합니다.
        document.documentElement.dataset.wakeLock = 'denied';
      }
    };
    void request();
    const onVis = () => {
      if (document.visibilityState === 'visible') void request();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release();
    };
  }, []);

  useEffect(() => {
    let timer = 0;
    const root = document.documentElement;
    const hide = () => root.classList.add('hide-cursor');
    const show = () => {
      root.classList.remove('hide-cursor');
      window.clearTimeout(timer);
      timer = window.setTimeout(hide, 2000);
    };
    root.classList.add('out-screen');
    if (role === 'out-broadcast') root.classList.add('broadcast-out');
    show();
    window.addEventListener('mousemove', show);
    return () => {
      window.removeEventListener('mousemove', show);
      window.clearTimeout(timer);
      root.classList.remove('hide-cursor', 'out-screen', 'broadcast-out');
    };
  }, []);

  return { state, connected, socket };
}
