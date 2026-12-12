/** Shares active requests only. Never retains results or caches clinical records. */
export function createInFlightReads() {
  const pending = new Map<string, Promise<unknown>>();
  return {
    run<T>(key: string, load: () => Promise<T>): Promise<T> {
      const existing = pending.get(key);
      if (existing) return existing as Promise<T>;
      const request = Promise.resolve().then(load);
      pending.set(key, request);
      const clear = () => {
        if (pending.get(key) === request) pending.delete(key);
      };
      void request.then(clear, clear);
      return request;
    },
    invalidate() {
      pending.clear();
    },
  };
}
