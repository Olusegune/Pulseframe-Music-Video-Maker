import { t, pluralS } from "./i18n";
import { useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, fmtTime, type BoardShot, type Job } from "./api";
import { ConfirmRender, ACTIVE_STATES } from "./Render";

/** Test one shot first: before a whole batch of videos is paid for, render ONE chosen shot and look at it. It is a render like any other, so it has its own price
 *  confirmation (ConfirmRender shows the price; the one-use spend token is obtained by api.queueRender at the confirming click). */
export function TestShotSheet({ dir, shots, candidates, suggested, provider, label, modelId, onQueued, onCancel }: {
  dir: string; shots: BoardShot[]; candidates: string[]; suggested: { id: string; why: string[] } | null; provider: string; label: string; modelId: string;
  onQueued: (jobs: Job[], shot: string) => void; onCancel: () => void;
}) {
  const list = shots.filter((s) => candidates.includes(s.id) && !s.locked);
  const [id, setId] = useState<string | null>(() => (suggested && list.some((s) => s.id === suggested.id) ? suggested.id : list[0]?.id ?? null));
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState("");
  const shot = list.find((s) => s.id === id);

  const go = async () => {
    if (!shot) return;
    setConfirm(false); setErr("");
    try {
      const jobs = await api.queueRender(dir, [shot.id], provider, modelId, {});
      await api.ensureRenderer(dir);
      if (!jobs.length) { setErr(t("Nothing was queued: that shot is locked, undescribed, or already rendering.")); return; }
      onQueued(jobs, shot.id);
    } catch (e) { setErr(errorText(e)); }
  };

  if (confirm && shot) return <ConfirmRender count={1} seconds={0} provider={provider} model={`${label}, as a test of the look`} onCancel={() => setConfirm(false)} onConfirm={go}
    dir={dir} shots={[shot.id]} modelId={modelId} />;
  return (
    <Sheet onDismiss={onCancel} label={t("Test one shot first")} style={{ width: "min(520px, calc(100vw - 32px))" }}>
      <h2>{t("Test one shot first")}</h2>
      <p className="sub">{t("Render a single shot and look at it before paying for the other")}{" "}{Math.max(0, candidates.length - 1)}{t(". If the look is wrong (too yellow, too smooth, not your style) you change it first and only this one shot has been spent. It is a real render, so the price is shown next.")}</p>
      {list.length === 0 ? <p className="dim">{t("There is no shot that can be rendered yet.")}</p> : <>
        <label className="dim" htmlFor="ts-shot">{t("Test shot")}</label>
        <select id="ts-shot" className="text-input" value={id ?? ""} onChange={(e) => setId(e.target.value)}>
          {list.map((s) => <option key={s.id} value={s.id}>{s.id} · {fmtTime(s.start)} · {s.performers.length ? s.performers.join(", ") : t("no one on screen")}{s.keyframe ? "" : t(" · no keyframe")}</option>)}
        </select>
        <p className="dim">{shot && suggested && id === suggested.id ? t("Chosen for you: it has {n}.", { n: suggested.why.length ? suggested.why.join(", ") : t("the most to show") }) : t("Your choice.")} {shot?.beat ? `“${shot.beat}”` : ""}</p>
      </>}
      {err && <div className="error-text" role="alert">{err}</div>}
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onCancel}>{t("Cancel")}</button>
        <button className="btn primary" disabled={!shot} onClick={() => setConfirm(true)}>{t("Next: see the price")}</button>
      </div>
    </Sheet>
  );
}

/** The test shot while it renders and when it is done: the result next to the two honest choices. */
export function TestShotWatch({ dir, shot, job, remaining, onApplyAll, onChangeLook, onDismiss }: {
  dir: string; shot: string; job: Job | undefined; remaining: number; onApplyAll: () => void; onChangeLook: () => void; onDismiss: () => void;
}) {
  const active = !job || ACTIVE_STATES.includes(job.state);
  const ready = job?.state === "ready" && !!job.output;
  return (
    <aside className="ts-card glass" role="region" aria-label={t("Test shot")}>
      <div className="ts-head"><b>{t("Test shot {shot}", { shot: shot })}</b><div style={{ flex: 1 }} /><button className="link" onClick={onDismiss} aria-label={t("Dismiss the test shot")}>{t("Dismiss")}</button></div>
      {active && <p className="dim" role="status"><span className="spin sm" />{" "}{t("Rendering the test shot… the other shots are untouched.")}</p>}
      {ready && <video className="ts-video" src={api.mediaUrl(`${dir}/${job!.output}`)} controls muted loop playsInline aria-label={t("Test render of {shot}", { shot: shot })} />}
      {!active && !ready && <p className="error-text" role="alert">{t("The test render did not finish")}{job?.error ? `: ${job.error}` : "."}{" "}{t("Nothing else was rendered.")}</p>}
      {ready && <p className="sub">{t("Is this the look you want for the whole video? Look at the colour, the skin, the light and the style.")}</p>}
      <div className="ts-actions">
        {ready && remaining > 0 && <button className="btn primary" onClick={onApplyAll}>{t("Apply to all: render the other")}{" "}{remaining}{" "}{t("shot")}{remaining === 1 ? "" : pluralS}…</button>}
        {(ready || (!active && !ready)) && <button className="btn" onClick={onChangeLook}>{t("Change the look…")}</button>}
      </div>
      {ready && <p className="dim">{t("Applying to all shows the price first. Changing the look keeps this shot; it is only re-rendered if you ask.")}</p>}
    </aside>
  );
}
