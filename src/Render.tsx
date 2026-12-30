import { t as tr, pluralS } from "./i18n";
import { retryRender } from "./retry";
import { FinalPrompt } from "./FinalPrompt";
import { reviewSummary } from "./reviewSwap";
import { Sheet } from "./Sheet";
import { LookCheck } from "./LookCheck";
import { useEffect, useMemo, useRef, useState } from "react";
import { pickedModel, savePick, usablePick } from "./modelPick";
import { ShotSeen } from "./ShotSeen";
import { Takes } from "./Takes";
import { Fold } from "./Fold";
import { ModelCompare } from "./ModelCompare";
import { FramesDuo } from "./Frames";
import { draftModel, draftNote, draftPinsKey } from "./fastDraft";
import { RenderProgress } from "./RenderQueue";
import { api, AUTO_LIPSYNC_MODEL, AUTO_MODEL, PREMIUM_MODEL, errorText, type LipMeasure, type CatalogItem, type PrevisSent, type Estimate, type ChangesSince as ChangesInfo, type TrackStats, type Job, type ModelInput, type KeyStatus, type Manifest, type ManifestInput, type Shot } from "./api";
import { ExtendCard } from "./Extend";
import { RestyleCard } from "./RestyleCard";
import { useRouting } from "./Routing";
import { ModelPicker } from "./ModelPicker";
import { ModelAdvice } from "./ModelAdvice";
import * as I from "./icons";
import { needsAttention } from "./Review";
import { MediaInput, mediaKind } from "./Media";
import { Cta, DockBar, DockSlot, PanelHead, Pill, priceLabel, useEstimate } from "./Dock";
import { FormatRow } from "./FormatRow";
import { PromptBudget } from "./PromptBudget";
import { LipSyncNote, SingChoice, type Timing } from "./LipSyncNote";
import { GivenToModel } from "./GivenToModel";
import { ChangesSince } from "./ChangesSince";
import { TrackRecord } from "./TrackRecord";
import { saveFrame, sentShape } from "./frame";

const ERROR_LABEL: Record<string, string> = {
  auth: tr("Key rejected"), credits: tr("Out of credits"), invalid: tr("Setting not accepted"), unavailable: tr("Model unavailable"),
  rate_limit: tr("Service busy"), timeout: tr("Timed out"), policy: tr("Content filter"), service: tr("Service error"),
  download: tr("Download failed"), missing_input: tr("Missing input"),
};

export const PROVIDER_NAME: Record<string, string> = { fal: "fal.ai", kie: "Kie.ai", google: "Google", openai: "OpenAI", comfyui: "ComfyUI" };
export const ACTIVE_STATES = ["queued", "submitting", "submitted"];

/** Latest non-dismissed job for each shot of the current plan. */
export function latestJobs(jobs: Job[], plan: string): Map<string, Job> {
  const m = new Map<string, Job>();
  for (const j of jobs) {
    if (j.plan !== plan || j.state === "dismissed" || j.kind === "image") continue;
    const cur = m.get(j.shot_id);
    // a failed attempt (a lip-sync, one more take) never hides a video the shot already has; it stays listed with the takes
    if (cur && cur.state === "ready" && j.state === "failed") continue;
    if (!cur || j.created >= cur.created || (cur.state === "failed" && j.state === "ready")) m.set(j.shot_id, j);
  }
  return m;
}

export function JobChip({ job }: { job?: Job }) {
  if (!job) return null;
  switch (job.state) {
    case "queued": return <span className="chip"><I.Circle size={12} />{" "}{tr("Queued")}</span>;
    case "submitting":
    case "submitted": return <span className="chip gen"><span className="spin" />{" "}{tr("Generating")}</span>;
    case "ready": return <span className="chip ready"><I.Check size={12} />{" "}{tr("Ready")}</span>;
    case "uncertain": return <span className="chip review"><I.Alert size={12} />{" "}{tr("Check needed")}</span>;
    case "failed": return <span className="chip failed"><I.Alert size={12} />{" "}{tr("Failed")}</span>;
    default: return null;
  }
}

/** Pick the provider to use by default: whichever has a key, fal first. */
export const defaultProvider = (keys: KeyStatus) => (keys.fal ? "fal" : keys.kie ? "kie" : keys.google ? "google" : "fal");

// ---------------------------------------------------------------- inspector panel

export function RenderPanel({ dir, shot, jobs, director, keys, onQueued, onSettings, lookId, keyframeKey, frame = "16:9", quality = "standard", onBack, approvedTake = null, onTakeChosen }: {
  dir: string; shot: Shot; jobs: Job[]; director: boolean; keys: KeyStatus;
  onQueued: (jobs: Job[]) => void; onSettings: () => void; lookId: string; keyframeKey?: string | null; frame?: string; quality?: string; onBack?: () => void;
  approvedTake?: string | null; onTakeChosen?: () => void;
}) {
  const remembered = useMemo(() => usablePick(dir, (p) => Boolean((keys as Record<string, unknown>)[p])), [dir, keys]);   // what the person last picked for this project
  const [provider, setProvider] = useState(remembered?.provider ?? defaultProvider(keys));
  const [chosen, setModel] = useState(remembered?.model ?? AUTO_MODEL[defaultProvider(keys)]);
  const { route } = useRouting(dir);
  const routed = useRef(Boolean(remembered));
  useEffect(() => {   // start from what the project's mode picks (once; the user can still change it)
    const p = route?.video;
    if (!routed.current && p?.provider) { routed.current = true; setProvider(p.provider); setModel(p.model!); }   // incl. ComfyUI (Hybrid / Local First)
  }, [route]);
  const [premium, setPremium] = useState(() => { try { return localStorage.getItem(`pf-premium:${dir}`) === "1"; } catch { return false; } });   // Simple Mode: Seedance 2 on request
  const choosePremium = (on: boolean) => { setAdvised(null); setPremium(on); try { localStorage.setItem(`pf-premium:${dir}`, on ? "1" : "0"); } catch { /* not kept */ } };
  const [advised, setAdvised] = useState<{ provider: string; model: string } | null>(null);   // "Use it" on the recommendation
  useEffect(() => {
    if (director) return;
    if (advised?.provider === provider) { setModel(advised.model); return; }
    const kept = pickedModel(dir, provider);
    if (kept) { setModel(kept); return; }
    const m = premium ? PREMIUM_MODEL[provider] : undefined;
    if (m) setModel(m);
    else if (route?.video.provider === provider && route.video.model) setModel(route.video.model);
    else setModel(AUTO_MODEL[provider] ?? "");
  }, [director, premium, provider, route?.video.provider, route?.video.model, advised, dir]);
  const [measured, setMeasured] = useState<{ confident: boolean; suggest: number; note: string } | "busy" | null>(null);
  const [nudge, setNudge] = useState(0);        // lip-sync: seconds the mouth is moved against the song when the film is exported
  useEffect(() => { let live = true; api.fit<{ seconds: number }>(dir, "nudge", { shot: shot.id }).then((r) => { if (live) setNudge(r.seconds); }).catch(() => {}); return () => { live = false; }; }, [dir, shot.id]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [rough, setRough] = useState<PrevisSent | null>(null);
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [auto, setAuto] = useState<Record<string, unknown>>({});
  const [pins, setPins] = useState<Record<string, unknown>>({});
  const [draft, setDraft] = useState(() => { try { return localStorage.getItem("pf-draft") === "1"; } catch { return false; } });   // Fast draft: a quick look (a quicker model and the smallest size)
  useEffect(() => { try { localStorage.setItem("pf-draft", draft ? "1" : "0"); } catch { /* optional */ } }, [draft]);
  const model = (draft ? draftModel(provider, chosen) : null) ?? chosen;       // what is really asked for; `chosen` is what the picker shows
  const draftKey = draftPinsKey(draft, manifest, model);          // a string, so it only changes when the pins really do: a new manifest object on every reading must not look like a change (that made "Reading model…" flash for ever)
  const effPins = useMemo(() => ({ ...pins, ...(JSON.parse(draftKey) as Record<string, unknown>) }), [pins, draftKey]);
  const [confirm, setConfirm] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [showRaw, setShowRaw] = useState(false);
  const [lipSync, setLipSync] = useState(false);
  const [audioFirst, setAudioFirst] = useState(false);
  const [kfBlocksAudio, setKfBlocksAudio] = useState(false);
  const [lipNotes, setLipNotes] = useState<string[]>([]);
  const [singSetting, setSingSetting] = useState<"auto" | "on" | "off" | "silent">("auto");
  const [vocalHeard, setVocalHeard] = useState(0);
  const [lipMode, setLipMode] = useState<"first_frame" | "audio_first" | "auto">("first_frame");
  const [inputs, setInputs] = useState<ModelInput[]>([]);
  const [since, setSince] = useState<ChangesInfo | null>(null);
  const [track, setTrack] = useState<TrackStats | null>(null);
  const [sinceBusy, setSinceBusy] = useState(false);
  const [timing, setTiming] = useState<Timing | null>(null);
  const [timingBusy, setTimingBusy] = useState(false);
  const [modeKey, setModeKey] = useState(0);        // changes when the lip-sync mode does, so the preview is read again
  const [singing, setSinging] = useState<{ performer: string; lyrics: string[] } | null>(null);
  const [keyframeRef, setKeyframeRef] = useState<string | null>(null);
  const [lipFor, setLipFor] = useState<Job | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [sentRefs, setSentRefs] = useState<{ label: string; media: string }[]>([]);
  const [droppedRefs, setDroppedRefs] = useState<string[]>([]);
  const [blocks, setBlocks] = useState<{ priority: number; text: string; kept: boolean }[] | null>(null);   // the prompt, block by block (for the budget bar)
  // the provider you have selected, else the one that made the take, else whichever of fal / Kie has a key
  const lipProvider = (["fal", "kie"] as const).find((p) => p === provider && keys[p]) ?? (["fal", "kie"] as const).find((p) => p === lipFor?.provider && keys[p])
    ?? (keys.fal ? "fal" : "kie");
  const lipsync = async () => {
    const src = lipFor!;
    setLipFor(null); setError("");
    try { onQueued(await api.queueRender(dir, [shot.id], lipProvider, AUTO_LIPSYNC_MODEL[lipProvider], {}, [], "lipsync", src.id)); }
    catch (e) { setError(errorText(e)); }
  };

  const history = jobs.filter((j) => j.shot_id === shot.id && j.state !== "dismissed" && j.kind !== "image").sort((a, b) => b.created - a.created);
  const active = history.find((j) => ACTIVE_STATES.includes(j.state));
  const hasKey = provider === "comfyui" || keys[provider as keyof KeyStatus];
  const est = useEstimate(dir, [shot.id], provider, model, "video", [frame, quality], effPins);

  useEffect(() => { setPins({}); setTiming(null); }, [shot.id]);
  // Settle edits before asking the engine for a fresh preview.
  const [settled, setSettled] = useState(effPins);
  useEffect(() => { const t = setTimeout(() => setSettled(effPins), 500); return () => clearTimeout(t); }, [effPins]);
  useEffect(() => { setCatalogError(""); if (director) api.renderCatalog(provider).then(setCatalog).catch((e) => { setCatalog([]); setCatalogError(errorText(e)); }); }, [director, provider]);

  // What PULSEFRAME would send (Auto values) — free, uploads nothing.
  useEffect(() => {
    let live = true;
    setBusy(tr("Reading model…")); setError("");
    api.renderPreview(dir, shot.id, provider, model, settled)
      .then((r) => { if (!live) return; setManifest(r.manifest); setAuto(r.payload); setLipSync(!!r.lip_sync); setLipNotes(r.lip_notes ?? []); setAudioFirst(!!r.audio_first); setSingSetting(r.sing_setting ?? "auto"); setVocalHeard(r.vocal_heard ?? 0); setLipMode((r.lip_sync_mode as typeof lipMode) ?? "first_frame"); setKfBlocksAudio(!!r.keyframe_blocks_audio); setSinging(r.singing ?? null); setKeyframeRef((r as { keyframe?: string }).keyframe ?? null); setProblems(r.problems ?? []); setRough((r as { rough?: PrevisSent | null }).rough ?? null);
        setSentRefs(r.references ?? []); setInputs(r.inputs ?? []); setDroppedRefs(r.dropped_references ?? []); setBlocks(r.prompt_blocks ?? null); })
      .catch((e) => live && setError(errorText(e)))
      .finally(() => live && setBusy(""));
    return () => { live = false; };
  }, [dir, shot.id, provider, model, settled, lookId, keyframeKey, frame, quality, modeKey]);

  // How the models have done in this project so far (free: reads what was recorded, and checks the sound of sung takes on this computer)
  useEffect(() => { let live = true; api.track(dir).then((r) => live && setTrack(r)).catch(() => {}); return () => { live = false; }; }, [dir, history.length]);

  // What would be different from the last take (free): asked again whenever what is sent could have changed.
  useEffect(() => {
    let live = true;
    setSinceBusy(true);
    api.golden<ChangesInfo>(dir, "changes", { shot: shot.id, provider, model, overrides: settled })
      .then((r) => live && setSince(r)).catch(() => live && setSince(null)).finally(() => live && setSinceBusy(false));
    return () => { live = false; };
  }, [dir, shot.id, provider, model, settled, lookId, keyframeKey, frame, quality, modeKey, history.length]);

  const send = async () => {
    setConfirm(false); setBusy(tr("Queuing…")); setError("");
    try { onQueued(await api.queueRender(dir, [shot.id], provider, model, effPins)); }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(""); }
  };
  const resolve = async (job: Job, action: "retry" | "dismiss" | "recheck") => {
    try {
      const done = action === "retry" ? await retryRender(dir, job) : await api.resolveJob(dir, job.id, action);
      if (done) onQueued([done]);
    } catch (e) { setError(errorText(e)); }
  };

  const modelTitle = manifest?.title ?? model;
  const shape = sentShape(manifest, { ...auto, ...pins });
  const renderedOnce = history.some((j) => j.state === "ready");
  const checks = (<>
      <details className="vid-checks">
        <summary><b>{tr("Before you render")}</b>
          <span className="dim"> · {since?.has_take ? (since.same ? tr("nothing changed since the last take") : tr("{n} changes since the last take", { n: since.changes.filter((c) => c.kind !== "prompt_more").length })) : tr("first take")}{inputs.length ? tr(" · {n} of {n2} pictures and sounds used", { n: inputs.filter((i) => i.sent).length, n2: inputs.length }) : ""}</span></summary>
        <TrackRecord stats={track} model={model} title={manifest?.title} />
        <ChangesSince changes={since} busy={sinceBusy} />
        <GivenToModel dir={dir} inputs={inputs} />
        <PromptBudget blocks={blocks} />
      </details>
      <FinalPrompt dir={dir} shot={shot.id} kind="video" provider={provider} model={model} director={director} />
  </>);
  const extras = (<>
      <FramesDuo dir={dir} shot={shot.id} />

      <ExtendCard dir={dir} shot={shot} jobs={jobs} onQueued={onQueued} />
      <RestyleCard dir={dir} shot={shot.id} jobs={jobs} onQueued={onQueued} />
  </>);
  return (
    <div className="vid-panel">
      <PanelHead icon={<I.Clapper size={18} />} title={tr("Video")} tag={active ? "Rendering" : renderedOnce ? tr("Has a take") : undefined} tone="ok"
                 hint={tr("Step 2: render this shot as video. Every render is kept as a version you can compare.")} />
      {keyframeRef
        ? <div className="note ok"><I.Check size={14} />{" "}{tr("Starts from your approved keyframe.")}</div>
        : <div className="note warn"><I.Info size={14} />{" "}{tr("No approved keyframe yet, so faces and wardrobe may drift.")}
            {onBack && <> <button className="link" onClick={onBack}>{tr("Make a keyframe first")}</button></>}</div>}
      <ShotSeen dir={dir} shotId={shot.id} take={approvedTake} onChanged={() => onTakeChosen?.()} />
      <Takes dir={dir} shotId={shot.id} takes={history.filter((j) => j.state === "ready" && j.output)} approved={approvedTake} onUse={() => onTakeChosen?.()}
             onLipSync={keys[provider as keyof KeyStatus] && (keys.fal || keys.kie) ? setLipFor : undefined} />
      {!(singing || vocalHeard >= 0.5) && <SingChoice performer={null} value={singSetting} onChange={async (v) => { try { await api.setProjectSettings(dir, { sing_shot: { id: shot.id, value: v } }); setModeKey((k) => k + 1); } catch (e) { setError(errorText(e)); } }} />}
      {lipNotes.length > 0 && <div className="note warn" role="note"><I.Info size={14} /><div><b>{tr("Why the mouth may not sync")}</b><ul className="ls-why">{lipNotes.map((n) => <li key={n}>{n}</li>)}</ul></div></div>}
      {(singing || vocalHeard >= 0.5) && <LipSyncNote performer={singing?.performer ?? null} lyrics={singing?.lyrics ?? []} sing={singSetting} vocalHeard={vocalHeard}
                               onSing={async (v) => { try { await api.setProjectSettings(dir, { sing_shot: { id: shot.id, value: v } }); setModeKey((k) => k + 1); } catch (e) { setError(errorText(e)); } }} lipSync={lipSync} audioFirst={audioFirst} keyframeBlocksAudio={kfBlocksAudio} model={manifest?.title ?? model} mode={lipMode}
                               measured={measured} onMeasure={async (eye = false) => { setMeasured("busy"); try { setMeasured(await api.fit<LipMeasure>(dir, "measure", { shot: shot.id, eye })); } catch (e) { setMeasured(null); setError(errorText(e)); } }} nudge={nudge} onNudge={async (v) => { try { const r = await api.fit<{ seconds: number }>(dir, "nudge", { shot: shot.id, seconds: v }); setNudge(r.seconds); } catch (e) { setError(errorText(e)); } }} timing={timing} timingBusy={timingBusy}
                               onTiming={async () => { setTimingBusy(true); try { const r = await api.lipsyncCheck<{ rows: { shot: string; verdict: string; detail: string; lag_ms?: number; correlation?: number }[] }>(dir, "timing", { shots: [shot.id] }); setTiming(r.rows[0] ?? "none"); } catch (e) { setError(errorText(e)); } finally { setTimingBusy(false); } }}
                               onMode={async (m) => { try { await api.setProjectSettings(dir, { lip_sync_mode: m }); setModeKey((k) => k + 1); } catch (e) { setError(errorText(e)); } }} />}

      <div className="set-card">
        <div className="set-title"><I.Sliders size={14} />{" "}{tr("Settings")}</div>
        <div className="draft-row" role="radiogroup" aria-label={tr("Speed")}>
          <button role="radio" aria-checked={!draft} className={!draft ? "on" : ""} onClick={() => setDraft(false)}>{tr("Final quality")}</button>
          <button role="radio" aria-checked={draft} className={draft ? "on" : ""} onClick={() => setDraft(true)} title={tr("A quick, cheaper look at the shot before you spend on the best version")}>{tr("Fast draft")}</button>
          <span className="dim">{draft ? draftNote(provider, chosen, manifest) : tr("Uses the model and size chosen below.")}</span>
        </div>
        {!director ? (
          <>
            <div className="set-line"><I.Sparkle size={14} />{" "}{tr("Auto ·")}{" "}{PROVIDER_NAME[provider]} {modelTitle} <span className="dim">{tr("· more choices in Director Mode")}</span></div>
            {PREMIUM_MODEL[provider] && (
              <div className="draft-row" role="radiogroup" aria-label={tr("Video model")}>
                <button role="radio" aria-checked={!premium} className={!premium ? "on" : ""} onClick={() => choosePremium(false)}>{tr("Standard · Kling")}</button>
                <button role="radio" aria-checked={premium} className={premium ? "on" : ""} onClick={() => choosePremium(true)}>{tr("Premium · Seedance 2")}</button>
                <span className="dim">{premium ? "" : tr("Close to Seedance 2 at about a third of the price.")}</span>
              </div>)}
            {premium && PREMIUM_MODEL[provider] && <p className="warn-text" role="note">{tr("Seedance 2 is the most capable video model here and also the most expensive: about three times the price of Standard for every shot. The price for this shot is shown before anything is sent.")}</p>}
          </>
        ) : (
          <>
            <div className="seg" role="group" aria-label={tr("Provider")}>
              {(["fal", "kie", "google", "comfyui"] as const).map((p) => (
                <button key={p} className={provider === p ? "on" : ""} onClick={() => { setAdvised(null); setProvider(p); setModel(AUTO_MODEL[p] ?? ""); savePick(dir, p, AUTO_MODEL[p] ?? ""); setPins({}); }}>
                  <i className={`key-dot ${p === "comfyui" || keys[p] ? "on" : ""}`} title={p === "comfyui" ? tr("Runs on your computer") : keys[p] ? tr("Key added") : tr("No key yet")} />
                  {PROVIDER_NAME[p]}
                </button>
              ))}
            </div>
            <label className="mini-label" htmlFor="model">{tr("Model")}</label>
            <ModelPicker id="model" catalog={catalog} value={chosen} label={tr("Model")} onChange={(m) => { setModel(m); savePick(dir, provider, m); setPins({}); }}
                         onBlur={(v) => { if (!v) { setModel(AUTO_MODEL[provider] ?? ""); savePick(dir, provider, AUTO_MODEL[provider] ?? ""); } setPins({}); }}  onRefresh={async () => { setCatalog(await api.renderCatalog(provider, "video", true)); setCatalogError(""); }} />
            <div className="hint-row">{provider === "comfyui" ? (catalog.length ? tr("{n} ComfyUI workflow{n2} · runs on your machine, no charge", { n: catalog.length, n2: catalog.length > 1 ? "s" : "" }) : tr("No ComfyUI workflows yet: add them in Settings"))
              : <>{catalog.length ? tr("{n} {n2} video models", { n: catalog.length, n2: PROVIDER_NAME[provider] }) : catalogError || tr("Loading models…")}{" "}{tr("· Auto =")}{" "}{AUTO_MODEL[provider]}</>}</div>
          </>
        )}
        <ModelAdvice dir={dir} shot={shot.id} keys={keys} provider={provider} model={chosen}
                     onUse={(p, m) => { routed.current = true; setAdvised({ provider: p, model: m }); setProvider(p as typeof provider); setModel(m); savePick(dir, p, m); setPins({}); }} />
        <button className="btn ghost small" onClick={() => setComparing(true)} disabled={!(keys.fal || keys.kie || keys.google)}><I.Film size={13} />{" "}{tr("Compare models…")}</button>
        <FormatRow manifest={manifest} auto={auto} pins={pins} setPins={setPins} frame={frame} quality={quality} kind="video"
                   onFrame={(k, v) => saveFrame(dir, k, v).catch((e) => setError(errorText(e)))} />
      </div>

      {director ? checks : <Fold id="vid-more" title={tr("More for this shot")} hint={tr("checks, prompt, start and end frames, extend")}>{checks}{extras}</Fold>}

      {director && (
        <details className="adv">
          <summary><I.Sliders size={14} />{" "}{tr("Advanced · every model input")}{" "}<span className="dim">· {sentRefs.length}{" "}{tr("reference")}{sentRefs.length === 1 ? "" : pluralS}{" "}{tr("sent")}</span></summary>
          <div className="render-refs">
            <b>{tr("References sent:")}</b> {sentRefs.length ? sentRefs.map((r) => r.label.split(" — ")[0].split(":")[0]).join(" · ") : tr("none")}
            {droppedRefs.length > 0 && <div className="dropped">{tr("This model takes fewer references; not sent:")}{" "}{droppedRefs.join(" · ")}</div>}
          </div>
          {manifest && <ModelInputs dir={dir} manifest={manifest} auto={auto} pins={pins} setPins={setPins} />}
          <button className="btn ghost small" onClick={() => setShowRaw((v) => !v)}>{showRaw ? tr("Hide") : tr("Show")}{" "}{tr("exact request")}</button>
          {showRaw && <pre className="raw">{JSON.stringify(auto, null, 1)}</pre>}
        </details>
      )}

      {renderedOnce && <p className="dim" style={{ fontSize: 12 }}>
        {tr("A new render is added as another version. The take in the video stays until you choose another in Takes above (press “Use this take in the video”).")}</p>}
      {rough?.route === "words" && <div className="note" role="note"><I.Info size={14} />{" "}{tr("The prompt describes the camera move from the rough animation (version")}{" "}{rough.version}): “{rough.words}{tr("” A model may not follow it exactly.")}</div>}
      {rough && rough.route !== "words" && <div className="note" role="note"><I.Info size={14} />{" "}{tr("This render is also sent")}{" "}{rough.route === "video" ? tr("the rough animation video") : tr("frames from the rough animation")}{" "}{tr("(version")}{" "}{rough.version}).
        {rough.keyframe_as_reference ? tr(" This model cannot take a start frame beside it, so your keyframe goes as a reference picture and the opening may differ from it.") : ""}</div>}
      {problems.length > 0 && <div className="problems" role="alert">
        <b>{tr("This model can't render this shot yet")}</b>
        <ul>{problems.map((p) => <li key={p}>{p.split(":")[0]}</li>)}</ul>
        <span className="dim">{tr("Add the missing input in Director Mode, or pick another model.")}</span></div>}
      {error && <div className="error-text">{error}</div>}
      {active && <RenderProgress job={active} jobs={jobs} />}
      <DockSlot tab="video">
        <DockBar chips={<>
          <Pill icon={<I.Sparkle size={12} />} title={tr("The video model")}>{PROVIDER_NAME[provider]} · {modelTitle}</Pill>
          {draft && <Pill tone="warn" title={tr("A quick look: a quicker model and the smallest size")}>{tr("Fast draft")}</Pill>}
          {shape && <Pill icon={<I.FrameSize size={12} />} title={tr("The shape that will be asked for")}>{shape.label}</Pill>}
          {busy && <Pill>{busy}</Pill>}
        </>}>
          {!hasKey ? <Cta icon={<I.Lock size={16} />} onClick={onSettings}>{tr("Add")}{" "}{PROVIDER_NAME[provider]}{" "}{tr("key")}</Cta>
            : <Cta icon={<I.Clapper size={16} />} busy={!!active} price={active ? undefined : priceLabel(est)} disabled={!!busy || !manifest || problems.length > 0}
                   onClick={() => setConfirm(true)}>{active ? tr("Rendering…") : renderedOnce ? tr("Render a new take") : tr("Render video")}</Cta>}
        </DockBar>
      </DockSlot>

      {comparing && <ModelCompare dir={dir} shot={shot.id} jobs={history} keys={keys} start={{ provider, model: chosen }} approved={approvedTake}
                                  onQueued={onQueued} onUse={() => onTakeChosen?.()} onClose={() => setComparing(false)} />}

      {director && extras}

      {history.length > 0 && (
        <details className="attempts" open={history.some((j) => j.state !== "ready")}>
        <summary>{history.some((j) => j.state !== "ready") ? tr("Details and attempts ({n})", { n: history.length }) : tr("Details of each take ({n})", { n: history.length })}</summary>
        {history.filter((j) => j.state === "failed" || j.state === "uncertain").length > 1 && (
          <div className="attempts-bar"><button className="btn ghost small" onClick={async () => { for (const j of history.filter((x) => x.state === "failed" || x.state === "uncertain")) await resolve(j, "dismiss"); }}>
            {tr("Dismiss all")}{" "}{history.filter((j) => j.state === "failed" || j.state === "uncertain").length}{" "}{tr("failed attempts")}</button></div>)}
        <div className="takes">
          {history.map((j) => (
            <div key={j.id} className="take">
              <div className="take-top"><JobChip job={j} /><span className="dim num">{PROVIDER_NAME[j.provider]} · {shortModel(j.model)}</span></div>
              {j.error_kind && <span className={`err-kind ${j.error_kind}`}>{ERROR_LABEL[j.error_kind] ?? j.error_kind}</span>}
              {j.error && <div className="take-err">{j.error}</div>}
              {j.state === "ready" && j.review?.reviewed && (
                <div className={`take-err ${needsAttention(j) ? "warn" : ""}`}>
                  {j.review.accepted ? tr("Kept by you. ") : ""}{reviewSummary(j.review)}
                  {needsAttention(j) && <ul className="ri-issues">{(j.review.issues ?? []).map((i, k) => <li key={k}>{i.detail}</li>)}</ul>}
                </div>)}
              {j.state === "ready" && shot.revised && j.created < shot.revised && j.kind !== "lipsync" &&
                <div className="take-err" style={{ color: "var(--warning)" }}>{tr("Direction changed after this take. Render a new take to see it.")}</div>}
              {j.state === "ready" && j.look && j.look !== lookId &&
                <div className="take-err" style={{ color: "var(--warning)" }}>{tr("Rendered in an earlier look. Render a new take to match.")}</div>}
              {j.cost != null && <div className="dim num">{tr("Cost:")}{" "}{j.cost} {j.cost_unit ?? ""}</div>}
              {j.kind === "lipsync" && <div className="dim">{tr("Lip-synced version")}</div>}
              {j.state === "ready" && j.kind !== "lipsync" && keys[provider as keyof KeyStatus] && (keys.fal || keys.kie) && (
                <div className="take-actions">
                  <button className="btn small ghost" onClick={() => setLipFor(j)}>{tr("Lip-sync this take…")}</button>
                </div>)}
              {(j.state === "failed" || j.state === "uncertain") && (
                <div className="take-actions">
                  {j.provider_job_id && <button className="btn small" title={tr("The service already has this render: ask for the result again (no charge)")}
                                                 onClick={() => resolve(j, "recheck")}>{tr("Check again (no charge)")}</button>}
                  <button className="btn small" onClick={() => resolve(j, "retry")}>{j.state === "uncertain" ? tr("Send again") : tr("Retry")}</button>
                  <button className="btn ghost small" onClick={() => resolve(j, "dismiss")}>{tr("Dismiss")}</button>
                </div>
              )}
            </div>
          ))}
        </div>
        </details>
      )}

      {lipFor && <ConfirmRender count={1} seconds={0} provider={lipProvider} kind="lipsync"
                                model={`${AUTO_LIPSYNC_MODEL[lipProvider]} · re-syncs the mouth to the isolated vocal under this shot`}
                                dir={dir} shots={[shot.id]} modelId={AUTO_LIPSYNC_MODEL[lipProvider]}
                                onCancel={() => setLipFor(null)} onConfirm={lipsync} />}
      {confirm && <ConfirmRender overrides={effPins} count={1} seconds={Number(auto[manifest?.roles.duration ?? "duration"] ?? 0)}
                                 provider={provider} model={modelTitle} onCancel={() => setConfirm(false)} onConfirm={send}
                                 dir={dir} shots={[shot.id]} modelId={model} />}
    </div>
  );
}

const shortModel = (m: string) => m.split("/").slice(-2).join("/");

/** Every input the model exposes, generated from its manifest. Auto values come from the Shot Contract. */
const GROUPS: [string, (f: ManifestInput, role?: string) => boolean][] = [
  ["Prompt", (_f, r) => r === "prompt" || r === "negative_prompt"],
  ["References", (f) => mediaKind(f) !== null],
  [tr("Format & quality"), (f, r) => ["duration", "aspect_ratio", "resolution"].includes(r ?? "") || /fps|frame_rate|quality|bitrate|codec|size/.test(f.name)],
  [tr("Motion & camera"), (f) => /camera|motion|movement|strength|dynamic/.test(f.name)],
  [tr("Everything else"), () => true],
];

function ModelInputs({ dir, manifest, auto, pins, setPins }: {
  dir: string; manifest: Manifest; auto: Record<string, unknown>; pins: Record<string, unknown>; setPins: (p: Record<string, unknown>) => void;
}) {
  const roleOf = useMemo(() => Object.fromEntries(Object.entries(manifest.roles).map(([r, f]) => [f, r])), [manifest]);
  const pin = (name: string, v: unknown) => setPins({ ...pins, [name]: v });
  const unpin = (name: string) => { const n = { ...pins }; delete n[name]; setPins(n); };
  const grouped = GROUPS.map(([g]) => [g, [] as ManifestInput[]] as const);
  for (const f of manifest.inputs) grouped[GROUPS.findIndex(([, t]) => t(f, roleOf[f.name]))][1].push(f);
  return (
    <div className="model-inputs">
      {grouped.filter(([, list]) => list.length).map(([g, list]) => <div key={g} className="mi-group"><h5>{g}</h5>
      {list.map((f) => {
        const pinned = f.name in pins;
        const value = pinned ? pins[f.name] : auto[f.name] ?? f.default;
        const origin = pinned ? "Pinned" : f.name in auto ? "Auto" : f.default !== null && f.default !== undefined ? "Default" : "Unset";
        return (
          <div key={f.name} className={`mi ${pinned ? "pinned" : ""}`}>
            <div className="mi-head">
              <span className="mi-name" title={f.description}>{f.name}{f.required && " *"}</span>
              {roleOf[f.name] && <span className="mi-role">{roleOf[f.name].replace("_", " ")}</span>}
              <span className={`mi-origin ${origin.toLowerCase()}`}>{origin}</span>
              {pinned && <button className="link" onClick={() => unpin(f.name)}>{tr("Reset")}</button>}
            </div>
            {mediaKind(f) ? <MediaInput dir={dir} kind={mediaKind(f)!} multiple={f.type === "array"} value={value} max={f.max_items}
                                        onChange={(v) => pin(f.name, v)} />
              : <InputWidget f={f} value={value} onChange={(v) => pin(f.name, v)} />}
            {f.description && <div className="mi-desc">{f.description.length > 160 ? f.description.slice(0, 157) + "…" : f.description}</div>}
          </div>
        );
      })}</div>)}
    </div>
  );
}

function InputWidget({ f, value, onChange }: { f: ManifestInput; value: unknown; onChange: (v: unknown) => void }) {
  if (f.enum?.length) {
    return <select className="text-input" value={String(value ?? "")} onChange={(e) => {
      const raw = f.enum!.find((x) => String(x) === e.target.value);
      onChange(raw);
    }}>{f.enum.map((o) => <option key={String(o)} value={String(o)}>{String(o)}</option>)}</select>;
  }
  if (f.type === "boolean") {
    return <label className="toggle"><input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
      <span>{value ? tr("On") : tr("Off")}</span></label>;
  }
  if (f.type === "integer" || f.type === "number") {
    return <input className="text-input" type="number" value={value === null || value === undefined ? "" : String(value)}
                  min={f.minimum ?? undefined} max={f.maximum ?? undefined}
                  onChange={(e) => onChange(e.target.value === "" ? null : f.type === "integer" ? parseInt(e.target.value) : parseFloat(e.target.value))} />;
  }
  if (f.type === "array") {
    const list = Array.isArray(value) ? value.map(String) : [];
    return <textarea className="text-input mono" rows={Math.max(2, list.length)} placeholder={tr("One URL per line")}
                     value={list.join("\n")} onChange={(e) => onChange(e.target.value.split("\n").map((x) => x.trim()).filter(Boolean))} />;
  }
  const long = f.name.includes("prompt");
  return long
    ? <textarea className="text-input" rows={6} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
    : <input className="text-input" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
}

// ---------------------------------------------------------------- confirmation

/** Said wherever keyframes are priced: the engine re-makes one that fails its check (stills.after_still), and that is billed too. */
export const REMAKE_NOTE = tr("With the AI keyframe check on, a still that fails it is made again once and billed again, so this can cost up to twice as much. You can switch this off in the project settings, under Failed keyframe.");

export function ConfirmRender({ count, seconds, provider, model, onCancel, onConfirm, onTestFirst, dir, shots, modelId, kind = "video", overrides }: {
  count: number; seconds: number; provider: string; model: string; onCancel: () => void; onConfirm: () => void;
  onTestFirst?: () => void;      // given: offers to render one shot first, to see the look before paying for the rest
  dir?: string; shots?: string[]; modelId?: string | null; kind?: "video" | "image" | "lipsync"; overrides?: Record<string, unknown>;
}) {
  const [est, setEst] = useState<Estimate | null>(null);
  const [estErr, setEstErr] = useState(false);
  const [fixFirst, setFixFirst] = useState<{ title: string; shots: string[] }[]>([]);      // what the free check says must be fixed before money is spent
  useEffect(() => {
    if (!dir || kind !== "video") return;
    let live = true;
    api.checkup(dir).then((r) => { if (live) setFixFirst(r.items.filter((i) => i.level === "fix").map((i) => ({ title: i.title, shots: i.shots }))); }).catch(() => {});
    return () => { live = false; };
  }, [dir, kind]);
  useEffect(() => {
    if (!dir || !shots?.length) return;
    api.renderEstimate(dir, shots, provider, modelId ?? null, kind, overrides).then(setEst).catch(() => setEstErr(true));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dir, shots, provider, modelId, kind, JSON.stringify(overrides ?? null)]);
  const big = (est?.usd ?? 0) >= 25;
  return (
    <Sheet onDismiss={onCancel} label={tr("Confirm render")} style={{ width: "min(500px, calc(100vw - 32px))" }}>
        <h2>{kind === "lipsync" ? tr("Lip-sync this take?") : kind === "image" ? tr("Make a keyframe?") : `Render ${count === 1 ? tr("this shot") : `${count} shots`}?`}</h2>
        <p className="sub">
          {PROVIDER_NAME[provider]} · {model}<br />
          {count === 1 && seconds ? tr("{seconds} s of video, trimmed to the beat in the edit.", { seconds: seconds }) : ""}
        </p>
        <div className={`cost ${big ? "big" : ""}`}>
          {!dir ? <div className="dim">{tr("The price could not be worked out here.")}</div> : est ? (
            est.usd != null ? <>
              <div className="cost-n num">≈ ${est.usd.toFixed(2)}</div>
              <div className="dim">{count > 1 ? tr("about ${n} per shot · ", { n: (est.usd / count).toFixed(2) }) : ""}{est.basis}</div>
              {est.lipsync_shots ? <div className="dim">{tr("Includes a dedicated lip-sync pass for")}{" "}{est.lipsync_shots === 1 && count === 1 ? tr("this singing close-up")
                : tr("{lipsync_shots} singing close-up{n}", { lipsync_shots: est.lipsync_shots, n: est.lipsync_shots > 1 ? "s" : "" })}.</div> : null}
            </> : <>
              <div className="cost-n">{provider === "kie" ? tr("Billed in Kie credits") : provider === "google" ? tr("Billed by Google") : tr("Price not published")}</div>
              <div className="dim">{est.basis}{est.kie_credits != null ? tr(" Balance: {n} credits.", { n: est.kie_credits.toLocaleString() }) : ""}</div>
            </>
          ) : estErr ? <div className="dim">{tr("Couldn't fetch the price right now.")}</div> : <div className="dim">{tr("Checking price…")}</div>}
        </div>
        {est?.native_blocked?.length ? <p className="error-text" role="alert">{tr("This model makes no sound, and")}{" "}{est.native_blocked.length === 1 ? tr("a shot") : tr("{n} shots", { n: est.native_blocked.length })}{" "}{tr("here")}
          {" "}{tr("need")}{est.native_blocked.length === 1 ? "s" : ""}{" "}{tr("it: this scene's dialogue is spoken by the video model. Choose a model that makes sound (for example Veo 3.1 or Kling 2.6), or turn native dialogue off in the scene's dialogue.")}</p> : est?.native_note ? <p className="fr-note warn">{est.native_note}</p> : null}
        {est?.rough_note ? <p className="fr-note warn">{est.rough_note}</p> : null}
        {kind === "lipsync" && est?.lip_notes?.map((n) => <p key={n} className="fr-note warn" role="alert">{n}</p>)}
        {fixFirst.length > 0 && <div className="fr-note warn" role="alert"><b>{tr("The free check found")}{" "}{fixFirst.length === 1 ? tr("something") : tr("{n} things", { n: fixFirst.length })}{" "}{tr("to fix before you spend:")}</b>
          <ul>{fixFirst.map((f) => <li key={f.title}>{f.title}{f.shots.length ? ` (${f.shots.slice(0, 4).join(", ")}${f.shots.length > 4 ? "…" : ""})` : ""}</li>)}</ul>
          {tr("Close this and press")}{" "}<b>{tr("Check")}</b>{" "}{tr("to see where each is dealt with, or render anyway.")}</div>}
        {kind === "video" && dir && !!shots?.length && <LookCheck quiet dir={dir} shots={shots} signature={shots.join("|")} />}
        {kind === "video" && est?.unheard_shots?.length ? <p className="fr-note warn" role="alert"><b>
          {est.unheard_shots.length === 1 ? tr("{n} has someone singing", { n: est.unheard_shots[0] }) : tr("{n} of these shots have someone singing", { n: est.unheard_shots.length })}{tr(", and this model never hears the song.")}</b>{" "}
          {tr("The mouth will not match the words. Choose a model that takes audio, or run")}{" "}<i>{tr("Lip-sync this take")}</i>{" "}{tr("afterwards (billed separately).")}</p> : null}
        {est?.waste_note && <p className="fr-note warn">{est.waste_note}{est.wasted_usd ? tr(" About ${n} of this price is for footage that will not appear.", { n: est.wasted_usd.toFixed(2) }) : ""}</p>}
        <p className="dim" style={{ marginTop: 10 }}>{PROVIDER_NAME[provider]}{" "}{tr("bills your account.")}{" "}{kind === "image" && provider !== "comfyui" ? REMAKE_NOTE
          : tr("PULSEFRAME sends each shot once and never re-sends a render automatically.")}</p>
        <div className="sheet-actions">
          <button className="btn ghost" onClick={onCancel}>{tr("Cancel")}</button>
          {onTestFirst && count > 1 && <button className="btn" onClick={onTestFirst} title={tr("Render one shot, look at it, then decide about the rest")}>{tr("Test one shot first")}</button>}
          <button className="btn primary" onClick={onConfirm} autoFocus={!big} disabled={!!est?.native_blocked?.length}>
            {fixFirst.length > 0 ? tr("Render anyway") : est?.usd != null ? tr("Render · ≈ ${n}", { n: est.usd.toFixed(2) }) : tr("Render")}</button>
        </div>
      </Sheet>
  );
}
