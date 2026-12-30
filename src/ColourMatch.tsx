import { t, pluralS } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { Fold } from "./Fold";
import { api, errorText, type ColourMatchState } from "./api";
import * as I from "./icons";

/** The film-wide colour cast (yellow, orange…) the shots share, an option to take it out at export, and a mild denoise. Free and local; the takes are never changed. */
export function CastPanel({ st, busy, onSet }: { st: ColourMatchState; busy: boolean; onSet: (data: Record<string, unknown>) => void }) {
  const found = !!st.cast_found && !!st.cast;
  return (
    <Fold id="colour-cast" title={t("Colour cast and noise")} hint={found ? t("{name} cast found", { name: st.cast!.name }) : t("no cast found")} defaultOpen={found}>
      <p className={found ? "error-text cm-cast" : "cm-ok"} role={found ? "alert" : undefined}>
        {found ? t("The whole film leans {name} ({n}% off neutral). AI image models, GPT Image above all, tend to do this.", { name: st.cast!.name, n: Math.round(st.cast!.amount * 100) })
          : t("The film's colours sit close to neutral. No overall tint was found.")}</p>
      <label className="ly-check"><input type="checkbox" checked={!!st.neutralise} disabled={busy} onChange={(e) => onSet({ neutralise: e.target.checked })} />{" "}{t("Neutralise colour cast when exporting")}</label>
      <label className="field"><span>{t("Smooth noise and grain when exporting")}</span>
        <select className="text-input" value={st.denoise ?? "off"} disabled={busy} onChange={(e) => onSet({ denoise: e.target.value })}>
          <option value="off">{t("Off")}</option><option value="light">{t("Light")}</option><option value="medium">{t("Medium (can soften detail)")}</option></select></label>
      <p className="dim">{t("Measured against neutral grey over the whole film, so one deliberately coloured scene does not count. Applied only when the film is put together.")}</p>
    </Fold>
  );
}

/**
 * Colour match: shots made by AI can differ in brightness and colour from one to the next. Look at the shots, see which are off, and have the export nudge them towards the
 * typical shot (or one you choose). The takes are never changed; the nudge happens only when the film is put together, and it can be switched off at any time. Free and local.
 */
export function ColourMatchSheet({ dir, onClose }: { dir: string; onClose: () => void }) {
  const [st, setSt] = useState<ColourMatchState | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [strength, setStrength] = useState(0.7);
  const [all, setAll] = useState(false);               // by default only the shots that stand out are listed
  const load = useCallback(() => api.colourMatch(dir, "state").then((s) => { setSt(s); setStrength(s.strength); }).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);

  const run = async (what: string, action: "analyze" | "set" | "clear", data: Record<string, unknown> = {}) => {
    setBusy(what); setErr("");
    try { const s = await api.colourMatch(dir, action, data); setSt(s); setStrength(s.strength); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const looked = !!st?.analysed;
  return (
    <Sheet onDismiss={onClose} label={t("Colour match")} className="colour-match">
        <div className="vs-head"><h2>{t("Colour match")}</h2><div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close size={18} /></button></div>
        <p className="sub">{t("Shots can differ in brightness and colour from one to the next. This looks at the take each shot uses and, when you turn it on, nudges the shots that stand out towards the typical shot when the film is put together. Your takes are never changed. Free: nothing is sent anywhere.")}</p>
        <div className="if-row">
          <button className="btn primary" disabled={!!busy} onClick={() => run("look", "analyze", { strength })}>{busy === "look" ? t("Looking…") : looked ? t("Look again") : t("Look at the shots")}</button>
          {looked && <label className="ly-check"><input type="checkbox" checked={st!.enabled} disabled={!!busy} onChange={(e) => run("on", "set", { enabled: e.target.checked })} />{" "}{t("Use it when exporting (")}{st!.adjusted}{" "}{t("shot")}{st!.adjusted === 1 ? "" : pluralS}{" "}{t("nudged)")}</label>}
          {looked && <button className="btn ghost small" disabled={!!busy} onClick={() => run("clear", "clear")}>{t("Clear")}</button>}</div>
        {looked && <div className="if-row">
          <label className="field cm-strength"><span>{t("How much to nudge ({n}%)", { n: Math.round(strength * 100) })}</span>
            <input type="range" min={0.1} max={1} step={0.05} value={strength} onChange={(e) => setStrength(Number(e.target.value))} onPointerUp={() => run("strength", "set", { strength })} onKeyUp={() => run("strength", "set", { strength })} /></label>
          <label className="field"><span>{t("Match to")}</span>
            <select className="text-input" value={st!.reference ?? ""} onChange={(e) => run("ref", "set", { reference: e.target.value })}>
              <option value="">{t("The typical shot")}</option>{st!.rows.map((r) => <option key={r.shot} value={r.shot}>{r.shot}</option>)}</select></label></div>}
        {looked && <CastPanel st={st!} busy={!!busy} onSet={(data) => run("cast", "set", data)} />}
        {err && <p className="error-text" role="alert">{err}</p>}
        {looked && !st!.rows.some((r) => r.adjusted) && <p className="cm-ok">{t("Your shots already match well. Nothing needs nudging.")}</p>}
        {looked && <ul className="cm-list">
          {st!.rows.filter((r) => all || r.adjusted || r.is_reference).map((r) => (
            <li key={r.shot} className={r.adjusted ? "off" : ""}>
              <span className="num">{r.shot}</span>
              <span className="cm-bar"><i style={{ width: `${Math.min(100, r.distance * 250)}%` }} /></span>
              <span className="dim">{r.is_reference ? t("reference") : r.adjusted ? t("{n} than the typical shot: nudged", { n: r.bright > 0 ? t("brighter") : t("darker") }) : t("close enough")}</span>
            </li>))}
        </ul>}
        {looked && st!.rows.some((r) => !r.adjusted && !r.is_reference) && <button className="link cm-more" onClick={() => setAll((v) => !v)}>{all ? t("Show only the shots that stand out") : t("Show all {n} shots", { n: st!.rows.length })}</button>}
        {looked && <p className="dim">{t("Check the result with")}{" "}<b>{t("Preview")}</b>{" "}{t("under the player, or an export. Turn it off to see the film as the takes are.")}</p>}
      </Sheet>
  );
}
