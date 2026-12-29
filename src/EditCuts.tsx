import { t as tr } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { Fold } from "./Fold";
import { api, errorText, type BeatEvery, type EditAction, type EditState } from "./api";
import { clock, cutLabel, cutNote, recipeSummary, UNIT_LABEL } from "./editView";
import * as I from "./icons";
import "./editcuts.css";

/**
 * Edit cuts: the song is the clock, so editing here never ripples. Moving the cut between two shots (a rolling edit) gives one shot the time the other loses: the film and the song keep their exact
 * length. A cut can snap to a beat, a bar or a phrase of the song. A shot can also be played backwards or hold its picture still. Everything is free, can be undone, and no take is touched.
 */
export function EditCutsSheet({ dir, onClose, onChanged, initialShot }: { dir: string; onClose: () => void; onChanged?: () => void; initialShot?: string | null }) {
  const [st, setSt] = useState<EditState | null>(null);
  const [cut, setCut] = useState(0);
  const [shot, setShot] = useState(initialShot ?? "");
  const [at, setAt] = useState("");
  const [snap, setSnap] = useState(true);
  const [freezeWhere, setFreezeWhere] = useState<"start" | "end">("end");
  const [freezeSec, setFreezeSec] = useState("0.8");
  const [every, setEvery] = useState<BeatEvery>("bar");
  const [picked, setPicked] = useState<string[]>([]);          // takes to switch between, in the order ticked
  useEffect(() => { setPicked([]); }, [shot]);
  const [pictures, setPictures] = useState<Record<string, string | null>>({});          // a still of each take, by its file, so the takes can be told apart
  const shotTakes = st?.takes?.[shot];
  const wanted = (shotTakes ?? []).map((t) => t.output).join("|");
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    api.thumbs(dir, wanted.split("|")).then((r) => { if (live) setPictures((p) => ({ ...p, ...r })); }).catch(() => {});
    return () => { live = false; };
  }, [dir, wanted]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");

  const call = useCallback(async (action: EditAction, data: Record<string, unknown> = {}, done = "") => {
    setBusy(true); setErr(""); setNote("");
    try { const s = await api.editing(dir, action, data); setSt(s); if (done) setNote(done); if (action !== "state") onChanged?.(); return s; }
    catch (e) { setErr(errorText(e)); return null; } finally { setBusy(false); }
  }, [dir, onChanged]);
  useEffect(() => { api.editing(dir, "state").then(setSt).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(() => {          // opening on a selected shot puts that shot's own cut (the one after it) first
    if (st && initialShot) { const i = st.cuts.findIndex((c) => c.left === initialShot || c.right === initialShot); if (i >= 0) setCut(i); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!st]);
  const c = st?.cuts[Math.min(cut, (st?.cuts.length ?? 1) - 1)];
  useEffect(() => { if (c) setAt(c.at.toFixed(2)); }, [c?.left, c?.right, c?.at]);      // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st && !shot && st.shots[0]) setShot(st.shots[0].id); }, [st, shot]);
  const recipe = st?.recipes[shot];

  const step = (direction: 1 | -1, unit: string) => c && call("step_cut", { left: c.left, right: c.right, direction, unit }, tr("Cut moved by a {n}.", { n: UNIT_LABEL[unit] }));
  const go = () => c && call("move_cut", { left: c.left, right: c.right, to: Number(at), snap }, tr("Cut moved."));

  return (
    <Sheet onDismiss={onClose} label={tr("Edit cuts")} className="ec-sheet">
      <div className="rv-head">
        <div><h2>{tr("Edit cuts")}</h2><p className="sub">{tr("Move the cut between two shots on the song, or play a shot backwards or hold its picture still. The film and the song keep their exact length, no take is touched, and every change can be undone. Free.")}</p></div>
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      {!st ? <p className="dim">{tr("Loading…")}</p> : st.cuts.length === 0 ? <p className="dim">{tr("This project has no neighbouring shots yet. Press Direct My Video first.")}</p> : <>
        <div className="ec-main">
          <ul className="ec-list" aria-label={tr("Cuts")}>
            {st.cuts.map((x, i) => (
              <li key={`${x.left}|${x.right}`}><button className={`ec-cut ${i === cut ? "on" : ""}`} aria-pressed={i === cut} onClick={() => setCut(i)}>
                <b>{cutLabel(x)}</b><span>{x.left_s.toFixed(2)} s | {x.right_s.toFixed(2)} s</span></button></li>))}
          </ul>
          {c && <div className="ec-panel">
            <h3>{cutLabel(c)}</h3>
            <p className="dim">{c.left}{" "}{tr("is")}{" "}{clock(c.left_s)}{" "}{tr("long and")}{" "}{c.right}{" "}{tr("is")}{" "}{clock(c.right_s)}{tr(". Moving the cut gives one the time the other loses.")}{cutNote(c, st.min_shot_s) && <b className="ec-warn"> {cutNote(c, st.min_shot_s)}</b>}</p>
            <div className="ec-steps" role="group" aria-label={tr("Move the cut by")}>
              {(["phrase", "downbeat", "beat", "frame"] as const).map((u) => (
                <span key={u} className="ec-pair">
                  <button className="btn" disabled={busy} onClick={() => step(-1, u)} aria-label={tr("Earlier by a {n}", { n: UNIT_LABEL[u] })}>◂ {UNIT_LABEL[u]}</button>
                  <button className="btn" disabled={busy} onClick={() => step(1, u)} aria-label={tr("Later by a {n}", { n: UNIT_LABEL[u] })}>{UNIT_LABEL[u]} ▸</button>
                </span>))}
            </div>
            <div className="ec-go">
              <label className="field"><span>{tr("Put the cut at (seconds)")}</span><input className="text-input" inputMode="decimal" value={at} onChange={(e) => setAt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") go(); }} /></label>
              <label className="ly-check"><input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />{" "}{tr("Snap to the song's marks (within")}{" "}{st.snap_s} s)</label>
              <button className="btn primary" disabled={busy || !Number.isFinite(Number(at))} onClick={go}>{tr("Move the cut")}</button>
            </div>
          </div>}
        </div>

        <Fold id="ec-treat" title={tr("Reverse or freeze a shot")} hint={recipeSummary(recipe) === "none" ? "" : "set"} defaultOpen={!!recipe}>
          <label className="field"><span>{tr("Shot")}</span>
            <select className="text-input" value={shot} onChange={(e) => setShot(e.target.value)}>{st.shots.map((s) => <option key={s.id} value={s.id}>{`${s.id}${st.recipes[s.id] ? " (treated)" : ""}`}</option>)}</select></label>
          <p className="dim">{tr("Now:")}{" "}{recipeSummary(recipe)}.</p>
          <label className="ly-check"><input type="checkbox" checked={!!recipe?.reverse} disabled={busy} onChange={(e) => call("set_recipe", { shot, reverse: e.target.checked }, e.target.checked ? tr("This shot will play backwards.") : tr("Back to playing forwards."))} />{" "}{tr("Play this shot backwards")}</label>
          <div className="ec-go">
            <label className="field"><span>{tr("Hold the picture still at the")}</span>
              <select className="text-input" value={freezeWhere} onChange={(e) => setFreezeWhere(e.target.value as "start" | "end")}><option value="end">{tr("end")}</option><option value="start">{tr("start")}</option></select></label>
            <label className="field"><span>{tr("for (seconds)")}</span><input className="text-input" inputMode="decimal" value={freezeSec} onChange={(e) => setFreezeSec(e.target.value)} /></label>
            <button className="btn" disabled={busy || !(Number(freezeSec) > 0)} onClick={() => call("set_recipe", { shot, freeze: { where: freezeWhere, seconds: Number(freezeSec) } }, tr("Freeze set."))}>{tr("Set the freeze")}</button>
            <button className="btn" disabled={busy || !recipe?.freeze} onClick={() => call("set_recipe", { shot, freeze: {} }, tr("Freeze taken off."))}>{tr("Take the freeze off")}</button>
          </div>
          <p className="dim">{tr("A freeze never takes more than the shot can spare. Both are put on when the film is exported; the take itself is never changed. Speed and which part of the take shows are in the shot's Take window.")}</p>
        </Fold>

        <Fold id="ec-beat" title={tr("Cut on the beat")} hint={recipe?.punch ? "set" : ""} defaultOpen={!!recipe?.punch}>
          <label className="field"><span>{tr("In shot")}</span>
            <select className="text-input" value={shot} onChange={(e) => setShot(e.target.value)}>{st.shots.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}</select></label>
          <label className="field"><span>{tr("Cut every")}</span>
            <select className="text-input" value={every} onChange={(e) => setEvery(e.target.value as BeatEvery)}><option value="beat">{tr("beat")}</option><option value="bar">{tr("bar")}</option><option value="2bars">{tr("two bars")}</option></select></label>
          <div className="ec-go" role="group" aria-label={tr("Close-ups")}>
            {([[1.12, tr("Gentle close-ups")], [1.22, "Close-ups"], [1.4, tr("Tight close-ups")]] as const).map(([zoom, label]) => (
              <button key={zoom} className="btn" disabled={busy} aria-pressed={recipe?.punch?.zoom === zoom} onClick={() => call("set_recipe", { shot, punch: { every, zoom } }, "Close-ups set.")}>{label}</button>))}
            <button className="btn" disabled={busy || !recipe?.punch} onClick={() => call("set_recipe", { shot, punch: {} }, "Close-ups taken off.")}>{tr("Take them off")}</button>
          </div>
          <p className="dim">{tr("The full picture and the close-up take turns, changing on the song. Put on when the film is exported; the take is never changed.")}</p>
          {(st.takes?.[shot]?.length ?? 0) > 1 ? <fieldset>
            <legend>{tr("Switch between takes of this performance")}</legend>
            <ul className="ec-takes">
              {st.takes![shot].map((t, i) => {
                const still = pictures[t.output], order = picked.indexOf(t.id);
                return (
                  <li key={t.id}><label className={`ec-take ${order >= 0 ? "on" : ""}`}>
                    <span className="ec-still">{still ? <img src={api.mediaUrl(`${dir}/${still}`)} alt="" /> : null}{order >= 0 && <b aria-hidden="true">{order + 1}</b>}</span>
                    <span className="ec-take-name"><input type="checkbox" checked={order >= 0} disabled={busy}
                      onChange={(e) => setPicked((p) => e.target.checked ? [...p, t.id] : p.filter((x) => x !== t.id))} />{" "}{tr("Take")}{" "}{i + 1}{t.in_use ? tr(" · in use") : ""}</span>
                    <span className="ec-take-model">{order === 0 ? tr("The base: its sound and length") : t.model}</span>
                  </label></li>);
              })}
            </ul>
            <button className="btn" disabled={busy || picked.length < 2 || picked.length > 6} onClick={async () => { if (await call("switch_takes", { shot, takes: picked, every }, tr("Made a new take that switches between them. Your other takes are kept."))) setPicked([]); }}>{tr("Make the switching take")}</button>
            <p className="dim">{tr("For lips to stay in time, choose takes of the same performance, such as one take in different outfits. Free; to go back, approve an earlier take.")}</p>
          </fieldset> : <p className="dim">{tr("A shot with two or more video takes can also switch between them.")}</p>}
        </Fold>

        <div className="rv-foot">
          <button className="btn" disabled={busy || !st.can_undo} onClick={() => call("undo", {}, tr("Put back."))}>{tr("Undo")}</button>
          <button className="btn" disabled={busy || !st.can_redo} onClick={() => call("redo", {}, tr("Done again."))}>{tr("Redo")}</button>
          <span className="dim">{st.history.length ? tr("Last change: {what}.", { what: st.history[st.history.length - 1].what }) : tr("No changes yet.")}{" "}{tr("The film is")}{" "}{clock(st.total_s)}{" "}{tr("long, as the song is.")}</span>
          <div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>{tr("Close")}</button>
        </div>
      </>}
    </Sheet>
  );
}
