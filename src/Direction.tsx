import { useCallback, useEffect, useState } from "react";
import { api, errorText, type SceneReading } from "./api";
import * as I from "./icons";

export const MODES: [string, string, string][] = [
  ["naturalistic", "Naturalistic acting", "Truthful everyday acting; the music carries the feeling"],
  ["restrained", "Restrained", "Held back; stillness is the performance"],
  ["expressive", "Expressive movement", "Open, readable movement, still grounded"],
  ["symbolic", "Symbolic dance", "Dance as a metaphor (a memory, a dream), not a performance"],
  ["full", "Full choreography", "Dancing is the scene"],
];

/** The line under a scene's name. Pure. */
export function readingLine(r: Pick<SceneReading, "dominant" | "secondary" | "tension" | "vulnerability">): string {
  const feel = [r.dominant, r.secondary].filter(Boolean).join(" and ");
  return `${feel ? feel[0].toUpperCase() + feel.slice(1) : "No strong feeling found"} · tension ${r.tension} of 10 · vulnerability ${r.vulnerability} of 10`;
}

/** Scene direction: how each scene is played, with the reasons. A danceable song is not a dance video: restrained scenes stay restrained whatever the music does. Change a scene's mode and
 *  the dance planner and the Director follow; apply the modes to the Acting panel to use them in every prompt. Nothing here changes the plan by itself. */
export function DirectionSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [r, setR] = useState<{ project: { profile: string }; scenes: SceneReading[] } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const load = useCallback(() => { api.direction(dir, "read").then(setR).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);
  const set = (scene: number, mode: string | null) => { setErr(""); api.direction(dir, "set", { scene, mode }).then((x) => { setR(x); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const apply = () => { setErr(""); setNote(""); api.direction<{ applied: Record<string, string>; kept: number[] }>(dir, "apply").then((x) => { setNote(`The acting of ${Object.keys(x.applied).length} scenes now follows their mode.${x.kept.length ? ` ${x.kept.length} scenes keep the acting you chose.` : ""}`); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass dr-sheet" role="dialog" aria-label="Scene direction" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <div><h2>Scene direction</h2><p className="sub">How each scene is played, read from your screenplay, lyrics and music. Your choice always wins.</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
        <div className="dr-list">
          {(r?.scenes ?? []).map((s) => (
            <article key={s.scene} className="dr-row">
              <div className="dr-top">
                <div><b>{s.scene}. {s.heading}</b><div className="dim dr-line">{readingLine(s)}</div></div>
                <select aria-label={`How scene ${s.scene} is played`} value={s.mode} onChange={(e) => set(s.scene, e.target.value === s.auto_mode ? null : e.target.value)}>
                  {MODES.map(([id, name]) => <option key={id} value={id}>{name}{id === s.auto_mode ? " (suggested)" : ""}</option>)}
                </select>
              </div>
              <button className="link" aria-expanded={open === s.scene} onClick={() => setOpen(open === s.scene ? null : s.scene)}>{open === s.scene ? "Hide the reasons" : "Why?"}</button>
              {open === s.scene && <div className="dr-why dim"><p>{s.why.join(" ")}</p>{s.subtext && <p><b>Held back:</b> {s.subtext}</p>}{s.motivation && <p><b>Wants:</b> {s.motivation}</p>}
                <p>Music energy {s.energy} of 9 · {s.dance === false ? "no dancing" : s.dance ? "dancing allowed" : "dancing only where a shot asks for it"}</p></div>}
            </article>))}
          {r && r.scenes.length === 0 && <p className="dim">There is no shot plan yet: press Direct My Video first.</p>}
        </div>
        <div className="rv-foot">
          <span className="dim">Acting default for the project: {r?.project.profile ?? "…"}.</span><div style={{ flex: 1 }} />
          <button className="btn" onClick={apply} title="Use each scene's mode as its acting profile in every prompt (scenes where you chose an acting profile are left alone)">Use these in the acting</button>
          <button className="btn primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
