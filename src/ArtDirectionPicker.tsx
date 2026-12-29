import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText, type ArtChoice, type ArtMode, type ArtOptions } from "./api";

const BLURB: Record<ArtMode, string> = {
  live: t("Live action, or any other look. You choose the look below, in the style list."),
  anime: t("Drawn Japanese-style animation. Every picture and video prompt starts in the look you pick."),
  cartoon: t("Classic and modern 2D cartoons, with comic timing. Every picture and video prompt starts in the look you pick."),
  "3d": t("Stylized 3D: feature-film, cel-shaded, low-poly and more. Every picture and video prompt starts in the look you pick."),
};

/** The sentence that says what choosing a look leaves behind. Pure. */
export function artImpactLine(i: { keyframes: number; takes: number } | undefined): string {
  const n = (i?.keyframes ?? 0) + (i?.takes ?? 0);
  if (!n) return t("Nothing has been made in another look yet.");
  return `${n} picture${n === 1 ? "" : "s"} or take${n === 1 ? "" : "s"} already made in another look stay exactly as they are. Remake the ones you want to match.`;
}

/**
 * What kind of film is it? One choice for the whole video: it sets the art style and writes the look's words into the art rules, so every new keyframe and video prompt starts from it.
 * Nothing already made is changed or remade. Free; it only sets the look.
 */
export function ArtDirectionPicker({ dir, onApplied }: { dir: string; onApplied?: () => void }) {
  const [opts, setOpts] = useState<ArtOptions | null>(null);
  const [now, setNow] = useState<ArtChoice | null>(null);
  const [mode, setMode] = useState<ArtMode>("live");
  const [look, setLook] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.all([api.artOptions(dir), api.artGet(dir)]).then(([o, c]) => { setOpts(o); setNow(c); setMode(c.mode); setLook(c.look); }).catch(() => setOpts(null));
  }, [dir]);
  if (!opts?.modes) return null;
  const looks = mode === "live" ? [] : opts.looks[mode] ?? [];
  const current = looks.find((l) => l.name === look) ?? looks[0];
  const pick = (m: ArtMode) => { setSaid(""); setMode(m); setLook(m === "live" ? null : m === mode ? look : opts.looks[m]?.[0]?.name ?? null); };
  const changed = mode !== (now?.mode ?? "live") || (mode !== "live" && (current?.name ?? null) !== now?.look);
  const apply = () => {
    setBusy(true); setErr(""); setSaid("");
    api.artSet(dir, mode, mode === "live" ? undefined : current?.name)
      .then((r) => { setNow(r); setSaid(r.mode === "live" ? r.note : t("Using {name}: {look}. {n}", { name: r.name, look: r.look, n: artImpactLine(r.impact) })); onApplied?.(); })
      .catch((e) => setErr(errorText(e))).finally(() => setBusy(false));
  };
  return (
    <fieldset className="fl" disabled={busy}>
      <legend>{t("What kind of video is it?")}</legend>
      <div className="fl-modes" role="radiogroup" aria-label={t("What kind of video is it?")}>
        {opts.modes.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={`fl-mode ${mode === m.id ? "on" : ""}`} onClick={() => pick(m.id)}>
            <b>{m.name}</b><span>{BLURB[m.id]}</span></button>))}
      </div>
      {mode !== "live" && current && <div className="fl-look">
        {mode !== "3d" && <img src={`/animation/${mode}/${current.n}.webp`} width={96} height={96} alt={t("{name} sample drawing", { name: current.name })} />}
        <div>
          <label className="field"><span>{t("Look")}</span>
            <select className="text-input" value={current.name} onChange={(e) => { setSaid(""); setLook(e.target.value); }}>
              {looks.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}</select></label>
          <p className="dim">{current.words}.</p>
        </div>
      </div>}
      <div className="fl-apply">
        <button className="btn primary" type="button" onClick={apply} disabled={!changed || busy}>{mode === "live" ? t("Clear the choice") : t("Use this look")}</button>
        <span className="dim">{t("Free. Pictures you already made are not touched.")}</span>
      </div>
      {said && <p className="status-ok" role="status">{said}</p>}
      {err && <div className="error-text" role="alert">{err}</div>}
    </fieldset>
  );
}
