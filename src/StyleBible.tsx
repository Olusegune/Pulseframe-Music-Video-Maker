import { t, pluralS } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type StyleBibleRead } from "./api";
import * as I from "./icons";
import { VisualDna } from "./VisualDna";
import { ArtDirectionPicker } from "./ArtDirectionPicker";
import { AnimationFeel } from "./AnimationFeel";

export const FIELD_HELP: [string, string, string][] = [
  ["proportions", "Proportions", "e.g. big heads, small hands, long limbs"],
  ["palette", "Palette", "e.g. warm ochre, deep indigo, one red accent"],
  ["lighting", "Lighting", "e.g. soft practical light, no hard shadows"],
  ["materials", t("Materials and texture"), "e.g. thumbprints in the clay, felt, brushed metal"],
  ["animation", t("Animation rules"), "e.g. stepped on twos, squash and stretch, no motion blur"],
  ["notes", t("Anything else"), t("Rules every picture should follow")],
];

/** The sentence that says what changing the look will leave behind. Pure. */
export function impactLine(i: { keyframes: number; takes: number }, styleName: string): string {
  if (!i.keyframes && !i.takes) return t("Nothing has been made in another look, so every picture is in {styleName}.", { styleName });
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
  const [worlds, setWorlds] = useState<{ id: string; name: string; style: string; characters?: string[] }[]>([]);
  const [people, setPeople] = useState<{ id: string; name: string; pictures: number }[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [world, setWorld] = useState("");
  const [worldName, setWorldName] = useState("");
  const [worldSaid, setWorldSaid] = useState("");
  useEffect(() => { Promise.resolve(api.worlds(dir, "worlds")).then((x) => setWorlds(x?.worlds ?? [])).catch(() => {}); }, [dir]);
  useEffect(() => { Promise.resolve(api.worldPeople(dir)).then((x) => setPeople(x?.characters ?? [])).catch(() => {}); }, [dir]);
  const keepWorld = () => { setErr(""); api.worlds(dir, "save_world", { name: worldName, characters: picked }).then((x) => { setWorlds(x.worlds); setWorldSaid(t("Saved “{n}”{n2}. Use it in any other video.", { n: worldName.trim(), n2: picked.length ? t(" with {n} character{n2}", { n: picked.length, n2: picked.length === 1 ? "" : "s" }) : "" })); setWorldName(""); }).catch((e) => setErr(errorText(e))); };
  const useWorld = () => { setErr(""); api.stylebible(dir, "use_world", { id: world }).then((x) => { setR(x); setDraft(x.bible); window.dispatchEvent(new Event("pf-library-changed")); const added = x.characters_added ?? [], kept = x.characters_skipped ?? []; setWorldSaid(t("This video now has that world's style, rules and colours. Pictures already made are unchanged.{n}{n2}", { n: added.length ? t(" Added: {n}.", { n: added.join(", ") }) : "", n2: kept.length ? t(" Already here, left as they are: {n}.", { n: kept.join(", ") }) : "" })); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const dropWorld = () => { setErr(""); api.worlds(dir, "delete_world", { id: world }).then((x) => { setWorlds(x.worlds); setWorld(""); setWorldSaid("Deleted."); }).catch((e) => setErr(errorText(e))); };
  const load = useCallback(() => { api.stylebible(dir, "read").then((x) => { setR(x); setDraft(x.bible); }).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);
  const dirty = !!r && Object.keys(draft).some((k) => (draft[k] ?? "") !== (r.bible[k] ?? ""));
  const save = () => { setErr(""); api.stylebible(dir, "set_bible", draft).then((x) => { setR(x); setDraft(x.bible); setSaved(true); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const scene = (n: number, style: string) => { setErr(""); api.stylebible(dir, "set_scene", { scene: n, style: style || null }).then((x) => { setR(x); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  return (
    <Sheet onDismiss={onClose} label={t("Art style")} className="sb-sheet">
        <div className="rv-head">
          <div><h2>{t("Art style")}</h2><p className="sub">{t("The look of the whole video, and the rules that keep it the same in every shot.")}</p></div>
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close /></button>
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {r && <>
          <ArtDirectionPicker dir={dir} onApplied={() => { load(); onChanged?.(); }} />
          <AnimationFeel dir={dir} onApplied={() => onChanged?.()} />
          <VisualDna dir={dir} />
          <div className="sb-now"><div><b>{r.style.name}</b><div className="dim sb-line">{r.style.prompt}</div></div>
            {onPickLook && <button className="btn" onClick={onPickLook}>{t("Choose another style…")}</button>}</div>
          <p className="dim sb-line" role="status">{impactLine(r.impact, r.style.name)}</p>
          <div className="sb-fields">
            {FIELD_HELP.map(([k, label, ph]) => (
              <label key={k} className="sb-field"><span>{label}</span>
                <input className="text-input" value={draft[k] ?? ""} maxLength={400} placeholder={ph} onChange={(e) => { setSaved(false); setDraft({ ...draft, [k]: e.target.value }); }} /></label>))}
          </div>
          {r.scenes.length > 1 && <details className="set-card"><summary>{t("Play one scene in a different look (a flashback, a dream)")}</summary>
            <ul className="sb-scenes">
              {r.scenes.map((s) => <li key={s.scene}><span>{s.scene}. {s.heading}</span>
                <select aria-label={t("Look of scene {scene}", { scene: s.scene })} value={s.style ?? ""} onChange={(e) => scene(s.scene, e.target.value)}>
                  <option value="">{t("The project look")}</option>
                  {r.styles.filter((x) => x.id !== r.style.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select></li>)}
            </ul></details>}
          <details className="set-card"><summary>{t("Keep your videos in one world")}</summary>
            <p className="dim sb-line">{t("A world is this video's art style, the rules above and its film-wide colour grade, and any characters you tick. Save it, then use it in your other videos.")}</p>
            {people.length > 0 && <fieldset className="sb-people"><legend className="dim">{t("Characters to keep in this world")}</legend>
              {people.map((c) => <label key={c.id} className="check"><input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} /> {c.name} <span className="dim">({c.pictures}{" "}{t("picture")}{c.pictures === 1 ? "" : pluralS})</span></label>)}
            </fieldset>}
            <div className="sb-world">
              <input className="text-input" aria-label={t("Name of this world")} placeholder={t("Name this world")} maxLength={60} value={worldName} onChange={(e) => setWorldName(e.target.value)} />
              <button className="btn" onClick={keepWorld} disabled={!worldName.trim() || dirty} title={dirty ? t("Save the rules first") : t("Keep this video's look for other videos")}>{t("Save this world")}</button>
            </div>
            {worlds.length > 0 && <div className="sb-world">
              <select aria-label={t("Saved worlds")} value={world} onChange={(e) => setWorld(e.target.value)}>
                <option value="">{t("Choose a saved world")}</option>
                {worlds.map((w) => <option key={w.id} value={w.id}>{w.name} · {w.style}{w.characters?.length ? t(" · {n} character{n2}", { n: w.characters.length, n2: w.characters.length === 1 ? "" : "s" }) : ""}</option>)}
              </select>
              <button className="btn" onClick={useWorld} disabled={!world}>{t("Use in this video")}</button>
              <button className="link" onClick={dropWorld} disabled={!world}>{t("Delete")}</button>
            </div>}
            {worldSaid && <p className="status-ok" role="status">{worldSaid}</p>}
          </details>
          <details className="set-card"><summary>{t("Which instruction wins?")}</summary>
            <ol className="sb-order">{r.precedence.map((p) => <li key={p}>{p}</li>)}</ol>
            <p className="dim sb-line">{t("Reference pictures tell the model who the people are. In a drawn, modelled or crafted look they are never allowed to change how the picture is rendered.")}</p></details>
        </>}
        <div className="rv-foot">
          {saved && <span className="status-ok" role="status"><I.Check size={14} />{" "}{t("Saved. Every new prompt carries it.")}</span>}<div style={{ flex: 1 }} />
          <button className="btn" onClick={save} disabled={!dirty}>{t("Save the rules")}</button>
          <button className="btn primary" onClick={onClose}>{t("Close")}</button>
        </div>
      </Sheet>
  );
}
