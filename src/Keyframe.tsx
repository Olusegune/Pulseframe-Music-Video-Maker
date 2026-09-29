import { useEffect, useRef, useState } from "react";
import { api, AUTO_IMAGE_MODEL, errorText, type CatalogItem, type Job, type KeyStatus, type Shot } from "./api";
import { useRouting } from "./Routing";
import { ACTIVE_STATES, ConfirmRender, defaultProvider, PROVIDER_NAME } from "./Render";
import * as I from "./icons";

/**
 * Keyframe first: a still of the shot (cheap, fast) that the user approves before paying for video.
 * The approved still becomes the video's first frame or lead reference, which keeps characters and
 * composition consistent.
 */
export function KeyframePanel({ dir, shot, plan, jobs, keys, director, approved, onJobs, onApproved, onSettings, aspect = "21 / 9" }: {
  dir: string; shot: Shot; plan: string; jobs: Job[]; keys: KeyStatus; director: boolean; aspect?: string;
  approved: string | null; onJobs: (j: Job[]) => void; onApproved: (ref: string | null) => void; onSettings: () => void;
}) {
  const [provider, setProvider] = useState(defaultProvider(keys));
  const [model, setModel] = useState(AUTO_IMAGE_MODEL[defaultProvider(keys)]);
  const { route } = useRouting(dir);
  const routed = useRef(false);
  useEffect(() => {
    const p = route?.image;
    if (!routed.current && p?.provider && p.provider !== "comfyui") { routed.current = true; setProvider(p.provider); setModel(p.model!); }
  }, [route]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const stills = jobs.filter((j) => j.shot_id === shot.id && j.kind === "image" && j.state !== "dismissed")
    .sort((a, b) => b.created - a.created);
  const busy = stills.some((j) => ACTIVE_STATES.includes(j.state));
  const [picked, setPicked] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState(false);
  useEffect(() => { setPicked(null); setLightbox(false); }, [shot.id]);
  // show the chosen version; otherwise the approved one; otherwise the newest finished
  const shownJob = stills.find((j) => j.id === picked)
    ?? stills.find((j) => j.output && `project:${j.output}` === approved)
    ?? stills.find((j) => j.state === "ready") ?? stills[0];
  const shownRef = shownJob?.output ? `project:${shownJob.output}` : null;

  useEffect(() => { if (director) api.renderCatalog(provider, "image").then(setCatalog).catch(() => setCatalog([])); }, [director, provider]);

  const make = async () => {
    setConfirm(false); setError("");
    try { onJobs(await api.queueRender(dir, [shot.id], provider, model, {}, [], "image")); } catch (e) { setError(errorText(e)); }
  };
  const approve = async (ref: string | null) => {
    try { await api.setKeyframe(dir, plan, shot.id, ref); onApproved(ref); } catch (e) { setError(errorText(e)); }
  };
  const hasKey = keys[provider as keyof KeyStatus];

  return (
    <div className="insp-section render-panel">
      <h4>Keyframe</h4>
      <p className="dim" style={{ margin: "0 0 10px" }}>Recommended: make a still of this shot first, approve it, then render the video from it.</p>
      {director && (
        <>
          <div className="seg" role="group" aria-label="Image provider">
            {(["fal", "kie", "google", "openai"] as const).map((p) => (
              <button key={p} className={provider === p ? "on" : ""} onClick={() => { setProvider(p); setModel(AUTO_IMAGE_MODEL[p]); }}>
                {PROVIDER_NAME[p]}{!keys[p] && <span className="dim"> · no key</span>}</button>
            ))}
          </div>
          <input className="text-input" list="image-models" value={model} onChange={(e) => setModel(e.target.value)} aria-label="Image model" />
          <datalist id="image-models">{catalog.map((c) => <option key={c.model} value={c.model}>{c.title}</option>)}</datalist>
          <div className="hint-row">{catalog.length ? `${catalog.length} image models` : "Loading models…"}</div>
        </>
      )}
      {shownJob && shownJob.output && shownJob.state === "ready" ? (
        <div className={`kf-hero ${shownRef === approved ? "approved" : ""}`}>
          <button className="kf-hero-img" onClick={() => setLightbox(true)} title="Open full size" style={{ aspectRatio: aspect }}>
            <img src={api.mediaUrl(`${dir}/${shownJob.output}`)} alt={`Keyframe for ${shot.id}`}
                 onError={(e) => { const el = e.currentTarget; el.replaceWith(Object.assign(document.createElement("span"),
                   { className: "img-missing", textContent: "Image file missing from the project folder" })); }} />
            {shownRef === approved && <span className="kf-badge inuse"><I.Check size={12} /> In use</span>}
            <CheckBadge job={shownJob} />
          </button>
          {shownJob.still_check?.ok === false && <div className="kf-check-detail"><I.Alert size={13} />
            <span>{(shownJob.still_check.problems ?? []).map((p) => p.detail).join(" ")}</span></div>}
          <div className="kf-hero-actions">
            {shownRef === approved
              ? <><span className="kf-inuse-note">Videos of this shot start from this keyframe.</span>
                  <button className="btn ghost small" onClick={() => approve(null)}>Clear</button></>
              : <button className="btn primary" onClick={() => approve(shownRef)}>Use this keyframe</button>}
            <span className="dim num kf-meta">{shownJob.model.split("/").slice(-2).join("/")}</span>
          </div>
        </div>
      ) : stills.length ? (
        <div className="kf-hero-wait" style={{ aspectRatio: aspect }}>
          {busy ? <><span className="spin" /> Making still…</> : (stills[0].error ?? "No finished still yet")}</div>
      ) : null}
      {stills.length > 1 && <div className="kf-strip" role="listbox" aria-label="Versions">
        {stills.map((j, i) => {
          const ref = j.output ? `project:${j.output}` : null;
          return (
            <button key={j.id} role="option" aria-selected={j.id === shownJob?.id} title={`Version ${stills.length - i}`}
                    className={`kf-thumb ${j.id === shownJob?.id ? "sel" : ""}`} onClick={() => setPicked(j.id)} disabled={j.state !== "ready"}>
              {j.state === "ready" && j.output ? <img src={api.mediaUrl(`${dir}/${j.output}`)} alt="" loading="lazy" />
                : <span className="kf-thumb-wait">{ACTIVE_STATES.includes(j.state) ? <span className="spin sm" /> : <I.Alert size={12} />}</span>}
              {ref && ref === approved && <i className="kf-dot inuse" />}
              {j.still_check?.ok === false && <i className="kf-dot bad" />}
            </button>
          );
        })}
      </div>}
      {lightbox && shownJob?.output && (
        <div className="overlay" onClick={() => setLightbox(false)}>
          <div className="kf-lightbox" onClick={(e) => e.stopPropagation()}>
            <img src={api.mediaUrl(`${dir}/${shownJob.output}`)} alt={`Keyframe for ${shot.id}`} />
            <div className="wiz-row" style={{ justifyContent: "space-between", marginTop: 10 }}>
              <span className="num">{shot.id} · version {stills.length - stills.findIndex((j) => j.id === shownJob.id)} of {stills.length}</span>
              <div className="wiz-row">
                {shownRef !== approved && <button className="btn primary" onClick={() => { approve(shownRef); setLightbox(false); }}>Use this keyframe</button>}
                <button className="btn ghost" onClick={() => setLightbox(false)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {error && <div className="error-text">{error}</div>}
      <div className="render-actions">
        {!hasKey ? <button className="btn" onClick={onSettings}>Add {PROVIDER_NAME[provider]} key</button>
          : <button className="btn" onClick={() => setConfirm(true)} disabled={busy}>{stills.length ? "Make another still" : "Make a keyframe"}</button>}
      </div>
      {confirm && <ConfirmRender count={1} seconds={0} provider={provider} model={model} kind="image"
                                 onCancel={() => setConfirm(false)} onConfirm={make} dir={dir} shots={[shot.id]} modelId={model} />}
    </div>
  );
}

/** Keyframe check result on the preview. */
function CheckBadge({ job }: { job: Job }) {
  const c = job.still_check;
  if (!c) return null;
  if (c.ok === true) return <span className="kf-badge pass"><I.Check size={11} /> Check passed</span>;
  if (c.ok === false) return <span className="kf-badge fail"><I.Alert size={11} /> {[...new Set((c.problems ?? []).map((p) => p.kind))].join(", ") || "Check failed"}</span>;
  return <span className="kf-badge" title={c.error}>Not checked</span>;
}
