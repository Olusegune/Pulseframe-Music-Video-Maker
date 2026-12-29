import { t as tr } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { Sheet } from "./Sheet";
import { api, errorText } from "./api";
import { capProblem, coverage, parseCap, spentFraction, stageLine, stageOf, usd, type FilmPlan, type FilmRun } from "./filmView";
import * as I from "./icons";
import "./makefilm.css";

/**
 * Make my film: the keyframes and the videos on the cloud, then the export, while you do something else. You set the most it may spend, once. Before every batch it checks that cap against what
 * the project has really been charged (not only the estimate), and a batch that does not fit is not sent: it stops there, says so, and keeps everything made. Free to open: nothing is charged
 * until you press Start.
 */
export function MakeMyFilmSheet({ dir, onClose, initial }: { dir: string; onClose: () => void; initial?: { plan?: FilmPlan; run?: FilmRun } }) {
  const [plan, setPlan] = useState<FilmPlan | null>(initial?.plan ?? null);
  const [run, setRun] = useState<FilmRun | null>(initial?.run ?? null);
  const [capText, setCapText] = useState(initial?.plan ? String(initial.plan.suggested_cap) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const pull = useCallback(async () => {
    try { const s = await api.overnight<FilmRun>(dir, "status"); if (alive.current) setRun(s); } catch { /* the next poll tries again */ }
  }, [dir]);
  useEffect(() => { pull(); }, [pull]);
  useEffect(() => {          // while it runs, look again every few seconds
    if (!run?.active) return;
    const t = setInterval(pull, 3000);
    return () => clearInterval(t);
  }, [run?.active, pull]);
  useEffect(() => {          // priced when the sheet opens (free): what it would take
    if (plan || run?.active) return;
    api.overnight<FilmPlan>(dir, "start", false, { cloud: true }).then((p) => { if (alive.current) { setPlan(p); setCapText((c) => c || String(p.suggested_cap)); } }).catch((e) => { if (alive.current) setErr(errorText(e)); });
  }, [dir, plan, run?.active]);

  const cap = parseCap(capText);
  const problem = plan ? capProblem(plan, cap) : "";
  const start = async () => {
    if (!plan || cap === null || problem) return;
    setBusy(true); setErr("");
    try { await api.overnight(dir, "start", true, { cloud: true, cap }); await pull(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const stop = async () => { setBusy(true); try { setRun(await api.overnight<FilmRun>(dir, "stop")); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } };

  const running = !!run?.active && !!run.cloud;
  const finished = !running && !!run?.cloud && !!run.stopped;
  const stage = run ? stageOf(run) : "keyframes";

  return (
    <Sheet onDismiss={onClose} label={tr("Make my film")} className="mmf-sheet">
      <div className="rv-head">
        <div><h2>{tr("Make my film")}</h2><p className="sub">{tr("Makes the keyframes and the videos on the cloud, then puts the film together, while you do something else. You set the most it may spend. It checks that limit before every batch and stops there. Nothing is charged until you press Start.")}</p></div>
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}

      {running && run && <section className="mmf-run" aria-label={tr("Progress")}>
        <p className="mmf-stage" role="status"><I.Film size={16} /> {stageLine(run)}</p>
        <div className="mmf-bar" role="progressbar" aria-label={tr("Spent so far")} aria-valuemin={0} aria-valuemax={run.cap_usd ?? 0} aria-valuenow={run.spent_usd ?? 0}><span style={{ width: `${spentFraction(run) * 100}%` }} /></div>
        <p className="dim">{tr("Spent")}{" "}{usd(run.spent_usd ?? 0)}{" "}{tr("of the")}{" "}{usd(run.cap_usd ?? 0)}{" "}{tr("you allowed. You can close this: it carries on while PULSEFRAME stays open.")}</p>
        <div className="mmf-actions"><button className="btn" disabled={busy} onClick={stop}>{tr("Stop after this batch")}</button></div>
      </section>}

      {finished && run && <section className="mmf-run" aria-label={tr("Result")}>
        <p className={stage === "stopped" ? "error-text" : "status-ok"} role="status">{stage === "stopped" ? <I.Alert size={16} /> : <I.Check size={16} />} {stageLine(run)}</p>
        <p className="dim">{tr("Spent")}{" "}{usd(run.spent_usd ?? 0)}{" "}{tr("of the")}{" "}{usd(run.cap_usd ?? 0)}{" "}{tr("you allowed.")}</p>
        {run.export && <div className="mmf-actions"><button className="btn primary" onClick={() => revealItemInDir(run.export!).catch(() => {})}>{tr("Show the film in its folder")}</button></div>}
        {run.error && <p className="error-text" role="alert">{run.error}</p>}
      </section>}

      {!running && plan && <section className="mmf-plan" aria-label={tr("What it would take")}>
        <h3>{finished ? tr("Carry on or start again") : tr("What it would take")}</h3>
        <table className="mmf-table"><tbody>
          <tr><th scope="row">{tr("Keyframes")}</th><td>{tr("{keyframes} on {keyframe_model}", { keyframes: plan.keyframes, keyframe_model: plan.keyframe_model })}</td><td>{tr("about")}{" "}{usd(plan.keyframe_usd)}</td></tr>
          <tr><th scope="row">{tr("Videos")}</th><td>{tr("{videos} on {video_model}", { videos: plan.videos, video_model: plan.video_model })}</td><td>{tr("about")}{" "}{usd(plan.video_usd)}</td></tr>
          <tr><th scope="row">{tr("The finished film")}</th><td>{tr("1080p, with your song")}</td><td>{tr("free")}</td></tr>
          <tr className="mmf-total"><th scope="row">{tr("All together")}</th><td /><td>{tr("about")}{" "}{usd(plan.total_usd)}</td></tr>
        </tbody></table>
        {plan.missing_references > 0 && <p className="mmf-warn" role="note"><I.Alert size={14} /> {plan.missing_references === 1 ? tr("{n} reference picture is not made yet, so a character may look different from shot to shot. Make them first for a steadier film.", { n: plan.missing_references }) : tr("{n} reference pictures are not made yet, so a character may look different from shot to shot. Make them first for a steadier film.", { n: plan.missing_references })}</p>}
        <label className="field mmf-cap"><span>{tr("The most it may spend")}</span>
          <span className="mmf-capbox"><b>$</b><input className="text-input" inputMode="decimal" value={capText} onChange={(e) => setCapText(e.target.value)} aria-invalid={!!problem} aria-describedby="mmf-cap-note" /></span></label>
        <p id="mmf-cap-note" className={problem ? "error-text" : "dim"}>{problem || coverage(plan, cap)}</p>
        <p className="dim">{tr("The prices are estimates (real ones can be higher, and a clip sometimes has to be made again), which is why it counts what the project has really been charged before every batch and keeps a margin. The film is put together only once every shot that could be made has been.")}</p>
        <div className="mmf-actions"><button className="btn primary" disabled={busy || cap === null || !!problem} onClick={start}>{cap === null ? tr("Start") : tr("Start, for up to {n}", { n: usd(cap) })}</button></div>
      </section>}
      {!running && !plan && !err && <p className="dim">{tr("Pricing the film…")}</p>}

      <div className="rv-foot"><span className="dim">{tr("Your approval covers only what is shown here, up to the limit. Stop any time.")}</span><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>{tr("Close")}</button></div>
    </Sheet>
  );
}
