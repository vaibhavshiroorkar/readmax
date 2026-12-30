// Stands in for @tauri-apps/api/event. No Rust sends events in a browser;
// the page itself sends those of dropped files (drop.ts).
export type UnlistenFn = () => void;

type Listener = (event: { payload: never }) => void;

const listeners = new Map<string, Set<Listener>>();

export function listen(name: string, heard: Listener): Promise<UnlistenFn> {
  const all = listeners.get(name) ?? new Set();
  listeners.set(name, all.add(heard));
  return Promise.resolve(() => void all.delete(heard));
}

export function emit(name: string, payload: unknown): void {
  for (const heard of listeners.get(name) ?? [])
    heard({ payload: payload as never });
}
