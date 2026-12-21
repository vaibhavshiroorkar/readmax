// Stands in for @tauri-apps/api/event: no Rust sends events on the web, so
// a listener never fires and unlistening does nothing.
export type UnlistenFn = () => void;

export function listen(): Promise<UnlistenFn> {
  return Promise.resolve(() => {});
}
