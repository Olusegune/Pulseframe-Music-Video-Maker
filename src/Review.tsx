import { useEffect, useMemo, useState } from "react";
import { api, errorText, fmtTime, type Job, type KeyStatus, type Shot } from "./api";
import { ConfirmRender, PROVIDER_NAME } from "./Render";
import * as I from "./icons";
import { QueueBanner, useQueue } from "./RenderQueue";

/** A ready take whose review found something and the user hasn't accepted it. */
export const needsAttention = (j?: Job) =>
  !!j && j.state === "ready" && !!j.review?.reviewed && !j.review.accepted &&
  (j.review.status === "needs_attention" || j.review.status === "minor");

const KIND: Record<string, string> = {
  character: "Character", wardrobe: "Wardrobe", environment: "Setting", look: "Look", action: "Action",
  artifact: "Artifact", text: "On-screen text", framing: "Framing", performance: "Acting", technical: "Technical",
};

/** Where a fix is rendered. "same" = the flagged take's own model. */
const FIX_TARGETS: { id: string; label: string; provider?: string; model?: string }[] = [
  { id: "same", label: "Same model as the take" },
  { id: "kie-kling3", label: "Kling 3.0 · Kie.ai", provider: "kie", model: "kling/kling-3-0" },
  { id: "kie-kling3-turbo", label: "Kling V3 Turbo · Kie.ai", provider: "kie", model: "kling/v3-turbo-image-to-video" },
  { id: "kie-seedance25", label: "Seedance 2.5 · Kie.ai", provider: "kie", model: "bytedance/seedance-2-5" },
  { id: "kie-wan", label: "Wan 3.0 · Kie.ai", provider: "kie", model: "wan/3-0-video" },
  { id: "kie-minimax", label: "MiniMax H3 · Kie.ai", provider: "kie", model: "minimax-h3/image-to-video" },
  { id: "fal-kling", label: "Kling V3 Turbo Pro · fal.ai", provider: "fal", model: "fal-ai/kling-video/v3/turbo/pro/image-to-video" },
  { id: "fal-wan", label: "Wan 3.0 · fal.ai", provider: "fal", model: "alibaba/wan-3.0/image-to-video" },
];

type Filter = "major" | "minor" | "all";

/**
 * The take a fix must re-render. A flagged take is often a lip-synced version (kind "lipsync", made by a lip-sync model that can only re-time a mouth on a video that exists), and the faults the
 * reviewer found (framing, wardrobe, action, setting) belong to the video under it. So "same model" means the model that drew the video, found by following source_job; a lip-sync model is never
 * asked to draw a shot. Falls back to the shot's newest finished video take.
 */
export function videoBehind(job: Job, jobs: Job[]): Job {
  let cur = job;
  for (let i = 0; i < 6 && cur.kind === "lipsync" && cur.source_job; i++) {
    const next = jobs.find((x) => x.id === cur.source_job);
    if (!next) break;
    cur = next;
  }
  if (cur.kind === "lipsync" || cur.kind === "image") {
    const same = jobs.filter((x) => x.shot_id === job.shot_id && x.plan === job.plan && x.state === "ready" && (x.kind ?? "video") === "video" && x.output).sort((a, b) => b.created - a.created)[0];
    if (same) return same;
  }
  return cur;
}

/** PRD §27: only useful feedback, one action per problem. Every take is visible before you decide. */
export function ReviewSheet({ dir, shots, latest, jobs = [], keys, onSelect, onJobs, onClose, onOpen, onQueue }: {
  dir: string; shots: Shot[]; latest: Map<string, Job>; jobs?: Job[]; keys: KeyStatus;
  onSelect: (id: string) => void; onJobs: (j: Job[]) => void; onClose: () => void; onOpen?: (id: string) => void; onQueue?: () => void;
}) {
  const queue = useQueue(jobs);
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("major");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState("same");
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});

  const rendered = shots.filter((s) => latest.get(s.id)?.state === "ready");
  const flagged = shots.map((s) => ({ shot: s, job: latest.get(s.id)! })).filter((x) => needsAttention(x.job));
  const major = flagged.filter((x) => x.job.review!.status === "needs_attention");
  const minor = flagged.filter((x) => x.job.review!.status === "minor");
  const unchecked = rendered.filter((s) => latest.get(s.id)?.review?.status === "unchecked" && !latest.get(s.id)?.review?.accepted);
  const good = rendered.length - flagged.length - unchecked.length;
  const shown = filter === "major" ? major : filter === "minor" ? minor : flagged;
  useEffect(() => { if (filter === "major" && !major.length && minor.length) setFilter("minor"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const outputs = useMemo(() => flagged.map((x) => x.job.output!).filter(Boolean), [flagged.map((x) => x.job.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (outputs.length) api.thumbs(dir, outputs).then(setThumbs).catch(() => {}); }, [dir, outputs]);

  const [localEyes, setLocalEyes] = useState(false);
  useEffect(() => { api.aiBrain("get").then((b) => setLocalEyes(b.provider !== "openai" && !!b.vision_model && (b.provider !== "openrouter" || !!keys.openrouter))).catch(() => {}); }, [keys.openrouter]);
  const visualOff = !keys.openai && !localEyes;
  const tgt = FIX_TARGETS.find((t) => t.id === target)!;
  const fixing = (id: string) => queue.rows.some((r) => r.job.shot_id === id && (r.job.kind ?? "video") === "video");
  const base = (id: string) => videoBehind(latest.get(id)!, jobs);
  const tgtProvider = (id: string) => tgt.provider ?? base(id).provider ?? "fal";
  const tgtModel = (id: string) => tgt.model ?? base(id).model ?? null;
  const canFix = (id: string) => (tgt.model ? true : (base(id).kind ?? "video") === "video");
  const [queued, setQueued] = useState("");
  const tgtBlocked = tgt.provider && !keys[tgt.provider as keyof KeyStatus];

  const fix = async (ids: string[]) => {
    setConfirm(null); setError(""); setQueued("");
    try {
      const made: Job[] = [];
      for (const id of ids) {
        const j = latest.get(id)!;
        const from = base(id);
        // The reviewer's corrections travel with the re-render; same-model fixes keep the pinned settings of the video that was drawn.
        made.push(...await api.queueRender(dir, [id], tgtProvider(id), tgtModel(id), target === "same" ? from.overrides ?? {} : {}, j.review?.fixes ?? []));
      }
      onJobs(made);
      setPicked(new Set());
      setQueued(made.length
        ? `Queued ${made.length} re-render${made.length === 1 ? "" : "s"} with the reviewer's corrections. They show up as new versions when they finish; the current takes stay until you choose.`
        : "Nothing was queued: those shots are already being rendered, are locked, or have no description yet.");
    } catch (e) { setError(errorText(e)); }
  };
  const accept = async (ids: string[]) => {
    try { for (const id of ids) onJobs([await api.resolveJob(dir, latest.get(id)!.id, "accept")]); setPicked(new Set()); }
    catch (e) { setError(errorText(e)); }
  };
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const sel = shown.filter((x) => picked.has(x.shot.id)).map((x) => x.shot.id);
  const actOn = sel.length ? sel : shown.map((x) => x.shot.id);
  const pct = (n: number) => `${(n / Math.max(1, shots.length)) * 100}%`;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass review-sheet" role="dialog" aria-label="Review" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <div>
            <h2>Review</h2>
            <p className="sub">{rendered.length} of {shots.length} shots have a take · every take is checked automatically
              {visualOff && ". Add an OpenAI key, or a local model that sees images, in Settings to also check characters, wardrobe, look and artifacts"}.</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>

        <QueueBanner q={queue} onOpen={() => onQueue?.()} />
        <div className="rv-bar" aria-label="Take status">
          <i className="good" style={{ width: pct(good) }} /><i className="minor" style={{ width: pct(minor.length) }} />
          <i className="major" style={{ width: pct(major.length) }} /><i className="none" style={{ width: pct(unchecked.length) }} />
        </div>
        <div className="rv-legend">
          <span><i className="good" /> {good} good</span><span><i className="minor" /> {minor.length} minor</span>
          <span><i className="major" /> {major.length} need attention</span>
          {unchecked.length > 0 && <span title={latest.get(unchecked[0].id)?.review?.summary ?? ""}><i className="none" /> {unchecked.length} not checked visually</span>}{queue.active > 0 && <span><i className="gen" /> {queue.active} rendering</span>}<span><i className="none" /> {Math.max(0, shots.length - rendered.length - queue.active)} not rendered</span>
        </div>

        {flagged.length === 0 ? (
          <div className="review-empty"><I.Check size={20} /> {rendered.length ? "Every take looks usable." : queue.active ? "Nothing has finished yet. Takes show up here as they do." : "Nothing rendered yet."}</div>
        ) : <>
          <div className="rv-tabs" role="tablist">
            {([["major", `Needs attention · ${major.length}`], ["minor", `Minor · ${minor.length}`], ["all", `All flagged · ${flagged.length}`]] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={filter === k} className={filter === k ? "on" : ""} onClick={() => { setFilter(k); setPicked(new Set()); }}>{l}</button>
            ))}
          </div>
          <div className="review-list">
            {shown.length === 0 && <div className="dim" style={{ padding: 12 }}>Nothing here.</div>}
            {shown.map(({ shot, job }) => {
              const t = job.output ? thumbs[job.output] : null;
              const isMajor = job.review!.status === "needs_attention";
              return (
                <div key={shot.id} className={`rv-item ${isMajor ? "major" : "minor"} ${picked.has(shot.id) ? "picked" : ""}`}>
                  <label className="rv-check" title="Select"><input type="checkbox" aria-label={`Select shot ${shot.id}`} checked={picked.has(shot.id)} onChange={() => toggle(shot.id)} /></label>
                  <RvMedia dir={dir} job={job} thumb={t} onOpen={() => onOpen?.(shot.id)} />
                  <div className="rv-body">
                    <div className="rv-meta">
                      <span className="rv-id num">{shot.id}</span>
                      <span className="dim num">{fmtTime(shot.start)}</span>
                      <span className={`rv-sev ${isMajor ? "major" : "minor"}`}>{isMajor ? "Needs attention" : "Minor"}</span>
                      <span className="dim rv-model">{PROVIDER_NAME[job.provider] ?? job.provider} · {job.model.split("/").slice(-2).join("/")}</span>
                    </div>
                    <div className="rv-sum">{job.review!.summary}</div>
                    <ul className="rv-issues">
                      {(job.review!.issues ?? []).map((i, k) => (
                        <li key={k}><span className={`rv-tag ${i.severity}`}>{KIND[i.kind] ?? i.kind}</span><span>{i.detail}</span></li>
                      ))}
                    </ul>
                    <div className="rv-actions">
                      {fixing(shot.id) ? <span className="chip gen"><span className="spin sm" /> Fixing: re-rendering</span> : <button className="btn small primary" onClick={() => setConfirm([shot.id])}>Fix</button>}
                      <button className="btn small ghost" onClick={() => accept([shot.id])}>Keep</button>
                      <button className="btn small ghost" onClick={() => { onSelect(shot.id); onClose(); }}>Show in timeline</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>}
        {error && <div className="error-text" role="alert">{error}</div>}
        {queued && <div className="note ok" role="status"><I.Check size={14} /> {queued}</div>}
        <div className="rv-foot">
          {flagged.length > 0 && <>
            <label className="rv-target"><span className="dim">Fix with</span>
              <select className="text-input" value={target} onChange={(e) => setTarget(e.target.value)}>
                {FIX_TARGETS.map((t) => <option key={t.id} value={t.id} disabled={!!t.provider && !keys[t.provider as keyof KeyStatus]}>
                  {t.label}{t.provider && !keys[t.provider as keyof KeyStatus] ? " (no key)" : ""}</option>)}
              </select></label>
            <div style={{ flex: 1 }} />
            <button className="btn ghost" disabled={!shown.length} onClick={() => accept(actOn)}>Keep {sel.length ? sel.length : "all"}</button>
            <button className="btn primary" disabled={!shown.length || !!tgtBlocked || !actOn.every(canFix)} onClick={() => setConfirm(actOn)}>
              Fix {sel.length ? `${sel.length} selected` : `all ${shown.length}`}</button>
          </>}
          {!flagged.length && <><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Close</button></>}
        </div>
        <p className="dim rv-note">Fix re-renders with the reviewer's corrections added. The current take stays until you choose the new version.
          {filter !== "major" && minor.length > 0 && " Minor flags are usually fine to keep."}</p>

        {confirm && <ConfirmRender count={confirm.length} seconds={0} provider={tgtProvider(confirm[0])}
                                   model={target === "same" ? `${base(confirm[0]).model.split("/").slice(-2).join("/")} (the model that drew the flagged video), with the reviewer's corrections` : `${tgt.label}, with the reviewer's corrections`}
                                   onCancel={() => setConfirm(null)} onConfirm={() => fix(confirm)}
                                   dir={dir} shots={confirm} modelId={tgtModel(confirm[0])} />}
      </div>
    </div>
  );
}

/** The flagged take itself: still thumbnail, plays on hover, click opens the shot viewer. */
function RvMedia({ dir, job, thumb, onOpen }: { dir: string; job: Job; thumb?: string | null; onOpen: () => void }) {
  const [play, setPlay] = useState(false);
  return (
    <button className="rv-media" onClick={onOpen} onMouseEnter={() => setPlay(true)} onMouseLeave={() => setPlay(false)} title="Open this shot">
      {play && job.output ? <video src={api.mediaUrl(`${dir}/${job.output}`)} autoPlay muted loop playsInline />
        : thumb ? <img src={api.mediaUrl(`${dir}/${thumb}`)} alt="" /> : <span className="dim">…</span>}
      <span className="rv-play"><I.Play size={12} /></span>
    </button>
  );
}
