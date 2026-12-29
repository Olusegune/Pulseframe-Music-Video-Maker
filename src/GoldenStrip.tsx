import { t } from "./i18n";
import { useMemo, useState } from "react";
import { readFlag, writeFlag } from "./panelState";
import * as I from "./icons";

export type GoldenInput = {
  hasSong: boolean; shots: { id: string }[]; keyframes: Record<string, string>; videoReady: Set<string>; pending: number;
  people: { total: number; withPicture: number }; exported: boolean;
};
type Step = { id: string; label: string; icon: React.ReactNode; done: number; of: number; state: "done" | "current" | "todo"; note: string; free?: boolean };

/**
 * The Golden Path on one line: Song, Plan, References, Keyframes, Video, Export, with how far along each is and which one is next.
 * Every step is free until Keyframes; keyframes cost cents and video costs the most, so those are the two you approve before moving on.
 */
export function goldenSteps(g: GoldenInput): { steps: Step[]; next: Step | null } {
  const n = g.shots.length;
  const kf = g.shots.filter((s) => g.keyframes[s.id]).length;
  const vid = g.shots.filter((s) => g.videoReady.has(s.id)).length;
  const raw: Omit<Step, "state">[] = [
    { id: "song", label: t("Song"), icon: <I.Wave size={14} />, done: g.hasSong ? 1 : 0, of: 1, note: t("The song is listened to and mapped."), free: true },
    { id: "plan", label: t("Plan"), icon: <I.Film size={14} />, done: n > 0 ? 1 : 0, of: 1, note: n ? t("{n} shots planned.", { n: n }) : t("Plan the shots (Create from song, or the Director)."), free: true },
    { id: "refs", label: t("References"), icon: <I.User size={14} />, done: g.people.withPicture, of: Math.max(g.people.total, 1),
      note: g.people.total ? t("{withPicture} of {total} people have a picture, which keeps faces the same.", { withPicture: g.people.withPicture, total: g.people.total }) : t("Add pictures of your people (optional)."), free: true },
    { id: "keyframes", label: t("Keyframes"), icon: <I.ImageIcon size={14} />, done: kf, of: Math.max(n, 1),
      note: g.pending ? t("{pending} new keyframe{n} waiting for your approval.", { pending: g.pending, n: g.pending === 1 ? "" : "s" }) : t("{kf} of {n} shots have an approved keyframe. A few cents each.", { kf: kf, n: n }) },
    { id: "video", label: t("Video"), icon: <I.Clapper size={14} />, done: vid, of: Math.max(n, 1), note: t("{vid} of {n} shots have video. This is the main cost: render after the keyframe is right.", { vid: vid, n: n }) },
    { id: "export", label: t("Export"), icon: <I.Export size={14} />, done: g.exported ? 1 : 0, of: 1, note: t("Join the shots with your song, add captions, and export."), free: true },
  ];
  // the current step is the first one not finished; References and Plan are only "current" when nothing after them can start
  const firstOpen = raw.findIndex((s) => s.done < s.of && !(s.id === "refs"));
  const steps: Step[] = raw.map((s, i) => ({ ...s, state: s.done >= s.of ? "done" : i === firstOpen ? "current" : "todo" }));
  return { steps, next: steps[firstOpen] ?? null };
}

/** The calm line: where the production is and what comes next, in words. Pure. */
export function stageLine(steps: Pick<Step, "label" | "done" | "of" | "state">[], next: Pick<Step, "label"> | null): { stage: string; next: string } {
  const cur = steps.find((s) => s.state === "current");
  return { stage: cur ? `${cur.label}${cur.of > 1 ? ` ${cur.done}/${cur.of}` : ""}` : "Finished", next: next ? next.label : "" };
}

/** `calm`: show one line (the stage and the next step) and keep the six steps one click away; the choice is remembered. Without it the whole strip shows, as before. */
export function GoldenStrip({ input, onGo, onTour, extra, calm }: { input: GoldenInput; onGo: (step: string) => void; onTour?: () => void; extra?: React.ReactNode; calm?: boolean }) {
  const { steps, next } = useMemo(() => goldenSteps(input), [input]);
  const [open, setOpen] = useState(() => readFlag("pf-stage-open", false));
  const toggle = () => { setOpen((v) => { writeFlag("pf-stage-open", !v); return !v; }); };
  if (calm && !open) {
    const line = stageLine(steps, next);
    return (
      <nav className="golden calm" aria-label={t("Where you are in the production")}>
        <button className="g-stage" onClick={toggle} aria-expanded={false} title={t("Show every step of the production")}>
          <span className="g-dot" aria-hidden="true" /> <span>{t("Stage")}</span> <b className="num">{line.stage}</b> <I.Chevron size={12} /></button>
        <div className="g-side">
          {extra}
          {onTour && <button className="g-help" onClick={onTour} title={t("Show the welcome tour")} aria-label={t("Show the welcome tour")}>?</button>}
          {next && <button className="g-nextbtn" onClick={() => onGo(next.id)} title={next.note}><I.Rocket size={13} />{" "}{t("Next:")}{" "}<b>{next.label.toLowerCase()}</b></button>}
        </div>
      </nav>
    );
  }
  return (
    <nav className="golden" aria-label={t("Where you are in the production")}>
      <ol>
        {steps.map((s, i) => (
          <li key={s.id} data-s={s.id} className={s.state}>
            <button onClick={() => onGo(s.id)} title={s.note} aria-current={s.state === "current" ? "step" : undefined}>
              <span className="g-ic">{s.state === "done" ? <I.Check size={13} /> : s.icon}</span>
              <span className="g-t"><b>{s.label}</b>{s.of > 1 && <small className="num">{s.done}/{s.of}</small>}</span>
              {!s.free && <span className="g-paid" title={t("This step costs money. You see the price first.")}>$</span>}
            </button>
            {i < steps.length - 1 && <i className="g-bar" aria-hidden><i style={{ width: `${s.state === "done" ? 100 : s.state === "current" ? Math.round((s.done / s.of) * 100) : 0}%` }} /></i>}
          </li>))}
      </ol>
      <div className="g-side">
        {calm && <button className="g-help" onClick={toggle} aria-expanded title={t("Show one line instead of every step")} aria-label={t("Hide the steps")}>−</button>}
        {extra}
        {onTour && <button className="g-help" onClick={onTour} title={t("Show the welcome tour")} aria-label={t("Show the welcome tour")}>?</button>}
        {next && <span className="g-next"><I.Rocket size={13} />{" "}{t("Next:")}{" "}<b>{next.label.toLowerCase()}</b></span>}
      </div>
    </nav>
  );
}
