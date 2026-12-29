import { t } from "./i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useUnsavedChanges } from "./useUnsavedChanges";
import type { RefItem } from "./api";
import { Fold } from "./Fold";
import { ShapeTraits } from "./ShapeTraits";
import { ShapeControls } from "./ShapeControls";
import * as P from "./proportions/proportions";
import * as S from "./proportions/shapePresets";
import { artFor, artUrl, type ArtFocus } from "./proportions/art";
import { RECIPE_ART, sculptUrl } from "./proportions/sculptArt";

/** A character's target shape. The words below the diagram are exactly what pictures and shots of them are asked for. Saving is free and changes no picture already made. */
export function ProportionsTab({ item, onSave, registerLeaveGuard, onGenerate }: { item: RefItem; onSave: (profile: P.ProportionProfile | null, words: string) => Promise<boolean>; registerLeaveGuard?: (guard: (() => Promise<boolean>) | null) => void; onGenerate?: () => void }) {
  const saved = item.proportions;
  const [p, setP] = useState(() => P.readProfile(saved?.profile, item.id));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingNow = useRef(false);
  const canLeave = useUnsavedChanges(dirty, saving, "proportions");
  useEffect(() => { registerLeaveGuard?.(canLeave); return () => registerLeaveGuard?.(null); }, [registerLeaveGuard, canLeave]);
  const [view, setView] = useState<"art" | "diagram">("art");          // the supplied illustration leads; the diagram drawn from the numbers is one tab away
  const [focus, setFocus] = useState<ArtFocus>(null);                  // the control last touched: the illustration follows it
  const savedProfile = useMemo(() => P.readProfile(saved?.profile, item.id), [saved, item.id]);
  const change = (next: P.ProportionProfile) => { setP(next); setDirty(true); };
  const words = P.describe(p);
  const typeOn = (r: S.Recipe) => r.traits.every(([id, level]) => S.hasTrait(p, id)?.level === level);
  const toggleType = (r: S.Recipe) => change(typeOn(r) ? r.traits.reduce((acc, [id]) => S.removeTrait(acc, id), p) : S.applyRecipe(p, r.id));          // a draft until Save: taking it off again puts the traits back as they were
  const drawing = P.schematic(p);
  const save = async (profile: P.ProportionProfile | null, description: string) => {
    if (savingNow.current) return false;
    savingNow.current = true; setSaving(true);
    try {
      if (await onSave(profile, description)) {
        if (profile === null) setP(P.createProfile(item.id));
        setDirty(false);
        return true;
      }
      return false;
    } finally { savingNow.current = false; setSaving(false); }
  };
  return <fieldset className="shp" disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
    <p className="dim">{t("The shape this character should keep, apart from the art style. A model is asked for it; nothing can force it, and no picture is measured.")}</p>
    <div className="shp-cols">
      <div className="shp-controls">
        <ShapeControls p={p} change={change} focus={setFocus} />
        <Fold id="pp-types" title={t("Character types")} defaultOpen hint={t("{n} on", { n: S.recipes.filter(typeOn).length })}>
          <p className="dim shp-types-note">{t("Each one sets several shape traits at once; they stay separate settings you can change below. Nothing is made or paid for by choosing one.")}</p>
          <div className="shp-types" role="group" aria-label={t("Character types")}>
            {S.recipes.map((r) => <button key={r.id} type="button" className={`shp-type ${typeOn(r) ? "on" : ""}`} aria-pressed={typeOn(r)} title={r.hint} onClick={() => toggleType(r)}>
              {RECIPE_ART[r.id] ? <img src={sculptUrl(RECIPE_ART[r.id])} alt="" width={96} height={96} loading="lazy" /> : <span className="shp-type-blank" aria-hidden="true" />}
              <span>{r.label}</span></button>)}
          </div>
        </Fold>
        <label className="shp-notes"><span>{t("Anything else about the shape")}</span>
          <textarea className="text-input" rows={2} maxLength={P.MAX_SHAPE_NOTES} value={p.notes ?? ""} onChange={(e) => change({ ...p, notes: e.target.value })} /></label>
      </div>
      <figure className="shp-figure">
        <div className="shp-views" role="tablist" aria-label={t("Figure view")}>
          <button type="button" role="tab" aria-selected={view === "art"} className={view === "art" ? "on" : ""} onClick={() => setView("art")} title={t("A concept illustration that follows the control you are editing. It is not drawn from your numbers.")}>{t("Illustration")}</button>
          <button type="button" role="tab" aria-selected={view === "diagram"} className={view === "diagram" ? "on" : ""} onClick={() => setView("diagram")} title={t("A diagram drawn from the exact numbers")}>{t("Diagram")}</button>
        </div>
        {view === "art" ? (() => { const art = artFor(focus); return <>
          <img className="shp-art" src={artUrl(art.file, 512)} alt={t("Illustration: {title}", { title: art.title })} width={512} height={512} />
          <figcaption className="dim"><b>{art.title}</b>{" "}{t("A concept illustration of what this control changes, not a picture of")}{" "}{item.name}{" "}{t("and not drawn from your numbers. Open Diagram for the exact figure.")}</figcaption></>; })() : <>
        <svg viewBox={`0 0 ${drawing.width} ${drawing.height}`} role="img" aria-label={t("Diagram of the target proportions")}>
          {drawing.shapes.map((s) => s.kind === "line" ? <line key={s.id} x1={s.x} y1={s.y} x2={s.x2} y2={s.y2} strokeWidth={s.weight ?? 5} />
            : s.kind === "ellipse" ? <ellipse key={s.id} cx={s.x + (s.w ?? 0) / 2} cy={s.y + (s.h ?? 0) / 2} rx={(s.w ?? 0) / 2} ry={(s.h ?? 0) / 2} />
            : <rect key={s.id} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.corner ?? 3} />)}
        </svg>
        <figcaption className="dim">{t("A diagram of the numbers, not a picture of the character.")}</figcaption></>}
      </figure>
    </div>
    <Fold id="pp-traits" title={t("Shape traits")} defaultOpen hint={S.traitWords(p).length ? t("{n} on", { n: S.traitWords(p).length }) : t("none on")}>
      <div className="st-wrap"><ShapeTraits p={p} saved={savedProfile} change={change} onReset={() => { setP(savedProfile); setDirty(false); }} /></div>
    </Fold>
    {P.warnings(p).map((w) => <p key={w.message} className="dim shp-warn">{w.message}</p>)}
    <b>{t("Words sent with this character")}</b>
    <span className="dim">{t("A shot set to send only your own words does not get them.")}</span>
    <p className="shp-words">{words || t("None: this is an ordinary human shape, so nothing is added.")}</p>
    <div className="as-actions">
      {saved && <button className="btn ghost" onClick={() => save(null, "")}>{t("Remove proportions")}</button>}
      <button className="btn primary" disabled={!dirty || saving} onClick={() => save(p, words)}>{saving ? t("Saving…") : t("Save proportions")}</button>
      {onGenerate && <button className="btn" disabled={saving} onClick={async () => { if (!dirty || await save(p, words)) onGenerate(); }}>
        {dirty ? t("Save & generate a candidate…") : t("Generate with these proportions…")}</button>}
    </div>
    {saved && !dirty && <p className="dim" role="status">{t("Saved. Pictures and takes already made stay as they are.")}</p>}
    {onGenerate && <p className="dim">{t("Saving sets the target; it does not redraw your sheet. Generate a candidate next, confirm its price, then inspect and choose the result.")}</p>}
  </fieldset>;
}
