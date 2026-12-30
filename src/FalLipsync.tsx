import { useEffect, useState } from "react";
import { api, errorText, AUTO_LIPSYNC_MODEL, type Job } from "./api";
import { ConfirmRender } from "./Render";
import { t as tr } from "./i18n";

/** A lip-sync that failed on Kie can be sent to fal instead. A refused content check is left out: that is a matter for the shot, not the service.
 *  "Needs a check" jobs are left out too: they may already be rendering and billed. */
export const offersFal = (j: Job) => j.kind === "lipsync" && j.provider === "kie" && j.state === "failed" && j.error_kind !== "policy" && !!j.source_job;

/** On a failed Kie lip-sync, when a fal key is saved: the same take, lip-synced by fal. Nothing is sent until the price is confirmed. */
export function FalLipsync({ dir, job, onJobs, onError }: { dir: string; job: Job; onJobs: (jobs: Job[]) => void; onError: (m: string) => void }) {
  const [hasFal, setHasFal] = useState(false);
  const [asking, setAsking] = useState(false);
  const wanted = offersFal(job);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    api.keyStatus().then((k) => { if (live) setHasFal(!!k.fal); }).catch(() => {});
    return () => { live = false; };
  }, [wanted]);
  if (!wanted || !hasFal) return null;
  const send = async () => {
    setAsking(false);
    try {
      const made = await api.queueRender(dir, [job.shot_id], "fal", AUTO_LIPSYNC_MODEL.fal, {}, [], "lipsync", job.source_job);
      if (!made.length) { onError(tr("A fal lip-sync for this shot is already waiting or rendering. Nothing new was sent.")); return; }
      onJobs(made);
    } catch (e) { onError(errorText(e)); return; }
    try { onJobs([await api.resolveJob(dir, job.id, "dismiss")]); } catch { /* the new one is queued; the old row just stays until dismissed */ }
  };
  return (<>
    <button className="btn small" onClick={() => setAsking(true)} title={tr("Lip-sync the same take with fal. You see the price first.")}>{tr("Lip-sync with fal instead")}</button>
    {asking && <ConfirmRender count={1} seconds={0} provider="fal" kind="lipsync" model={tr("{model} · the same take, with the isolated vocal under this shot", { model: AUTO_LIPSYNC_MODEL.fal })}
                              dir={dir} shots={[job.shot_id]} modelId={AUTO_LIPSYNC_MODEL.fal} onCancel={() => setAsking(false)} onConfirm={send} />}
  </>);
}
