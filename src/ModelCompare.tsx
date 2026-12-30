import { t, pluralS } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { ModelPicker } from "./ModelPicker";
import { api, AUTO_MODEL, errorText, type CatalogItem, type Estimate, type Job, type KeyStatus } from "./api";
import { shotPrice } from "./price";
import * as I from "./icons";

export const COMPARE_MAX = 4;
const NAMES: Record<string, string> = { fal: "fal.ai", kie: "Kie.ai", google: "Google", comfyui: "ComfyUI" };
const PROVIDERS = ["fal", "kie", "google", "comfyui"] as const;
const ACTIVE = ["queued", "submitting", "submitted"];
const isVideo = (p: string) => /\.(mp4|mov|webm|m4v)$/i.test(p);
const keyOf = (m: { provider: string; model: string }) => `${m.provider}|${m.model}`;

type Pick = { provider: string; model: string };
type Preview = Awaited<ReturnType<typeof api.renderPreview>>;
type Quote = { title: string; est: Estimate | null; problem: string; preview?: Preview; signature?: string };

function signature(preview: Preview, est: Estimate): string {
  const ordered = (x: unknown): unknown => Array.isArray(x) ? x.map(ordered) : x && typeof x === "object"
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, ordered(v)])) : x;
  return JSON.stringify(ordered({ payload: preview.payload, references: preview.references, dropped: preview.dropped_references,
    problems: preview.problems, usd: est.usd, credits: est.kie_credits_est, creditUsd: est.kie_usd_est }));
}

/** The newest video take (or attempt) of one shot for each model it has been tried on, newest first, four at most. */
export function perModel(jobs: Job[]): Job[] {
  const seen = new Map<string, Job>();
  for (const j of [...jobs].sort((a, b) => b.created - a.created))
    if (j.state !== "dismissed" && (j.kind ?? "video") === "video" && !seen.has(keyOf(j))) seen.set(keyOf(j), j);
  return Array.from(seen.values()).slice(0, COMPARE_MAX);
}

/** The total of the quotes. Models with no published price are counted apart, never as zero. */
export function total(quotes: (Estimate | null)[]): { usd: number; rough: boolean; unpriced: number } {
  let usd = 0, rough = false, unpriced = 0;
  for (const e of quotes) {
    if (e?.usd != null) usd += e.usd;
    else if (e?.kie_usd_est != null) { usd += e.kie_usd_est; rough = true; }
    else unpriced += 1;
  }
  return { usd, rough, unpriced };
}

/**
 * One shot on several models, side by side. Every model is quoted (free) before anything is sent; the button that sends names how many renders it starts, and this sheet is their price
 * confirmation. Each render takes its own one-use spend token (api.queueRender) at that click. The results stay as ordinary takes of the shot.
 */
export function ModelCompare({ dir, shot, jobs, keys, start, approved, onQueued, onUse, onClose }: {
  dir: string; shot: string; jobs: Job[]; keys: KeyStatus; start: Pick; approved: string | null;
  onQueued: (jobs: Job[]) => void; onUse: () => void; onClose: () => void;
}) {
  const usable = PROVIDERS.filter((p) => p === "comfyui" || keys[p]);
  const results = perModel(jobs);
  const [view, setView] = useState<"pick" | "watch">(results.some((j) => ACTIVE.includes(j.state)) ? "watch" : "pick");
  const [provider, setProvider] = useState<string>(usable.find((p) => p === start.provider) ?? usable[0]);
  const [picks, setPicks] = useState<Pick[]>(() => (usable.includes(start.provider as (typeof PROVIDERS)[number]) && start.model ? [start] : []));
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [sending, setSending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const asked = useRef(new Set<string>());
  const [refresh, setRefresh] = useState(0);
  const quote = async (p: Pick): Promise<Quote> => {
    const [pre, est] = await Promise.all([api.renderPreview(dir, shot, p.provider, p.model, {}), api.renderEstimate(dir, [shot], p.provider, p.model, "video")]);
    return { title: pre.manifest.title, est, preview: pre, signature: signature(pre, est),
      problem: pre.problems?.length ? pre.problems.join(", ") : est.native_blocked?.length ? t("Makes no sound, and this shot is spoken by the model") : "" };
  };

  useEffect(() => { let live = true; setCatalog([]); api.renderCatalog(provider).then((c) => live && setCatalog(c)).catch((e) => live && setErrors([errorText(e)])); return () => { live = false; }; }, [provider]);

  // What each model would be sent and what it costs: both free.
  useEffect(() => {
    for (const p of picks) {
      const k = keyOf(p);
      if (asked.current.has(k)) continue;
      asked.current.add(k);
      quote(p).then((q) => setQuotes((all) => ({ ...all, [k]: q })))
        .catch((e) => setQuotes((q) => ({ ...q, [k]: { title: p.model, est: null, problem: errorText(e) } })));
    }
  }, [dir, shot, picks, refresh]);

  const add = (model: string) => {
    if (model && picks.length < COMPARE_MAX && !picks.some((p) => keyOf(p) === keyOf({ provider, model }))) setPicks([...picks, { provider, model }]);
  };
  const ready = picks.filter((p) => quotes[keyOf(p)] && !quotes[keyOf(p)].problem);
  const checking = picks.some((p) => !quotes[keyOf(p)]);
  const sum = total(ready.map((p) => quotes[keyOf(p)].est));

  const send = async () => {
    setSending(true); setErrors([]);
    // Recheck the whole comparison before queuing its first render. A changed quote
    // is shown for a fresh click, never silently accepted as the earlier price.
    try {
      const fresh = await Promise.all(ready.map(quote));
      if (fresh.some((q, n) => q.problem || q.signature !== quotes[keyOf(ready[n])].signature)) {
        setQuotes((old) => ({ ...old, ...Object.fromEntries(ready.map((p, n) => [keyOf(p), fresh[n]])) }));
        setErrors([t("The inputs or prices changed. Review the updated comparison, then confirm again.")]);
        setSending(false); return;
      }
    } catch (e) { setErrors([errorText(e)]); setSending(false); return; }
    const failed: string[] = [];
    let queued = 0;
    for (const p of ready) {            // one at a time, so the budget check counts what is already queued
      const name = quotes[keyOf(p)].title;
      try {
        const made = await api.queueRender(dir, [shot], p.provider, p.model, {});
        if (made.length) { queued += made.length; onQueued(made); }
        else failed.push(`${name}: nothing was queued (the shot is locked, undescribed, or already rendering on this model).`);
      } catch (e) { failed.push(`${name}: ${errorText(e)}`); }
    }
    if (queued) { try { await api.ensureRenderer(dir); } catch (e) { failed.push(errorText(e)); } setView("watch"); }
    setErrors(failed); setSending(false);
  };

  return (
    <Sheet onDismiss={sending ? undefined : onClose} label={t("Compare models for {shot}", { shot: shot })} className="mc-sheet">
      <h2>{t("Compare models · {shot}", { shot: shot })}</h2>
      {results.length > 0 && (
        <div className="seg" role="group" aria-label={t("Compare view")}>
          <button className={view === "pick" ? "on" : ""} onClick={() => setView("pick")}>{t("Choose models")}</button>
          <button className={view === "watch" ? "on" : ""} onClick={() => setView("watch")}>{t("Side by side")}</button>
        </div>)}
      {view === "pick" ? <>
        <p className="sub">{t("The same shot and direction, rendered once on each model. Each one is a real, paid render. Supported inputs can differ: inspect each model below.")}</p>
        <button className="btn ghost" disabled={sending} onClick={() => { asked.current.clear(); setQuotes({}); setRefresh((n) => n + 1); }}>{t("Refresh inputs and prices")}</button>
        <ul className="mc-list" aria-label={t("Models to compare")}>
          {picks.map((p) => {
            const q = quotes[keyOf(p)];
            return (
              <li key={keyOf(p)}>
                <div><b>{q?.title ?? p.model}</b> <span className="dim">{NAMES[p.provider]}</span>
                  {q?.problem && <div className="error-text">{t("{problem}. Left out.", { problem: q.problem })}</div>}
                  {q?.preview && <details><summary>{t("Inputs for this model")}</summary>
                    {(q.preview.references ?? []).length ? <div>{q.preview.references!.map((r, n) => <p key={n} className="dim">{r.label} · {r.media}{r.path ? ` · ${r.path}` : ""}</p>)}</div> : <p>{t("No library references listed.")}</p>}
                    {!!q.preview.dropped_references?.length && <p className="mp-warn">{t("Not sent:")}{" "}{q.preview.dropped_references.join("; ")}</p>}
                    <p className="dim">{t("Different supported references or timing options can change the result. This compares outputs, not identical model capabilities.")}</p>
                  </details>}</div>
                <span className="num">{q ? (q.problem ? "—" : shotPrice(q.est, t("price not published"))) : t("Checking price…")}</span>
                <button className="icon-btn" disabled={sending} onClick={() => setPicks(picks.filter((x) => x !== p))} aria-label={t("Remove {n}", { n: q?.title ?? p.model })}><I.Close size={14} /></button>
              </li>);
          })}
        </ul>
        {picks.length < COMPARE_MAX && (
          <div className="mc-add">
            <div className="seg" role="group" aria-label={t("Provider to add from")}>
              {usable.map((p) => <button key={p} className={provider === p ? "on" : ""} onClick={() => setProvider(p)}>{NAMES[p]}</button>)}
            </div>
            <ModelPicker catalog={catalog} value="" label={t("Add a model")} onChange={add} />
            {AUTO_MODEL[provider] && !picks.some((p) => keyOf(p) === keyOf({ provider, model: AUTO_MODEL[provider] })) &&
              <button className="link" onClick={() => add(AUTO_MODEL[provider])}>{t("Add the usual")}{" "}{NAMES[provider]}{" "}{t("model")}</button>}
          </div>)}
        {ready.length > 0 && !checking && (
          <div className="cost" role="status">
            <div className="cost-n num">{sum.unpriced === ready.length ? t("Price not published") : `≈ $${sum.usd.toFixed(2)}`}</div>
            <div className="dim">{ready.length}{" "}{t("render")}{ready.length === 1 ? "" : pluralS}.{sum.rough ? t(" Kie figures are estimated from what it charged before.") : ""}
              {sum.unpriced > 0 && sum.unpriced < ready.length ? t(" Plus {unpriced} with no published price.", { unpriced: sum.unpriced }) : ""}</div>
          </div>)}
      </> : <SideBySide dir={dir} shot={shot} jobs={results} approved={approved} onUse={onUse} />}
      {errors.map((e) => <div key={e} className="error-text" role="alert">{e}</div>)}
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onClose} disabled={sending}>{t("Close")}</button>
        {view === "pick" && <button className="btn primary" disabled={sending || checking || ready.length < 2} onClick={send}
                                    title={ready.length < 2 ? t("Choose at least two models") : undefined}>
          {sending ? t("Queuing…") : ready.length < 2 ? t("Choose at least two models") : t("Render {n} takes", { n: ready.length })}</button>}
      </div>
    </Sheet>
  );
}

/** The newest take from each model, started together. A shorter clip holds its last frame until the longest ends, then all start again. */
function SideBySide({ dir, shot, jobs, approved, onUse }: { dir: string; shot: string; jobs: Job[]; approved: string | null; onUse: () => void }) {
  const grid = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const videos = () => Array.from(grid.current?.querySelectorAll("video") ?? []);
  const play = () => videos().forEach((v) => { v.currentTime = 0; v.play()?.catch(() => {}); });
  const ended = () => { if (videos().every((v) => v.ended || v.error)) play(); };
  const use = async (j: Job) => {
    setBusy(true); setErr("");
    try { await api.library(dir, "approve", { shot, job: j.id }); onUse(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="mc-grid" ref={grid}>
        {jobs.map((j) => {
          const name = j.model.split("/").filter(Boolean).slice(-2).join("/");
          return (
            <figure key={j.id} aria-label={`${NAMES[j.provider] ?? j.provider} ${name}`}>
              {j.state === "ready" && j.output && isVideo(j.output)
                ? <video src={api.mediaUrl(`${dir}/${j.output}`)} muted playsInline preload="auto" onEnded={ended} />
                : <div className="mc-wait">{ACTIVE.includes(j.state) ? <><span className="spin sm" />{" "}{t("Rendering…")}</> : j.error || t("No video")}</div>}
              <figcaption>
                <span className="num">{name}</span><span className="dim">{NAMES[j.provider]}{j.cost != null ? ` · ${j.cost} ${j.cost_unit ?? ""}` : ""}</span>
                {j.state === "ready" && (j.id === approved ? <span className="chip ready"><I.Check size={11} />{" "}{t("In the video")}</span>
                  : <button className="btn small" disabled={busy} onClick={() => use(j)}>{t("Use this one")}</button>)}
              </figcaption>
            </figure>);
        })}
      </div>
      <div className="mc-controls">
        <button className="btn" onClick={play}><I.Play size={14} />{" "}{t("Play all from the start")}</button>
        <button className="btn ghost" onClick={() => videos().forEach((v) => v.pause())}>{t("Pause")}</button>
        <span className="dim">{t("Muted. Use Takes to hear one.")}</span>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
    </>
  );
}
