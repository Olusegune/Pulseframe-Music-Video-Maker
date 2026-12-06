import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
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
  const [picked, setPicked] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const load = useCallback(() => { api.direction(dir, "read").then(setR).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);
  const set = (scene: number, mode: string | null) => { setErr(""); api.direction(dir, "set", { scene, mode }).then((x) => { setR(x); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const apply = () => { setErr(""); setNote(""); api.direction<{ applied: Record<string, string>; kept: number[] }>(dir, "apply").then((x) => { setNote(`The acting of ${Object.keys(x.applied).length} scenes now follows their mode.${x.kept.length ? ` ${x.kept.length} scenes keep the acting you chose.` : ""}`); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const scenes = r?.scenes ?? [];
  const s = scenes.find((x) => x.scene === picked) ?? scenes[0];
  const name = (id: string) => MODES.find((m) => m[0] === id)?.[1] ?? id;
  const meter = (label: string, v: number, of: number) => <div className="dr-meter"><span>{label}</span><b className="num">{v} of {of}</b><meter min={0} max={of} value={v} aria-label={`${label}: ${v} of ${of}`} /></div>;

  return (
    <Sheet onDismiss={onClose} label="Scene direction" className="wb dr-sheet">
      <div className="wb-head">
        <div><h2>Scene direction</h2><p className="sub">How each scene is played, read from your screenplay, lyrics and music. Your choice always wins and is saved as you make it.</p></div>
        <div style={{ flex: 1 }} />
        <span className="dim">Project acting: <b>{r?.project.profile ?? "…"}</b></span>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      {r && scenes.length === 0 && <p className="dim">There is no shot plan yet: press Direct My Video first.</p>}
      {s && <div className="wb-body dr-body">
        <nav className="dr-scenes" aria-label="Scenes">
          <b>Scenes ({scenes.length})</b>
          {scenes.map((x) => <button key={x.scene} aria-current={x.scene === s.scene} onClick={() => setPicked(x.scene)}>
            <span className="num">{String(x.scene).padStart(2, "0")}</span>
            <span><b>{x.heading}</b><small>{name(x.mode)}</small></span>
            <span className={`as-badge ${x.overridden ? "ok" : "gold"}`}>{x.overridden ? "Yours" : "Suggested"}</span></button>)}
        </nav>
        <section className="dr-main" aria-label={`Scene ${s.scene}`}>
          <h3>{s.scene}. {s.heading}</h3>
          <p>{readingLine(s)}</p>
          <div className="dr-meters">{meter("Tension", s.tension, 10)}{meter("Vulnerability", s.vulnerability, 10)}{meter("Music energy", s.energy, 9)}</div>
          <b>Performance approach</b>
          <div className="dr-modes" role="radiogroup" aria-label={`How scene ${s.scene} is played`}>
            {MODES.map(([id, label, hint]) => <button key={id} role="radio" aria-checked={s.mode === id} onClick={() => set(s.scene, id === s.auto_mode ? null : id)}>
              <b>{label}{id === s.auto_mode ? " (suggested)" : ""}</b><small>{hint}</small></button>)}
          </div>
          <p className="dim">{s.dance === false ? "No dancing in this scene." : s.dance ? "Dancing is allowed." : "Dancing only where a shot asks for it."} Lively music alone does not make people dance.</p>
        </section>
        <aside className="wb-side" aria-label="Why this suggestion">
          <h3>Why this suggestion?</h3>
          <ul>{s.why.map((w) => <li key={w}>{w}</li>)}</ul>
          {s.subtext && <p><b>Held back:</b> {s.subtext}</p>}
          {s.motivation && <p><b>Wants:</b> {s.motivation}</p>}
          <p className="dim">An interpretation, not a rule.</p>
        </aside>
      </div>}
      <div className="wb-foot">
        <span className="dim">Choosing here steers the Director and the dance plan. To use it in every prompt too, press the button.</span><div style={{ flex: 1 }} />
        <button className="btn" onClick={apply} title="Use each scene's mode as its acting profile in every prompt (scenes where you chose an acting profile are left alone)">Use these in the acting</button>
        <button className="btn primary" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  );
}
