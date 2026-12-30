import { t as tr } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type DirectorStyle, type DirectorStyleResult } from "./api";
import { byRegion, paceLine, traitLines } from "./styleView";
import * as I from "./icons";
import "./directorstyle.css";

/**
 * Director style: direct the film in the manner of a filmmaker (Coogler, Nolan, Villeneuve and others), or describe your own. A style is a set of craft traits (pace, camera, light,
 * performance, motifs). Only the traits reach the Director, never a name, and your project's look is never changed. Choosing is free; describing your own asks the AI brain (a few cents, or free on a
 * local model) and you review the traits before using them.
 */
export function DirectorStyleSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [data, setData] = useState<DirectorStyleResult | null>(null);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<DirectorStyle | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(() => api.directorStyle(dir, "get").then(setData).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(""); setNote(""); try { await fn(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } };

  const choose = (id: string) => run(async () => {
    const r = await api.directorStyle(dir, "set", { id });
    setNote(r.look_note ? tr("Using {name}. {look_note}", { name: r.style?.name, look_note: r.look_note }) : tr("Using {name}. The Director applies it the next time it directs.", { name: r.style?.name }));
    setDraft(null); await load(); onChanged?.();
  });
  const clear = () => run(async () => { await api.directorStyle(dir, "clear"); setNote(tr("Directing without a style.")); await load(); onChanged?.(); });
  const describe = () => run(async () => { const r = await api.directorStyle(dir, "expand", { query }); setDraft(r.style); });
  const useDraft = () => run(async () => {
    if (!draft) return;
    const r = await api.directorStyle(dir, "set", { custom: draft });
    setNote(tr("Using {name}.", { name: r.style?.name })); setDraft(null); setQuery(""); await load(); onChanged?.();
  });

  const cur = data?.style ?? null;
  return (
    <Sheet onDismiss={onClose} label={tr("Director style")} className="dst-sheet">
      <div className="rv-head">
        <div><h2>{tr("Director style")}</h2><p className="sub">{tr("Direct the film in the manner of a filmmaker, or describe your own. Only the craft (pace, camera, light, acting) is used, never a name, and your look is not changed.")}</p></div>
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      {!data ? <p className="dim">{tr("Loading…")}</p> : <>
        <p className="dst-now" role="status">{cur ? <>{tr("Now directing in the manner of")}{" "}<b>{cur.name}</b>: {cur.tagline || paceLine(cur)} <button className="btn small" disabled={busy} onClick={clear}>{tr("Stop using it")}</button></> : tr("No style chosen: the Director uses your script and the song alone.")}</p>
        <div className="dst-regions">
          {byRegion(data.styles ?? []).map((g) => (
            <section key={g.region} aria-label={g.region}>
              <h3>{g.region}</h3>
              <div className="dst-grid">
                {g.styles.map((s) => (
                  <button key={s.id} className={`dst-card ${cur?.id === s.id ? "on" : ""}`} aria-pressed={cur?.id === s.id} disabled={busy} onClick={() => choose(s.id)}>
                    <b>{s.name}</b><span>{s.tagline}</span></button>))}
              </div>
            </section>))}
        </div>
        <section className="dst-own" aria-label={tr("Describe your own")}>
          <h3>{tr("Or describe one")}</h3>
          <div className="dst-row">
            <input className="text-input" value={query} maxLength={200} placeholder={tr("A filmmaker's name, or a manner: slow, warm, handheld…")} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && query.trim().length > 1 && !busy) describe(); }} aria-label={tr("A filmmaker or a manner")} />
            <button className="btn" disabled={busy || query.trim().length < 2} onClick={describe}>{busy ? tr("Working…") : tr("Show its craft")}</button>
          </div>
          <p className="dim">{tr("This asks your AI brain (a few cents, or free on a local model) and saves nothing until you choose to use it.")}</p>
          {draft && <div className="dst-draft">
            <h4>{draft.name}</h4>
            <ul>{traitLines(draft).map((t) => <li key={t}>{t}</li>)}</ul>
            <div className="dst-row"><button className="btn primary" disabled={busy} onClick={useDraft}>{tr("Use this style")}</button><button className="btn" onClick={() => setDraft(null)}>{tr("Not this")}</button></div>
          </div>}
        </section>
      </>}
    </Sheet>
  );
}
