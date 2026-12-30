import { t, pluralS } from "./i18n";
import { Badge, lookGlyph } from "./glyphs";
import { Sheet } from "./Sheet";
import { useEffect, useMemo, useState } from "react";
import { api, errorText, type Look, type LookCheck, type LookStrength, type Style } from "./api";
import * as I from "./icons";

let cache: Style[] | null = null;
export function useStyles(): Style[] {
  const [styles, setStyles] = useState<Style[]>(cache ?? []);
  useEffect(() => { if (!cache) api.listStyles().then((s) => { cache = s; setStyles(s); }).catch(() => {}); }, []);
  return styles;
}

/** The preview picture on a style card (public/styles/<id>.webp). It only illustrates the style: it is never sent to a model. A missing one leaves a blank frame, never another style's picture. */
function StylePreview({ id }: { id: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="look-pic" aria-hidden="true">
      {!failed && <img src={`/styles/${id}.webp`} alt="" width={384} height={256} loading="lazy" decoding="async" onError={() => setFailed(true)} />}
    </span>
  );
}

export const normalizeLook = (l: Look | string | undefined): Look =>
  !l ? { style: "auto" } : typeof l === "string" ? { style: "auto", notes: l } : l;

export function lookName(styles: Style[], look: Look) {
  return styles.find((s) => s.id === look.style)?.name ?? "Auto: match my references";
}

/** One visual choice for the whole video. Its wording is injected into every shot's render prompt. */
export function LookPicker({ value, director, dir, onCancel, onSave, onRedraw }: {
  value: Look; director: boolean; dir?: string; onCancel: () => void; onSave: (l: Look) => void; onRedraw?: (ids: string[], draft: boolean) => void;
}) {
  const styles = useStyles();
  const [sel, setSel] = useState(value.style);
  const [notes, setNotes] = useState(value.notes ?? "");
  const [prompt, setPrompt] = useState(value.prompt ?? "");
  const [avoid, setAvoid] = useState(value.avoid ?? "");
  const [q, setQ] = useState("");
  const [strength, setStrength] = useState<LookStrength>(value.strength ?? "standard");
  const [skin, setSkin] = useState<string>(value.skin ?? "");
  const chosen = styles.find((s) => s.id === sel);

  const groups = useMemo(() => {
    const m = new Map<string, Style[]>();
    for (const s of styles) {
      if (q && !`${s.name} ${s.description} ${s.group}`.toLowerCase().includes(q.toLowerCase())) continue;
      m.set(s.group, [...(m.get(s.group) ?? []), s]);
    }
    return [...m.entries()];
  }, [styles, q]);

  const pick = (id: string) => { setSel(id); if (id !== value.style) { setPrompt(""); setAvoid(""); } };
  const save = () => onSave({
    ...value,                       // keeps what the look sheet does not show: the style bible, a scene's own look, the guard
    style: sel, strength, skin: (skin || undefined) as Look["skin"], prompt: undefined, avoid: undefined, notes: undefined, ...(notes.trim() && { notes: notes.trim() }),
    ...(director && prompt.trim() && { prompt: prompt.trim() }), ...(director && avoid.trim() && { avoid: avoid.trim() }),
  });

  return (
    <Sheet onDismiss={onCancel} label={t("Choose a look")} className="look-sheet">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12 }}>
          <div>
            <h2>{t("Look")}</h2>
            <p className="sub">{t("One style for the whole video. PULSEFRAME applies it to every shot automatically.")}</p>
          </div>
          <button className="icon-btn" onClick={onCancel} aria-label={t("Close")}><I.Close /></button>
        </div>
        <input className="text-input" placeholder={t("Search looks")} value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 14 }} />
        <div className="look-scroll">
          {groups.map(([g, list]) => (
            <div key={g} className="look-group">
              <h4>{g}</h4>
              <div className="look-grid" role="radiogroup" aria-label={g}>
                {list.map((s) => (
                  <button key={s.id} role="radio" aria-checked={sel === s.id} className={`look-card ${sel === s.id ? "on" : ""}`} onClick={() => pick(s.id)}>
                    <StylePreview id={s.id} />
                    <span className="ln"><Badge icon={lookGlyph(s.id, s.name)} size={18} />{s.name}</span>
                    <span className="ld">{s.description}</span>
                    {s.fit && <span className="lf">{s.fit}</span>}
                    {sel === s.id && <span className="look-on" aria-hidden="true"><I.Check size={12} /></span>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <StrengthPicker value={strength} onChange={setStrength} />
        <label className="field" style={{ marginTop: 14, display: "block" }}>
          <span className="lbl">{t("Skin detail")}{" "}<span className="opt">{t("Visible pores are for photographic looks")}</span></span>
          <select className="text-input" value={skin} onChange={(e) => setSkin(e.target.value)}>
            <option value="">{t("Follow the look")}</option>
            <option value="on">{t("Realistic skin texture")}</option>
            <option value="off">{t("Keep the look's own surfaces")}</option>
          </select>
        </label>
        {dir && onRedraw && sel === value.style && <LookCheckPanel dir={dir} onRedraw={onRedraw} />}
        <div className="field" style={{ marginTop: 14 }}>
          <label htmlFor="look-notes">{t("Your notes")}{" "}<span className="opt">{t("Optional · added to every shot, e.g. “keep Sege's beard and linen shirt”")}</span></label>
          <input id="look-notes" className="text-input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {director && chosen && (
          <div className="look-advanced">
            <div className="field">
              <label htmlFor="look-prompt">{t("Prompt wording")}{" "}<span className="opt">{t("Sent with every shot · leave empty for the library wording")}</span></label>
              <textarea id="look-prompt" className="text-input" rows={3} placeholder={chosen.prompt} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="look-avoid">{t("Avoid")}{" "}<span className="opt">{t("Negative prompt when the model supports one")}</span></label>
              <input id="look-avoid" className="text-input" placeholder={chosen.avoid} value={avoid} onChange={(e) => setAvoid(e.target.value)} />
            </div>
          </div>
        )}
        <div className="sheet-actions">
          <button className="btn ghost" onClick={onCancel}>{t("Cancel")}</button>
          <button className="btn primary" onClick={save} disabled={!sel}>{t("Use")}{" "}{chosen?.name ?? t("this look")}</button>
        </div>
      </Sheet>
  );
}

const STRENGTHS: [LookStrength, string, string][] = [
  ["subtle", "Subtle", t("The look is a flavour. Your references and the script's own words weigh as much.")],
  ["standard", "Standard", t("The look is held in every shot; wording that asks for a photograph is reworded.")],
  ["strict", "Strict", t("The look wins over everything, including the reference pictures. Best for strong styles like claymation or pixel art.")],
];

/** How firmly the look is held. Takes effect on the next take; nothing already made changes. */
function StrengthPicker({ value, onChange }: { value: LookStrength; onChange: (s: LookStrength) => void }) {
  return (
    <div className="field look-strength" style={{ marginTop: 14 }}>
      <span id="look-strength-label" className="lbl">{t("How strictly")}{" "}<span className="opt">{t("Applies to the next takes")}</span></span>
      <div className="seg" role="radiogroup" aria-labelledby="look-strength-label">
        {STRENGTHS.map(([id, label]) => (
          <button key={id} role="radio" aria-checked={value === id} className={value === id ? "on" : ""} onClick={() => onChange(id)}>{label}</button>
        ))}
      </div>
      <p className="dim">{STRENGTHS.find((s) => s[0] === value)?.[2]}</p>
    </div>
  );
}

/** Do your reference pictures agree with the look? A picture is followed before the words, so one made in another style keeps pulling the shots back to it. */
function LookCheckPanel({ dir, onRedraw }: { dir: string; onRedraw: (ids: string[], draft: boolean) => void }) {
  const [c, setC] = useState<LookCheck | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { let on = true; api.lookcheck(dir, "status").then((r) => on && setC(r)).catch((e) => on && setErr(errorText(e))); return () => { on = false; }; }, [dir]);
  if (err) return <p className="dim" role="status">{err}</p>;
  if (!c || c.look.family !== "stylised" || !c.items.length) return null;
  const n = c.redraw.length;
  return (
    <div className="look-check" role="region" aria-label={t("Your pictures and this look")}>
      <h4>{t("Your pictures and this look")}</h4>
      <p className={n ? "look-check-warn" : "dim"}>{c.advice}</p>
      <div className="look-check-actions">
        {c.lead && <button className="btn sm" onClick={() => onRedraw([c.lead as string], true)}>{t("Try")}{" "}{c.look.name}{" "}{t("on")}{" "}{c.items.find((i) => i.id === c.lead)?.name ?? t("your lead")}</button>}
        {n > 0 && <button className="btn sm primary" onClick={() => onRedraw(c.redraw, false)}>{t("Redraw")}{" "}{n}{" "}{t("picture")}{n === 1 ? "" : pluralS}{" "}{t("in")}{" "}{c.look.name}…</button>}
      </div>
    </div>
  );
}
