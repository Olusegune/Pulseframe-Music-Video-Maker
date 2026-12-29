import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText, type FeelOptions, type FeelSettings } from "./api";

/** The sentence for a feel that is on or off. Pure. */
export function feelSummary(f: FeelSettings | null): string {
  if (!f) return "Off: videos move the way the model decides.";
  return `${f.personality === t("Custom") ? "Custom" : f.personality}, drawings ${f.cadence === 1 ? "on ones" : f.cadence === 2 ? "on twos" : "on threes"}.`;
}

/**
 * How the film moves. A personality is a starting set of settings; every one can be changed on its own. It adds words to the prompt of each VIDEO take (never to a picture), and it is fixed onto a take when the take is queued.
 * Free: it only sets the words. Results vary by model.
 */
export function AnimationFeel({ dir, onApplied }: { dir: string; onApplied?: () => void }) {
  const [opts, setOpts] = useState<FeelOptions | null>(null);
  const [feel, setFeel] = useState<FeelSettings | null>(null);
  const [saved, setSaved] = useState<FeelSettings | null>(null);
  const [said, setSaid] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { Promise.all([api.feelOptions(dir), api.feelGet(dir)]).then(([o, s]) => { setOpts(o); setFeel(s.feel); setSaved(s.feel); }).catch(() => setOpts(null)); }, [dir]);
  if (!opts?.controls) return null;
  const personality = (name: string) => { setSaid(""); setFeel(name ? ({ personality: name, ...opts.personalities[name] } as FeelSettings) : null); };
  const set = (k: keyof FeelSettings, v: number) => { setSaid(""); setFeel((f) => ({ ...(f ?? ({ personality: "Custom", cadence: 2, squash: 0, anticipation: 0, overshoot: 0, smear: 0, comic_pause: 0, face: 0 } as FeelSettings)), [k]: v, personality: "Custom" }) as FeelSettings); };
  const changed = JSON.stringify(feel) !== JSON.stringify(saved);
  const save = () => {
    setBusy(true); setErr(""); setSaid("");
    api.feelSet(dir, feel).then((r) => { setSaved(r.feel); setFeel(r.feel); setSaid(r.feel ? t("Saved. {n}", { n: feelSummary(r.feel) }) : t("Turned off.")); onApplied?.(); })
      .catch((e) => setErr(errorText(e))).finally(() => setBusy(false));
  };
  return (
    <fieldset className="fl af" disabled={busy}>
      <legend>{t("How does it move?")}</legend>
      <label className="field"><span>{t("Animation personality")}</span>
        <select className="text-input" value={feel?.personality && opts.personalities[feel.personality] ? feel.personality : feel ? "Custom" : ""} onChange={(e) => personality(e.target.value)}>
          <option value="">{t("Off")}</option>
          {Object.keys(opts.personalities).map((p) => <option key={p} value={p}>{p}</option>)}
          {feel && !opts.personalities[feel.personality] && <option value="Custom">{t("Custom")}</option>}
        </select></label>
      {feel && <div className="af-grid">
        <label className="field"><span>{t("Drawings")}</span>
          <select className="text-input" value={feel.cadence} onChange={(e) => set("cadence", Number(e.target.value))}>
            {Object.entries(opts.cadences).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        {opts.controls.map((c) => (
          <label className="field" key={c.id}><span>{c.name}</span>
            <select className="text-input" value={feel[c.id] as number} onChange={(e) => set(c.id, Number(e.target.value))}>
              {opts.levels.map((l, i) => <option key={l} value={i}>{l}</option>)}</select></label>))}
      </div>}
      <div className="fl-apply">
        <button className="btn primary" type="button" onClick={save} disabled={!changed || busy}>{feel ? t("Use this feel") : t("Turn off")}</button>
        <span className="dim">{t("Free. Adds words to video takes only; takes already queued keep theirs.")}</span>
      </div>
      <p className="dim">{feelSummary(saved)}</p>
      {said && <p className="status-ok" role="status">{said}</p>}
      {err && <div className="error-text" role="alert">{err}</div>}
    </fieldset>
  );
}
