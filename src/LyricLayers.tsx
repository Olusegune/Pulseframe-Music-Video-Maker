import { t } from "./i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type LayerStyle, type Overlay } from "./api";
import * as I from "./icons";

/**
 * Lyrics as layers: one text layer for every timed lyric line, each on screen for its line, all in one group. Make them again to replace the group, or remove
 * the group. They are ordinary layers afterwards. They look like the layer you have selected, a saved style, or the choices here.
 */
export function LyricLayersSheet({ dir, moves, selected, styles, hasGroup, onClose, onChanged }: {
  dir: string; moves: [string, string][]; selected: Overlay | null; styles: LayerStyle[]; hasGroup: boolean; onClose: () => void; onChanged: () => void;
}) {
  const [anim, setAnim] = useState("typewriter");
  const [position, setPosition] = useState("bottom");
  const [size, setSize] = useState(0.07);
  const [color, setColor] = useState("#ffffff");
  const [upper, setUpper] = useState(false);
  const [look, setLook] = useState<"here" | "layer" | "style">("here");
  const [style, setStyle] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => { if (look === "style" && !style && styles[0]) setStyle(styles[0].name); }, [look, style, styles]);

  const make = async () => {
    setBusy("make"); setErr(""); setNote("");
    try {
      const spec: Record<string, unknown> = { position, upper };
      if (look === "layer" && selected) spec.from_layer = selected.id;
      else if (look === "style" && style) spec.style = style;
      else Object.assign(spec, { anim, size, color });
      const r = await api.layerKit<{ made: number; captions_on: boolean }>(dir, "lyrics", spec);
      setNote(t("Made {made} layers, one for each lyric line.{n}", { made: r.made, n: r.captions_on ? t(" Lyric captions are also on (Export > Lyric captions): turn them off if you do not want the words twice.") : "" }));
      window.dispatchEvent(new Event("pf-overlays-changed")); onChanged();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const remove = async () => {
    setBusy("remove"); setErr(""); setNote("");
    try { const r = await api.layerKit<{ removed: number }>(dir, "lyrics_remove"); setNote(t("Removed {removed} lyric layers.", { removed: r.removed })); window.dispatchEvent(new Event("pf-overlays-changed")); onChanged(); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };

  return (
    <Sheet onDismiss={onClose} label={t("Lyrics as layers")} className="lyric-layers">
        <div className="vs-head"><h2>{t("Lyrics as layers")}</h2><div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close size={18} /></button></div>
        <p className="sub">{t("One text layer for every timed lyric line, each on screen for its line. Free: drawn when you export. They are ordinary layers afterwards, so you can restyle, move or delete any of them.")}</p>
        <fieldset className="ic-back"><legend>{t("How they look")}</legend>
          <label className="ic-opt"><input type="radio" name="lylook" checked={look === "here"} onChange={() => setLook("here")} />{" "}{t("Choose here")}</label>
          <label className="ic-opt"><input type="radio" name="lylook" disabled={!selected || selected.kind !== "text"} checked={look === "layer"} onChange={() => setLook("layer")} />
            {t("Like the selected layer")}{selected?.kind === "text" ? ` (${selected.name || selected.text.slice(0, 24)})` : t(" (select a text layer first)")}</label>
          <label className="ic-opt"><input type="radio" name="lylook" disabled={!styles.length} checked={look === "style"} onChange={() => setLook("style")} />{" "}{t("A saved style")}</label>
          {look === "style" && <select className="text-input" value={style} onChange={(e) => setStyle(e.target.value)}>{styles.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}</select>}
        </fieldset>
        {look === "here" && <div className="ly-two">
          <label className="field"><span>{t("Movement")}</span><select className="text-input" value={anim} onChange={(e) => setAnim(e.target.value)}>{moves.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
          <label className="field"><span>{t("Colour")}</span><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label>
          <label className="field"><span>{t("Size")}</span><input type="range" min={0.03} max={0.15} step={0.005} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label></div>}
        <div className="ly-two">
          <label className="field"><span>{t("Where")}</span><select className="text-input" value={position} onChange={(e) => setPosition(e.target.value)}>
            <option value="top">{t("Top")}</option><option value="middle">{t("Middle")}</option><option value="bottom">{t("Bottom")}</option></select></label>
          <label className="ly-check"><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />{" "}{t("Capital letters")}</label></div>
        {err && <p className="error-text" role="alert">{err}</p>}
        {note && <p className="dim" role="status">{note}</p>}
        <div className="if-actions">
          {hasGroup && <button className="btn ghost" disabled={!!busy} onClick={remove}>{t("Remove the lyric layers")}</button>}
          <div style={{ flex: 1 }} />
          <button className="btn ghost" onClick={onClose}>{t("Close")}</button>
          <button className="btn primary" disabled={!!busy} onClick={make}>{busy === "make" ? t("Making…") : hasGroup ? t("Make them again") : t("Make the layers")}</button></div>
      </Sheet>
  );
}
