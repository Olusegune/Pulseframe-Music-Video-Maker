import { t } from "./i18n";
import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type RefKind } from "./api";
import { ProducerImport } from "./ProducerImport";
import { Sheet } from "./Sheet";
import * as I from "./icons";

type Row = { path: string; name: string; kind: RefKind; on: boolean; why?: string };
const stem = (p: string) => (p.split(/[\\/]/).pop() ?? "").replace(/\.[^.]*$/, "").replace(/[_-]+/g, " ").trim().slice(0, 80);

/** Everything that can be brought into the open project's library, from one place. Free; nothing is rendered. */
export function AssetImport({ dir, kinds, kindLabel, extensions, startKind, onClose, onImported }: {
  dir: string; kinds: RefKind[]; kindLabel: Record<string, string>; extensions: string[]; startKind: RefKind; onClose: () => void; onImported: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [from, setFrom] = useState<"files" | "package">("files");
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(0);
  const [err, setErr] = useState("");
  const set = (path: string, change: Partial<Row>) => setRows((r) => r.map((x) => (x.path === path ? { ...x, ...change } : x)));
  const choose = async () => {
    setErr("");
    try {
      const got = await open({ multiple: true, filters: [{ name: "Pictures", extensions }] });
      const paths = Array.isArray(got) ? got : got ? [got] : [];
      setRows((r) => [...r, ...paths.filter((p) => !r.some((x) => x.path === p)).map((path) => ({ path, name: stem(path), kind: startKind, on: true }))]);
    } catch (e) { setErr(errorText(e)); }
  };
  const chosen = rows.filter((r) => r.on);
  const add = async () => {
    setBusy(true); setErr("");
    let n = 0;
    for (const row of chosen) {
      try {
        const rel = (await api.importReference(dir, row.path)).ref.replace(/^project:/, "");
        await api.library(dir, "upsert", { kind: row.kind, name: row.name, files: [rel] });
        n += 1;
        setRows((r) => r.filter((x) => x.path !== row.path));
      } catch (e) { set(row.path, { why: errorText(e) }); }
    }
    setAdded((a) => a + n); setBusy(false);
    if (n) onImported();
  };
  if (from === "package") return <ProducerImport into={dir} onOpen={() => {}} onClose={onClose} onImported={onImported} />;
  return (
    <Sheet onDismiss={() => !busy && onClose()} label={t("Import into this project")} className="pi-sheet">
      <div className="vs-head"><h2>{t("Import into this project")}</h2><div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")} disabled={busy}><I.Close size={18} /></button></div>
      <p className="sub">{t("Your own pictures, or a ProducerOne package. You choose what comes in. Nothing is rendered or billed.")}</p>
      <div className="wiz-row">
        <button className="btn" onClick={choose} disabled={busy}><I.ImageIcon size={15} />{" "}{t("Choose pictures…")}</button>
        <button className="btn ghost" onClick={() => setFrom("package")} disabled={busy}><I.Folder size={15} />{" "}{t("A ProducerOne package…")}</button>
      </div>
      {rows.length > 0 && <ul className="pi-pick">{rows.map((r) => <li key={r.path}>
        <input type="checkbox" checked={r.on} disabled={busy} aria-label={t("Bring in {name}", { name: r.name })} onChange={() => set(r.path, { on: !r.on })} />
        <img src={api.mediaUrl(r.path)} alt="" />
        <input className="text-input" aria-label={t("Name of {n}", { n: r.path.split(/[\\/]/).pop() })} value={r.name} maxLength={80} disabled={busy} onChange={(e) => set(r.path, { name: e.target.value, why: undefined })} />
        <select className="text-input" aria-label={t("What {name} is", { name: r.name })} value={r.kind} disabled={busy} onChange={(e) => set(r.path, { kind: e.target.value as RefKind, why: undefined })}>
          {kinds.map((k) => <option key={k} value={k}>{kindLabel[k]}</option>)}</select>
        {r.why && <span className="error-text" role="alert">{r.why}</span>}
      </li>)}</ul>}
      {added > 0 && <div role="status">{t("{added} added to the library.", { added: added })}</div>}
      {err && <div className="error-text" role="alert">{err}</div>}
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onClose} disabled={busy}>{added ? t("Done") : t("Cancel")}</button>
        <button className="btn primary" onClick={add} disabled={busy || !chosen.length || chosen.some((r) => !r.name.trim())}>{busy ? t("Adding…") : `Add ${chosen.length || ""} to the library`.replace("  ", " ")}</button>
      </div>
    </Sheet>
  );
}
