import { t as tr } from "./i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type EngineEvent, type UpscaleRun, type UpscaleTool } from "./api";
import { ask } from "./ask";
import * as I from "./icons";

export type UpscaleRequest = { kind: "keyframe" | "take"; shot: string; job?: string };
export const openUpscale = (req: UpscaleRequest) => window.dispatchEvent(new CustomEvent("pf-open-upscale", { detail: req }));

/** The tool, size and Topaz model chosen last time, for pictures and for videos apart. Smoother motion costs more, so it is asked for each time. */
export type UpscalePick = { tool?: string; factor?: number; models?: Record<string, string> };
export function readPick(media: string): UpscalePick {
  try { const v = JSON.parse(localStorage.getItem(`pf-upscale-${media}`) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}
export function writePick(media: string, pick: UpscalePick) {
  try { localStorage.setItem(`pf-upscale-${media}`, JSON.stringify(pick)); } catch { /* storage off: the choice just is not remembered */ }
}

const SERVICE: Record<string, string> = { kie: "Kie.ai", fal: "fal.ai", google: "Google Gemini", topaz: "Topaz Labs" };

/** What each choice means, in words: the tool, how much bigger, what it costs. Pure display. */
export function UpscaleChoices({ tools, tool, factor, busy, onTool, onFactor, model = "", onModel, smooth = false, onSmooth }: {
  tools: UpscaleTool[]; tool: string; factor: number; busy: boolean; onTool: (id: string) => void; onFactor: (n: number) => void;
  model?: string; onModel?: (id: string) => void; smooth?: boolean; onSmooth?: (on: boolean) => void;
}) {
  const t = tools.find((x) => x.id === tool);
  const chosenModel = t?.models?.find((m) => m.id === model) ?? t?.models?.[0];
  const sameSize = t?.factors.length === 1 && t.factors[0] === 1;
  return (
    <div className="up-choices">
      <div role="radiogroup" aria-label={tr("Upscaler")} className="up-tools">
        {tools.map((x) => (
          <button key={x.id} role="radio" aria-checked={x.id === tool} disabled={busy || !x.ready} className={`up-tool ${x.id === tool ? "on" : ""}`} onClick={() => onTool(x.id)}
                  title={x.ready ? x.blurb : tr("Add your {n} key in Settings to use this", { n: SERVICE[x.provider] })}>
            <b>{x.label}</b><span>{x.ready ? x.blurb : tr("needs a {n} key", { n: SERVICE[x.provider] })}</span></button>))}
      </div>
      {t?.models && chosenModel && <label className="up-model">
        <span>{tr("Topaz model")}</span>
        <select className="text-input" aria-label={tr("Topaz model")} value={chosenModel.id} disabled={busy} onChange={(e) => onModel?.(e.target.value)}>
          {t.models.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.note}</option>)}
        </select>
      </label>}
      {sameSize ? <p className="dim up-factors">{tr("The picture keeps its size.")}</p> :
      <div role="radiogroup" aria-label={tr("How much bigger")} className="up-factors">
        {(t?.factors ?? [2, 4]).map((n) => <button key={n} role="radio" aria-checked={n === factor} disabled={busy} className={`btn small ${n === factor ? "primary" : "ghost"}`} onClick={() => onFactor(n)}>{tr("{n}× bigger", { n: n })}</button>)}
        <span className="dim">{tr("Width and height each ×")}{factor}: {factor * factor}{tr("× the pixels.")}</span>
      </div>}
      {!!t?.smooth && <label className="up-smooth"><input type="checkbox" checked={smooth} disabled={busy} onChange={(e) => onSmooth?.(e.target.checked)} />{" "}{tr("Smoother motion (")}{t.smooth}{" "}{tr("frames a second). Costs more.")}</label>}
    </div>
  );
}

/** Upscale a shot's approved keyframe, or one of its finished takes. The result replaces it for the film, the original is kept, and Undo brings it back. */
export function UpscaleSheet({ dir, req, onClose, onChanged }: { dir: string; req: UpscaleRequest; onClose: () => void; onChanged: () => void }) {
  const media = req.kind === "keyframe" ? "image" : "video";
  const [tools, setTools] = useState<UpscaleTool[]>([]);
  const [tool, setTool] = useState("");
  const [factor, setFactorState] = useState(() => (readPick(media).factor === 4 ? 4 : 2));
  const [model, setModelState] = useState("");
  const chooseTool = (id: string) => { setTool(id); setModelState(readPick(media).models?.[id] ?? ""); writePick(media, { ...readPick(media), tool: id }); };
  const setFactor = (n: number) => { setFactorState(n); writePick(media, { ...readPick(media), factor: n }); };
  const setModel = (id: string) => { setModelState(id); writePick(media, { ...readPick(media), models: { ...readPick(media).models, [tool]: id } }); };
  const [smooth, setSmooth] = useState(false);
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState<UpscaleRun | null>(null);
  const [past, setPast] = useState<UpscaleRun[]>([]);
  const [err, setErr] = useState("");
  const load = () => api.upscale<{ runs: UpscaleRun[] }>(dir, "status", { shot: req.shot }).then((r) => setPast(r.runs.filter((x) => x.kind === req.kind && x.state === "ready"))).catch(() => {});
  useEffect(() => {
    api.upscale<{ tools: UpscaleTool[] }>(dir, "tools", { media }).then((r) => { setTools(r.tools);
      const last = readPick(media), id = (r.tools.find((x) => x.ready && x.id === last.tool) ?? r.tools.find((x) => x.ready) ?? r.tools[0])?.id ?? "";
      setTool(id); setModelState(last.models?.[id] ?? "");
    }).catch((e) => setErr(errorText(e)));
    load();
    const un = api.onEngine((e: EngineEvent) => { if (e.task === "upscale" && e.stage) setBusy(e.stage.charAt(0).toUpperCase() + e.stage.slice(1) + "…"); });
    return () => { un.then((f) => f()); };
  }, [dir, req.shot, req.job]);   // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = tools.find((x) => x.id === tool);
  const sameSize = chosen?.factors.length === 1 && chosen.factors[0] === 1;
  const times = sameSize ? 1 : factor;
  const verb = chosen?.id === "topaz-sharpen" ? "Sharpen" : chosen?.id === "topaz-denoise" ? tr("Remove noise") : `Upscale ${times}×`;
  const modelId = (chosen?.models?.find((m) => m.id === model) ?? chosen?.models?.[0])?.id;
  const go = async () => {
    if (!chosen) return;
    const what = req.kind === "keyframe" ? `${req.shot}'s approved keyframe` : tr("this take of {shot}", { shot: req.shot });
    const choice = { tool, kind: req.kind, shot: req.shot, job: req.job, factor: times, model: modelId, smooth: !!chosen.smooth && smooth };
    setErr(""); setDone(null);
    let price = chosen.provider === "google" ? tr("Google bills it: about $0.05 at 2K, $0.11 at 4K, $0.34 at 8K.")
      : chosen.provider === "topaz" ? tr("Topaz takes it from your Topaz credits; bigger pictures cost more.")
      : `${chosen.provider === "kie" ? "Kie.ai bills it in credits" : "fal.ai bills it"}; this upscaler publishes no price, so check your provider's dashboard.`;
    if (req.kind === "take" && chosen.provider !== "google") {
      setBusy(tr("Working out the price…"));
      try {
        const q = await api.upscale<{ credits: number[] | null; usd?: number; basis?: string }>(dir, "quote", choice);
        if (q.credits?.length) price = `Topaz's price for this take: ${q.credits[0]} Topaz credits.`;
        else if (q.usd !== undefined) price = `About $${q.usd.toFixed(2)}: ${q.basis}.`;
      } catch (e) { setErr(errorText(e)); setBusy(""); return; }
      setBusy("");
    }
    if (!await ask(tr("{verb}: {what} with {label}? {price} The original is kept and you can undo it.", { verb: verb, what: what, label: chosen.label, price: price }), { ok: sameSize ? verb : tr("Upscale") })) return;
    setBusy(tr("Sending…"));
    try {
      const r = await api.upscale<UpscaleRun>(dir, "run", choice);
      if (r.state === "failed") setErr((r.error ?? tr("The upscale failed.")) + otherRoute(chosen)); else { setDone(r); onChanged(); }
      load();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  /** When Kie fails, the same job is often fine on fal: say so, if a fal upscaler is ready. */
  const otherRoute = (t: UpscaleTool) => {
    const alt = t.provider === "kie" ? tools.find((x) => x.provider === "fal" && x.ready) : undefined;
    return alt ? tr(" You can try {label} instead: it is billed by fal.ai.", { label: alt.label }) : "";
  };
  const undo = async () => {
    setBusy(tr("Undoing…")); setErr("");
    try { await api.upscale(dir, "revert", { shot: req.shot, kind: req.kind }); setDone(null); onChanged(); await load(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  return (
    <Sheet onDismiss={() => !busy && onClose()} label={tr("Upscale")} className="up-sheet">
        <div className="vs-head"><h2><I.Sparkle size={18} />{" "}{tr("Upscale")}{" "}{req.kind === "keyframe" ? tr("the keyframe") : tr("this take")}{" "}{tr("of")}{" "}{req.shot}</h2><div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose} aria-label={tr("Close")} disabled={!!busy}><I.Close size={18} /></button></div>
        <p className="sub">{tr("Sharper and larger: Topaz, Recraft and others. With your own Topaz key you also choose the Topaz model.")}{" "}{req.kind === "keyframe"
          ? tr("The upscaled picture becomes the keyframe for this shot (takes already made from it stay as they are).")
          : tr("The upscaled video is added as a new take of this shot and used in the film; the original take is kept.")}</p>
        {tools.length === 0 && !err ? <p className="dim">{tr("Looking for upscalers…")}</p> : <UpscaleChoices tools={tools} tool={tool} factor={factor} busy={!!busy} onTool={chooseTool} onFactor={setFactor} model={model} onModel={setModel} smooth={smooth} onSmooth={setSmooth} />}
        {tools.length > 0 && !tools.some((x) => x.ready) && <p className="mp-warn" role="note">{tr("No upscaler is ready: add your Kie.ai, fal.ai or Topaz key in Settings.")}</p>}
        <div className="wiz-row" style={{ marginTop: 12 }}>
          <button className="btn primary" onClick={go} disabled={!!busy || !chosen?.ready}>{busy || verb}</button>
          {past.length > 0 && <button className="btn ghost" onClick={undo} disabled={!!busy} title={tr("Go back to the picture or take that was upscaled")}>{tr("Undo the last upscale")}</button>}
          <span className="dim" style={{ fontSize: 12 }}>{tr("Magnific has its own account and API and is not connected; Topaz and Clarity cover the same ground.")}</span>
        </div>
        {done && <div className="note ok" role="status"><I.Check size={14} />{" "}{tr("Done.")}{" "}{req.kind === "keyframe" ? tr("This is now the keyframe for the shot.") : tr("The upscaled take is now the one in the film.")}</div>}
        {err && <div className="error-text" role="alert" style={{ marginTop: 8 }}>{err}</div>}
      </Sheet>
  );
}
