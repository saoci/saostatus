import { useEffect, useRef, useState } from 'preact/hooks';
import { PrivateSite } from './api.ts';

interface Snapshot<T> {
  key: string;
  data?: T;
  updated?: number;
  error?: 'private' | 'network';
  busy?: boolean;
  due?: number;
}

// One request at a time per query. A new key invalidates previous results immediately.
export function usePoll<T>(
  key: string,
  interval: number,
  refresh: number,
  load: (signal: AbortSignal) => Promise<T>,
  paused = false
) {
  const loader = useRef(load);
  loader.current = load;
  const [state, set] = useState<Snapshot<T>>({ key: '' });
  useEffect(() => {
    if (!key) {
      set({ key });
      return;
    }
    // Pause offscreen polls without clearing the last matching home-page samples.
    if (paused) return;
    let timer: number;
    let controller: AbortController | undefined;
    let failures = 0;
    async function run() {
      if (controller || document.hidden) return;
      const request = new AbortController();
      controller = request;
      set((prev) => ({ ...(prev.key === key ? prev : { key }), busy: true }));
      try {
        const data = await loader.current(request.signal);
        if (request.signal.aborted) return;
        failures = 0;
        set({ data, key, updated: Date.now(), due: Date.now() + interval });
      } catch (err) {
        if (request.signal.aborted) return;
        failures++;
        const error = err instanceof PrivateSite ? 'private' : 'network';
        set((prev) => ({
          ...(error === 'private' ? { key } : prev),
          error,
          busy: false,
          due: Date.now() + retryDelay()
        }));
      } finally {
        if (!request.signal.aborted) {
          controller = undefined;
          timer = window.setTimeout(run, failures ? retryDelay() : interval);
        }
      }
    }
    function retryDelay() {
      return Math.min(60000, Math.max(3000, Math.min(10000, interval)) * 2 ** (failures - 1));
    }
    function stop() {
      clearTimeout(timer);
      controller?.abort();
      controller = undefined;
    }
    function visibility() {
      if (document.hidden) stop();
      else void run();
    }
    document.addEventListener('visibilitychange', visibility);
    void run();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [key, interval, refresh, paused]);
  return state.key === key ? state : ({ key, busy: !!key } as Snapshot<T>);
}

export function useClock() {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) set(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
