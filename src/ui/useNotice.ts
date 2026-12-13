// A short status line that clears itself after five seconds.
import { useEffect, useState } from "react";

const SHOWN_MS = 5000;

export function useNotice() {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), SHOWN_MS);
    return () => clearTimeout(t);
  }, [notice]);
  return [notice, setNotice] as const;
}
