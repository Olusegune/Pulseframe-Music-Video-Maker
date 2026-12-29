import { t as tr } from "./i18n";
import { useId, useMemo, useRef, useState } from "react";
import * as P from "./proportions/proportions";
import * as S from "./proportions/shapePresets";
import { traitArt } from "./proportions/traitArt";

const TABS: { id: S.PresetGroup; label: string }[] = [{ id: "whole", label: tr("Whole body") }, { id: "part", label: tr("Body parts") }, { id: "feature", label: tr("Face & features") }];
const STRENGTH: { id: S.Level; label: string }[] = S.LEVELS.map((l) => ({ id: l, label: S.levelLabel[l] }));

/** The trait that stands in the way of this one: another of the same family that is on (one head size, one pair of legs). Pure. */
export function replaces(p: P.ProportionProfile, id: string): S.ShapePreset | null {
  const me = S.presetById(id);
  if (!me) return null;
  for (const t of S.traitsOf(p)) { const o = S.presetById(t.id); if (o && o.id !== id && o.family === me.family) return o; }
  return null;
}

/** Which traits differ between two profiles (turned on, off or to another strength). Pure. */
export function pendingCount(now: P.ProportionProfile, saved: P.ProportionProfile): number {
  const a = new Map(S.traitsOf(now).map((t) => [t.id, t.level])), b = new Map(S.traitsOf(saved).map((t) => [t.id, t.level]));
  let n = 0;
  for (const id of new Set([...a.keys(), ...b.keys()])) if (a.get(id) !== b.get(id)) n++;
  return n;
}

/** Search across every group: a trait matches on its name or its one-line hint. Pure. */
export function matches(t: S.ShapePreset, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || t.label.toLowerCase().includes(q) || t.hint.toLowerCase().includes(q) || S.groupLabel[t.group].toLowerCase().includes(q);
}

/** Shape traits as picture cards: three groups, a search that spans all of them, a default strength for traits you switch on, and a summary of what is on.
 *  Every change is a draft in the profile the tab holds until it is saved; nothing here makes a picture or costs anything. Opening, searching and switching groups change no value. */
export function ShapeTraits({ p, saved, change, onReset }: { p: P.ProportionProfile; saved: P.ProportionProfile; change: (next: P.ProportionProfile) => void; onReset: () => void }) {
  const [tab, setTab] = useState<S.PresetGroup>("whole");
  const [query, setQuery] = useState("");
  const [fallback, setFallback] = useState<S.Level>(2);       // the strength a trait gets when you switch it on; it never touches traits already on
  const [note, setNote] = useState("");
  const uid = useId();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const on = S.traitsOf(p);
  const pending = pendingCount(p, saved);
  const searching = query.trim().length > 0;
  const shown = useMemo(() => S.shapePresets.filter((t) => (searching ? matches(t, query) : t.group === tab)), [query, tab, searching]);
  const countIn = (g: S.PresetGroup) => on.filter((t) => S.presetById(t.id)?.group === g).length;

  const set = (id: string, level: number) => {
    if (!level) { change(S.removeTrait(p, id)); setNote(""); return; }
    const out = replaces(p, id);
    change(S.applyTrait(p, id, level as S.Level));
    setNote(out ? tr("{label} replaced {label2}: only one of {label3} and {label4} can be on. Reset to saved brings the old one back.", { label: S.presetById(id)!.label, label2: out.label, label3: out.label, label4: S.presetById(id)!.label }) : "");
  };
  const press = (id: string) => set(id, S.hasTrait(p, id) ? 0 : fallback);
  const keyTabs = (e: React.KeyboardEvent, i: number) => {
    const to = e.key === "ArrowRight" ? (i + 1) % TABS.length : e.key === "ArrowLeft" ? (i + TABS.length - 1) % TABS.length : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); setTab(TABS[to].id); tabRefs.current[TABS[to].id]?.focus();
  };

  return <div className="st">
    <div className="st-main">
      <div className="st-bar">
        <label className="st-search"><span className="sr-only">{tr("Find a shape trait")}</span>
          <input className="text-input" type="search" placeholder={tr("Find a shape trait")} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={tr("Find a shape trait")} /></label>
        <label className="st-default">{tr("Strength for traits you switch on")}
          <select className="text-input" value={fallback} onChange={(e) => setFallback(Number(e.target.value) as S.Level)} aria-label={tr("Strength for traits you switch on")}>
            {STRENGTH.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      </div>
      {!searching && <div className="st-tabs" role="tablist" aria-label={tr("Shape trait groups")}>
        {TABS.map((t, i) => <button key={t.id} ref={(el) => { tabRefs.current[t.id] = el; }} type="button" role="tab" id={`${uid}-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`${uid}-panel`}
          tabIndex={tab === t.id ? 0 : -1} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)} onKeyDown={(e) => keyTabs(e, i)}>{t.label}{countIn(t.id) > 0 && <span className="st-n"> {countIn(t.id)}</span>}</button>)}
      </div>}
      <p className="dim st-help">{tr("You can combine traits. Two that pull against each other, such as long and short legs, cannot both be on: choosing one replaces the other, and you are told when it does.")}</p>
      {note && <p className="st-note" role="status">{note}</p>}
      <div className="st-grid" role={searching ? "group" : "tabpanel"} id={`${uid}-panel`} aria-labelledby={searching ? undefined : `${uid}-tab-${tab}`} aria-label={searching ? tr("Search results") : undefined}>
        {shown.map((t) => {
          const lv = S.hasTrait(p, t.id)?.level ?? 0;
          const out = !lv ? replaces(p, t.id) : null;
          const art = traitArt(t.id);
          return <div key={t.id} className={`st-card ${lv ? "on" : ""}`} title={t.hint}>
            <button type="button" className="st-pic" aria-pressed={!!lv} aria-label={`${t.label}${lv ? tr(", on, {n}", { n: S.levelLabel[lv as S.Level] }) : tr(", off")}`} onClick={() => press(t.id)}>
              {art ? <img src={art.src} srcSet={art.srcSet} alt="" width={140} height={140} loading="lazy" /> : <span className="st-blank" aria-hidden="true" />}
              {lv > 0 && <span className="st-tick" aria-hidden="true">✓</span>}
            </button>
            <div className="st-label"><b>{t.label}</b>{searching && <span className="dim"> · {S.groupLabel[t.group]}</span>}</div>
            <select className="text-input" aria-label={tr("{label} strength", { label: t.label })} value={lv} onChange={(e) => set(t.id, Number(e.target.value))}>
              <option value={0}>{tr("Off")}</option>{STRENGTH.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            {out && <span className="dim st-swap">{tr("Replaces {label}", { label: out.label })}</span>}
          </div>;
        })}
        {!shown.length && <p className="dim st-none">{tr("No shape trait matches “{query}”. Your choices are unchanged.", { query: query })}</p>}
      </div>
    </div>
    <aside className="st-side" aria-label={tr("Target summary")}>
      <div className="st-sum-h"><b>{tr("Target summary")}</b>{pending > 0 && <span className="st-pending">{tr("{pending} pending", { pending: pending })}</span>}</div>
      <p className="dim st-sum-note">{tr("What is asked for, not a picture of the result. Changing a target does not edit pictures that already exist.")}</p>
      <b className="st-active-h">{tr("Active traits ({n})", { n: on.length })}</b>
      {on.length === 0 ? <p className="dim">{tr("None on: an ordinary human shape.")}</p> : <ul className="st-active">
        {on.map((t) => { const d = S.presetById(t.id); return d ? <li key={t.id}><span>{d.label}</span>
          <select className="text-input" aria-label={tr("{label} strength in the summary", { label: d.label })} value={t.level} onChange={(e) => set(t.id, Number(e.target.value))}>{STRENGTH.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          <button type="button" className="icon-btn" aria-label={tr("Turn off {label}", { label: d.label })} onClick={() => set(t.id, 0)}>×</button></li> : null; })}
      </ul>}
      <div className="st-sum-actions">
        <button type="button" className="btn small ghost" disabled={pending === 0} onClick={() => { onReset(); setNote(""); }}>{tr("Reset to saved")}</button>
        <button type="button" className="btn small ghost" disabled={on.length === 0} onClick={() => { change(S.clearTraits(p)); setNote(""); }}>{tr("Turn all off")}</button>
      </div>
      <p className="dim st-sum-note">{tr("Reset to saved puts the whole shape tab back as it was last saved. Turning all off is a draft too, and nothing here starts a render or costs anything.")}</p>
    </aside>
  </div>;
}
