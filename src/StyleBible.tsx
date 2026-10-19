import { useCallback, useEffect, useState } from "react";
import { api, errorText, type StyleBibleRead } from "./api";
import * as I from "./icons";

export const FIELD_HELP: [string, string, string][] = [
  ["proportions", "Proportions", "e.g. big heads, small hands, long limbs"],
  ["palette", "Palette", "e.g. warm ochre, deep indigo, one red accent"],
  ["lighting", "Lighting", "e.g. soft practical light, no hard shadows"],
  ["materials", "Materials and texture", "e.g. thumbprints in the clay, felt, brushed metal"],
  ["animation", "Animation rules", "e.g. stepped on twos, squash and stretch, no motion blur"],
  ["notes", "Anything else", "Rules every picture should follow"],
];

/** The sentence that says what changing the look will leave behind. Pure. */
export function impactLine(i: { keyframes: number; takes: number }, styleName: string): string {
  if (!i.keyframes && !i.takes) return `Nothing has been made in another look, so every picture is in ${styleName}.`;
  const bits = [i.keyframes && `${i.keyframes} keyframe${i.keyframes === 1 ? "" : "s"}`, i.takes && `${i.takes} take${i.takes === 1 ? "" : "s"}`].filter(Boolean).join(" and ");
  return `${bits} ${i.keyframes + i.takes === 1 ? "was" : "were"} made in a different look from ${styleName}. They stay exactly as they are; remake the ones you want to match.`;
}

/**
 * Art direction: the style the whole video is made in, the rules that go with it (proportions, palette, lighting, materials, animation), and a different look for a single scene.
 * Nothing here changes a picture that was approved; it says what would no longer match, and you decide what to remake.
 */
export function StyleBibleSheet({ dir, onClose, onChanged, onPickLook }: { dir: string; onClose: () => void; onChanged?: () => void; onPickLook?: () => void }) {
  const [r, setR] = useState<StyleBibleRead | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const load = useCallback(() => { api.stylebible(dir, "read").then((x) => { setR(x); setDraft(x.bible); }).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);
  const dirty = !!r && Object.keys(draft).some((k) => (draft[k] ?? "") !== (r.bible[k] ?? ""));
  const save = () => { setErr(""); api.stylebible(dir, "set_bible", draft).then((x) => { setR(x); setDraft(x.bible); setSaved(true); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const scene = (n: number, style: string) => { setErr(""); api.stylebible(dir, "set_scene", { scene: n, style: style || null }).then((x) => { setR(x); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass sb-sheet" role="dialog" aria-label="Art style" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <div><h2>Art style</h2><p className="sub">The look of the whole video, and the rules that keep it the same in every shot.</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {r && <>
          <div className="sb-now"><div><b>{r.style.name}</b><div className="dim sb-line">{r.style.prompt}</div></div>
            {onPickLook && <button className="btn" onClick={onPickLook}>Choose another style…</button>}</div>
          <p className="dim sb-line" role="status">{impactLine(r.impact, r.style.name)}</p>
          <div className="sb-fields">
            {FIELD_HELP.map(([k, label, ph]) => (
              <label key={k} className="sb-field"><span>{label}</span>
                <input className="text-input" value={draft[k] ?? ""} maxLength={400} placeholder={ph} onChange={(e) => { setSaved(false); setDraft({ ...draft, [k]: e.target.value }); }} /></label>))}
          </div>
          {r.scenes.length > 1 && <details className="set-card"><summary>Play one scene in a different look (a flashback, a dream)</summary>
            <ul className="sb-scenes">
              {r.scenes.map((s) => <li key={s.scene}><span>{s.scene}. {s.heading}</span>
                <select aria-label={`Look of scene ${s.scene}`} value={s.style ?? ""} onChange={(e) => scene(s.scene, e.target.value)}>
                  <option value="">The project look</option>
                  {r.styles.filter((x) => x.id !== r.style.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select></li>)}
            </ul></details>}
          <details className="set-card"><summary>Which instruction wins?</summary>
            <ol className="sb-order">{r.precedence.map((p) => <li key={p}>{p}</li>)}</ol>
            <p className="dim sb-line">Reference pictures tell the model who the people are. In a drawn, modelled or crafted look they are never allowed to change how the picture is rendered.</p></details>
        </>}
        <div className="rv-foot">
          {saved && <span className="status-ok" role="status"><I.Check size={14} /> Saved. Every new prompt carries it.</span>}<div style={{ flex: 1 }} />
          <button className="btn" onClick={save} disabled={!dirty}>Save the rules</button>
          <button className="btn primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
