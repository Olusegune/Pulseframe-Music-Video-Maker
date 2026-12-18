import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type AdvisorRead } from "./api";
import * as I from "./icons";
import { VideoDirector } from "./VideoDirector";

export const BASIS_NAME: Record<string, string> = { charged: "charged before", listed: "published price", seeded: "starting figure", assumed: "assumed (no price known)" };

/** A price in dollars, always with cents. Pure. */
export const usd = (n: number | null | undefined): string => (n === null || n === undefined ? "no price known" : `$${n.toFixed(2)}`);

/** The words under a plan's total. Pure. */
export function planLine(p: Pick<AdvisorRead["plans"][string], "video_usd" | "keyframe_usd" | "retries_usd" | "reused">): string {
  return `${usd(p.video_usd)} videos · ${usd(p.keyframe_usd)} keyframes · ${usd(p.retries_usd)} for remakes (assumed)${p.reused ? ` · ${p.reused} finished shots reused` : ""}`;
}

/**
 * Model plans: the same film made three ways, shot by shot, with what each costs and why. Nothing is rendered or spent here; choosing a plan sets the project's picture and video model, and
 * a shot a plan cannot do properly (a sung shot, a shot that must land on an end picture) is listed rather than given a different model quietly.
 */
export function AdvisorSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [a, setA] = useState<AdvisorRead | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { api.advisor(dir, "advise").then((x) => setA(x as AdvisorRead)).catch((e) => setErr(errorText(e))); }, [dir]);
  const apply = (plan: string) => { setErr(""); api.advisor(dir, "apply", { plan }).then(() => { setNote(`The ${plan} plan's models are now this project's picture and video models.`); onChanged?.(); }).catch((e) => setErr(errorText(e))); };
  return (
    <Sheet onDismiss={onClose} label="Model plans" className="ad-sheet">
        <div className="rv-head">
          <div><h2>Model plans</h2><p className="sub">The right model for each shot, three ways. Nothing is rendered or spent here.</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}
        {!a && !err && <p className="dim">Reading the shots…</p>}
        {a && <>
          <div className="ad-plans">
            {Object.entries(a.plans).map(([id, p]) => (
              <section key={id} className={`ad-plan ${p.over_budget ? "over" : ""}`} aria-label={`${p.label} plan`}>
                <h3>{p.label}</h3>
                <div className="ad-total">{usd(p.total_usd)}</div>
                <p className="dim ad-line">{planLine(p)}</p>
                <p className="ad-line"><b>Pictures:</b> {p.image_model ? `${p.image_model.label} (${usd(p.image_model.price_usd)}, ${BASIS_NAME[p.image_model.price_basis]})` : "none available"}</p>
                <p className="ad-line"><b>Videos:</b> {Object.entries(p.models_used).map(([k, n]) => `${k} × ${n}`).join(", ") || "all reused"}</p>
                {p.over_budget && <p className="error-text" role="alert">Over your budget of {usd(a.budget_usd)}.</p>}
                {p.keys_missing.length > 0 && <p className="dim ad-line">Needs a key for: {p.keys_missing.join(", ")}.</p>}
                {p.unmet.length > 0 && <p className="ad-warn" role="note"><I.Alert size={13} /> {p.unmet.length} shot{p.unmet.length === 1 ? "" : "s"} cannot be done properly: {p.unmet.map((u) => u.shot).join(", ")}.</p>}
                {p.notes.map((n) => <p key={n} className="dim ad-line">{n}</p>)}
                <button className="link" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>{open === id ? "Hide the shots" : "Shot by shot"}</button>
                {open === id && <ul className="ad-shots">{p.shots.map((r) => <li key={r.shot}><b>{r.shot}</b> <span>{r.reused ? "has a take: reused" : r.model ? `${r.model.label} · ${usd(r.usd)}` : "no model"}</span>
                  <span className="dim">{r.why}</span>{r.unmet.length > 0 && <span className="ad-warn">{p.unmet.find((u) => u.shot === r.shot)?.why}</span>}</li>)}</ul>}
                <button className="btn primary small" onClick={() => apply(id)}>Use the {p.label} models</button>
              </section>))}
          </div>
          <p className="dim ad-line">Generated {a.generated_at}. Prices: {Object.entries(a.basis).map(([k, v]) => `${k} = ${v}`).join("; ")}. Remakes are an assumption ({Object.entries(a.retry_rate).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(", ")}).</p>
          <VideoDirector dir={dir} />
        </>}
        <div className="rv-foot"><div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>Close</button></div>
      </Sheet>
  );
}
