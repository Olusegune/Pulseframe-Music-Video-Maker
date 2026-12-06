import { useState } from "react";
import type { RefItem } from "./api";
import { Fold } from "./Fold";
import * as P from "./proportions/proportions";
import * as S from "./proportions/shapePresets";
import { artFor, artUrl, iconFor, type ArtFocus } from "./proportions/art";
import { RECIPE_ART, START_ART, TRAIT_ART, sculptUrl } from "./proportions/sculptArt";

/** A character's target shape. The words below the diagram are exactly what pictures and shots of them are asked for. Saving is free and changes no picture already made. */
export function ProportionsTab({ item, onSave }: { item: RefItem; onSave: (profile: P.ProportionProfile | null, words: string) => Promise<boolean> }) {
  const saved = item.proportions;
  const [p, setP] = useState(() => P.readProfile(saved?.profile, item.id));
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<"art" | "diagram">("art");          // the supplied illustration leads; the diagram drawn from the numbers is one tab away
  const [focus, setFocus] = useState<ArtFocus>(null);                  // the control last touched: the illustration follows it
  const change = (next: P.ProportionProfile) => { setP(next); setDirty(true); };
  const words = P.describe(p);
  const typeOn = (r: S.Recipe) => r.traits.every(([id, level]) => S.hasTrait(p, id)?.level === level);
  const toggleType = (r: S.Recipe) => change(typeOn(r) ? r.traits.reduce((acc, [id]) => S.removeTrait(acc, id), p) : S.applyRecipe(p, r.id));          // a draft until Save: taking it off again puts the traits back as they were
  const drawing = P.schematic(p);
  const control = (c: P.ControlSpec) => <label key={c.id} className="shp-row" title={c.measure}>
    <span className="shp-name">{iconFor(c.id) && <img className="shp-icon" src={artUrl(iconFor(c.id)!, 128)} alt="" width={28} height={28} />}{c.label}</span>
    <input type="range" min={c.min} max={c.max} step={c.step} value={p.controls[c.id].value} aria-label={c.label} onChange={(e) => { setFocus(c.id); change(P.setLinked(p, c.id, Number(e.target.value))); }} />
    <span className="num dim">{p.controls[c.id].value} {c.shown ?? c.unit}</span>
  </label>;

  return <div className="shp">
    <p className="dim">The shape this character should keep, apart from the art style. A model is asked for it; nothing can force it, and no picture is measured.</p>
    <div className="shp-cols">
      <div className="shp-controls">
        <label className="shp-row"><span className="shp-name">{START_ART[p.preset] ? <img className="shp-icon shp-icon-big" src={sculptUrl(START_ART[p.preset])} alt="" width={40} height={40} /> : <img className="shp-icon" src={artUrl("proportion-presets", 128)} alt="" width={28} height={28} />}Starting point</span>
          <select className="text-input" aria-label="Starting point" value={p.preset} onChange={(e) => { setFocus("preset"); change(P.setPreset(p, e.target.value as P.PresetId)); }}>
            {P.presets.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label className="shp-row"><span>Stylization</span>
          <input type="range" min={0} max={100} value={p.stylization} aria-label="Stylization" onChange={(e) => change(P.setStylization(p, Number(e.target.value)))} />
          <span className="num dim">{p.stylization}</span></label>
        {P.controlSpecs.filter((c) => c.main).map(control)}
        <Fold id="pp-more" title="More controls">{P.controlSpecs.filter((c) => !c.main).map(control)}</Fold>
        <Fold id="pp-types" title="Character types" defaultOpen hint={`${S.recipes.filter(typeOn).length} on`}>
          <p className="dim shp-types-note">Each one sets several shape traits at once; they stay separate settings you can change below. Nothing is made or paid for by choosing one.</p>
          <div className="shp-types" role="group" aria-label="Character types">
            {S.recipes.map((r) => <button key={r.id} type="button" className={`shp-type ${typeOn(r) ? "on" : ""}`} aria-pressed={typeOn(r)} title={r.hint} onClick={() => toggleType(r)}>
              {RECIPE_ART[r.id] ? <img src={sculptUrl(RECIPE_ART[r.id])} alt="" width={96} height={96} loading="lazy" /> : <span className="shp-type-blank" aria-hidden="true" />}
              <span>{r.label}</span></button>)}
          </div>
        </Fold>
        <Fold id="pp-traits" title="Shape traits" hint={S.traitWords(p).length ? `${S.traitWords(p).length} on` : "none on"}>
          {(Object.keys(S.groupLabel) as S.PresetGroup[]).map((g) => <fieldset key={g} className="shp-group"><legend>{S.groupLabel[g]}</legend>
            {S.shapePresets.filter((t) => t.group === g).map((t) => <label key={t.id} className="shp-row" title={t.hint}><span className="shp-name">{TRAIT_ART[t.id] && <img className="shp-icon shp-icon-big" src={sculptUrl(TRAIT_ART[t.id])} alt="" width={40} height={40} loading="lazy" />}{t.label}</span>
              <select className="text-input" aria-label={t.label} value={S.hasTrait(p, t.id)?.level ?? 0}
                onChange={(e) => change(Number(e.target.value) ? S.applyTrait(p, t.id, Number(e.target.value) as S.Level) : S.removeTrait(p, t.id))}>
                <option value={0}>Off</option>{S.LEVELS.map((l) => <option key={l} value={l}>{S.levelLabel[l]}</option>)}</select></label>)}
          </fieldset>)}
        </Fold>
        <label className="shp-notes"><span>Anything else about the shape</span>
          <textarea className="text-input" rows={2} maxLength={P.MAX_SHAPE_NOTES} value={p.notes ?? ""} onChange={(e) => change({ ...p, notes: e.target.value })} /></label>
      </div>
      <figure className="shp-figure">
        <div className="shp-views" role="tablist" aria-label="Figure view">
          <button type="button" role="tab" aria-selected={view === "art"} className={view === "art" ? "on" : ""} onClick={() => setView("art")} title="A concept illustration that follows the control you are editing. It is not drawn from your numbers.">Illustration</button>
          <button type="button" role="tab" aria-selected={view === "diagram"} className={view === "diagram" ? "on" : ""} onClick={() => setView("diagram")} title="A diagram drawn from the exact numbers">Diagram</button>
        </div>
        {view === "art" ? (() => { const art = artFor(focus); return <>
          <img className="shp-art" src={artUrl(art.file, 512)} alt={`Illustration: ${art.title}`} width={512} height={512} />
          <figcaption className="dim"><b>{art.title}</b> A concept illustration of what this control changes, not a picture of {item.name} and not drawn from your numbers. Open Diagram for the exact figure.</figcaption></>; })() : <>
        <svg viewBox={`0 0 ${drawing.width} ${drawing.height}`} role="img" aria-label="Diagram of the target proportions">
          {drawing.shapes.map((s) => s.kind === "line" ? <line key={s.id} x1={s.x} y1={s.y} x2={s.x2} y2={s.y2} strokeWidth={s.weight ?? 5} />
            : s.kind === "ellipse" ? <ellipse key={s.id} cx={s.x + (s.w ?? 0) / 2} cy={s.y + (s.h ?? 0) / 2} rx={(s.w ?? 0) / 2} ry={(s.h ?? 0) / 2} />
            : <rect key={s.id} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.corner ?? 3} />)}
        </svg>
        <figcaption className="dim">A diagram of the numbers, not a picture of the character.</figcaption></>}
      </figure>
    </div>
    {P.warnings(p).map((w) => <p key={w.message} className="dim shp-warn">{w.message}</p>)}
    <b>Words sent with this character</b>
    <span className="dim">A shot set to send only your own words does not get them.</span>
    <p className="shp-words">{words || "None: this is an ordinary human shape, so nothing is added."}</p>
    <div className="as-actions">
      {saved && <button className="btn ghost" onClick={async () => { if (await onSave(null, "")) { setP(P.createProfile(item.id)); setDirty(false); } }}>Remove proportions</button>}
      <button className="btn primary" disabled={!dirty} onClick={async () => { if (await onSave(p, words)) setDirty(false); }}>Save proportions</button>
    </div>
    {saved && !dirty && <p className="dim" role="status">Saved. Pictures and takes already made stay as they are.</p>}
  </div>;
}
