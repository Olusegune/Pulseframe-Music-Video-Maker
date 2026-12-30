import { t as tr, pluralS } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorText } from "./api";
import { clock } from "./PerformanceDirector";
import { Fold } from "./Fold";
import * as I from "./icons";

export type RhCard = { shot: string; scene: number | null; start: number; end: number; image: string | null; people: string[]; caption: string; directed: boolean; mode: string; beats: { t: number; text: string }[];
  direction?: { fields: { key: string; label: string; value: string; from: string }[]; missing: string[]; references: { name: string; role: string; file: string }[] } };
export type RhPlan = { start: number; end: number; duration: number; song: string | null; cards: RhCard[]; lyrics: { start: number; end: number; text: string }[];
  markers: { t: number; duration: number; character: string; action: string; hold: boolean }[]; sections: { name: string; start: number; end: number }[]; missing_pictures: string[]; cost_usd: number; honest: string };
export type RhDrafts = { shots: string[]; options: { label: string; provider: string; model: string; per_shot_usd: number; total_usd: number; proven: boolean; note: string }[]; unpriced: string[]; how: string };

/** Pure: the card on screen at time t (the last one that has started and not ended), or null in a gap. */
export function cardAt(cards: RhCard[], t: number): RhCard | null {
  return cards.find((c) => t >= c.start && t < c.end) ?? null;
}
/** Pure: the lyric line being sung at time t. */
export function lyricAt(lines: RhPlan["lyrics"], t: number): string {
  return lines.find((l) => t >= l.start && t < Math.max(l.end, l.start + 0.5))?.text ?? "";
}
/** Pure: the acting beat of a card in force at time t (the latest one that has started). */
export function beatAt(c: RhCard | null, t: number): string {
  if (!c) return "";
  const into = t - c.start;
  const started = c.beats.filter((b) => b.t <= into + 0.001);
  return started.length ? started[started.length - 1].text : "";
}
/** Pure: what to say in a gap between shots: when the next one starts. */
export function nextUp(cards: RhCard[], t: number): string {
  const n = cards.find((c) => c.start > t);
  if (!n) return tr("No more shots");
  const s = Math.max(1, Math.round(n.start - t));
  return tr("Between shots · {shot} in {s} s", { shot: n.shot, s });
}
/** Pure: why Play cannot be pressed, or "" when it can. */
export const playBlocker = (songPath: string | null, cards: number): string => !songPath ? tr("This project has no song file to play.") : cards === 0 ? tr("There are no shots in this part of the song.") : "";

/** Pure: how much a batch of drafts costs, in words. */
export const draftPrice = (usd: number): string => `about $${usd < 1 ? usd.toFixed(2) : usd.toFixed(2)}`;

/**
 * Rehearsal: the song, the approved stills, the acting direction and the words on one clock. It costs nothing and sends nothing. It shows TIMING and INTENT: it cannot show motion, lip-sync or
 * how a video model will act, and says so. Below it, the cheapest ways to make a real acting draft, with their prices (nothing is queued from here).
 */
export function RehearsalPanel({ dir, songPath }: { dir: string; songPath: string | null }) {
  const [part, setPart] = useState("all");
  const [plan, setPlan] = useState<RhPlan | null>(null);
  const [err, setErr] = useState("");
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [drafts, setDrafts] = useState<RhDrafts | null>(null);
  const [note, setNote] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const raf = useRef(0);
  const load = useCallback((range?: { start: number; end: number }) => {
    setPlaying(false); setDrafts(null);
    api.performanceDirector<RhPlan>(dir, "rehearsal", range ?? {}).then((p) => { setPlan(p); setT(p.start); setErr(""); }).catch((e) => setErr(errorText(e)));
  }, [dir]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!songPath) return;
    const a = new Audio(api.mediaUrl(songPath));
    a.preload = "auto";
    audio.current = a;
    a.onerror = () => setErr(tr("The song file can't be played, so the rehearsal runs in silence."));
    return () => { a.pause(); audio.current = null; cancelAnimationFrame(raf.current); };
  }, [songPath]);
  const tick = useCallback(() => {
    const a = audio.current;
    if (!a || !plan) return;
    const now = a.currentTime;
    if (now >= plan.end) { a.pause(); setPlaying(false); setT(plan.end); return; }
    setT(now);
    raf.current = requestAnimationFrame(tick);
  }, [plan]);
  const toggle = () => {
    const a = audio.current;
    if (!a || !plan) return;
    if (playing) { a.pause(); cancelAnimationFrame(raf.current); setPlaying(false); return; }
    if (t >= plan.end - 0.05 || t < plan.start) a.currentTime = plan.start; else a.currentTime = t;
    a.play().then(() => { setPlaying(true); raf.current = requestAnimationFrame(tick); }).catch((e) => setErr(errorText(e)));
  };
  const seek = (v: number) => { setT(v); if (audio.current) audio.current.currentTime = v; };
  const choosePart = (v: string) => {
    setPart(v);
    const s = plan?.sections.find((x) => x.name === v);
    load(s && s.start != null && s.end != null ? { start: s.start, end: s.end } : undefined);
  };
  const card = plan ? cardAt(plan.cards, t) : null;
  const showDrafts = () => {
    if (!plan) return;
    setNote("");
    api.performanceDirector<RhDrafts>(dir, "drafts", { shots: plan.cards.map((c) => c.shot) }).then(setDrafts).catch((e) => setErr(errorText(e)));
  };
  const cheapest = () => api.routing(dir, "set", { mode: "cheapest" }).then(() => setNote(tr("Cheapest mode is on. Render these shots from the Video step: the price and your budget are shown there first."))).catch((e) => setErr(errorText(e)));
  return (
    <section aria-label={tr("Rehearsal")}>
      <p className="dim">{tr("Hear the performance before paying for video: the song, your approved pictures, the acting direction and the words, on one clock. Free, and nothing is sent.")}</p>
      {plan && <div className="pd-actions">
        <label className="pd-inline">{tr("Part of the song")}
          <select value={part} onChange={(e) => choosePart(e.target.value)} aria-label={tr("Part of the song to rehearse")}>
            <option value="all">{tr("The whole song")}</option>{plan.sections.map((s, i) => <option key={`${s.name}${i}`} value={s.name}>{s.name}</option>)}
          </select></label>
        <button className="btn primary" onClick={toggle} disabled={!!playBlocker(songPath, plan.cards.length)} aria-label={playing ? tr("Pause the rehearsal") : tr("Play the rehearsal")}>{playing ? tr("Pause") : <><I.Play size={14} />{" "}{tr("Play")}</>}</button>
        <span className="dim num" aria-live="off">{clock(t)} / {clock(plan.end)}</span>
        {playBlocker(songPath, plan.cards.length) && <span className="dim" role="status">{playBlocker(songPath, plan.cards.length)}</span>}
      </div>}
      {err && <div className="error-text" role="alert">{err}</div>}
      {plan && plan.cards.length === 0 && <div className="pd-empty"><b>{tr("Nothing to rehearse here.")}</b><p className="dim">{tr("There are no shots in this part of the song.")}</p></div>}
      {plan && plan.cards.length > 0 && (
        <div className="rh-stage">
          <div className="rh-frame" role="img" aria-label={card ? tr("Shot {shot}: {caption}", { shot: card.shot, caption: card.caption }) : tr("Between shots")}>
            {card?.image ? <img src={api.mediaUrl(card.image)} alt="" /> : <div className="rh-slate">{card ? <><b>{card.shot}</b><span className="dim">{tr("No approved picture yet")}</span></> : <span className="dim">{nextUp(plan.cards, t)}</span>}</div>}
            {lyricAt(plan.lyrics, t) && <div className="rh-lyric">{lyricAt(plan.lyrics, t)}</div>}
          </div>
          <div className="rh-info" aria-live="polite">
            {card && <><div className="pd-cardtop"><b>{card.shot}</b><span className="dim">{card.mode} · {card.people.join(", ") || tr("no one named")}</span>{!card.directed && <span className="pd-src weak">{tr("no acting direction yet")}</span>}</div>
              {beatAt(card, t) && <p className="rh-beat"><I.Mask size={14} /> {beatAt(card, t)}</p>}
              <p className="pd-words dim">{card.caption}</p>
              {card.direction && <Fold id="rh-direction" title={tr("What this shot is directed to do")} hint={card.direction.missing.length ? tr("{n} not given", { n: card.direction.missing.length }) : ""}>
                <dl className="rh-direction">{card.direction.fields.map((f) => <div key={f.key}><dt>{f.label}</dt><dd>{f.value} <small className="dim">({f.from})</small></dd></div>)}</dl>
                {card.direction.missing.length > 0 && <p className="dim">{tr("Nobody has given:")}{" "}{card.direction.missing.join(", ")}.</p>}
                {card.direction.references.length > 0 && <p className="dim">{tr("Expression and pose pictures:")}{" "}{card.direction.references.map((r) => `${r.name} (${r.role})`).join(", ")}.</p>}
              </Fold>}</>}
          </div>
          <input type="range" className="rh-scrub" min={plan.start} max={plan.end} step={0.1} value={Math.min(plan.end, Math.max(plan.start, t))} onChange={(e) => seek(Number(e.target.value))} aria-label={tr("Position in the song")} aria-valuetext={clock(t)} />
          <div className="rh-track" aria-hidden="true">{plan.markers.map((m, i) => <i key={i} className={m.hold ? "hold" : ""} style={{ left: `${((m.t - plan.start) / Math.max(0.1, plan.end - plan.start)) * 100}%` }} />)}</div>
          {plan.missing_pictures.length > 0 && <p className="dim">{plan.missing_pictures.length === 1 ? tr("{n} shot has no approved picture yet, so a note stands in for it.", { n: plan.missing_pictures.length }) : tr("{n} shots have no approved picture yet, so a note stands in for it.", { n: plan.missing_pictures.length })}</p>}
          <p className="dim rh-honest">{plan.honest}</p>
        </div>)}
      {plan && plan.cards.length > 0 && (
        <div className="rh-drafts">
          <h3 className="pd-h">{tr("Happy with the acting? Make a real draft cheaply")}</h3>
          <button className="btn" onClick={showDrafts}>{tr("Show draft prices for")}{" "}{plan.cards.length}{" "}{tr("shot")}{plan.cards.length === 1 ? "" : pluralS}</button>
          {drafts && <>
            <ul className="rh-options">{drafts.options.map((o) => <li key={o.provider + o.model}><b>{o.label}</b> <span className="dim">· {o.provider}</span> <span className="num">{draftPrice(o.total_usd)}</span> <span className="dim">{tr("(about $")}{o.per_shot_usd.toFixed(2)}{" "}{tr("a shot)")}{o.note && ` · ${o.note}`}</span></li>)}</ul>
            {drafts.options.length === 0 && <p className="dim">{tr("No priced video model is connected. Add a fal.ai or Kie.ai key in Settings.")}</p>}
            <p className="dim">{drafts.how}</p><button className="btn" onClick={cheapest}>{tr("Use Cheapest mode")}</button>{note && <p className="status-ok" role="status">{note}</p>}</>}
        </div>)}
    </section>
  );
}
