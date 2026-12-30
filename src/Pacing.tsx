import { t, pluralS } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText, type PacingReport, type PacingShot } from "./api";
import { windowForBeat } from "./takeWindowMath";

const FIRST = 4;
const clip = (s: string, n = 70) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Shots whose story holds more than their time can carry. The video model spreads everything over its whole clip and the film keeps only the shot's length, so the last
 * thing in a crowded shot is often paced into the part that is cut away. Choose the beat that matters; the next take of that shot is asked for that alone. */
export function PacingPanel({ dir, onChanged }: { dir: string; onChanged?: () => void }) {
  const [rep, setRep] = useState<PacingReport | null>(null);
  const [all, setAll] = useState(false);
  const [done, setDone] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api.pacing(dir, "report").then(setRep).catch(() => {}); }, [dir]);
  const crowded: PacingShot[] = (rep?.shots ?? []).filter((s) => s.issues.includes("too_many_beats"));
  if (!rep || !crowded.length) return null;
  const shown = all ? crowded : crowded.slice(0, FIRST);
  const focus = async (s: PacingShot, i: number) => {
    setBusy(`${s.shot}:${i}`); setError("");
    try { await api.pacing(dir, "focus", { shot: s.shot, beat: i }); setDone({ ...done, [s.shot]: s.beats[i] }); } catch (e) { setError(errorText(e)); } finally { setBusy(""); }
  };
  const suggest = async (list: PacingShot[]) => {
    setBusy("all"); setError("");
    try {
      const made: Record<string, string> = {};
      for (const s of list) {
        const i = s.advice?.focus_beat;
        if (i == null) continue;
        await api.pacing(dir, "focus", { shot: s.shot, beat: i });                                         // the next take is asked for that beat alone
        if (s.take_seconds) await api.fit(dir, "set", { shots: [s.shot], fit: windowForBeat(s.seconds, s.take_seconds, i, s.beats.length) });   // and the take you have shows the part that holds it
        made[s.shot] = s.beats[i];
      }
      setDone({ ...done, ...made }); onChanged?.();
    } catch (e) { setError(errorText(e)); } finally { setBusy(""); }
  };
  return (
    <div className="pacing">
      <div><b>{crowded.length}{" "}{t("shot")}{crowded.length === 1 ? "" : pluralS}{" "}{t("hold")}{crowded.length === 1 ? "s" : ""}{" "}{t("more than")}{" "}{crowded.length === 1 ? t("its") : t("their")}{" "}{t("time can carry.")}</b>{" "}
        <span className="dim">{t("A shot needs about 1.5 s for each thing that happens in it. Choose the one that matters and the next take of that shot is asked for that alone (nothing is rendered or charged until you render).")}</span></div>
      {shown.map((s) => (
        <div key={s.shot} className="pc-row">
          <div><b className="num">{s.shot}</b> <span className="dim">{t("{n} things in {n2} s; about {n3} s would let each read", { n: s.beats.length, n2: s.seconds.toFixed(1), n3: s.needs_s.toFixed(1) })}</span></div>
          {done[s.shot] ? <div className="status-ok">{t("Kept:")}{" "}{clip(done[s.shot])}{t(". The take you have shows that part, and the next take of")}{" "}{s.shot}{" "}{t("is asked for it alone.")}</div> : (
            <div className="pc-beats">{s.beats.map((b, i) => (
              <button key={i} className={`btn small ${s.advice?.focus_beat === i ? "primary" : ""}`} disabled={!!busy} onClick={() => focus(s, i)}
                      title={b}>{busy === `${s.shot}:${i}` ? t("Saving…") : t("Only: {n}", { n: clip(b, 46) })}{s.advice?.focus_beat === i ? t(" (suggested)") : ""}</button>))}</div>)}
        </div>))}
      <div className="pc-all"><button className="btn primary small" disabled={!!busy || crowded.every((s) => done[s.shot])} onClick={() => suggest(crowded)}
        title={t("For each of these shots: keep the suggested thing, show that part of the take you already have, and ask for it alone in the next take. Nothing is rendered or charged; each is one undoable step.")}>
        {busy === "all" ? t("Saving…") : t("Use the suggestion for all {n}", { n: crowded.length })}</button>
        <span className="dim">{" "}{t("The suggestion keeps what the shot builds to. Look at the ones where the first thing is the picture you want (a match cut, an opening shot) and choose that one instead.")}</span></div>
      {!all && crowded.length > FIRST && <button className="link" onClick={() => setAll(true)}>{t("Show all {n}", { n: crowded.length })}</button>}
      {error && <div className="error-text">{error}</div>}
    </div>
  );
}
