import { t as tr } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText } from "./api";
import * as I from "./icons";
import { PanelHead } from "./Dock";
import { ArcSection, BeatsPanel, GesturesSection } from "./ActingDepth";
import { ACTING_LEVEL, actingArtUrl } from "./actingArt";
import "./actingsheet.css";

export type PerfData = { profiles: { id: string; label: string; blurb: string }[]; default: string;
  scenes: Record<string, string>; characters: Record<string, string>; shots: Record<string, string>; set: boolean;
  /** shots whose dance direction was chosen: always ("on") or never ("off"); any other shot decides from its own text */
  dance?: Record<string, "on" | "off">;
  /** how much the performers follow the song's energy in new videos */
  music_energy?: "auto" | "max" | "off" };

export function usePerformance(dir: string) {
  const [p, setP] = useState<PerfData | null>(null);
  const load = useCallback(() => api.performance<PerfData>(dir, "get").then(setP).catch(() => {}), [dir]);
  useEffect(() => { load(); }, [load]);
  const set = useCallback(async (data: Record<string, unknown>) => setP(await api.performance<PerfData>(dir, "set", data)), [dir]);
  return { perf: p, setPerf: set, reloadPerf: load };
}

const overrides = (p: PerfData) => Object.values(p.characters).filter((v) => v !== "inherit").length + Object.values(p.scenes).filter((v) => v !== "inherit").length;
const TABS = [["overrides", "Overrides"], ["arc", tr("Emotional arc")], ["gestures", tr("Signature gestures")]] as const;
type Tab = (typeof TABS)[number][0];

/** One override row: who or what, the choice, and in words whether it is inherited or the filmmaker's own. Pure drawing. */
export function OverrideRow({ name, value, inheritLabel, profiles, onChange, hint }: { name: React.ReactNode; value: string; inheritLabel: string; profiles: { id: string; label: string }[]; onChange: (v: string) => void; hint?: string }) {
  const own = value !== "inherit";
  return (
    <div className={`pfx-row ${own ? "own" : ""}`}>
      <span className="pfx-who">{name}</span>
      <select value={value} aria-label={typeof name === "string" ? name : hint} onChange={(e) => onChange(e.target.value)}>
        <option value="inherit">{inheritLabel}</option>
        {profiles.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
      <span className={`pfx-tag ${own ? "own" : ""}`}>{own ? tr("Your override") : tr("Inherited")}</span>
      {own ? <button className="icon-btn" aria-label={tr("Reset {n} to inherit", { n: typeof name === "string" ? name : tr("this") })} title={tr("Back to inherited")} onClick={() => onChange("inherit")}><I.Close size={14} /></button> : <span aria-hidden="true" />}
    </div>
  );
}

/** Acting: the project's performance profile, with overrides per scene and per character, the emotional arc and signature gestures.
 *  Intensity is a size of performance, not a depth of feeling: Restrained can say more than Dramatic. Choosing here never turns dancing on; that is Scene direction's and each shot's own choice.
 *  Priority: shot, then scene, then character, then the whole video. */
export function PerformanceSheet({ dir, scenes, characters, onClose, onChanged }: {
  dir: string; scenes: { number: number; heading: string }[]; characters: string[]; onClose: () => void; onChanged: () => void;
}) {
  const { perf, setPerf } = usePerformance(dir);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const [tab, setTab] = useState<Tab>("overrides");
  const [seen, setSeen] = useState<Tab[]>(["overrides"]);   // a tab is read when first opened, then kept, so a draft in it survives switching
  const seq = useRef(0);
  const pick = (t: Tab) => { setTab(t); setSeen((x) => (x.includes(t) ? x : [...x, t])); };
  const set = async (data: Record<string, unknown>) => {
    setErr(""); setSaved(false); const mine = ++seq.current;
    try { await setPerf(data); onChanged(); if (mine === seq.current) setSaved(true); } catch (e) { if (mine === seq.current) setErr(errorText(e)); }
  };
  const label = (id: string) => perf?.profiles.find((x) => x.id === id)?.label ?? id;
  const tabKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return; e.preventDefault();
    const to = TABS[(i + d + TABS.length) % TABS.length][0]; pick(to);
    (e.currentTarget.parentElement?.querySelectorAll<HTMLElement>("[role=tab]")[(i + d + TABS.length) % TABS.length])?.focus();
  };
  const shotsOwn = perf ? Object.values(perf.shots).filter((v) => v !== "inherit").length : 0;
  return (
    <Sheet onDismiss={onClose} label={tr("Acting")} className="perf-sheet pfx">
        <div className="pfx-head">
          <span className="pfx-mark" aria-hidden="true"><I.Mask size={26} /></span>
          <div><h2>{tr("Acting")}</h2>
            <p className="sub">{tr("How big the performances are, with the small living motion between actions: blinks, breathing, weight shifts. It goes into every new keyframe and video prompt. Free to change.")}</p></div>
          <div style={{ flex: 1 }} />
          {perf && <label className="pfx-energy"><span>{tr("Music energy")}</span>
            <select aria-label={tr("Energy from the music")} title={tr("Performers move and feel like the song does: tempo, chorus or verse, and the words being sung.")} value={perf.music_energy ?? "auto"} onChange={(e) => set({ music_energy: e.target.value })}>
              <option value="auto">{tr("Automatic (follows the song)")}</option>
              <option value="max">{tr("Maximum in every shot")}</option>
              <option value="off">{tr("Off")}</option></select></label>}
          <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close size={18} /></button>
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {!perf ? <div className="dim">{tr("Loading…")}</div> : <div className="pfx-body">
          <h3 className="perf-h">{tr("For the whole video")}</h3>
          <div className="perf-cards pfx-cards" role="radiogroup" aria-label={tr("Acting for the whole video")}>{perf.profiles.map((p) => { const art = actingArtUrl(p.id); const on = perf.set && perf.default === p.id; const lv = ACTING_LEVEL[p.id] ?? 2; return (
            <button key={p.id} role="radio" aria-checked={on} className={`perf-card pfx-card ${on ? "on" : ""}`} onClick={() => set({ default: p.id })}>
              <span className="pfx-pic" data-art={art ? "picture" : "none"}>{art ? <img src={art} alt="" loading="lazy" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <I.Mask size={22} />}{on && <i className="pfx-tick"><I.Check size={13} /></i>}</span>
              <span className="pfx-text">
                <span className="perf-meter" role="img" aria-label={tr("Size of performance: {lv} of 5", { lv: lv })}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= lv ? "on" : ""} />)}</span>
                <b>{p.label}{on ? <em className="pfx-chosen">{" "}{tr("· chosen")}</em> : null}</b><span>{p.blurb}</span></span></button>); })}</div>
          {!perf.set && <p className="dim">{tr("Not chosen yet: prompts carry each shot's own acting direction, but no blinks, breathing or weight shifts, until you pick one.")}</p>}
          <div className="pfx-tabs" role="tablist" aria-label={tr("More acting settings")}>
            {TABS.map(([id, name], i) => <button key={id} role="tab" id={`pfx-tab-${id}`} aria-selected={tab === id} aria-controls={`pfx-panel-${id}`} tabIndex={tab === id ? 0 : -1} onKeyDown={(e) => tabKey(e, i)} onClick={() => pick(id)}>
              {name}{id === "overrides" && overrides(perf) ? <span className="pfx-count">{overrides(perf)}</span> : null}</button>)}
          </div>
          <div role="tabpanel" id="pfx-panel-overrides" aria-labelledby="pfx-tab-overrides" hidden={tab !== "overrides"} className="pfx-panel">
            <div className="perf-grid pfx-grid">
              <section aria-label={tr("By character")}>
                <h3 className="perf-h"><I.User size={14} />{" "}{tr("By character")}</h3>
                {characters.length === 0 ? <p className="dim">{tr("No characters in the plan.")}</p> : characters.map((n) => (
                  <OverrideRow key={n} name={n} value={perf.characters[n] ?? "inherit"} inheritLabel={tr("Same as the video ({n})", { n: label(perf.default) })} profiles={perf.profiles} onChange={(v) => set({ characters: { [n]: v } })} />))}
              </section>
              <section aria-label={tr("By scene")}>
                <h3 className="perf-h"><I.Clapper size={14} />{" "}{tr("By scene")}</h3>
                {scenes.length === 0 ? <p className="dim">{tr("There are no scenes yet: press Direct My Video first.")}</p> : scenes.map((s) => (
                  <OverrideRow key={s.number} name={<span className="perf-scene"><span className="num">{s.number}</span> {s.heading}</span>} hint={tr("Scene {number}: {heading}", { number: s.number, heading: s.heading })} value={perf.scenes[String(s.number)] ?? "inherit"}
                               inheritLabel="Inherit" profiles={perf.profiles} onChange={(v) => set({ scenes: { [s.number]: v } })} />))}
              </section>
            </div>
            {shotsOwn > 0 && <p className="dim">{shotsOwn} {shotsOwn === 1 ? tr("shot has its") : tr("shots have their")}{" "}{tr("own acting style, chosen in the shot panel.")}{" "}{shotsOwn === 1 ? tr("It wins") : tr("They win")}{" "}{tr("over everything here.")}</p>}
          </div>
          {seen.includes("arc") && <div role="tabpanel" id="pfx-panel-arc" aria-labelledby="pfx-tab-arc" hidden={tab !== "arc"} className="pfx-panel">
            <p className="dim">{tr("How each character's feeling travels through the song. Feeling and size of performance are separate: a quiet scene can carry the most.")}</p>
            <ArcSection dir={dir} onChanged={onChanged} /></div>}
          {seen.includes("gestures") && <div role="tabpanel" id="pfx-panel-gestures" aria-labelledby="pfx-tab-gestures" hidden={tab !== "gestures"} className="pfx-panel">
            <p className="dim">{tr("The small habits that make a character themselves.")}</p>
            <GesturesSection dir={dir} onChanged={onChanged} /></div>}
        </div>}
        <div className="pfx-foot">
          <span className="dim">{tr("Shot")}{" "}<I.ArrowRight size={12} />{" "}{tr("Scene")}{" "}<I.ArrowRight size={12} />{" "}{tr("Character")}{" "}<I.ArrowRight size={12} />{" "}{tr("Whole video: the more specific choice wins. These settings guide performance, not choreography. The pictures are illustrative only.")}</span>
          <div style={{ flex: 1 }} />
          {saved && <span className="status-ok pfx-saved" role="status"><I.Check size={14} />{" "}{tr("Saved")}</span>}
          <button className="btn primary" onClick={onClose}>{tr("Close")}</button>
        </div>
      </Sheet>
  );
}

/** In the shot panel: this shot's acting profile. */
export function ShotPerformance({ dir, shotId, onChanged }: { dir: string; shotId: string; onChanged: () => void }) {
  const { perf, setPerf } = usePerformance(dir);
  if (!perf) return null;
  return <>
    <ShotPerformanceView perf={perf} shotId={shotId}
                         onProfile={async (v) => { await setPerf({ shots: { [shotId]: v } }); onChanged(); }}
                         onDance={async (v) => { await setPerf({ dance: { [shotId]: v } }); onChanged(); }}
                         onUseNatural={async () => { await setPerf({ default: "natural" }); onChanged(); }} />
    <BeatsPanel dir={dir} shotId={shotId} onChanged={onChanged} />
  </>;
}

/** What is drawn: the acting profile for this shot, and whether it gets the project's dance direction. */
export function ShotPerformanceView({ perf, shotId, onProfile, onDance, onUseNatural }: { perf: PerfData; shotId: string; onProfile: (v: string) => void; onDance: (v: string) => void; onUseNatural?: () => void }) {
  return (
    <section className="panel">
      <PanelHead icon={<I.Mask size={18} />} title={tr("Acting")} hint={tr("How the performers play this shot.")} />
      {!perf.set && <p className="dim perf-none" role="note">{tr("No acting style is chosen for this project yet, so prompts carry no blinks, breathing or weight shifts. Choose one under Acting on the left.")}
        {onUseNatural && <> <button className="btn small" onClick={onUseNatural}>{tr("Use Natural for this project")}</button></>}</p>}
      <select className="perf-shot" value={perf.shots[shotId] ?? "inherit"} aria-label={tr("Acting style for this shot")} onChange={(e) => onProfile(e.target.value)}>
        <option value="inherit">{tr("Inherit (scene, character or video)")}</option>
        {perf.profiles.map((p) => <option key={p.id} value={p.id}>{p.label}: {p.blurb.split(".")[0]}</option>)}
      </select>
      <label className="dim perf-dance-label" htmlFor={`dance-${shotId}`}>{tr("Dance direction in this shot")}</label>
      <select id={`dance-${shotId}`} className="perf-shot" value={perf.dance?.[shotId] ?? "auto"} onChange={(e) => onDance(e.target.value)}>
        <option value="auto">{tr("Automatic: only if this shot's action is dancing")}</option>
        <option value="on">{tr("Always: use the dance direction")}</option>
        <option value="off">{tr("Never: leave the dance direction out")}</option>
      </select>
    </section>
  );
}
