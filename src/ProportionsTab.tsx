import { useState } from "react";
import type { RefItem } from "./api";
import { Fold } from "./Fold";
import * as P from "./proportions/proportions";
import * as S from "./proportions/shapePresets";

/** A character's target shape. The words below the diagram are exactly what pictures and shots of them are asked for. Saving is free and changes no picture already made. */
export function ProportionsTab({ item, onSave }: { item: RefItem; onSave: (profile: P.ProportionProfile | null, words: string) => Promise<boolean> }) {
  const saved = item.proportions;
  const [p, setP] = useState(() => P.readProfile(saved?.profile, item.id));
  const [dirty, setDirty] = useState(false);
  const change = (next: P.ProportionProfile) => { setP(next); setDirty(true); };
  const words = P.describe(p);
  const drawing = P.schematic(p);
  const control = (c: P.ControlSpec) => <label key={c.id} className="shp-row" title={c.measure}>
    <span>{c.label}</span>
    <input type="range" min={c.min} max={c.max} step={c.step} value={p.controls[c.id].value} aria-label={c.label} onChange={(e) => change(P.setLinked(p, c.id, Number(e.target.value)))} />
    <span className="num dim">{p.controls[c.id].value} {c.shown ?? c.unit}</span>
  </label>;

  return <div className="shp">
    <p className="dim">The shape this character should keep, apart from the art style. A model is asked for it; nothing can force it, and no picture is measured.</p>
    <div className="shp-cols">
      <div className="shp-controls">
        <label className="shp-row"><span>Starting point</span>
          <select className="text-input" aria-label="Starting point" value={p.preset} onChange={(e) => change(P.setPreset(p, e.target.value as P.PresetId))}>
            {P.presets.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label className="shp-row"><span>Stylization</span>
          <input type="range" min={0} max={100} value={p.stylization} aria-label="Stylization" onChange={(e) => change(P.setStylization(p, Number(e.target.value)))} />
          <span className="num dim">{p.stylization}</span></label>
        {P.controlSpecs.filter((c) => c.main).map(control)}
        <Fold id="pp-more" title="More controls">{P.controlSpecs.filter((c) => !c.main).map(control)}</Fold>
        <Fold id="pp-traits" title="Shape traits" hint={S.traitWords(p).length ? `${S.traitWords(p).length} on` : "none on"}>
          {(Object.keys(S.groupLabel) as S.PresetGroup[]).map((g) => <fieldset key={g} className="shp-group"><legend>{S.groupLabel[g]}</legend>
            {S.shapePresets.filter((t) => t.group === g).map((t) => <label key={t.id} className="shp-row" title={t.hint}><span>{t.label}</span>
              <select className="text-input" aria-label={t.label} value={S.hasTrait(p, t.id)?.level ?? 0}
                onChange={(e) => change(Number(e.target.value) ? S.applyTrait(p, t.id, Number(e.target.value) as S.Level) : S.removeTrait(p, t.id))}>
                <option value={0}>Off</option>{S.LEVELS.map((l) => <option key={l} value={l}>{S.levelLabel[l]}</option>)}</select></label>)}
          </fieldset>)}
        </Fold>
        <label className="shp-notes"><span>Anything else about the shape</span>
          <textarea className="text-input" rows={2} maxLength={P.MAX_SHAPE_NOTES} value={p.notes ?? ""} onChange={(e) => change({ ...p, notes: e.target.value })} /></label>
      </div>
      <figure className="shp-figure">
        <svg viewBox={`0 0 ${drawing.width} ${drawing.height}`} role="img" aria-label="Diagram of the target proportions">
          {drawing.shapes.map((s) => s.kind === "line" ? <line key={s.id} x1={s.x} y1={s.y} x2={s.x2} y2={s.y2} strokeWidth={s.weight ?? 5} />
            : s.kind === "ellipse" ? <ellipse key={s.id} cx={s.x + (s.w ?? 0) / 2} cy={s.y + (s.h ?? 0) / 2} rx={(s.w ?? 0) / 2} ry={(s.h ?? 0) / 2} />
            : <rect key={s.id} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.corner ?? 3} />)}
        </svg>
        <figcaption className="dim">A diagram of the numbers, not a picture of the character.</figcaption>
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
