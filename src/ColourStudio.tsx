import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Sheet } from "./Sheet";
import { Fold } from "./Fold";
import { api, errorText, type Grade, type GradingAction, type GradingState } from "./api";
import { gradeSummary, isEmptyGrade, scopeKey, SLIDER_GROUPS, withValue, type Scope } from "./gradeView";
import * as I from "./icons";
import "./colourstudio.css";

/**
 * Colour Studio: a creative grade for the whole film, one scene or one shot, with .cube LUTs. Free and local, and it never changes a take: the grade is put on when the film is put together,
 * through the same filter text that makes the before-and-after frame you see here. The colour match (the cast fix) still comes first; this is the look on top.
 */
export function ColourStudioSheet({ dir, onClose, initialShot }: { dir: string; onClose: () => void; initialShot?: string | null }) {
  const [st, setSt] = useState<GradingState | null>(null);
  const [scope, setScope] = useState<Scope>("film");
  const [scene, setScene] = useState("");
  const [shot, setShot] = useState(initialShot ?? "");
  const [draft, setDraft] = useState<Grade>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [still, setStill] = useState<{ before: string; after: string } | null>(null);      // the shot's picture, as it is and with the sliders as they are now, kept up to date as they move
  const [clip, setClip] = useState<{ before: string; after: string } | null>(null);       // three seconds of the shot, graded, to play
  const [showBefore, setShowBefore] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [lookErr, setLookErr] = useState("");
  const [lookShot, setLookShot] = useState("");
  const [lutKind, setLutKind] = useState<"creative" | "technical">("creative");
  const [lutSpace, setLutSpace] = useState("rec709");
  const [lookName, setLookName] = useState("");
  const seq = useRef(0);

  const scenes = useMemo(() => { const m = new Map<number, string>(); for (const s of st?.shots ?? []) if (s.scene != null && !m.has(s.scene)) m.set(s.scene, s.heading); return [...m.entries()]; }, [st?.shots]);
  const key = scopeKey(scope, scene, shot);
  const table = st ? (scope === "scene" ? st.grades.scenes : st.grades.shots) : {};
  const saved: Grade = !st ? {} : scope === "film" ? st.grades.film : table[key] ?? {};
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);

  const apply = useCallback((s: GradingState) => { setSt(s); }, []);
  const call = useCallback(async (action: GradingAction, data: Record<string, unknown> = {}, done = "") => {
    setBusy(true); setErr(""); setNote("");
    try { const s = await api.grading(dir, action, data); apply(s); if (done) setNote(done); return s; }
    catch (e) { setErr(errorText(e)); return null; } finally { setBusy(false); }
  }, [dir, apply]);

  useEffect(() => { api.grading(dir, "state").then((s) => { setSt(s); }).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(() => {          // choosing another scope, scene or shot (or an undo) puts that place's saved grade in the sliders
    if (st && (scope === "film" || key)) setDraft(saved);
    setClip(null); setLookShot("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, key, st?.revision]);
  useEffect(() => { if (st && !shot && st.shots[0]) setShot(st.shots[0].id); if (st && !scene && scenes[0]) setScene(String(scenes[0][0])); }, [st, shot, scene, scenes]);

  const previewShot = lookShot || (scope === "shot" ? shot : (st?.shots.find((s) => scope === "scene" ? String(s.scene) === scene : true)?.id ?? ""));
  const draftKey = JSON.stringify(draft);
  // the picture follows the sliders: a moment after they stop, the shot is drawn again through the very filter text the export will use
  useEffect(() => {
    if (!st || !previewShot) return;
    setClip(null);
    const n = ++seq.current;
    const timer = setTimeout(async () => {
      setUpdating(true);
      try {
        const r = await api.grading<{ before: string; after: string }>(dir, "preview", { shot: previewShot, grade: draft });
        if (n === seq.current) { setStill(r); setLookErr(""); }
      } catch (e) { if (n === seq.current) setLookErr(errorText(e)); } finally { if (n === seq.current) setUpdating(false); }
    }, still ? 450 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st?.revision, previewShot, draftKey, dir]);
  const playClip = async () => {
    if (!previewShot) return;
    const n = ++seq.current;
    setUpdating(true); setLookErr("");
    try { const r = await api.grading<{ before: string; after: string }>(dir, "preview_clip", { shot: previewShot, grade: draft }); if (n === seq.current) setClip(r); }
    catch (e) { setLookErr(errorText(e)); } finally { setUpdating(false); }
  };
  const importLut = async () => {
    const path = await openDialog({ filters: [{ name: "Colour LUT", extensions: ["cube"] }] });
    if (typeof path === "string") await call("lut_import", { path, kind: lutKind, space_in: lutSpace, space_out: "rec709" }, "LUT added to the library.");
  };
  const scopeReady = scope === "film" || !!key;
  const here = st?.swing[scope === "film" ? "film" : `${scope}:${key}`];
  const lut = draft.lut;
  const url = (rel: string) => api.mediaUrl(`${dir}/${rel}`);

  return (
    <Sheet onDismiss={onClose} label="Colour Studio" className="cst-sheet">
      <div className="rv-head">
        <div><h2>Colour Studio</h2><p className="sub">The look on top of your pictures: one grade for the whole film, a scene or a shot. It never changes a take; it is put on when the film is exported. Free.</p></div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      {!st ? <p className="dim">Loading…</p> : <>
        <div className="cst-scope">
          <div className="prs-filters" role="group" aria-label="Where the grade goes">
            {(["film", "scene", "shot"] as Scope[]).map((s) => <button key={s} className={`chip ${scope === s ? "on" : ""}`} aria-pressed={scope === s} onClick={() => setScope(s)}>{s === "film" ? "Whole film" : s === "scene" ? "One scene" : "One shot"}</button>)}
          </div>
          {scope === "scene" && <select className="text-input" aria-label="Scene" value={scene} onChange={(e) => setScene(e.target.value)}>{scenes.map(([n, h]) => <option key={n} value={n}>{`Scene ${n}${h ? `: ${h.toLowerCase()}` : ""}`}</option>)}</select>}
          {scope === "shot" && <select className="text-input" aria-label="Shot" value={shot} onChange={(e) => setShot(e.target.value)}>{st.shots.map((s) => <option key={s.id} value={s.id}>{s.scene == null && s.heading ? `${s.id} · ${s.heading}` : s.id}</option>)}</select>}
          <span className="dim cst-order">The film's grade goes on first, then the scene's, then the shot's.</span>
        </div>

        <div className="cst-main">
          <div className="cst-sliders">
            <Fold id="cst-lut" title="LUT" hint={lut ? st.luts.find((l) => l.id === lut.id)?.name ?? "" : "none"} defaultOpen>
              <label className="field"><span>Look-up table</span>
                <select className="text-input" value={lut?.id ?? ""} disabled={!scopeReady} onChange={(e) => setDraft(e.target.value ? { ...draft, lut: { id: e.target.value, intensity: lut?.intensity ?? 1 } } : (({ lut: _l, ...rest }) => rest)(draft))}>
                  <option value="">None</option>
                  {st.luts.map((l) => <option key={l.id} value={l.id} disabled={l.space_in !== st.picture_space || l.space_out !== st.picture_space}>{`${l.favorite ? "★ " : ""}${l.name} (${l.kind})${l.space_in !== st.picture_space || l.space_out !== st.picture_space ? ` – needs ${l.space_in}` : ""}`}</option>)}
                </select></label>
              {lut && <label className="cst-row"><span>Strength</span><input type="range" min={0} max={1} step={0.05} value={lut.intensity} aria-label="LUT strength" onChange={(e) => setDraft({ ...draft, lut: { id: lut.id, intensity: Number(e.target.value) } })} /><output>{Math.round(lut.intensity * 100)}%</output></label>}
              <div className="cst-lutadd">
                <select className="text-input" aria-label="Kind of LUT" value={lutKind} onChange={(e) => setLutKind(e.target.value as "creative" | "technical")}><option value="creative">Creative look</option><option value="technical">Technical conversion</option></select>
                <select className="text-input" aria-label="Colour space the LUT expects" value={lutSpace} onChange={(e) => setLutSpace(e.target.value)}>{st.spaces.map((s) => <option key={s} value={s}>{`Expects ${s}`}</option>)}</select>
                <button className="btn" disabled={busy} onClick={importLut}>Add a .cube file…</button>
              </div>
              <p className="dim">Pictures here are Rec.709, so only LUTs made for Rec.709 are applied. A LUT for log or HDR footage is kept in the library, greyed out, and never used by guesswork.</p>
              {st.luts.length > 0 && <ul className="cst-luts">{st.luts.map((l) => (
                <li key={l.id}><span>{l.name} <i className="dim">{l.kind}, {l.dims}D {l.size}</i></span>
                  <button className="link" onClick={() => call("lut_favorite", { id: l.id, on: !l.favorite })}>{l.favorite ? "Unfavourite" : "Favourite"}</button>
                  <button className="link" onClick={() => call("lut_remove", { id: l.id }, "LUT removed.")}>Remove</button></li>))}</ul>}
            </Fold>
            {SLIDER_GROUPS.map((g) => (
              <Fold key={g.id} id={`cst-${g.id}`} title={g.title} hint={g.keys.some((k) => draft[k.key] !== undefined) ? "changed" : ""} defaultOpen={g.open}>
                {g.keys.map((k) => {
                  const [lo, hi, dflt] = st.ranges[k.key] ?? [-1, 1, 0];
                  const v = typeof draft[k.key] === "number" ? (draft[k.key] as number) : dflt;
                  return (
                    <label key={k.key} className="cst-row"><span>{k.label}</span>
                      <input type="range" min={lo} max={hi} step={k.step} value={v} disabled={!scopeReady} aria-label={k.label} onChange={(e) => setDraft(withValue(draft, k.key, Number(e.target.value), dflt))} />
                      <output>{v === dflt ? "0" : v.toFixed(k.step < 0.1 ? 2 : 1)}</output>
                    </label>);
                })}
              </Fold>))}
          </div>

          <div className="cst-view">
            <div className="cst-display" aria-live="polite">
              {clip ? <video key={showBefore ? clip.before : clip.after} src={url(showBefore ? clip.before : clip.after)} autoPlay loop muted playsInline controls aria-label={`${previewShot}, ${showBefore ? "before" : "with the grade"}`} />
                : still ? <img src={url(showBefore ? still.before : still.after)} alt={`${previewShot} ${showBefore ? "before the grade" : "with the grade"}`} />
                : <p className="dim">{lookErr || (previewShot ? "Drawing the shot…" : "This project has no shots yet to look at.")}</p>}
              {(clip || still) && <span className="cst-tag">{showBefore ? "Before" : "With this grade"} · {previewShot}</span>}
              {updating && <span className="cst-upd" role="status">Updating…</span>}
            </div>
            {lookErr && (clip || still) && <p className="dim" role="status">{lookErr}</p>}
            <div className="cst-compare">
              <label className="field"><span>Look at shot</span>
                <select className="text-input" value={previewShot} onChange={(e) => setLookShot(e.target.value)}>{st.shots.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}</select></label>
              <button className="btn" aria-pressed={showBefore} onClick={() => setShowBefore((v) => !v)}>{showBefore ? "Showing before: show the grade" : "Compare with before"}</button>
              <button className="btn" disabled={busy || updating || !previewShot} onClick={playClip}>Play 3 seconds</button>
            </div>
            <div className="cst-actions">
              <button className="btn primary" disabled={busy || !scopeReady || !changed} onClick={() => call(isEmptyGrade(draft) ? "clear_grade" : "set_grade", { scope, key, grade: draft }, isEmptyGrade(draft) ? "Grade taken off." : "Grade saved. It is put on when you export.")}>Save grade</button>
              <button className="btn" disabled={busy || isEmptyGrade(draft)} onClick={() => setDraft({})}>Reset sliders</button>
            </div>
            <p className="dim cst-sum">{here || !isEmptyGrade(saved) ? `Saved here: ${gradeSummary(saved)}.` : "Nothing is saved here yet."}</p>
            {here?.clipped_whites && <p className="error-text" role="alert">This grade pushes the brightest parts to pure white, so detail there is lost. Lower exposure, gain or contrast.</p>}
            {here?.crushed_blacks && <p className="error-text" role="alert">This grade crushes the darkest parts to pure black, so detail there is lost. Raise lift or blacks, or ease the contrast.</p>}
          </div>
        </div>

        <Fold id="cst-looks" title="My looks" hint={st.presets.length ? `${st.presets.length} saved` : ""}>
          <div className="cst-lutadd">
            <input className="text-input" placeholder="Name this grade to keep it" aria-label="Name for a saved look" value={lookName} onChange={(e) => setLookName(e.target.value)} />
            <button className="btn" disabled={busy || !lookName.trim() || isEmptyGrade(saved)} onClick={() => call("preset_save", { name: lookName, scope, key }, "Look kept.").then(() => setLookName(""))}>Keep the saved grade as a look</button>
          </div>
          {st.presets.length === 0 ? <p className="dim">A saved look can be put on any film, scene or shot in one press.</p> :
            <ul className="cst-luts">{st.presets.map((p) => (
              <li key={p.name}><span>{p.name} <i className="dim">{gradeSummary(p.grade)}</i></span>
                <button className="link" disabled={!scopeReady} onClick={() => call("preset_apply", { name: p.name, scope, key }, "Look put on.")}>Use here</button>
                <button className="link" onClick={() => call("preset_delete", { name: p.name }, "Look deleted.")}>Delete</button></li>))}</ul>}
        </Fold>

        <div className="rv-foot">
          <button className="btn" disabled={busy || !st.can_undo} onClick={() => call("undo", {}, "Put back.")}>Undo</button>
          <button className="btn" disabled={busy || !st.can_redo} onClick={() => call("redo", {}, "Done again.")}>Redo</button>
          <span className="dim">{st.history.length ? `Last change: ${st.history[st.history.length - 1].what}.` : "No changes yet."}</span>
          <div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>Close</button>
        </div>
      </>}
    </Sheet>
  );
}
