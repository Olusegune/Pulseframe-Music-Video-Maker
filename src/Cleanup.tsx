import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorText, type CleanupItem, type CleanupScan } from "./api";
import { ask } from "./ask";
import * as I from "./icons";

const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

/**
 * Clean up: the videos and pictures that nothing uses any more (older takes, keyframe versions you did not pick, leftovers), with a preview of each.
 * Removing moves them to a trash folder inside the project, where they can be restored; only "Empty trash" deletes them for good.
 */
export function CleanupSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged: () => void }) {
  const [scan, setScan] = useState<CleanupScan | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");

  const apply = useCallback((s: CleanupScan, keep?: Set<string>) => {
    setScan(s);
    setPicked(new Set(s.items.filter((i) => !keep || keep.has(i.path)).map((i) => i.path)));
  }, []);
  const load = useCallback(() => api.cleanup(dir, "scan").then((s) => apply(s)).catch((e) => setErr(errorText(e))), [dir, apply]);
  useEffect(() => { load(); }, [load]);

  const items = scan?.items ?? [];
  const chosen = useMemo(() => items.filter((i) => picked.has(i.path)), [items, picked]);
  const chosenBytes = chosen.reduce((n, i) => n + i.size, 0);
  const toggle = (p: string) => setPicked((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  const url = (i: CleanupItem) => api.mediaUrl(`${dir}/${i.path}`);

  const run = async (what: string, fn: () => Promise<string>) => {
    setBusy(what); setErr(""); setNote("");
    try { setNote(await fn()); onChanged(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const remove = async () => {
    if (!chosen.length) return;
    if (!await ask(`Move ${chosen.length} file${chosen.length === 1 ? "" : "s"} (${size(chosenBytes)}) to this project's trash? You can restore them until you empty the trash.`, { ok: "Move to trash" })) return;
    await run("remove", async () => {
      const r = await api.cleanup<{ moved: number; bytes: number; skipped: { path: string; why: string }[]; scan: CleanupScan }>(dir, "discard", { paths: chosen.map((i) => i.path) });
      apply(r.scan);
      return `Moved ${r.moved} file${r.moved === 1 ? "" : "s"} (${size(r.bytes)}) to the trash.${r.skipped.length ? ` ${r.skipped.length} left alone (${r.skipped[0].why}).` : ""}`;
    });
  };
  const restore = () => run("restore", async () => {
    const r = await api.cleanup<{ restored: number; left: number; scan: CleanupScan }>(dir, "restore");
    apply(r.scan);
    return `Restored ${r.restored} file${r.restored === 1 ? "" : "s"}.${r.left ? ` ${r.left} stayed in the trash because something new is in their place.` : ""}`;
  });
  const empty = async () => {
    if (!scan?.trash.files) return;
    if (!await ask(`Delete the ${scan.trash.files} file${scan.trash.files === 1 ? "" : "s"} in the trash (${size(scan.trash.bytes)}) for good? This cannot be undone.`, { ok: "Delete for good", danger: true })) return;
    await run("empty", async () => {
      const r = await api.cleanup<{ deleted: number; bytes: number; scan: CleanupScan }>(dir, "empty");
      apply(r.scan, picked);
      return `Deleted ${r.deleted} file${r.deleted === 1 ? "" : "s"} (${size(r.bytes)}).`;
    });
  };

  const groups: [string, string, CleanupItem[]][] = [["video", "Videos", items.filter((i) => i.kind === "video")], ["image", "Pictures", items.filter((i) => i.kind === "image")], ["audio", "Audio", items.filter((i) => i.kind === "audio")]];
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass cleanup" role="dialog" aria-label="Clean up" onClick={(e) => e.stopPropagation()}>
        <div className="vs-head"><h2>Clean up</h2><div style={{ flex: 1 }} />
          <button className="btn ghost small" onClick={load} disabled={!!busy}>Refresh</button>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close size={18} /></button></div>
        <p className="sub">Videos and pictures that nothing uses any more: older takes and keyframe versions you did not pick. Anything in the film, an approved
          keyframe, a reference or something made in the last ten minutes is never listed. Removing moves files to a trash folder in this project, so you can restore them.</p>
        {!scan && !err && <p className="dim">Looking…</p>}
        {scan?.rendering ? <p className="si-problems">A render is running. Wait for it to finish before removing anything.</p> : null}
        {scan && !items.length && <p className="dim">Nothing to clean up. {scan.kept} file{scan.kept === 1 ? " is" : "s are"} in use.</p>}
        {groups.filter(([, , g]) => g.length).map(([k, label, g]) => (
          <section key={k} className="cl-group">
            <div className="cl-head"><b>{label}</b> <span className="dim">{g.length} · {size(g.reduce((n, i) => n + i.size, 0))}</span><div style={{ flex: 1 }} />
              <button className="link" onClick={() => setPicked((s) => { const n = new Set(s); g.forEach((i) => n.add(i.path)); return n; })}>All</button>
              <button className="link" onClick={() => setPicked((s) => { const n = new Set(s); g.forEach((i) => n.delete(i.path)); return n; })}>None</button></div>
            <div className="cl-grid">
              {g.map((i) => (
                <label key={i.path} className={`cl-card ${picked.has(i.path) ? "on" : ""}`} title={i.path}>
                  <input type="checkbox" aria-label={`Select ${i.name}`} checked={picked.has(i.path)} onChange={() => toggle(i.path)} />
                  {i.kind === "video" ? <video src={`${url(i)}#t=0.3`} muted preload="metadata" playsInline /> : <img src={url(i)} alt="" loading="lazy" />}
                  <span className="cl-meta">{i.shot ?? "unlisted"} · {i.model ?? i.what} · {size(i.size)}</span>
                </label>))}
            </div>
          </section>))}
        {err && <p className="error-text" role="alert">{err}</p>}
        {note && <p className="dim" role="status">{note}</p>}
        {scan && items.length > 0 && <div className="cl-actions">
          <span>{chosen.length} chosen · {size(chosenBytes)}</span><div style={{ flex: 1 }} />
          <button className="btn primary" disabled={!chosen.length || !!busy || !!scan.rendering} onClick={remove}><I.Trash size={14} /> {busy === "remove" ? "Moving…" : "Move to trash"}</button></div>}
        {scan && scan.trash.files > 0 && <div className="cl-trash">
          <I.Trash size={15} /> <span><b>Trash</b> {scan.trash.files} file{scan.trash.files === 1 ? "" : "s"} · {size(scan.trash.bytes)}</span><div style={{ flex: 1 }} />
          <button className="btn small" disabled={!!busy} onClick={restore}>Restore all</button>
          <button className="btn small ghost danger" disabled={!!busy} onClick={empty}>Empty trash…</button></div>}
      </div>
    </div>
  );
}
