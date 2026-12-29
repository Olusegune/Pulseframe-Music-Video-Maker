import { t } from "./i18n";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type EditPassPlan, type EditStyle } from "./api";
import { numberLine } from "./EditPassSheet";

type Finding = { id: string; level: string; title: string; detail: string; fix: boolean };
type CutPlan = { style: string; pass: EditPassPlan; findings: Finding[]; imported: boolean; notes: string[]; state: { before: string; after: string; putback: number | null } | null };
type Made = { before: string; after: string; applied: number; skipped: { id: string; why: string }[]; suggestions: number };
const STYLES: EditStyle[] = [{ id: "sleek", label: t("Sleek"), blurb: "" }, { id: "kinetic", label: t("Kinetic"), blurb: "" }, { id: "cinematic", label: t("Cinematic"), blurb: "" }, { id: "minimal", label: t("Minimal"), blurb: "" }];

/**
 * Create Director's Cut: the film as it is now is kept as "Before Director's Cut", an edit pass in the chosen style is made from the footage the film already has, and the result is kept as a
 * second version. The song and the length never change, and the original can be put back with one press. Free: nothing is generated or sent anywhere.
 */
export function DirectorsCutSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [styles, setStyles] = useState<EditStyle[]>(STYLES);
  const [style, setStyle] = useState("sleek");
  const [plan, setPlan] = useState<CutPlan | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [made, setMade] = useState<(Made & { back?: boolean }) | null>(null);

  useEffect(() => { api.editPass<{ styles: EditStyle[] }>(dir, "styles").then((r) => r?.styles?.length && setStyles(r.styles)).catch(() => {}); }, [dir]);
  useEffect(() => {
    let live = true;
    setPlan(null); setOff(new Set()); setErr(""); setBusy(t("Looking at the film…"));
    api.directorsCut<CutPlan>(dir, "plan", { style }).then((p) => { if (live) setPlan(p); }).catch((e) => { if (live) setErr(errorText(e)); }).finally(() => { if (live) setBusy(""); });
    return () => { live = false; };
  }, [dir, style]);

  const kept = useMemo(() => (plan?.pass.items ?? []).filter((i) => !off.has(i.id)), [plan, off]);
  const toggle = (id: string) => setOff((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const make = async () => {
    setBusy(t("Making the Director's Cut…")); setErr("");
    try { setMade(await api.directorsCut<Made>(dir, "make", { style, only: kept.map((i) => i.id) })); onChanged?.(); window.dispatchEvent(new Event("pf-suggestions-changed")); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const putBack = async () => {
    setBusy(t("Putting the original back…")); setErr("");
    try { await api.directorsCut(dir, "put_back"); setMade((m) => m && { ...m, back: true }); onChanged?.(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };

  return (
    <Sheet onDismiss={busy ? undefined : onClose} label={t("Create Director's Cut")} className="editpass directorscut" style={{ width: "min(720px, calc(100vw - 48px))" }}>
      <h2>{t("Create Director's Cut")}</h2>
      <p className="sub">{t("An edit of the film made from the footage it already has. Your film as it is now is kept first, so one press puts it back. The song and the length never change. It costs nothing and nothing is sent anywhere.")}</p>
      <div className="ep-styles" role="radiogroup" aria-label={t("Editing style")}>
        {styles.map((s) => <button key={s.id} role="radio" aria-checked={style === s.id} className={`ep-style ${style === s.id ? "on" : ""}`} onClick={() => setStyle(s.id)} disabled={!!busy || !!made}>
          <b>{s.label}</b><span className="dim">{s.blurb}</span></button>)}
      </div>
      {busy && <p className="dim" role="status"><span className="spin sm" /> {busy}</p>}
      {err && <div className="error-text" role="alert">{err}</div>}
      {plan && !made && <>
        {plan.notes.map((n) => <p key={n} className="dim">{n}</p>)}
        {numberLine(plan.pass.numbers).length > 0 && <ul className="ep-numbers" aria-label={t("What it would change")}>{numberLine(plan.pass.numbers).map((l) => <li key={l}>{l}</li>)}</ul>}
        {!plan.pass.items.length && <p className="dim">{t("In this style there is nothing to change: the film already fits it.")}</p>}
        {plan.pass.items.map((i) => <label key={i.id} className="ep-item"><input type="checkbox" checked={!off.has(i.id)} onChange={() => toggle(i.id)} />
          <span><b>{i.what}</b><span className="dim"> {i.why}</span></span></label>)}
        {plan.findings.length > 0 && <section className="ep-group" aria-label={t("What the Director's Review noticed")}><h3>{t("What the Director's Review noticed")}{" "}<span className="dim">({plan.findings.length})</span></h3>
          {plan.findings.slice(0, 8).map((f) => <p key={f.id} className="dim"><b>{f.title}</b> {f.detail}{f.fix ? t(" A fix is waiting for you in Suggestions.") : ""}</p>)}</section>}
        <div className="sheet-actions"><button className="btn ghost" onClick={onClose} disabled={!!busy}>{t("Cancel")}</button>
          <button className="btn primary" onClick={make} disabled={!!busy || !kept.length}>{t("Make the Director's Cut ({n})", { n: kept.length })}</button></div>
      </>}
      {made && <>
        <p role="status"><b>{made.back ? t("The original is back.") : t("Done: {applied} change{n} made.", { applied: made.applied, n: made.applied === 1 ? "" : "s" })}</b> {made.back
          ? t("The Director's Cut is kept in Versions if you want it again.")
          : t("Both are kept in Versions: \"Before Director's Cut\" and the Director's Cut itself, so you can compare them there.{n}", { n: made.suggestions ? t(made.suggestions === 1 ? " {n} fix is waiting in Suggestions; nothing from the review was applied." : " {n} fixes are waiting in Suggestions; nothing from the review was applied.", { n: made.suggestions }) : "" })}</p>
        {made.skipped.length > 0 && <p className="dim">{made.skipped.length === 1 ? t("{n} change was skipped because the film no longer fit them.", { n: made.skipped.length }) : t("{n} changes were skipped because the film no longer fit them.", { n: made.skipped.length })}</p>}
        <div className="sheet-actions">{!made.back && <button className="btn ghost" onClick={putBack} disabled={!!busy}>{t("Put the original back")}</button>}
          <button className="btn primary" onClick={onClose} disabled={!!busy}>{t("Done")}</button></div>
      </>}
    </Sheet>
  );
}
