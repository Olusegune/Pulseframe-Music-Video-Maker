import { t } from "./i18n";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type EditPassPlan, type EditStyle } from "./api";

const GROUPS: { id: "cuts" | "transitions" | "footage" | "colour"; title: string }[] = [
  { id: "cuts", title: t("Cuts") }, { id: "transitions", title: t("Transitions") }, { id: "footage", title: t("Footage") }, { id: "colour", title: t("Colour") },
];
const STYLE_FALLBACK: EditStyle[] = [{ id: "sleek", label: t("Sleek"), blurb: "" }, { id: "kinetic", label: t("Kinetic"), blurb: "" }, { id: "cinematic", label: t("Cinematic"), blurb: "" }, { id: "minimal", label: t("Minimal"), blurb: "" }];

/** Pure: one line for a before and after number, in words (null when the film gives nothing to compare). */
export const numberLine = (n: EditPassPlan["numbers"]): string[] => {
  const out: string[] = [];
  if (n.cuts_on_beat.before != null && n.cuts_on_beat.after != null) out.push(t("Cuts on the beat: {before}% to {after}%", { before: n.cuts_on_beat.before, after: n.cuts_on_beat.after }));
  if (n.footage_left_out_s.before > 0 || n.footage_left_out_s.after > 0) out.push(t("Footage left out: {before} s to {after} s", { before: n.footage_left_out_s.before, after: n.footage_left_out_s.after }));
  if (n.transition_kinds.before !== n.transition_kinds.after) out.push(t("Kinds of transition: {before} to {after}", { before: n.transition_kinds.before, after: n.transition_kinds.after }));
  return out;
};

/**
 * Edit my film: choose a style, read what it would change (nothing has changed yet), untick what you do not want and apply the rest as one undo step. The plan is made by the engine
 * from the song and the shots; this screen only shows it.
 */
export function EditPassSheet({ dir, style: first, scene, proposal, onClose, onChanged }: { dir: string; style?: string; scene?: number; proposal?: string; onClose: () => void; onChanged?: () => void }) {
  const [styles, setStyles] = useState<EditStyle[]>(STYLE_FALLBACK);
  const [style, setStyle] = useState(first && STYLE_FALLBACK.some((s) => s.id === first) ? first : "sleek");
  const [part, setPart] = useState<number | null>(scene ?? null);
  const [plan, setPlan] = useState<EditPassPlan | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ applied: number; skipped: { id: string; why: string }[]; id: string; undone?: boolean } | null>(null);

  useEffect(() => { api.editPass<{ styles: EditStyle[] }>(dir, "styles").then((r) => r?.styles?.length && setStyles(r.styles)).catch(() => {}); }, [dir]);
  useEffect(() => {
    let live = true;
    setPlan(null); setOff(new Set()); setErr(""); setDone(null); setBusy(t("Looking at the film…"));
    api.editPass<EditPassPlan>(dir, "plan", { style, ...(part != null ? { scope: { scene: part } } : {}) })
      .then((p) => { if (live) setPlan(p); }).catch((e) => { if (live) setErr(errorText(e)); }).finally(() => { if (live) setBusy(""); });
    return () => { live = false; };
  }, [dir, style, part]);

  const kept = useMemo(() => (plan?.items ?? []).filter((i) => !off.has(i.id)), [plan, off]);
  const toggle = (id: string) => setOff((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const apply = async () => {
    if (!plan || !kept.length) return;
    setBusy(t("Making the changes…")); setErr("");
    try {
      const r = await api.editPass<{ id: string; applied: number; skipped: { id: string; why: string }[] }>(dir, "apply", { id: plan.id, only: kept.map((i) => i.id), ...(proposal ? { proposal } : {}) });
      setDone(r); onChanged?.(); window.dispatchEvent(new Event("pf-suggestions-changed"));
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const undo = async () => {
    if (!done) return;
    setBusy(t("Putting it back…")); setErr("");
    try { await api.editPass(dir, "undo", { id: done.id }); setDone({ ...done, undone: true }); onChanged?.(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };

  return (
    <Sheet onDismiss={onClose} label={t("Edit my film")} className="editpass">
      <h2>{t("Edit my film")}</h2>
      <p className="sub">{t("An editing pass made from your song and your shots. Nothing changes until you press Apply, and Apply is one step you can undo. It costs nothing and no take or picture is changed.")}</p>
      <div className="ep-styles" role="radiogroup" aria-label={t("Editing style")}>
        {styles.map((s) => <button key={s.id} role="radio" aria-checked={style === s.id} className={`ep-style ${style === s.id ? "on" : ""}`} onClick={() => setStyle(s.id)} disabled={!!busy || !!done}>
          <b>{s.label}</b><span className="dim">{s.blurb}</span></button>)}
      </div>
      {plan && plan.scenes.length > 1 && !done && <label className="ep-scope">{t("Part of the film")}{" "}<select className="text-input" value={part ?? ""} onChange={(e) => setPart(e.target.value === "" ? null : Number(e.target.value))} disabled={!!busy}>
        <option value="">{t("The whole film")}</option>{plan.scenes.map((n) => <option key={n} value={n}>{t("Scene {n}", { n: n })}</option>)}</select></label>}
      {busy && <p className="dim" role="status"><span className="spin sm" /> {busy}</p>}
      {err && <div className="error-text" role="alert">{err}</div>}
      {plan && !done && <>
        {numberLine(plan.numbers).length > 0 && <ul className="ep-numbers" aria-label={t("What it would change")}>{numberLine(plan.numbers).map((l) => <li key={l}>{l}</li>)}</ul>}
        {!plan.items.length && <p className="dim">{t("In this style there is nothing to change: the film already fits it.")}</p>}
        {GROUPS.map((g) => { const rows = plan.items.filter((i) => i.group === g.id); return rows.length ? (
          <section key={g.id} className="ep-group" aria-label={g.title}>
            <h3>{g.title} <span className="dim">({rows.length})</span></h3>
            {rows.map((i) => <label key={i.id} className="ep-item"><input type="checkbox" checked={!off.has(i.id)} onChange={() => toggle(i.id)} />
              <span><b>{i.what}</b><span className="dim"> {i.why}</span></span></label>)}
          </section>) : null; })}
        {plan.needs.length > 0 && <section className="ep-group" aria-label={t("Needs you")}><h3>{t("Needs you")}{" "}<span className="dim">{t("(not changed)")}</span></h3>
          {plan.needs.map((n) => <p key={n.kind} className="dim">{n.title}{n.shots.length ? `: ${n.shots.slice(0, 5).join(", ")}${n.shots.length > 5 ? "…" : ""}` : ""}</p>)}</section>}
        <p className="dim">{t("It judges timing, structure and settings. It cannot tell whether a picture looks good.")}</p>
      </>}
      {done && <div role="status" className="ep-done">
        <p><b>{done.undone ? t("Put back as it was.") : t("Made {applied} change{n}.", { applied: done.applied, n: done.applied === 1 ? "" : "s" })}</b></p>
        {done.skipped.map((s) => <p key={s.id} className="dim">{t("Skipped one: {why}", { why: s.why })}</p>)}
        {!done.undone && done.applied > 0 && <button className="btn small" onClick={undo} disabled={!!busy}>{t("Undo all of it")}</button>}
      </div>}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>{done ? t("Close") : t("Not now")}</button>
        {!done && <button className="btn primary" onClick={apply} disabled={!!busy || !plan || !kept.length}>{kept.length ? t("Apply {n} change{n2}", { n: kept.length, n2: kept.length === 1 ? "" : "s" }) : t("Apply")}</button>}
      </div>
    </Sheet>
  );
}
