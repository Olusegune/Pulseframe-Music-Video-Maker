import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText, type Job } from "./api";
import { ask } from "./ask";

export type RestyleRes = { resolution: string; usd: number; max_usd: number; basis: string };
export type RestyleModel = { model: string; label: string; strength: string; min_s: number; max_s: number; why_not: string | null; resolutions: RestyleRes[] };
export type RestyleOptions = { job: string; shot: string; take_seconds: number; seconds: number; models: RestyleModel[]; prompt: string };

const usd = (n: number): string => `$${n < 0.1 ? n.toFixed(3) : n.toFixed(2)}`;

/** Pure: the price in words. "at most" appears only when the list price leaves the top end open. */
export function priceLine(r: Pick<RestyleRes, "usd" | "max_usd">): string {
  return r.max_usd > r.usd + 1e-9 ? t("about {n}, at most {n2}", { n: usd(r.usd), n2: usd(r.max_usd) }) : `about ${usd(r.usd)}`;
}

/** Pure: the question asked before the restyle is sent. */
export function confirmText(shot: string, m: Pick<RestyleModel, "label">, r: RestyleRes, seconds: number): string {
  return t("Restyle {seconds} s of {shot} on {label} at {resolution}.\n\n{n} ({basis}). The original take stays exactly as it is; the restyle is a new take beside it.\n\nSend it?", { seconds, shot, label: m.label, resolution: r.resolution, n: priceLine(r), basis: r.basis });
}

/** The newest finished take of a shot that has a video file. */
export function restylable(jobs: Job[], shot: string): Job | undefined {
  return jobs.filter((j) => j.shot_id === shot && (j.kind ?? "video") === "video" && j.state === "ready" && !!j.output).sort((a, b) => b.updated - a.updated)[0];
}

/**
 * On the shot's Video tab: send a part of a finished take to a video-to-video model that redraws it in another look and keeps the motion. Free to look at; the price is shown and asked
 * before anything is sent, and the result is a new take beside the original.
 */
export function RestyleCard({ dir, shot, jobs, onQueued }: { dir: string; shot: string; jobs: Job[]; onQueued: (j: Job[]) => void }) {
  const take = restylable(jobs, shot);
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState<RestyleOptions | null>(null);
  const [model, setModel] = useState("");
  const [res, setRes] = useState("");
  const [secs, setSecs] = useState("5");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState("");
  const takeId = take?.id;
  useEffect(() => {
    if (!open || !takeId) return;
    let live = true;
    const n = Number(secs);
    api.restyle<RestyleOptions>(dir, "options", { job: takeId, seconds: Number.isFinite(n) && n > 0 ? n : undefined })
      .then((o) => { if (!live) return; setOpts(o); setErr(""); setPrompt((p) => p || o.prompt); })
      .catch((e) => live && setErr(errorText(e)));
    return () => { live = false; };
  }, [open, takeId, secs, dir]);
  if (!take) return null;
  const m = opts?.models.find((x) => x.model === model) ?? opts?.models.find((x) => !x.why_not) ?? opts?.models[0];
  const r = m?.resolutions.find((x) => x.resolution === res) ?? m?.resolutions[0];
  const send = async () => {
    if (!m || !r || !opts) return;
    const seconds = Number(secs);
    if (!(await ask(confirmText(shot, m, r, seconds)))) return;
    setBusy(true); setErr("");
    try {
      const out = await api.restyle<{ jobs: Job[] }>(dir, "queue", { job: take.id, model: m.model, resolution: r.resolution, prompt, seconds });
      onQueued(out.jobs ?? []); setSent("Sent. The restyled take appears beside the original when it is ready."); setOpen(false);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <div className="restyle-card">
      <div className="ex-head"><b>{t("Restyle this take")}</b></div>
      <p className="dim">{t("Redraw a part of this take in another look and keep how it moves. Costs money: you see the price and confirm before anything is sent. The original take is never changed.")}</p>
      {sent && <p className="status-ok" role="status">{sent}</p>}
      {!open && <button className="btn small" onClick={() => { setSent(""); setOpen(true); }}>{t("Restyle this take…")}</button>}
      {open && <div className="rs-box">
        {!opts && !err && <span className="dim"><span className="spin sm" />{" "}{t("Looking at the prices…")}</span>}
        {opts && m && r && <>
          <fieldset className="rs-models" disabled={busy}>
            <legend>{t("Model")}</legend>
            {opts.models.map((x) => (
              <label key={x.model} className="rs-model">
                <input type="radio" name="restyle-model" checked={m.model === x.model} disabled={!!x.why_not} onChange={() => { setModel(x.model); setRes(x.resolutions[0].resolution); }} />
                <span><b>{x.label}</b> <span className="dim">{x.why_not ?? x.strength}</span></span>
              </label>))}
          </fieldset>
          <div className="rs-row">
            <label className="field"><span>{t("Size")}</span>
              <select className="text-input" value={r.resolution} onChange={(e) => setRes(e.target.value)} disabled={busy}>
                {m.resolutions.map((x) => <option key={x.resolution} value={x.resolution}>{x.resolution}</option>)}</select></label>
            <label className="field"><span>{t("Seconds of the take to send (it is {take_seconds} s)", { take_seconds: opts.take_seconds })}</span>
              <input className="text-input" type="number" min={m.min_s} max={Math.min(m.max_s, opts.take_seconds)} step={0.5} value={secs} onChange={(e) => setSecs(e.target.value)} disabled={busy} /></label>
          </div>
          <label className="field"><span>{t("How it should look")}</span>
            <textarea className="text-input" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} disabled={busy} /></label>
          <p className="rs-price"><b>{priceLine(r)}</b> <span className="dim">· {r.basis}</span></p>
          <div className="rs-actions">
            <button className="btn primary" disabled={busy || !!m.why_not || !prompt.trim()} onClick={send}>{busy ? t("Sending…") : t("Restyle…")}</button>
            <button className="link" onClick={() => setOpen(false)} disabled={busy}>{t("Close")}</button>
          </div></>}
        {err && <p className="error-text" role="alert">{err}</p>}
        {(!opts || err) && <button className="link" onClick={() => setOpen(false)}>{t("Close")}</button>}
      </div>}
    </div>
  );
}
