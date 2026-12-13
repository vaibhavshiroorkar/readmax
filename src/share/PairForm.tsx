// Online library on the phone: pair with a PC sharing its library, then add
// its feed as a catalog.
import { type FormEvent, useState } from "react";
import { addSource, loadSources } from "../catalog/sources";
import { logFailure } from "../util/log";
import { sharePair } from "./api";

export function PairForm({ onPaired }: { onPaired: () => void }) {
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pair = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const paired = await sharePair(address, code);
      if (!loadSources().some((s) => s.url === paired.url))
        addSource(localStorage, paired.url, "My PC");
      setNote(
        `Paired. Check that the PC shows ${paired.fingerprint}; if not, remove this catalog.`,
      );
      setCode("");
      onPaired();
    } catch (err) {
      setError(logFailure("SHARE pairing failed", err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="catalog-add" onSubmit={pair}>
      <h2>Pair with a PC</h2>
      <p className="catalog-note">
        On the PC, turn on Settings, Share my library.
      </p>
      <label>
        Address
        <input
          inputMode="url"
          placeholder="192.168.1.20:41751"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          required
        />
      </label>
      <label>
        Code
        <input
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
      </label>
      {error && (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      )}
      {note && <p className="catalog-note">{note}</p>}
      <button type="submit" disabled={busy}>
        {busy ? "Pairing..." : "Pair"}
      </button>
    </form>
  );
}
