import { t, pluralS } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type MotionCatalog, type MotionPlan } from "./api";
import { defaults, KIND_LABEL, missing, planLine, toSend, type OptionValues } from "./motionView";
import * as I from "./icons";
import "./motionpresets.css";

/**
 * Motion presets: recipes for animated lyrics, titles and section labels. They read the song once (lyric lines, sections and their energy) and make ordinary layers in a group of their own, drawn by the
 * same engine as every other layer. Free; you see what would be made first; every layer can be edited by hand afterwards, and Undo in the Layers panel takes a preset back.
 */
export function MotionSheet({ dir, onClose, onChanged, showcase }: { dir: string; onClose: () => void; onChanged?: () => void; showcase?: string }) {
  const [cat, setCat] = useState<MotionCatalog | null>(null);
  const [pick, setPick] = useState("");
  const [vals, setVals] = useState<OptionValues>({});
  const [plan, setPlan] = useState<MotionPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(() => api.motion<MotionCatalog>(dir, "catalog").then(setCat).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);
  const shown = useRef(false);
  useEffect(() => {          // for the guide's picture only: open on a preset with its plan showing
    const p = showcase && cat?.presets.find((x) => x.id === showcase);
    if (!p || shown.current) return;
    shown.current = true;
    setPick(p.id); setVals(defaults(p));
    api.motion<MotionPlan>(dir, "plan", { preset: p.id, options: toSend(p, defaults(p)) }).then(setPlan).catch(() => {});
  }, [cat, showcase, dir]);
  const preset = cat?.presets.find((p) => p.id === pick);
  const choose = (id: string) => { setPick(id); setPlan(null); setNote(""); setErr(""); const p = cat?.presets.find((x) => x.id === id); if (p) setVals(defaults(p)); };
  const lacking = preset ? missing(preset, vals) : [];

  const show = async () => {
    if (!preset) return;
    setBusy(true); setErr(""); setNote("");
    try { setPlan(await api.motion<MotionPlan>(dir, "plan", { preset: preset.id, options: toSend(preset, vals) })); } catch (e) { setPlan(null); setErr(errorText(e)); } finally { setBusy(false); }
  };
  const apply = async () => {
    if (!preset) return;
    setBusy(true); setErr("");
    try {
      const r = await api.motion<{ made: number; replaced: number }>(dir, "apply", { preset: preset.id, options: toSend(preset, vals) });
      setNote(t("Made {made} layer{n}{n2}. They are in the Layers panel, where you can change any of them.", { made: r.made, n: r.made === 1 ? "" : "s", n2: r.replaced ? t(", replacing {replaced}", { replaced: r.replaced }) : "" }));
      setPlan(null); await load(); onChanged?.();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!preset) return;
    setBusy(true); setErr("");
    try { const r = await api.motion<{ removed: number }>(dir, "remove", { preset: preset.id }); setNote(t("Took away {removed} layer{n}.", { removed: r.removed, n: r.removed === 1 ? "" : "s" })); setPlan(null); await load(); onChanged?.(); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  const kinds = ["lyrics", "title", "structure"];
  return (
    <Sheet onDismiss={onClose} label={t("Motion")} className="mtn-sheet">
      <div className="rv-head">
        <div><h2>{t("Motion")}</h2><p className="sub">{t("Animated lyrics, titles and section labels, made from your song. They become ordinary layers you can change by hand. You see what would be made first. Free.")}</p></div>
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      {!cat ? <p className="dim">{t("Loading…")}</p> : <>
        <p className="dim mtn-song">{t("The song:")}{" "}{cat.song.lines}{" "}{t("timed lyric line")}{cat.song.lines === 1 ? "" : pluralS}, {cat.song.sections}{" "}{t("section")}{cat.song.sections === 1 ? "" : pluralS}{cat.song.tempo ? t(", tempo known") : t(", no tempo yet")}{t(". This project has")}{" "}{cat.layers}{" "}{t("of")}{" "}{cat.max_layers}{" "}{t("layers.")}</p>
        <div className="mtn-main">
          <div className="mtn-list">
            {kinds.map((k) => <section key={k} aria-label={KIND_LABEL[k]}><h3>{KIND_LABEL[k]}</h3>
              <ul>{cat.presets.filter((p) => p.kind === k).map((p) => (
                <li key={p.id}><button className={`mtn-card ${pick === p.id ? "on" : ""}`} aria-pressed={pick === p.id} onClick={() => choose(p.id)}>
                  <b>{p.name}</b>{cat.applied[p.id] ? <i className="mtn-on">{t("in use ·")}{" "}{cat.applied[p.id]}</i> : null}<span>{p.description}</span></button></li>))}</ul></section>)}
          </div>
          <div className="mtn-panel">
            {!preset ? <p className="dim">{t("Choose a preset on the left.")}</p> : <>
              <h3>{preset.name}</h3>
              <p className="dim">{preset.description}</p>
              <div className="mtn-form">
                {preset.options.map((o) => (
                  <label key={o.key} className={o.type === "bool" ? "ly-check" : "field"}>
                    {o.type === "bool" ? <><input type="checkbox" checked={!!vals[o.key]} onChange={(e) => setVals({ ...vals, [o.key]: e.target.checked })} /> {o.label}</> : <>
                      <span>{o.label}{o.required ? " *" : ""}</span>
                      {o.type === "choice" ? <select className="text-input" value={String(vals[o.key] ?? "")} onChange={(e) => setVals({ ...vals, [o.key]: e.target.value })}>{o.choices?.map((c) => <option key={c} value={c}>{c}</option>)}</select>
                        : o.type === "colour" ? <input type="color" className="mtn-colour" value={String(vals[o.key] || "#ffffff")} onChange={(e) => setVals({ ...vals, [o.key]: e.target.value })} />
                        : o.multiline ? <textarea className="text-input" rows={4} value={String(vals[o.key] ?? "")} onChange={(e) => setVals({ ...vals, [o.key]: e.target.value })} />
                        : <input className="text-input" inputMode={o.type === "number" ? "decimal" : undefined} value={vals[o.key] == null ? "" : String(vals[o.key])} onChange={(e) => setVals({ ...vals, [o.key]: e.target.value })} />}</>}
                  </label>))}
              </div>
              <div className="mtn-actions">
                <button className="btn" disabled={busy || lacking.length > 0} title={lacking.length ? t("Fill in: {n}", { n: lacking.map((o) => o.label).join(", ") }) : undefined} onClick={show}>{t("Show what it would make")}</button>
                <button className="btn primary" disabled={busy || lacking.length > 0} onClick={apply}>{t("Make the layers")}</button>
                {!!cat.applied[preset.id] && <button className="btn" disabled={busy} onClick={remove}>{t("Take them away")}</button>}
              </div>
              {plan && <section className="mtn-plan" aria-label={t("What it would make")}>
                <h4>{planLine(plan.count, plan.replaces)}</h4>
                {plan.notes.map((n) => <p key={n} className="dim">{n}</p>)}
                <ul>{plan.sample.map((s, i) => <li key={i}><span>{s.kind === "text" ? s.text : s.kind}</span><i>{s.start.toFixed(1)}–{s.end.toFixed(1)} s · {s.anim}</i></li>)}</ul>
                {plan.count > plan.sample.length && <p className="dim">{t("…and")}{" "}{plan.count - plan.sample.length}{" "}{t("more.")}</p>}
              </section>}
            </>}
          </div>
        </div>
        <div className="rv-foot"><span className="dim">{t("Nothing is made until you press Make the layers. To take one back, use Undo in the Layers panel.")}</span><div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>{t("Close")}</button></div>
      </>}
    </Sheet>
  );
}
