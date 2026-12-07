import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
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
  const [tab, setTab] = useState<"action" | "notes" | "all" | null>(null);
  const [find, setFind] = useState("");
  const [picked, setPicked] = useState("");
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
  const every = t?.shots ?? [];
  const needs = every.filter((r) => flagged.has(r.shot));
  const notes = every.filter((r) => r.issues.length > 0 && !flagged.has(r.shot));
  const view = tab ?? (needs.length ? "action" : "notes");               // open where there is something to do
  const rows = (view === "action" ? needs : view === "notes" ? notes : every).filter((r) => r.shot.toLowerCase().includes(find.trim().toLowerCase()));
  const r = rows.find((x) => x.shot === picked) ?? rows[0];
  const f = r && flagged.get(r.shot);
  const lk = r && look[r.shot];
  const status = (shot: string, issues: number) => flagged.has(shot) ? <span className="as-badge no"><I.Alert size={12} /> Needs action</span>
    : issues ? <span className="as-badge"><I.Info size={12} /> Timing note</span> : <span className="as-badge ok"><I.Check size={12} /> Adds up</span>;
  const share = r && r.take_s ? Math.max(0, Math.min(100, ((r.used_s ?? 0) / r.take_s) * 100)) : 0;
  const tile = (id: "action" | "notes" | "all", n: number, title: string, hint: string) =>
    <button className={`wb-tile ${id === "action" ? (n ? "bad" : "good") : ""}`} aria-pressed={view === id} onClick={() => setTab(id)}><b>{n} {title}</b><small>{hint}</small></button>;

  return (
    <Sheet onDismiss={onClose} label="Shot integrity" className="wb ig-sheet">
      <div className="wb-head">
        <div><h2>Shot integrity</h2><p className="sub" role="status">{t && c ? integritySummary(t, c) : "Looking at every shot…"}</p></div>
        <div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
      </div>
      <p className="dim wb-help">Checks the timing and the prompts, free. It does not look at the pictures: for that, use "Look at the take (AI)" on a shot. Time left over in a take is usually just trimming, not a fault.</p>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      <div className="wb-tiles" role="group" aria-label="Show">
        {tile("action", needs.length, "need action", "Too many actions, or starting at the wrong moment")}
        {tile("notes", notes.length, "with notes", "Timing differences worth a look")}
        {tile("all", every.length, "shots in all", "Show every shot")}
      </div>
      <div className="wb-bar"><input type="search" className="text-input" aria-label="Find a shot" placeholder="Find a shot, such as S02" value={find} onChange={(e) => setFind(e.target.value)} /></div>
      <div className="wb-body ig-body">
        <div className="wb-table" tabIndex={0}>
          <table>
            <thead><tr><th>Shot</th><th>Planned</th><th>Take</th><th>Used</th><th>Left out</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((x) => <tr key={x.shot} className={r?.shot === x.shot ? "on" : ""} onClick={() => setPicked(x.shot)}>
                <td><button className="wb-pick" aria-current={r?.shot === x.shot} onClick={() => setPicked(x.shot)}>{x.shot}</button></td>
                <td className="num">{secs(x.intended_s)}</td><td className="num">{secs(x.take_s)}</td><td className="num">{secs(x.used_s)}</td><td className="num">{secs(x.left_out_s || null)}</td>
                <td>{status(x.shot, x.issues.length)}</td></tr>)}
            </tbody>
          </table>
          {t && rows.length === 0 && <p className="dim">Nothing to look at.</p>}
        </div>
        {r && <aside className="wb-side" aria-label={`Shot ${r.shot}`}>
          <div className="wb-side-head"><h3>{r.shot}</h3>{status(r.shot, r.issues.length)}</div>
          {r.issues.map((i) => <p key={i.kind} className="ig-issue">{i.text}</p>)}
          {r.take_s != null && <>
            <div className="ig-bar" role="img" aria-label={`The film uses ${secs(r.used_s)} of a ${secs(r.take_s)} second take`}><i style={{ width: `${share}%` }} /></div>
            <p className="dim num">Used {secs(r.used_s)} s of {secs(r.take_s)} s{r.held_s ? ` · held ${secs(r.held_s)} s` : ""}</p></>}
          <div className="ig-btns">
            {onShot && <button className="btn small primary" onClick={() => onShot(r.shot)}>Open the shot</button>}
            {f?.repairs.includes("start_end") && <button className="btn small" disabled={!!busy} onClick={() => repair(r.shot, "start_end")}>Use Start and End frames</button>}
            {f?.repairs.includes("split") && <button className="btn small" disabled={!!busy} onClick={() => repair(r.shot, "split")}>Split by actions</button>}
            {r.take_s != null && <button className="btn small ghost" disabled={!!busy} onClick={() => read(r.shot)}>{busy === r.shot ? "Looking…" : "Look at the take (AI)"}</button>}
          </div>
          {lk && <div className="ig-look" role="status"><b>{lk.verdict === "all_present" ? "The actions are in the take." : lk.verdict === "unclear" ? "The frames were too alike to tell." : lk.verdict === "most_missing" ? "Most of the actions are missing from the take." : "Some of the actions are missing."}</b> {lk.detail}
            <ol>{lk.actions.map((a, i) => <li key={i} className={lk.seen[i] ? "ok" : "no"}>{lk.seen[i] ? "seen" : "not seen"}: {a}</li>)}</ol></div>}
          <p className="dim num">{[r.actions ? `${r.actions} ${r.actions === 1 ? "action" : "actions"}` : "", r.model ? r.model.split("/").pop() : ""].filter(Boolean).join(" · ")}</p>
        </aside>}
      </div>
      <div className="wb-foot"><span className="dim">Every repair is one undoable step and never changes a take.</span><div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>Close</button></div>
    </Sheet>
  );
}
