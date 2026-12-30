import { t } from "./i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type SceneReading } from "./api";
import * as I from "./icons";
import * as G from "./glyphs";
import { modeArtUrl } from "./sceneArt";
import "./scenedirection.css";

export const MODES: [string, string, string][] = [
  ["naturalistic", t("Naturalistic acting"), t("Truthful everyday acting; the music carries the feeling")],
  ["restrained", "Restrained", t("Held back; stillness is the performance")],
  ["expressive", t("Expressive movement"), t("Open, readable movement, still grounded")],
  ["symbolic", t("Symbolic dance"), t("Dance as a metaphor (a memory, a dream), not a performance")],
  ["full", t("Full choreography"), t("Dancing is the scene")],
];
const MODE_ICON: Record<string, (p: { size?: number }) => React.ReactElement> = { naturalistic: G.Heart, restrained: G.Moon, expressive: I.Move, symbolic: G.Star, full: I.Dance };

/** The line under a scene's name. Pure. */
export function readingLine(r: Pick<SceneReading, "dominant" | "secondary" | "tension" | "vulnerability">): string {
  const feel = [r.dominant, r.secondary].filter(Boolean).join(" and ");
  return `${feel ? feel[0].toUpperCase() + feel.slice(1) : t("No strong feeling found")} · tension ${r.tension} of 10 · vulnerability ${r.vulnerability} of 10`;
}
/** 0:00 style time, and the span of a scene in words. Pure. */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const spanText = (a: number, b: number) => `${clock(a)} – ${clock(b)} · ${Math.max(0, b - a).toFixed(1)} s`;
/** Which scenes show: by words in the heading, and by how they are played. Pure. */
export function filterScenes<T extends Pick<SceneReading, "heading" | "mode">>(list: T[], q: string, mode: string): T[] {
  const w = q.trim().toLowerCase();
  return list.filter((x) => (!w || String(x.heading ?? "").toLowerCase().includes(w)) && (!mode || x.mode === mode));
}
/** The song line at the bottom, from what the reading found. Empty parts are left out. Pure. */
export function songLine(song: { bpm: number; moods: string[] } | undefined, section: string | undefined): string {
  const bits = [song?.bpm ? `Song: ${song.bpm} BPM` : "", section ? `Section: ${section}` : "", song?.moods.length ? `Mood: ${song.moods.slice(0, 3).map((m) => m[0].toUpperCase() + m.slice(1)).join(", ")}` : ""];
  return bits.filter(Boolean).join("  ·  ");
}

/** Scene direction: how each scene is played, with the reasons. A danceable song is not a dance video: restrained scenes stay restrained whatever the music does. Change a scene's mode and
 *  the dance planner and the Director follow; apply the modes to the Acting panel to use them in every prompt. Nothing here changes the plan by itself.
 *  `stills` (scene number -> a picture of the scene, a keyframe the project already has) only decorate the list and the header. */
export function DirectionSheet({ dir, onClose, onChanged, stills }: { dir: string; onClose: () => void; onChanged?: () => void; stills?: Record<number, string> }) {
  const [r, setR] = useState<{ project: { profile: string }; song?: { bpm: number; moods: string[] }; scenes: SceneReading[] } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const seq = useRef(0);
  const load = useCallback(() => { api.direction(dir, "read").then(setR).catch((e) => setErr(errorText(e))); }, [dir]);
  useEffect(load, [load]);
  const set = (scene: number, mode: string | null) => { setErr(""); const mine = ++seq.current; api.direction(dir, "set", { scene, mode }).then((x) => { if (mine === seq.current) setR(x); onChanged?.(); }).catch((e) => { if (mine === seq.current) setErr(errorText(e)); }); };
  /** arrow keys move through the five approaches like a radio group; the choice is made as the focus lands, as the mouse does */
  const arrow = (e: React.KeyboardEvent, i: number, scene: number, auto: string) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return; e.preventDefault();
    const to = MODES[(i + d + MODES.length) % MODES.length][0];
    set(scene, to === auto ? null : to);
    (e.currentTarget.parentElement?.querySelectorAll<HTMLElement>("[role=radio]")[(i + d + MODES.length) % MODES.length])?.focus();
  };
  const apply = () => { setErr(""); setNote(""); api.direction<{ applied: Record<string, string>; kept: number[] }>(dir, "apply").then((x) => { setNote(t("The acting of {n} scenes now follows their mode.{n2}", { n: Object.keys(x.applied).length, n2: x.kept.length ? t(x.kept.length === 1 ? " {n} where you chose an acting profile was left alone." : " {n} where you chose an acting profile were left alone.", { n: x.kept.length }) : "" })); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  const scenes = r?.scenes ?? [];
  const s = scenes.find((x) => x.scene === picked) ?? scenes[0];
  const shown = useMemo(() => filterScenes(scenes, q, only), [scenes, q, only]);
  const at = s ? scenes.findIndex((x) => x.scene === s.scene) : -1;
  const name = (id: string) => MODES.find((m) => m[0] === id)?.[1] ?? id;
  const still = (n: number) => (stills?.[n] ? api.mediaUrl(`${dir}/${stills[n]}`) : null);
  const meter = (icon: React.ReactNode, label: string, v: number, of: number) => <div className="dr-meter"><span className="drx-mlabel">{icon}{label}</span><b className="num">{t("{v} of {of}", { v: v, of: of })}</b><meter min={0} max={of} value={v} aria-label={t("{label}: {v} of {of}", { label: label, v: v, of: of })} /></div>;
  const hero = s ? still(s.scene) : null;

  return (
    <Sheet onDismiss={onClose} label={t("Scene direction")} className="wb dr-sheet drx">
      <div className="drx-head">
        <span className="drx-mark" aria-hidden="true"><I.Clapper size={28} /></span>
        <div><h2>{t("Scene direction")}</h2><p className="sub">{t("How each scene is played, read from your screenplay, lyrics and music. Your choice always wins and is saved as you make it.")}</p></div>
        <div style={{ flex: 1 }} />
        <span className="dim">{t("Project acting:")}{" "}<b>{r?.project.profile ?? "…"}</b></span>
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
      {r && scenes.length === 0 && <p className="dim">{t("There is no shot plan yet: press Direct My Video first.")}</p>}
      {s && <div className="drx-body">
        <nav className="drx-scenes" aria-label={t("Scenes")}>
          <div className="drx-find">
            <b>{t("Scenes ({n})", { n: scenes.length })}</b>
            <input className="text-input" type="search" placeholder={t("Search scenes")} aria-label={t("Search scenes")} value={q} onChange={(e) => setQ(e.target.value)} />
            <select aria-label={t("How it is played")} value={only} onChange={(e) => setOnly(e.target.value)}><option value="">{t("Any approach")}</option>{MODES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
          </div>
          <div className="drx-list">
            {shown.map((x) => { const u = still(x.scene); return (
              <button key={x.scene} aria-current={x.scene === s.scene} onClick={() => setPicked(x.scene)}>
                <span className="num">{String(x.scene).padStart(2, "0")}</span>
                {u ? <img className="drx-thumb" src={u} alt="" loading="lazy" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                  : modeArtUrl(x.mode) ? <img className="drx-thumb ill" src={modeArtUrl(x.mode)!} alt="" title={t("Illustrative picture of this approach, not a picture of the scene")} loading="lazy" draggable={false} /> : null}
                <span className="drx-name"><b>{x.heading}</b><small>{name(x.mode)}</small></span>
                <span className={`as-badge ${x.overridden ? "ok" : "gold"}`}>{x.overridden ? t("Yours") : t("Suggested")}</span></button>); })}
            {shown.length === 0 && <p className="dim">{t("No scenes match.")}</p>}
          </div>
        </nav>
        <section className="drx-main" aria-label={t("Scene {scene}", { scene: s.scene })}>
          <div className="drx-hero" data-art={hero ? "picture" : "none"}>
            {hero && <img src={hero} alt="" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} />}
            <div className="drx-hero-text">
              <div className="drx-nav">
                <button className="icon-btn" aria-label={t("Previous scene")} disabled={at <= 0} onClick={() => setPicked(scenes[at - 1].scene)}><I.ArrowLeft size={16} /></button>
                <h3>{s.scene}. {s.heading}</h3>
                <button className="icon-btn" aria-label={t("Next scene")} disabled={at >= scenes.length - 1} onClick={() => setPicked(scenes[at + 1].scene)}><I.ArrowRight size={16} /></button>
              </div>
              <div className="dim">{spanText(s.start, s.end)}</div>
              <p>{readingLine(s)}</p>
            </div>
          </div>
          <div className="dr-meters">{meter(<I.Mask size={14} />, "Tension", s.tension, 10)}{meter(<G.Heart size={14} />, "Vulnerability", s.vulnerability, 10)}{meter(<I.Wave size={14} />, t("Music energy"), s.energy, 9)}</div>
          <b>{t("Performance approach")}</b>
          <div className="dr-modes drx-modes" role="radiogroup" aria-label={t("How scene {scene} is played", { scene: s.scene })}>
            {MODES.map(([id, label, hint], i) => { const art = modeArtUrl(id); const Ic = MODE_ICON[id]; return (
              <button key={id} role="radio" aria-checked={s.mode === id} tabIndex={s.mode === id ? 0 : -1} onKeyDown={(e) => arrow(e, i, s.scene, s.auto_mode)} onClick={() => set(s.scene, id === s.auto_mode ? null : id)}>
                <span className="drx-mpic" data-art={art ? "picture" : "icon"}>{art ? <img src={art} alt="" loading="lazy" draggable={false} /> : <Ic size={22} />}{art && <em className="drx-ill">{t("Illustrative")}</em>}{s.mode === id && <i className="drx-tick"><I.Check size={13} /></i>}</span>
                <span className="drx-mtext"><b>{label}{id === s.auto_mode ? t(" (suggested)") : ""}{s.mode === id && s.overridden ? t(" (your choice)") : ""}</b><small>{hint}</small></span></button>); })}
          </div>
          <p className="dim drx-dance"><I.Info size={14} /> {s.dance === false ? t("No dancing in this scene.") : s.dance ? t("Dancing is allowed.") : t("Dancing only where a shot asks for it.")}{" "}{t("Lively music alone does not make people dance.")}</p>
        </section>
        <aside className="wb-side drx-side" aria-label={t("Why this suggestion")}>
          <h3><I.Sparkle size={16} />{" "}{t("Why this suggestion?")}</h3>
          <ul>{s.why.map((w) => <li key={w}>{w}</li>)}</ul>
          {s.subtext && <p><b>{t("Held back:")}</b> {s.subtext}</p>}
          {s.motivation && <p><b>{t("Wants:")}</b> {s.motivation}</p>}
          <p className="dim">{t("An interpretation, not a rule.")}</p>
        </aside>
      </div>}
      <div className="drx-foot">
        <span className="dim drx-song">{songLine(r?.song, s?.section) || t("Choosing here steers the Director and the dance plan.")}</span>
        <span className="dim drx-hint">{t("Choosing here steers the Director and the dance plan. To use it in every prompt too, press the button.")}</span><div style={{ flex: 1 }} />
        <button className="btn" onClick={apply} title={t("Use each scene's mode as its acting profile in every prompt (scenes where you chose an acting profile are left alone)")}>{t("Use these in the acting")}</button>
        <button className="btn primary" onClick={onClose}>{t("Close")}</button>
      </div>
    </Sheet>
  );
}
