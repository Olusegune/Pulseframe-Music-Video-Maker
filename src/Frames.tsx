import { useCallback, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type Estimate, type Job } from "./api";
import * as I from "./icons";
import { ask } from "./ask";

/** Start and end frames for one shot. A model that takes both animates between them, so the filmmaker sets exactly
 *  where a shot starts and where it lands. Shown honestly: which model will use the end frame, or that it can't. */
export type ShotFrames = { start: string | null; start_mode: "keyframe" | "previous"; end: string | null; end_mode: EndMode;
  end_state: string; next: string | null; prev: string | null; next_has_start: boolean };
export type EndMode = "none" | "own" | "next";
type EndOption = { job: string; image: string; model: string; created: number; rejected: boolean };
type Support = { shots: Record<string, { model: string; swapped: boolean; supports_end: boolean | null; proven?: boolean; end: string | null }>; title: string };
type Route = { provider: string | null; model?: string; label?: string; reason?: string };

const media = (dir: string, rel: string) => api.mediaUrl(`${dir}/${rel.replace(/^project:/, "")}`);
const short = (m: string) => m.split("/").slice(-3).join("/");

export function FramesPanel({ dir, shot, compact, onChanged, onQueued }: {
  dir: string; shot: string; compact?: boolean; onChanged?: () => void; onQueued?: (jobs: Job[]) => void;
}) {
  const [f, setF] = useState<ShotFrames | null>(null);
  const [opts, setOpts] = useState<{ chosen: string | null; options: EndOption[]; active: number } | null>(null);
  const [sup, setSup] = useState<Support["shots"][string] & { title?: string } | null>(null);
  const [video, setVideo] = useState<Route | null>(null);
  const [state, setState] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const g = await api.frames<Record<string, ShotFrames>>(dir, "get", { shots: [shot] });
    setF(g[shot]); setState(g[shot].end_state);
    const o = await api.frames<Record<string, { chosen: string | null; options: EndOption[]; active: number }>>(dir, "options", { shots: [shot] });
    setOpts(o[shot]);
    const v = await api.routing<Route>(dir, "pick", { kind: "video" });
    setVideo(v);
    if (v.provider && v.model) {
      const s = await api.frames<Support>(dir, "support", { provider: v.provider, model: v.model, shots: [shot] });
      setSup({ ...s.shots[shot], title: s.title });
    }
  }, [dir, shot]);
  useEffect(() => { load().catch((e) => setErr(errorText(e))); }, [load]);
  useEffect(() => {   // end stills rendering: keep the options current
    if (!opts?.active) return;
    const t = setInterval(() => load().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [opts?.active, load]);

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label); setErr("");
    try { await fn(); await load(); onChanged?.(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const setEnd = (mode: EndMode) => act("mode", () => api.frames(dir, "set", { shot, end_mode: mode }));
  const saveState = () => f && state !== f.end_state && act("state", () => api.frames(dir, "set", { shot, end_state: state }));
  const bring = async () => {
    const p = await open({ filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg", "webp"] }] });
    if (typeof p === "string") await act("image", () => api.frames(dir, "use_image", { shot, path: p }));
  };
  const makeStills = async (n: number) => {
    const img = await api.routing<Route>(dir, "pick", { kind: "image" });
    if (!img.provider) { setErr(img.reason ?? "No image model is set up."); return; }
    if (state !== f?.end_state) await api.frames(dir, "set", { shot, end_state: state });
    let price = "";
    try {
      const e: Estimate = await api.renderEstimate(dir, [shot], img.provider, img.model ?? null, "image");
      price = img.provider === "comfyui" ? "free" : img.provider === "kie" && e.kie_credits_est != null ? `≈ ${Math.round(e.kie_credits_est * n)} Kie credits`
        : e.usd != null ? `≈ $${(e.usd * n).toFixed(2)}` : "price not known in advance";
    } catch { price = "price not known in advance"; }
    if (!await ask(`Make ${n} end-frame still${n === 1 ? "" : "s"} for ${shot} on ${img.label ?? img.model}.\n\nCost: ${price}. Start?`)) return;
    await act("stills", async () => {
      const jobs = await api.queueRender(dir, [shot], img.provider!, img.model ?? null, { _variants: n, _frame: "end" }, [], "image");
      await api.ensureRenderer(dir);
      onQueued?.(jobs);
    });
  };

  if (!f) return <div className="fr-panel dim">{err || "Loading frames…"}</div>;
  const endImg = f.end;
  const untested = sup?.supports_end && !sup.proven ? " Not yet proven on this model with a real render: check the result." : "";
  const note = !endImg ? null : !sup ? null : sup.supports_end === false
    ? { cls: "warn", text: `${video?.label ?? sup.title} can't use an end frame, so it won't be sent. Pick a model that can (Wan, Kling, Veo, Seedance, Vidu, Hailuo, LTX) in the route chip.` }
    : sup.swapped ? { cls: untested ? "warn" : "ok", text: `This shot will render on ${short(sup.model)}, the start + end version of ${video?.label ?? sup.title}.${untested}` }
      : { cls: untested ? "warn" : "ok", text: `${video?.label ?? sup.title} will animate from the start frame to the end frame.${untested}` };

  return (
    <div className={`fr-panel ${compact ? "compact" : ""}`}>
      {!compact && <h4>Start &amp; end frames</h4>}
      <div className="fr-pair">
        <figure className="fr-frame">
          <div className="fr-img" style={{ backgroundImage: f.start ? `url("${media(dir, f.start)}")` : undefined }}>{!f.start && <span>No start frame yet</span>}</div>
          <figcaption>
            <b>Start</b>
            {f.prev && <select value={f.start_mode} disabled={!!busy} aria-label="Start frame"
                                onChange={(e) => act("start", () => api.frames(dir, "start", { shot, mode: e.target.value }))}>
              <option value="keyframe">Its keyframe</option>
              <option value="previous">Continue from {f.prev}'s last frame</option>
            </select>}
          </figcaption>
        </figure>
        <div className="fr-arrow" aria-hidden>→</div>
        <figure className="fr-frame">
          <div className={`fr-img ${f.end_mode === "none" ? "empty" : ""}`} style={{ backgroundImage: endImg ? `url("${media(dir, endImg)}")` : undefined }}>
            {!endImg && <span>{f.end_mode === "none" ? "No end frame: the model decides" : f.end_mode === "next" ? `${f.next} has no start frame yet` : "Choose or make an end frame"}</span>}
          </div>
          <figcaption>
            <b>End</b>
            <div className="fr-modes" role="radiogroup" aria-label="End frame">
              {(["none", "own", "next"] as EndMode[]).map((m) => (
                <button key={m} role="radio" aria-checked={f.end_mode === m} className={f.end_mode === m ? "on" : ""}
                        disabled={!!busy || (m === "next" && !f.next)} onClick={() => setEnd(m)}
                        title={m === "next" ? "End exactly on the next shot's start frame: the two shots flow together with no visible cut" : undefined}>
                  {m === "none" ? "None" : m === "own" ? "Its own" : f.next ? `Flow into ${f.next}` : "Flow into next"}</button>))}
            </div>
          </figcaption>
        </figure>
      </div>

      {f.end_mode === "own" && <div className="fr-own">
        <textarea className="text-input" rows={compact ? 1 : 2} value={state} onChange={(e) => setState(e.target.value)} onBlur={saveState}
                  placeholder="How the shot ends, e.g. she has turned to camera, hand on the door, the light now behind her" aria-label="How the shot ends" />
        <div className="fr-own-actions">
          <button className="btn sm" disabled={!!busy} onClick={() => makeStills(2)}>{busy === "stills" ? "Queuing…" : "Make 2 end stills"}</button>
          <button className="btn ghost sm" disabled={!!busy} onClick={bring}>Use an image…</button>
          {opts?.active ? <span className="dim"><span className="spin sm" /> {opts.active} rendering</span> : null}
        </div>
        {!!opts?.options.length && <div className="sr-options">
          {opts.options.map((o) => (
            <div key={o.job} className={`sr-opt ${opts.chosen === o.image ? "on" : ""} ${o.rejected ? "off" : ""}`}>
              <button className="sr-opt-img" style={{ backgroundImage: `url("${media(dir, o.image)}")` }} aria-label={`Use this end frame for ${shot}`}
                      title={o.model} onClick={() => act("choose", () => api.frames(dir, "choose", { shot, job: o.job }))} />
              <button className="sr-x" title={o.rejected ? "Restore" : "Reject"} aria-label={o.rejected ? "Restore" : "Reject"}
                      onClick={() => act("reject", () => api.library(dir, "reject_keyframe", { job: o.job, on: !o.rejected }))}>{o.rejected ? "↺" : "×"}</button>
              {opts.chosen === o.image && <span className="sr-badge"><I.Check size={11} /></span>}
            </div>))}
        </div>}
      </div>}
      {note && <p className={`fr-note ${note.cls}`}>{note.text}</p>}
      {err && <p className="error-text" role="alert">{err}</p>}
    </div>
  );
}
