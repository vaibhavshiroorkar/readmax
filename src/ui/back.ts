// Android's back button closes the newest open layer: a sheet, the drawer,
// book details, then the reader. With no layer open the app does not listen,
// so Android's own back (leave the app) applies.

type Close = () => void;

export interface BackStack {
  /** Adds a layer. Returns a function that removes it again. */
  push(close: Close): () => void;
  /** Closes the newest layer. False when none is open. */
  press(): boolean;
}

/** `onActiveChange` hears when the first layer opens and the last closes. */
export function createBackStack(
  onActiveChange: (active: boolean) => void,
): BackStack {
  const layers: { close: Close }[] = [];
  return {
    push(close) {
      const layer = { close };
      layers.push(layer);
      if (layers.length === 1) onActiveChange(true);
      return () => {
        const i = layers.indexOf(layer);
        if (i < 0) return;
        layers.splice(i, 1);
        if (layers.length === 0) onActiveChange(false);
      };
    },
    press() {
      const top = layers[layers.length - 1];
      top?.close();
      return top !== undefined;
    },
  };
}
