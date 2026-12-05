import { useState } from "react";
import type { RefKind } from "./api";
import { Sheet } from "./Sheet";

/** Name a new asset. No picture is needed and nothing is rendered; you add or generate the picture on its page. */
export function AssetCreate({ kinds, kindLabel, onCreate, onClose }: {
  kinds: RefKind[]; kindLabel: Record<RefKind, string>; onCreate: (kind: RefKind, name: string) => Promise<string>; onClose: () => void;
}) {
  const [kind, setKind] = useState<RefKind>("character");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true); setErr("");
    const problem = await onCreate(kind, name.trim());
    if (problem) { setErr(problem); setBusy(false); }
  };
  return (
    <Sheet onDismiss={onClose} label="Create an asset" className="as-new" onSubmit={submit}>
      <h2>Create an asset</h2>
      <p className="sub">Name it first. Next you can describe it and generate a picture, or add your own.</p>
      <div className="as-chips" role="group" aria-label="Kind of asset">
        {kinds.map((k) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{kindLabel[k]}</button>)}
      </div>
      <label className="field"><span>Name</span>
        <input className="text-input" aria-label="Name of the asset" autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="For example: Ada, or Rooftop at night" /></label>
      {err && <div className="error-text" role="alert">{err}</div>}
      <div className="sheet-actions">
        {!name.trim() && <span className="dim">Type a name to continue.</span>}
        <div style={{ flex: 1 }} />
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={!name.trim() || busy}>{busy ? "Creating…" : "Create"}</button>
      </div>
    </Sheet>
  );
}
