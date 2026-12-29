import { t as tr } from "./i18n";
import { useState } from "react";
import { fmtTime, type Shot } from "./api";

/** Pure: the people in a shot, names only. The plan writes each as "Name (looks, age, wardrobe...)", which is too much to read at a glance. */
export const performerNames = (list: string[]): string[] => list.map((p) => p.replace(/\s*\([\s\S]*$/, "").trim()).filter(Boolean);

/** Pure: each person with the description in brackets, for a fold the person can open. */
export function performerNotes(list: string[]): { name: string; note: string }[] {
  return list.map((p) => { const m = p.match(/^([^(]+)\(([\s\S]*)\)\s*$/); return m ? { name: m[1].trim(), note: m[2].trim() } : { name: p.trim(), note: "" }; }).filter((x) => x.name);
}

/** Pure: the start of a long text, cut at the end of a sentence (or a word) near `max` characters, and whether anything was left out. */
export function clampText(text: string, max = 200): { short: string; cut: boolean } {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return { short: t, cut: false };
  const upto = t.slice(0, max);
  const stop = Math.max(upto.lastIndexOf(". "), upto.lastIndexOf("! "), upto.lastIndexOf("? "));
  const at = stop > max * 0.5 ? stop + 1 : upto.lastIndexOf(" ");
  return { short: t.slice(0, at > 0 ? at : max).trimEnd() + (stop > max * 0.5 ? "" : "…"), cut: true };
}

const Meter = ({ v }: { v: number }) => <span className="meter" aria-label={tr("{v} of 10", { v: v })}>{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < v ? "on" : ""} />)}</span>;

/**
 * The top of the Shot tab: what a person needs at a glance (when, who, what happens, how it feels), in a few lines. The rest (the full action text, who they are in detail, the Director's wording)
 * is one press away, so the sidebar is no longer a wall of text.
 */
export function ShotSummary({ shot: s, ownLook, onLook }: { shot: Shot; ownLook?: string; onLook?: () => void }) {
  const [all, setAll] = useState(false);
  const names = performerNames(s.performers);
  const notes = performerNotes(s.performers).filter((p) => p.note);
  const action = s.beats.length > 1 ? s.beats.join(" ") : s.beats[0] ?? "";
  const { short, cut } = clampText(action, 190);
  return (
    <div className="shot-sum">
      <div className="ss-when num">{fmtTime(s.start)} → {fmtTime(s.end)} <span className="dim">· {(s.end - s.start).toFixed(1)} s{s.section ? ` · ${s.section}` : ""}</span></div>
      {names.length > 0 && <div className="ss-people" aria-label={tr("Who is in this shot")}>{names.map((n) => <span key={n} className="ss-chip" title={notes.find((p) => p.name === n)?.note}>{n}</span>)}</div>}
      <p className="ss-action">{all ? action : short}{cut && <> <button className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? tr("Show less") : tr("Show more")}</button></>}</p>
      {(s.emotion || s.performance_intensity != null) && <div className="ss-feel"><span>{s.emotion}</span>{s.performance_intensity != null && <Meter v={s.performance_intensity} />}</div>}
      {s.purpose && <p className="ss-purpose dim">{clampText(s.purpose, 120).short}</p>}
      {ownLook && <button className="chip ss-look" onClick={onLook} title={tr("This shot has its own look. Change it in the Keyframe tab.")}>{tr("Own look: {ownLook}", { ownLook: ownLook })}</button>}
      {notes.length > 0 && <details className="ss-who"><summary>{tr("Who they are")}</summary>{notes.map((p) => <p key={p.name} className="dim"><b>{p.name}</b> {p.note}</p>)}</details>}
    </div>
  );
}
