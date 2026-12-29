import { t } from "./i18n";
import type { ReactNode } from "react";
import { Fold } from "./Fold";
import * as P from "./proportions/proportions";
import { artUrl, iconFor, type ArtFocus } from "./proportions/art";
import { START_ART, sculptUrl } from "./proportions/sculptArt";

const ONE: Record<string, string> = { "head widths": t("head width"), "head heights": t("head height"), "face widths": t("face width"), "eye widths": t("eye width"), heads: "head" };

/** A control's number in plain words, the same way everywhere. "7.5 heads tall", "1 eye width", "50%", "Neutral", "Angular 40". Pure. */
export function valueText(c: Pick<P.ControlSpec, "id" | "unit" | "step">, v: number): string {
  const n = Number.isInteger(c.step) ? String(Math.round(v)) : String(Math.round(v * 100) / 100);
  if (c.id === "heightInHeads") return `${n} heads tall`;
  if (c.unit === "score") return v === 0 ? "Neutral" : `${v < 0 ? "Rounded" : "Angular"} ${Math.abs(Math.round(v))}`;
  if (c.unit === "percent") return `${n}%`;
  if (c.unit === "ratio") return n;
  const unit = Math.abs(Number(n)) === 1 ? ONE[c.unit] ?? c.unit : c.unit;
  return `${n} ${unit}`;
}

/** Where a control's Natural value sits along its track, 0 to 100. Pure. */
export const naturalAt = (c: Pick<P.ControlSpec, "min" | "max" | "default">) => Math.max(0, Math.min(100, ((c.default - c.min) / (c.max - c.min)) * 100));

/** The controls in the order they are read: what the body is, then the face. Anything not "main" goes under More in its own section. Pure. */
export function sections(): { id: "body" | "face"; title: string; main: P.ControlSpec[]; more: P.ControlSpec[] }[] {
  const isFace = (c: P.ControlSpec) => c.group === "face";
  const real = P.controlSpecs.filter((c) => c.group !== "shape");
  return [
    { id: "body", title: t("Body"), main: real.filter((c) => !isFace(c) && c.main), more: real.filter((c) => !isFace(c) && !c.main) },
    { id: "face", title: t("Face"), main: real.filter((c) => isFace(c) && c.main), more: real.filter((c) => isFace(c) && !c.main) },
  ];
}

const slot = (src?: string): ReactNode => <span className="sc-icon" aria-hidden="true">{src ? <img src={src} alt="" width={28} height={28} loading="lazy" /> : null}</span>;

/** The shape sliders as one tidy list: a starting point and stylization on top, then Body and Face, each row the same four parts in the same four places (picture slot, name, slider, value). A small
 *  mark on each track is the Natural value, and a row that has moved away from it shows a button to put it back. Every change is a draft in the profile the tab holds until it is saved. */
export function ShapeControls({ p, change, focus }: { p: P.ProportionProfile; change: (next: P.ProportionProfile) => void; focus: (f: ArtFocus) => void }) {
  const row = (c: P.ControlSpec) => {
    const v = p.controls[c.id].value, moved = Math.abs(v - c.default) > c.step / 2;
    const pct = ((v - c.min) / (c.max - c.min)) * 100;
    const art = iconFor(c.id);
    return <div key={c.id} className={`sc-row ${moved ? "moved" : ""}`} title={c.measure}>
      {slot(art ? artUrl(art, 128) : undefined)}
      <label className="sc-name" htmlFor={`sc-${c.id}`}>{c.label}</label>
      <span className="sc-track" style={{ ["--pct" as string]: `${pct}%` }}>
        <input id={`sc-${c.id}`} type="range" min={c.min} max={c.max} step={c.step} value={v} onChange={(e) => { focus(c.id); change(P.setLinked(p, c.id, Number(e.target.value))); }} />
        <i className="sc-natural" style={{ left: `${naturalAt(c)}%` }} aria-hidden="true" title={t("Natural")} />
      </span>
      <output className="sc-val num" htmlFor={`sc-${c.id}`}>{valueText(c, v)}</output>
      <button type="button" className="sc-reset" disabled={!moved} aria-label={t("Put {label} back to Natural", { label: c.label })} title={moved ? t("Back to Natural") : ""} onClick={() => { focus(c.id); change(P.setLinked(p, c.id, c.default)); }}>↺</button>
    </div>;
  };
  const shape = P.specFor("shapeLanguage");
  return <div className="sc">
    <div className="sc-start">
      <div className="sc-row">
        {slot(START_ART[p.preset] ? sculptUrl(START_ART[p.preset]) : artUrl("proportion-presets", 128))}
        <label className="sc-name" htmlFor="sc-preset">{t("Starting point")}</label>
        <select id="sc-preset" className="text-input sc-wide" value={p.preset} onChange={(e) => { focus("preset"); change(P.setPreset(p, e.target.value as P.PresetId)); }}>
          {P.presets.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
      </div>
      <div className="sc-row">
        {slot()}
        <label className="sc-name" htmlFor="sc-styl">{t("Stylization")}</label>
        <span className="sc-track" style={{ ["--pct" as string]: `${p.stylization}%` }}>
          <input id="sc-styl" type="range" min={0} max={100} value={p.stylization} onChange={(e) => change(P.setStylization(p, Number(e.target.value)))} />
          <i className="sc-natural" style={{ left: "0%" }} aria-hidden="true" title={t("Natural")} /></span>
        <output className="sc-val num" htmlFor="sc-styl">{p.stylization === 0 ? t("None") : `${p.stylization}%`}</output>
        <span />
      </div>
      {row(shape)}
    </div>
    {sections().map((s) => <section key={s.id} className="sc-sec" aria-label={s.title}>
      <h4>{s.title}</h4>
      {s.main.map(row)}
      {s.more.length > 0 && <Fold id={`pp-more-${s.id}`} title={t("More {n} controls", { n: s.title.toLowerCase() })} hint={`${s.more.length}`}>{s.more.map(row)}</Fold>}
    </section>)}
  </div>;
}
