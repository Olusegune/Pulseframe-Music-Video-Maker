import { t as tr } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { api, errorText, type Estimate, type Job } from "./api";
import * as I from "./icons";
import { ask } from "./ask";
import { ConfirmRender } from "./Render";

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
const IMAGE = /\.(png|jpe?g|webp)$/i;

/** Ways a shot can end, in plain words: tap one to start the sentence. The transformations come first because they are what end frames make possible. */
export const END_IDEAS = [
  "the same pose, now decades older",
  "the face has changed completely: same person, a different age",
  "the character has turned to face the camera",
  "the camera has pushed in to a close-up of the face",
  "the room is empty; the light has changed",
  "the action has just finished and everything is still",
];

/** What n end pictures cost, in the words the person reads. Pure. */
export function stillsPrice(provider: string, e: Pick<Estimate, "usd" | "kie_credits_est"> | null, n: number): string {
  if (provider === "comfyui") return "free";
  if (provider === "kie" && e?.kie_credits_est != null) return tr("about {n} Kie credits", { n: Math.round(e.kie_credits_est * n) });
  if (e?.usd != null) return `about $${(e.usd * n).toFixed(2)}`;
  return tr("a price that is not known in advance");
}

export type FrameIdeas = { end: { label: string; text: string }[]; move: string; prompt: string };
/** An end description that is still exactly the shot's own prompt would draw the start picture again: it has to say what is different. */
export const endLooksLikeTheWholeShot = (text: string, original = "") => !!original.trim() && text.trim() === original.trim();

/** What the shot needs before it can render start → end, in the order the screen asks for it. Pure. */
export function framesStep(f: Pick<ShotFrames, "start" | "end" | "end_mode">): { step: "start" | "end" | "ready"; text: string } {
  if (!f.start) return { step: "start", text: tr("Give the shot a start frame: make a keyframe, bring your own image, or continue from the shot before.") };
  if (f.end_mode === "none") return { step: "end", text: tr("Choose where the shot lands. Without an end frame the model decides.") };
  if (!f.end) return { step: "end", text: f.end_mode === "next" ? tr("The next shot has no start frame yet, so there is nothing to flow into.") : tr("Make or bring an end frame.") };
  return { step: "ready", text: tr("Both ends are set. The model will animate from the start to the end.") };
}

/** A text box that grows with what is in it (up to a limit), so a long prompt is read in full instead of through a slot. */
function useGrow(value: string, max = 340) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = `${Math.min(max, el.scrollHeight + 2)}px`; } }, [value, max]);
  return ref;
}

/** Start and end frames for the Video tab: a second, more exact way to make a video. Three steps, each done before the next shows what to do:
 *  1 the start picture (your keyframe, or your own), 2 the end picture (made from the start picture and your words, or your own), 3 render. */
export function FramesDuo({ dir, shot, onChanged }: { dir: string; shot: string; onChanged?: () => void }) {
  const { f, opts, sup, video, state, setState, ideas, busy, err, act, setEnd, saveState, bringEnd, bringStart, quoteStills, queueStills } = useShotFrames(dir, shot, onChanged);
  const original = ideas?.prompt ?? "";
  const [touched, setTouched] = useState(false);
  const [quote, setQuote] = useState<{ text: string; model: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(false);
  const grow = useGrow(state);
  useEffect(() => { setTouched(false); setQuote(null); }, [shot]);
  useEffect(() => { if (f && !state.trim() && original && !touched) setState(original); }, [f, original]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return <div className="fr-panel dim">{err || tr("Loading frames…")}</div>;
  const unchanged = endLooksLikeTheWholeShot(state, original);
  const drawing = busy === "stills" || (opts?.active ?? 0) > 0;
  const options = opts?.options ?? [];
  const newest = options.slice(-2).reverse(), older = options.slice(0, -2).reverse();
  const step = framesStep(f);
  const note = supportNote(f, sup, video);
  const ask1 = async () => { setAsking(true); setQuote(await quoteStills(2)); setAsking(false); };
  const go = async () => { setQuote(null); await queueStills(2); };

  return (
    <section className="fr-duo" aria-label={tr("Start and end frames")}>
      <header className="fr-duo-head">
        <h4>{tr("Start and end frames")}</h4><span className="chip">{tr("more control")}</span>
      </header>
      <p className="dim fr-duo-intro">{tr("Decide exactly how this shot begins and ends. The video model animates between the two pictures.")}</p>
      <ol className="fr-steps" aria-label={tr("Steps")}>
        {(["start", "end", "ready"] as const).map((s, i) => { const at = ["start", "end", "ready"].indexOf(step.step);
          return <li key={s} className={step.step === s ? "now" : at > i ? "done" : ""}><i>{at > i ? <I.Check size={11} /> : i + 1}</i>{s === "start" ? tr("Start picture") : s === "end" ? tr("End picture") : tr("Render")}</li>; })}
      </ol>

      <div className="fr-duo-grid">
        <figure className="fr-duo-col">
          <div className={`fr-img ${f.start ? "" : "empty"}`} style={{ backgroundImage: f.start ? `url("${media(dir, f.start)}")` : undefined }}><em className="fr-tag">{tr("START")}</em>{!f.start && <span>{tr("No keyframe yet")}</span>}</div>
          <figcaption>
            <button className="btn sm" disabled={!!busy} onClick={() => bringStart()}>{tr("Upload my own")}</button>
            <span className="dim">{tr("Your keyframe. Change it in the Keyframe tab.")}</span>
          </figcaption>
        </figure>
        <figure className="fr-duo-col">
          <div className={`fr-img ${f.end ? "" : "empty"}`} style={{ backgroundImage: f.end ? `url("${media(dir, f.end)}")` : undefined }}><em className="fr-tag">{tr("END")}</em>
            {!f.end && <span>{drawing ? tr("Drawing…") : tr("Make it below, or upload one")}</span>}</div>
          <figcaption>
            <button className="btn sm" disabled={!!busy} onClick={() => bringEnd()}>{tr("Upload my own")}</button>
            {f.end && <button className="link" disabled={!!busy} onClick={() => setEnd("none")} title={tr("Let the model decide how the shot ends")}>{tr("Remove")}</button>}
          </figcaption>
        </figure>
      </div>

      <div className="fr-duo-end">
        <label className="fr-label" htmlFor={`ep-${shot}`}><b>{tr("Describe the end picture")}</b></label>
        <p className="dim fr-help">{tr("It starts as a copy of the shot's prompt. Change what is different at the end (take someone out, move the light). PULSEFRAME redraws your start picture with that change.")}</p>
        <textarea ref={grow} id={`ep-${shot}`} className="text-input fr-grow" value={state} onChange={(e) => { setState(e.target.value); setTouched(true); setQuote(null); }} onBlur={saveState} placeholder={tr("Describe the end picture")} />
        {unchanged && <p className="fr-note warn" role="status">{tr("This is still the shot's own prompt, so the end picture would look like the start. Change it to say what is different.")}</p>}
        {!!ideas?.end.length && <div className="fr-ideas" aria-label={tr("Suggestions")}><span className="dim">{tr("Try:")}</span>
          {ideas.end.map((i) => <button key={i.label} className="chip" title={i.text} onClick={() => { setState(i.text); setTouched(true); setQuote(null); }}>{i.label}</button>)}
          {!!original && !unchanged && <button className="link" onClick={() => { setState(original); setTouched(true); setQuote(null); }}>{tr("Start again from the shot's prompt")}</button>}</div>}

        {!quote && !drawing && <div className="fr-actions">
          <button className="btn primary" disabled={!!busy || asking || !state.trim() || !f.start || unchanged} onClick={ask1}
                  title={!f.start ? tr("Make or upload a start picture first") : unchanged ? tr("Change the words first") : undefined}>{asking ? tr("Working out the price…") : f.end ? tr("Create 2 new end pictures from the start frame") : tr("Create 2 end pictures from the start frame")}</button>
        </div>}
        {quote && <div className="fr-confirm" role="alert">
          <span>{tr("Draw")}{" "}<b>{tr("2 end pictures")}</b>{" "}{tr("from your start picture on")}{" "}{quote.model}{tr("? Cost:")}{" "}<b>{quote.text}</b>.</span>
          <div className="fr-actions"><button className="btn primary sm" onClick={go}>{tr("Draw them")}</button><button className="btn ghost sm" onClick={() => setQuote(null)}>{tr("Cancel")}</button></div></div>}
        {drawing && <div className="fr-drawing" role="status"><span className="spin sm" />{" "}{tr("Drawing your end pictures from the start picture. This usually takes about a minute; they appear here.")}</div>}
      </div>

      {newest.length > 0 && <div className="fr-choices">
        <h5>{tr("Choose the end picture")}</h5>
        <div className="fr-choice-grid">
          {newest.map((o, i) => (
            <button key={o.job} className={`fr-choice ${opts?.chosen === o.image ? "on" : ""}`} aria-pressed={opts?.chosen === o.image} onClick={() => act("choose", () => api.frames(dir, "choose", { shot, job: o.job }))}>
              <span className="fr-choice-img" style={{ backgroundImage: `url("${media(dir, o.image)}")` }} />
              <span className="fr-choice-bar"><span>{opts?.chosen === o.image ? <><I.Check size={12} />{" "}{tr("In use")}</> : tr("Use this one")}</span>{i === 0 && <i className="dim">{tr("newest")}</i>}</span>
            </button>))}
        </div>
        {older.length > 0 && <details className="fr-older" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}><summary>{tr("Earlier pictures ({n})", { n: older.length })}</summary>
          <div className="fr-choice-grid">{older.map((o) => (
            <button key={o.job} className={`fr-choice ${opts?.chosen === o.image ? "on" : ""}`} onClick={() => act("choose", () => api.frames(dir, "choose", { shot, job: o.job }))}>
              <span className="fr-choice-img" style={{ backgroundImage: `url("${media(dir, o.image)}")` }} />
              <span className="fr-choice-bar"><span>{opts?.chosen === o.image ? <><I.Check size={12} />{" "}{tr("In use")}</> : tr("Use this one")}</span></span></button>))}</div></details>}
      </div>}

      {f.end && <p className={`fr-note ${note?.cls ?? "ok"} fr-next`} role="status"><I.Check size={13} /><span>{tr("End picture set.")}{" "}{note?.text ?? ""}{" "}{tr("Press")}{" "}<b>{tr("Render video")}</b>{" "}{tr("to make the video from start to end.")}</span></p>}
      {err && <p className="error-text" role="alert">{err}</p>}
    </section>
  );
}

/** Everything a frames screen needs: the shot's frames, what the video model can do with them, and the actions. */
function useShotFrames(dir: string, shot: string, onChanged?: () => void, pick?: { provider: string; model: string; label: string } | null) {
  const [f, setF] = useState<ShotFrames | null>(null);
  const [opts, setOpts] = useState<{ chosen: string | null; options: EndOption[]; active: number } | null>(null);
  const [sup, setSup] = useState<Support["shots"][string] & { title?: string } | null>(null);
  const [video, setVideo] = useState<Route | null>(null);
  const [state, setState] = useState("");
  const [ideas, setIdeas] = useState<FrameIdeas | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => { let live = true; setIdeas(null); api.frames<FrameIdeas>(dir, "ideas", { shot }).then((r) => live && setIdeas(r)).catch(() => {}); return () => { live = false; }; }, [dir, shot]);
  const latest = useRef(0);   // an answer for a shot that is no longer on screen is dropped
  const load = useCallback(async () => {
    const mine = ++latest.current;
    const old = () => mine !== latest.current;
    const g = await api.frames<Record<string, ShotFrames>>(dir, "get", { shots: [shot] });
    if (old()) return;
    if (!g?.[shot]) throw new Error(tr("The frames of shot {shot} could not be read. Open the shot again.", { shot }));
    setF(g[shot]); setState(g[shot].end_state);
    const o = await api.frames<Record<string, { chosen: string | null; options: EndOption[]; active: number }>>(dir, "options", { shots: [shot] });
    if (old()) return;
    setOpts(o?.[shot] ?? null);
    const v: Route = pick ?? await api.routing<Route>(dir, "pick", { kind: "video" });
    if (old()) return;
    setVideo(v);
    if (v.provider && v.model) {
      const s = await api.frames<Support>(dir, "support", { provider: v.provider, model: v.model, shots: [shot] });
      if (!old()) setSup(s?.shots?.[shot] ? { ...s.shots[shot], title: s.title } : null);
    }
  }, [dir, shot, pick?.provider, pick?.model]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setF(null); setOpts(null); setSup(null); setErr("");
    let live = true;
    load().catch((e) => live && setErr(errorText(e)));
    return () => { live = false; };
  }, [load]);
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
  const pickImage = async () => {
    const p = await open({ filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg", "webp"] }] });
    return typeof p === "string" ? p : null;
  };
  const bringEnd = async (path?: string | null) => { const p = path ?? await pickImage(); if (p) await act("image", () => api.frames(dir, "use_image", { shot, path: p })); };
  const bringStart = async (path?: string | null) => { const p = path ?? await pickImage(); if (p) await act("start-image", () => api.frames(dir, "use_start", { shot, path: p })); };
  /** The price of n end pictures, in words, and the picture model that would draw them. Nothing is queued. */
  const quoteStills = async (n: number): Promise<{ text: string; model: string } | null> => {
    const img = await api.routing<Route>(dir, "pick", { kind: "image" });
    if (!img.provider) { setErr(img.reason ?? tr("No image model is set up.")); return null; }
    let est: Estimate | null = null;
    try { est = await api.renderEstimate(dir, [shot], img.provider, img.model ?? null, "image"); } catch { /* the price may be unknown */ }
    return { text: stillsPrice(img.provider, est, n), model: img.label ?? img.model ?? img.provider };
  };
  /** Draw n end pictures from the start picture and the words in the box (the filmmaker has already seen the price). */
  const queueStills = async (n: number) => {
    const img = await api.routing<Route>(dir, "pick", { kind: "image" });
    if (!img.provider) { setErr(img.reason ?? tr("No image model is set up.")); return; }
    if (f?.end_mode !== "own") await api.frames(dir, "set", { shot, end_mode: "own" });
    if (state !== f?.end_state) await api.frames(dir, "set", { shot, end_state: state });
    await act("stills", async () => {
      const jobs = await api.queueRender(dir, [shot], img.provider!, img.model ?? null, { _variants: n, _frame: "end" }, [], "image");
      await api.ensureRenderer(dir);
      return jobs;
    });
  };
  const makeStills = async (n: number) => {
    const img = await api.routing<Route>(dir, "pick", { kind: "image" });
    if (!img.provider) { setErr(img.reason ?? tr("No image model is set up.")); return; }
    if (state !== f?.end_state) await api.frames(dir, "set", { shot, end_state: state });
    let est: Estimate | null = null;
    try { est = await api.renderEstimate(dir, [shot], img.provider, img.model ?? null, "image"); } catch { /* the price may be unknown */ }
    const price = stillsPrice(img.provider, est, n);
    if (!await ask(tr("Make {n} end-frame still{n2} for {shot} on {n3}.\n\nCost: {price}. Start?", { n: n, n2: n === 1 ? "" : "s", shot: shot, n3: img.label ?? img.model, price: price }))) return;
    await act("stills", async () => {
      const jobs = await api.queueRender(dir, [shot], img.provider!, img.model ?? null, { _variants: n, _frame: "end" }, [], "image");
      await api.ensureRenderer(dir);
      return jobs;
    });
  };
  return { f, opts, sup, video, state, setState, ideas, busy, err, setErr, load, act, setEnd, saveState, bringEnd, bringStart, makeStills, quoteStills, queueStills };
}

type ProofCheck = { ok: boolean; reason?: string; verdict?: "landed" | "missed" | "unclear"; start_diff?: number; end_diff?: number; provider?: string; model?: string; proven?: boolean; text?: string };
type ProofReport = { built_in: { provider: string; model: string }[]; yours: { provider: string; model: string; date?: string; end_diff?: number; start_diff?: number }[] };

/** Pure: the line under a check, and whether the model can be marked as proven from it. */
export function proofAdvice(c: Pick<ProofCheck, "ok" | "verdict" | "proven">): { canMark: boolean; text: string } {
  if (!c.ok) return { canMark: false, text: "" };
  if (c.verdict === "landed") return c.proven ? { canMark: false, text: tr("This model is already marked as proven.") } : { canMark: true, text: tr("If you are happy with the take, mark this model as proven: shots on it will stop showing the “not yet proven” warning.") };
  if (c.verdict === "missed") return { canMark: false, text: tr("Try the shot again or pick another model. A model that misses is not marked as proven.") };
  return { canMark: false, text: tr("Use a start and end picture that look different from each other to test a model.") };
}

/** Free check of a finished take: did its last frame land on the end picture? Lets you prove a model with a render you already paid for. */
function ProofBox({ dir, shot, onChanged }: { dir: string; shot: string; onChanged?: () => void }) {
  const [res, setRes] = useState<ProofCheck | null>(null);
  const [rep, setRep] = useState<ProofReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { setRes(null); setErr(""); }, [dir, shot]);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(""); try { await fn(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } };
  const check = () => run(async () => setRes(await api.proof<ProofCheck>(dir, "check", { shot })));
  const mark = () => run(async () => { setRep(await api.proof<ProofReport>(dir, "record", { shot })); setRes(await api.proof<ProofCheck>(dir, "check", { shot })); onChanged?.(); });
  const forget = (p: string, m: string) => run(async () => { setRep(await api.proof<ProofReport>(dir, "forget", { provider: p, model: m })); });
  const loadList = () => run(async () => setRep(await api.proof<ProofReport>(dir, "report")));
  const adv = res ? proofAdvice(res) : null;
  return (
    <div className="fr-proof">
      <div className="fr-proof-bar">
        <button className="btn ghost small" disabled={busy} onClick={check} title={tr("Measure how close the take's last frame is to your end picture. Free; nothing is sent anywhere.")}>{tr("Check where the take landed")}</button>
        <details onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !rep) loadList(); }}><summary className="dim">{tr("Proven models")}</summary>
          {rep && <ul className="fr-proof-list">
            {rep.built_in.map((r) => <li key={`${r.provider}/${r.model}`}>{r.provider}: {short(r.model)} <span className="dim">{tr("proven in testing")}</span></li>)}
            {rep.yours.map((r) => <li key={`y${r.provider}/${r.model}`}>{r.provider}: {short(r.model)} <span className="dim">{tr("you proved it")}{" "}{r.date ?? ""}{r.end_diff != null ? tr(" ({end_diff} against {start_diff})", { end_diff: r.end_diff, start_diff: r.start_diff }) : ""}</span>
              <button className="link" disabled={busy} onClick={() => forget(r.provider, r.model)} aria-label={tr("Forget {n}", { n: short(r.model) })}>{tr("Forget")}</button></li>)}
          </ul>}
        </details>
      </div>
      {res && (res.ok
        ? <p className={`fr-note ${res.verdict === "landed" ? "ok" : "warn"}`} role="status">{res.text} {adv?.text}
          {adv?.canMark && <> <button className="btn small" disabled={busy} onClick={mark}>{tr("Mark this model as proven")}</button></>}</p>
        : <p className="dim" role="status">{res.reason}</p>)}
      {err && <p className="error-text" role="alert">{err}</p>}
    </div>
  );
}

/** The honest line about what the video model will do with the end frame. */
function supportNote(f: ShotFrames, sup: ReturnType<typeof useShotFrames>["sup"], video: Route | null) {
  if (!f.end || !sup) return null;
  const untested = sup.supports_end && !sup.proven ? tr(" Not yet proven on this model with a real render: check the result.") : "";
  return sup.supports_end === false
    ? { cls: "warn", text: tr("{n} can't use an end frame, so it won't be sent. Pick a model that can (Wan, Kling, Veo, Seedance, Vidu, Hailuo, LTX) in the route chip.", { n: video?.label ?? sup.title }) }
    : sup.swapped ? { cls: untested ? "warn" : "ok", text: tr("This shot will render on {n}, the start + end version of {n2}.{untested}", { n: short(sup.model), n2: video?.label ?? sup.title, untested: untested }) }
      : { cls: untested ? "warn" : "ok", text: tr("{n} will animate from the start frame to the end frame.{untested}", { n: video?.label ?? sup.title, untested: untested }) };
}

export function FramesPanel({ dir, shot, compact, onChanged, onQueued }: {
  dir: string; shot: string; compact?: boolean; onChanged?: () => void; onQueued?: (jobs: Job[]) => void;
}) {
  const { f, opts, sup, video, state, setState, busy, err, act, setEnd, saveState, bringEnd, makeStills } = useShotFrames(dir, shot, onChanged);
  void onQueued;
  if (!f) return <div className="fr-panel dim">{err || tr("Loading frames…")}</div>;
  const endImg = f.end;
  const note = supportNote(f, sup, video);

  return (
    <div className={`fr-panel ${compact ? "compact" : ""}`}>
      {!compact && <h4>{tr("Start & end frames")}</h4>}
      <div className="fr-pair">
        <figure className="fr-frame">
          <div className="fr-img" style={{ backgroundImage: f.start ? `url("${media(dir, f.start)}")` : undefined }}>{!f.start && <span>{tr("No start frame yet")}</span>}</div>
          <figcaption>
            <b>{tr("Start")}</b>
            {f.prev && <select value={f.start_mode} disabled={!!busy} aria-label={tr("Start frame")}
                                onChange={(e) => act("start", () => api.frames(dir, "start", { shot, mode: e.target.value }))}>
              <option value="keyframe">{tr("Its keyframe")}</option>
              <option value="previous">{tr("Continue from {prev}'s last frame", { prev: f.prev })}</option>
            </select>}
          </figcaption>
        </figure>
        <div className="fr-arrow" aria-hidden>→</div>
        <figure className="fr-frame">
          <div className={`fr-img ${f.end_mode === "none" ? "empty" : ""}`} style={{ backgroundImage: endImg ? `url("${media(dir, endImg)}")` : undefined }}>
            {!endImg && <span>{f.end_mode === "none" ? tr("No end frame: the model decides") : f.end_mode === "next" ? tr("{next} has no start frame yet", { next: f.next }) : tr("Choose or make an end frame")}</span>}
          </div>
          <figcaption>
            <b>{tr("End")}</b>
            <div className="fr-modes" role="radiogroup" aria-label={tr("End frame")}>
              {(["none", "own", "next"] as EndMode[]).map((m) => (
                <button key={m} role="radio" aria-checked={f.end_mode === m} className={f.end_mode === m ? "on" : ""}
                        disabled={!!busy || (m === "next" && !f.next)} onClick={() => setEnd(m)}
                        title={m === "next" ? tr("End exactly on the next shot's start frame: the two shots flow together with no visible cut") : undefined}>
                  {m === "none" ? tr("None") : m === "own" ? tr("Its own") : f.next ? tr("Flow into {next}", { next: f.next }) : tr("Flow into next")}</button>))}
            </div>
          </figcaption>
        </figure>
      </div>

      {f.end_mode === "own" && <div className="fr-own">
        <textarea className="text-input" rows={compact ? 1 : 2} value={state} onChange={(e) => setState(e.target.value)} onBlur={saveState}
                  placeholder={tr("How the shot ends, e.g. she has turned to camera, hand on the door, the light now behind her")} aria-label={tr("How the shot ends")} />
        <div className="fr-own-actions">
          <button className="btn sm" disabled={!!busy} onClick={() => makeStills(2)}>{busy === "stills" ? tr("Queuing…") : tr("Make 2 end stills")}</button>
          <button className="btn ghost sm" disabled={!!busy} onClick={() => bringEnd()}>{tr("Use an image…")}</button>
          {opts?.active ? <span className="dim"><span className="spin sm" /> {opts.active}{" "}{tr("rendering")}</span> : null}
        </div>
        <EndOptions dir={dir} shot={shot} opts={opts} act={act} />
      </div>}
      {note && <p className={`fr-note ${note.cls}`}>{note.text}</p>}
      {f.end && <ProofBox dir={dir} shot={shot} onChanged={onChanged} />}
      {err && <p className="error-text" role="alert">{err}</p>}
    </div>
  );
}

function EndOptions({ dir, shot, opts, act }: { dir: string; shot: string; opts: ReturnType<typeof useShotFrames>["opts"]; act: ReturnType<typeof useShotFrames>["act"] }) {
  if (!opts?.options.length) return null;
  return (
    <div className="sr-options">
      {opts.options.map((o) => (
        <div key={o.job} className={`sr-opt ${opts.chosen === o.image ? "on" : ""} ${o.rejected ? "off" : ""}`}>
          <button className="sr-opt-img" style={{ backgroundImage: `url("${media(dir, o.image)}")` }} aria-label={tr("Use this end frame for {shot}", { shot: shot })}
                  title={o.model} onClick={() => act("choose", () => api.frames(dir, "choose", { shot, job: o.job }))} />
          <button className="sr-x" title={o.rejected ? tr("Restore") : tr("Reject")} aria-label={o.rejected ? tr("Restore") : tr("Reject")}
                  onClick={() => act("reject", () => api.library(dir, "reject_keyframe", { job: o.job, on: !o.rejected }))}>{o.rejected ? "↺" : "×"}</button>
          {opts.chosen === o.image && <span className="sr-badge"><I.Check size={11} /></span>}
        </div>))}
    </div>
  );
}

/** The Frames tab: the shot's two ends as one big stage. Bring a picture from Midjourney or anywhere by dropping it on either side. */
export type ModelPick = { provider: string; model: string; label: string };
export function FramesStage({ dir, shot, hasKey, onChanged, onQueued, onOpenKeyframe, pick, overrides: take, children }: {
  dir: string; shot: string; hasKey: boolean; onChanged?: () => void; onQueued?: (jobs: Job[]) => void; onOpenKeyframe?: () => void;
  pick?: ModelPick | null; overrides?: Record<string, unknown>; children?: React.ReactNode;     // the model chosen in the Compose tab, and the prompt settings for this take
}) {
  const { f, opts, sup, video, state, setState, ideas, busy, err, setErr, act, setEnd, saveState, bringEnd, bringStart, makeStills } = useShotFrames(dir, shot, onChanged, pick);
  const growStage = useGrow(state);
  const useIdea = (t: string) => { setState(t); act("state", () => api.frames(dir, "set", { shot, end_state: t })); };
  useEffect(() => {   // choosing "my own end frame" starts with a suggestion, so the box is never an empty page
    if (f?.end_mode === "own" && !state.trim() && !f.end && ideas?.end[0]) setState(ideas.end[0].text);
  }, [f?.end_mode, f?.end, ideas]); // eslint-disable-line react-hooks/exhaustive-deps
  const startRef = useRef<HTMLDivElement>(null), endRef = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<"start" | "end" | null>(null);
  const [confirm, setConfirm] = useState(false);
  const live = useRef({ bringStart, bringEnd, f });
  live.current = { bringStart, bringEnd, f };

  useEffect(() => {   // dropping an image file on either side of the stage
    const hit = (x: number, y: number) => {
      const px = x / (window.devicePixelRatio || 1), py = y / (window.devicePixelRatio || 1);
      const inside = (el: HTMLElement | null) => { const r = el?.getBoundingClientRect(); return !!r && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom; };
      return inside(startRef.current) ? "start" : inside(endRef.current) ? "end" : null;
    };
    let un: (() => void) | undefined, dead = false;
    getCurrentWebview().onDragDropEvent((e) => {
      const p = e.payload;
      if (p.type === "leave") { setOver(null); return; }
      const side = hit(p.position.x, p.position.y);
      if (p.type === "over") { setOver(side); return; }
      setOver(null);
      if (p.type !== "drop" || !side) return;
      const img = p.paths.find((x) => IMAGE.test(x));
      if (!img) { setErr(tr("Drop a PNG, JPG or WebP picture.")); return; }
      side === "start" ? live.current.bringStart(img) : live.current.bringEnd(img);
    }).then((u) => { if (dead) u(); else un = u; }).catch(() => {});
    return () => { dead = true; un?.(); };
  }, [shot]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!f) return <div className="fr-panel dim">{err || tr("Loading frames…")}</div>;
  const step = framesStep(f);
  const note = supportNote(f, sup, video);
  const using = pick ?? (video?.provider ? { provider: video.provider, model: video.model ?? "", label: video.label ?? video.model ?? "" } : null);
  const canRender = step.step === "ready" && hasKey && !!using && !busy;
  const render = async () => {
    setConfirm(false);
    try {
      const jobs = await api.queueRender(dir, [shot], using!.provider, using!.model || null, take ?? {}, []);
      await api.ensureRenderer(dir);
      onQueued?.(jobs);
    } catch (e) { setErr(errorText(e)); }
  };

  return (
    <div className="fr-stage">
      <div className="fr-stage-head">
        <span className="dim">{tr("Make the two ends here, or drop a picture from Midjourney, Photoshop or anywhere onto either side.")}</span>
      </div>
      <ol className="fr-steps" aria-label={tr("Steps")}>
        {(["start", "end", "ready"] as const).map((s, i) => (
          <li key={s} className={step.step === s ? "now" : (["start", "end", "ready"].indexOf(step.step) > i ? "done" : "")}>
            <i>{["start", "end", "ready"].indexOf(step.step) > i ? <I.Check size={11} /> : i + 1}</i>{s === "start" ? tr("Start picture") : s === "end" ? tr("End picture") : tr("The move, then render")}</li>))}
      </ol>
      <p className="fr-guide" role="status">{step.text}</p>

      <div className="fr-pair big">
        <figure className="fr-frame">
          <div ref={startRef} className={`fr-img ${over === "start" ? "drop" : ""} ${f.start ? "" : "empty"}`} style={{ backgroundImage: f.start ? `url("${media(dir, f.start)}")` : undefined }}>
            <em className="fr-tag">{tr("START")}</em>{!f.start && <span>{tr("Drop a picture here")}</span>}
          </div>
          <figcaption>
            <div className="fr-actions">
              <button className="btn sm" disabled={!!busy} onClick={() => onOpenKeyframe?.()}>{f.start ? tr("Remake the keyframe") : tr("Make a keyframe")}</button>
              <button className="btn ghost sm" disabled={!!busy} onClick={() => bringStart()}>{tr("Use my image…")}</button>
            </div>
            {f.prev && <select value={f.start_mode} disabled={!!busy} aria-label={tr("Start frame")}
                                onChange={(e) => act("start", () => api.frames(dir, "start", { shot, mode: e.target.value }))}>
              <option value="keyframe">{tr("Start on its keyframe")}</option>
              <option value="previous">{tr("Continue from {prev}'s last frame", { prev: f.prev })}</option>
            </select>}
            {f.prev && f.start_mode === "previous" && <span className="dim fr-exact">{tr("Uses the exact last frame of {prev}'s take when the provider returns one (Kie's Seedance models do when asked, and PULSEFRAME asks automatically); otherwise it is read from the video.", { prev: f.prev })}</span>}
          </figcaption>
        </figure>
        <div className="fr-arrow" aria-hidden>→</div>
        <figure className="fr-frame">
          <div ref={endRef} className={`fr-img ${over === "end" ? "drop" : ""} ${f.end ? "" : "empty"}`} style={{ backgroundImage: f.end ? `url("${media(dir, f.end)}")` : undefined }}>
            <em className="fr-tag">{tr("END")}</em>
            {!f.end && <span>{f.end_mode === "none" ? tr("No end frame: the model decides") : f.end_mode === "next" ? tr("{next} has no start frame yet", { next: f.next }) : tr("Drop a picture here")}</span>}
          </div>
          <figcaption>
            <div className="fr-modes" role="radiogroup" aria-label={tr("End frame")}>
              {(["none", "own", "next"] as EndMode[]).map((m) => (
                <button key={m} role="radio" aria-checked={f.end_mode === m} className={f.end_mode === m ? "on" : ""}
                        disabled={!!busy || (m === "next" && !f.next)} onClick={() => setEnd(m)}
                        title={m === "next" ? tr("End exactly on the next shot's start frame: the two shots flow together with no visible cut") : m === "own" ? tr("Make or bring a picture of how this shot ends") : tr("The model decides how the shot ends")}>
                  {m === "none" ? tr("Let the model decide") : m === "own" ? tr("My own end frame") : f.next ? tr("Flow into {next}", { next: f.next }) : tr("Flow into next")}</button>))}
            </div>
          </figcaption>
        </figure>
      </div>

      {f.end_mode === "own" && <div className="fr-own fr-magic">
        <label className="fr-label" htmlFor={`end-${shot}`}><b>{tr("What is different at the end?")}</b></label>
        <p className="dim fr-help">{tr("Say only what changes from the start picture. PULSEFRAME redraws the start picture with that change and keeps everything else the same: the people, clothes, place and light.")}</p>
        <textarea ref={growStage} id={`end-${shot}`} className="text-input fr-grow" value={state} onChange={(e) => setState(e.target.value)} onBlur={saveState}
                  placeholder={tr("e.g. Young Sege is gone; Sege kneels alone with empty arms and golden light on his chest")} />
        {endLooksLikeTheWholeShot(state, ideas?.prompt) && <p className="fr-note warn" role="status">{tr("This is still the shot's own prompt, so the end picture would look like the start (the child would still be there).")}
          {ideas?.end[0] && <> <button className="link" onClick={() => useIdea(ideas.end[0].text)}>{tr("Use “")}{ideas.end[0].label}{tr("” instead")}</button></>}</p>}
        {!!ideas?.end.length && <div className="fr-ideas" aria-label={tr("Suggestions")}><span className="dim">{tr("Suggested:")}</span>
          {ideas.end.map((i) => <button key={i.label} className="chip" title={i.text} onClick={() => useIdea(i.text)}>{i.label}</button>)}</div>}
        <details className="fr-ideas-more"><summary>{tr("Other ideas")}</summary>
          <div className="fr-ideas" aria-label={tr("Ideas")}>
            {END_IDEAS.map((t) => <button key={t} className="chip" onClick={() => useIdea(t)}>{t}</button>)}
          </div>
        </details>
        <div className="fr-own-actions">
          <button className="btn primary" disabled={!!busy || !state.trim()} onClick={() => makeStills(2)}>{busy === "stills" ? tr("Queuing…") : f.end ? tr("Make 2 new end pictures") : tr("Make 2 end pictures from the start picture")}</button>
          <button className="btn ghost sm" disabled={!!busy} onClick={() => bringEnd()}>{tr("Use my own image…")}</button>
          {opts?.active ? <span className="dim"><span className="spin sm" /> {opts.active}{" "}{tr("being drawn")}</span> : null}
        </div>
        <EndOptions dir={dir} shot={shot} opts={opts} act={act} />
        {!f.end && !!opts?.options.length && <p className="dim">{tr("Click the picture you want as the end.")}</p>}
      </div>}

      {note && <p className={`fr-note ${note.cls}`}>{note.text}</p>}
      {f.end && <ProofBox dir={dir} shot={shot} onChanged={onChanged} />}
      {err && <p className="error-text" role="alert">{err}</p>}
      {f.end && <div className="fr-move"><h4>{tr("The move between the two pictures")}</h4>
        <p className="dim">{tr("The two pictures already show how it looks. Say what")}{" "}<b>{tr("happens")}</b>{" "}{tr("between them, in order. Below is a suggestion from the shot; use it, change it, or write your own.")}</p></div>}
      {children}
      <div className="fr-cta">
        <button className="btn primary" disabled={!canRender} onClick={() => setConfirm(true)}
                title={step.step !== "ready" ? step.text : !hasKey ? tr("Add a service key in Settings first") : undefined}>
          {tr("Render start → end")}</button>
        {step.step !== "ready" && <span className="dim">{step.step === "start" ? tr("Set the start frame first.") : tr("Set the end frame to render both ends.")}</span>}
      </div>
      {confirm && using && <ConfirmRender count={1} seconds={0} provider={using.provider} model={`${using.label}, animating from the start frame to the end frame`}
        onCancel={() => setConfirm(false)} onConfirm={render} dir={dir} shots={[shot]} modelId={using.model || null} />}
    </div>
  );
}
