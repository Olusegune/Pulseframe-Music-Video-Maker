import { useCallback, useEffect, useState } from "react";
import { api, errorText, type IntegrityCoverage, type IntegrityTable } from "./api";
import { ask } from "./ask";
import * as I from "./icons";

type Survival = { actions: string[]; seen: boolean[]; verdict: string; detail: string };

/** What the sheet says at the top. Pure. */
export function integritySummary(t: Pick<IntegrityTable, "shots" | "with_issues">, c: Pick<IntegrityCoverage, "flagged">): string {
  if (!t.shots.length) return "There are no shots yet.";
  if (!t.with_issues && !c.flagged) return `All ${t.shots.length} shots add up: each has its time, its take (or is waiting for one) and a picture that starts where it starts.`;
  return `${c.flagged} ${c.flagged === 1 ? "shot lists" : "shots list"} more actions than a clip can show or start from the wrong moment; ${t.with_issues} ${t.with_issues === 1 ? "shot has" : "shots have"} something to look at in all.`;
}

const secs = (x: number | null | undefined) => (x == null ? "–" : `${x.toFixed(1)}`);

/** Shot integrity: for every shot, the seconds intended, in the take, used by the film, left out and held, the actions it lists, and what is wrong, with the repairs. It can tell BEFORE rendering that a shot
 *  lists twelve actions for thirteen seconds and shows only the last one; and, with a vision model (free if local), whether a finished take shows its actions. Nothing is repaired without your pressing it. */
export function IntegritySheet({ dir, onClose, onChanged, onShot }: { dir: string; onClose: () => void; onChanged?: () => void; onShot?: (id: string) => void }) {
  const [t, setT] = useState<IntegrityTable | null>(null);
  const [c, setC] = useState<IntegrityCoverage | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [look, setLook] = useState<Record<string, Survival>>({});
  const [all, setAll] = useState(false);
  const load = useCallback(() => {
    Promise.all([api.integrity<IntegrityTable>(dir, "table"), api.integrity<IntegrityCoverage>(dir, "coverage")]).then(([a, b]) => { setT(a); setC(b); }).catch((e) => setErr(errorText(e)));
  }, [dir]);
  useEffect(load, [load]);

  const repair = async (shot: string, kind: "start_end" | "split") => {
    const q = kind === "split" ? `Split ${shot} into shots of a few actions each?\n\nEvery word is kept, in order, and the song's clock does not change. The shot's old take and picture stay with the first part and are marked as made for the old length.`
      : `Describe ${shot}'s first moment as its start picture and its last as its end picture?\n\nThe original picture prompt is kept on the shot. You can then make the start and end pictures in the shot's Start and End frames.`;
    if (!await ask(q, { ok: kind === "split" ? "Split the shot" : "Use start and end frames" })) return;
    setBusy(shot); setErr(""); setNote("");
    try {
      const r = await api.integrity<{ into?: string[] }>(dir, kind, { shot });
      setNote(kind === "split" ? `${shot} is now ${r.into?.join(", ")}. Make their pictures and videos as usual.` : `${shot} now starts from its first moment and ends on its last. Make its start and end pictures in the shot's Start and End frames.`);
      onChanged?.(); load();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const read = async (shot: string) => {
    if (!await ask(`Look at ${shot}'s take with the AI brain's vision model?\n\nA few frames are sent to the model you chose in Settings (AI brain). A model on this computer is free; a cloud model charges a few cents. Nothing is changed.`, { ok: "Look at the take" })) return;
    setBusy(shot); setErr("");
    try { const r = await api.integrity<Survival>(dir, "survival", { shot }); setLook((x) => ({ ...x, [shot]: r })); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };

  const flagged = new Map((c?.shots ?? []).map((s) => [s.shot, s]));
  const rows = (t?.shots ?? []).filter((r) => all || r.issues.length > 0);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass ig-sheet" role="dialog" aria-label="Shot integrity" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <div><h2>Shot integrity</h2><p className="sub" role="status">{t && c ? integritySummary(t, c) : "Looking at every shot…"}</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        <p className="dim">A shot can lose its action before anything is exported: too many actions for its time, or a picture that shows only the last of them so the video starts from there. This checks the arithmetic and the prompts, free, before you pay for video.</p>
        {err && <div className="error-text" role="alert">{err}</div>}
        {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
        <label className="ds-check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show every shot, not only the ones with something to look at</label>
        <div className="ig-list">
          {rows.map((r) => {
            const f = flagged.get(r.shot);
            const lk = look[r.shot];
            return (
              <article key={r.shot} className={`ig-row ${r.issues.length ? "warn" : ""}`}>
                <div className="ig-head">
                  <button className="link" onClick={() => onShot?.(r.shot)}><b>{r.shot}</b></button>
                  <span className="dim num">intended {secs(r.intended_s)} s · take {secs(r.take_s)} s · used {secs(r.used_s)} s{r.left_out_s ? ` · left out ${secs(r.left_out_s)} s` : ""}{r.held_s ? ` · held ${secs(r.held_s)} s` : ""}{r.actions ? ` · ${r.actions} actions` : ""}{r.model ? ` · ${r.model.split("/").pop()}` : ""}</span>
                </div>
                {r.issues.map((i) => <p key={i.kind} className="dim ig-issue">{i.text}</p>)}
                {f && <div className="ig-btns">
                  {f.repairs.includes("start_end") && <button className="btn small" disabled={!!busy} onClick={() => repair(r.shot, "start_end")}>Use Start and End frames</button>}
                  {f.repairs.includes("split") && <button className="btn small" disabled={!!busy} onClick={() => repair(r.shot, "split")}>Split by actions</button>}
                  {r.take_s != null && <button className="btn small ghost" disabled={!!busy} onClick={() => read(r.shot)}>{busy === r.shot ? "Looking…" : "Look at the take (AI)"}</button>}
                </div>}
                {lk && <div className="ig-look" role="status"><b>{lk.verdict === "all_present" ? "The actions are in the take." : lk.verdict === "unclear" ? "The frames were too alike to tell." : lk.verdict === "most_missing" ? "Most of the actions are missing from the take." : "Some of the actions are missing."}</b> {lk.detail}
                  <ol>{lk.actions.map((a, i) => <li key={i} className={lk.seen[i] ? "ok" : "no"}>{lk.seen[i] ? "seen" : "not seen"}: {a}</li>)}</ol></div>}
              </article>);
          })}
          {t && rows.length === 0 && <p className="dim">Nothing to look at.</p>}
        </div>
        <div className="rv-foot"><span className="dim">Every repair is one undoable step and never changes a take.</span><div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
