import { t } from "./i18n";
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
    if (typeof path === "string") await call("lut_import", { path, kind: lutKind, space_in: lutSpace, space_out: "rec709" }, t("LUT added to the library."));
  };
  const scopeReady = scope === "film" || !!key;
  const here = st?.swing[scope === "film" ? "film" : `${scope}:${key}`];
  const lut = draft.lut;
  const url = (rel: string) => api.mediaUrl(`${dir}/${rel}`);

  return (
    <Sheet onDismiss={onClose} label={t("Colour Studio")} className="cst-sheet">
      <div className="rv-head">
        <div><h2>{t("Colour Studio")}</h2><p className="sub">{t("The look on top of your pictures: one grade for the whole film, a scene or a shot. It never changes a take; it is put on when the film is exported. Free.")}</p></div>
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      {!st ? <p className="dim">{t("Loading…")}</p> : <>
        <div className="cst-scope">
          <div className="prs-filters" role="group" aria-label={t("Where the grade goes")}>
            {(["film", "scene", "shot"] as Scope[]).map((s) => <button key={s} className={`chip ${scope === s ? "on" : ""}`} aria-pressed={scope === s} onClick={() => setScope(s)}>{s === "film" ? t("Whole film") : s === "scene" ? t("One scene") : t("One shot")}</button>)}
          </div>
          {scope === "scene" && <select className="text-input" aria-label={t("Scene")} value={scene} onChange={(e) => setScene(e.target.value)}>{scenes.map(([n, h]) => <option key={n} value={n}>{t("Scene {n}{n2}", { n: n, n2: h ? `: ${h.toLowerCase()}` : "" })}</option>)}</select>}
          {scope === "shot" && <select className="text-input" aria-label={t("Shot")} value={shot} onChange={(e) => setShot(e.target.value)}>{st.shots.map((s) => <option key={s.id} value={s.id}>{s.scene == null && s.heading ? `${s.id} · ${s.heading}` : s.id}</option>)}</select>}
          <span className="dim cst-order">{t("The film's grade goes on first, then the scene's, then the shot's.")}</span>
        </div>

        <div className="cst-main">
          <div className="cst-sliders">
            <Fold id="cst-lut" title={t("LUT")} hint={lut ? st.luts.find((l) => l.id === lut.id)?.name ?? "" : "none"} defaultOpen>
              <label className="field"><span>{t("Look-up table")}</span>
                <select className="text-input" value={lut?.id ?? ""} disabled={!scopeReady} onChange={(e) => setDraft(e.target.value ? { ...draft, lut: { id: e.target.value, intensity: lut?.intensity ?? 1 } } : (({ lut: _l, ...rest }) => rest)(draft))}>
                  <option value="">{t("None")}</option>
                  {st.luts.map((l) => <option key={l.id} value={l.id} disabled={l.space_in !== st.picture_space || l.space_out !== st.picture_space}>{`${l.favorite ? "★ " : ""}${l.name} (${l.kind})${l.space_in !== st.picture_space || l.space_out !== st.picture_space ? ` – needs ${l.space_in}` : ""}`}</option>)}
                </select></label>
              {lut && <label className="cst-row"><span>{t("Strength")}</span><input type="range" min={0} max={1} step={0.05} value={lut.intensity} aria-label={t("LUT strength")} onChange={(e) => setDraft({ ...draft, lut: { id: lut.id, intensity: Number(e.target.value) } })} /><output>{Math.round(lut.intensity * 100)}%</output></label>}
              <div className="cst-lutadd">
                <select className="text-input" aria-label={t("Kind of LUT")} value={lutKind} onChange={(e) => setLutKind(e.target.value as "creative" | "technical")}><option value="creative">{t("Creative look")}</option><option value="technical">{t("Technical conversion")}</option></select>
                <select className="text-input" aria-label={t("Colour space the LUT expects")} value={lutSpace} onChange={(e) => setLutSpace(e.target.value)}>{st.spaces.map((s) => <option key={s} value={s}>{t("Expects {s}", { s: s })}</option>)}</select>
                <button className="btn" disabled={busy} onClick={importLut}>{t("Add a .cube file…")}</button>
              </div>
              <p className="dim">{t("Pictures here are Rec.709, so only LUTs made for Rec.709 are applied. A LUT for log or HDR footage is kept in the library, greyed out, and never used by guesswork.")}</p>
              {st.luts.length > 0 && <ul className="cst-luts">{st.luts.map((l) => (
                <li key={l.id}><span>{l.name} <i className="dim">{l.kind}, {l.dims}D {l.size}</i></span>
                  <button className="link" onClick={() => call("lut_favorite", { id: l.id, on: !l.favorite })}>{l.favorite ? t("Unfavourite") : t("Favourite")}</button>
                  <button className="link" onClick={() => call("lut_remove", { id: l.id }, t("LUT removed."))}>{t("Remove")}</button></li>))}</ul>}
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
              {clip ? <video key={showBefore ? clip.before : clip.after} src={url(showBefore ? clip.before : clip.after)} autoPlay loop muted playsInline controls aria-label={`${previewShot}, ${showBefore ? "before" : t("with the grade")}`} />
                : still ? <img src={url(showBefore ? still.before : still.after)} alt={`${previewShot} ${showBefore ? t("before the grade") : t("with the grade")}`} />
                : <p className="dim">{lookErr || (previewShot ? t("Drawing the shot…") : t("This project has no shots yet to look at."))}</p>}
              {(clip || still) && <span className="cst-tag">{showBefore ? t("Before") : t("With this grade")} · {previewShot}</span>}
              {updating && <span className="cst-upd" role="status">{t("Updating…")}</span>}
            </div>
            {lookErr && (clip || still) && <p className="dim" role="status">{lookErr}</p>}
            <div className="cst-compare">
              <label className="field"><span>{t("Look at shot")}</span>
                <select className="text-input" value={previewShot} onChange={(e) => setLookShot(e.target.value)}>{st.shots.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}</select></label>
              <button className="btn" aria-pressed={showBefore} onClick={() => setShowBefore((v) => !v)}>{showBefore ? t("Showing before: show the grade") : t("Compare with before")}</button>
              <button className="btn" disabled={busy || updating || !previewShot} onClick={playClip}>{t("Play 3 seconds")}</button>
            </div>
            <div className="cst-actions">
              <button className="btn primary" disabled={busy || !scopeReady || !changed} onClick={() => call(isEmptyGrade(draft) ? "clear_grade" : "set_grade", { scope, key, grade: draft }, isEmptyGrade(draft) ? t("Grade taken off.") : t("Grade saved. It is put on when you export."))}>{t("Save grade")}</button>
              <button className="btn" disabled={busy || isEmptyGrade(draft)} onClick={() => setDraft({})}>{t("Reset sliders")}</button>
            </div>
            <p className="dim cst-sum">{here || !isEmptyGrade(saved) ? t("Saved here: {n}.", { n: gradeSummary(saved) }) : t("Nothing is saved here yet.")}</p>
            {here?.clipped_whites && <p className="error-text" role="alert">{t("This grade pushes the brightest parts to pure white, so detail there is lost. Lower exposure, gain or contrast.")}</p>}
            {here?.crushed_blacks && <p className="error-text" role="alert">{t("This grade crushes the darkest parts to pure black, so detail there is lost. Raise lift or blacks, or ease the contrast.")}</p>}
          </div>
        </div>

        <Fold id="cst-looks" title={t("My looks")} hint={st.presets.length ? t("{n} saved", { n: st.presets.length }) : ""}>
          <div className="cst-lutadd">
            <input className="text-input" placeholder={t("Name this grade to keep it")} aria-label={t("Name for a saved look")} value={lookName} onChange={(e) => setLookName(e.target.value)} />
            <button className="btn" disabled={busy || !lookName.trim() || isEmptyGrade(saved)} onClick={() => call("preset_save", { name: lookName, scope, key }, t("Look kept.")).then(() => setLookName(""))}>{t("Keep the saved grade as a look")}</button>
          </div>
          {st.presets.length === 0 ? <p className="dim">{t("A saved look can be put on any film, scene or shot in one press.")}</p> :
            <ul className="cst-luts">{st.presets.map((p) => (
              <li key={p.name}><span>{p.name} <i className="dim">{gradeSummary(p.grade)}</i></span>
                <button className="link" disabled={!scopeReady} onClick={() => call("preset_apply", { name: p.name, scope, key }, t("Look put on."))}>{t("Use here")}</button>
                <button className="link" onClick={() => call("preset_delete", { name: p.name }, t("Look deleted."))}>{t("Delete")}</button></li>))}</ul>}
        </Fold>

        <div className="rv-foot">
          <button className="btn" disabled={busy || !st.can_undo} onClick={() => call("undo", {}, t("Put back."))}>{t("Undo")}</button>
          <button className="btn" disabled={busy || !st.can_redo} onClick={() => call("redo", {}, t("Done again."))}>{t("Redo")}</button>
          <span className="dim">{st.history.length ? t("Last change: {what}.", { what: st.history[st.history.length - 1].what }) : t("No changes yet.")}</span>
          <div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>{t("Close")}</button>
        </div>
      </>}
    </Sheet>
  );
}
