import { t as tr } from "./i18n";
import { FinalPrompt } from "./FinalPrompt";
import { useEffect, useRef, useState } from "react";
import { api, AUTO_IMAGE_MODEL, errorText, type CatalogItem, type Job, type KeyStatus, type Manifest, type Shot } from "./api";
import { useRouting } from "./Routing";
import { ModelPicker } from "./ModelPicker";
import { openUpscale } from "./UpscaleSheet";
import { LockOverride } from "./LockOverride";
import { OldPictures } from "./OldPictures";
import { ACTIVE_STATES, ConfirmRender, defaultProvider, PROVIDER_NAME } from "./Render";
import { Cta, DockBar, DockSlot, PanelHead, Pill, priceLabel, useEstimate } from "./Dock";
import { detailField, FormatRow, sizesOf } from "./FormatRow";
import { saveFrame, sentShape } from "./frame";
import * as I from "./icons";
import { HandFix } from "./HandFix";
import { Nb3Tools } from "./Nb3Tools";
import { CompareSlider } from "./CompareSlider";

/**
 * Keyframe first: a still of the shot (cheap, fast) that the user approves before paying for video.
 * The approved still becomes the video's first frame or lead reference, which keeps characters and
 * composition consistent. The main action lives in the inspector's pinned bar, next to the choices that shape it.
 */
const FIXES = ["No floating or disembodied hands", "Hands hold the prop naturally", "Correct number of fingers", "Keep the exact outfit", "No extra people", "No text or logos"];

export function KeyframePanel({ dir, shot, plan, jobs, keys, director, approved, onJobs, onApproved, onSettings, aspect = "21 / 9", frame = "16:9", quality = "standard", onNext }: {
  dir: string; shot: Shot; plan: string; jobs: Job[]; keys: KeyStatus; director: boolean; aspect?: string; frame?: string; quality?: string;
  approved: string | null; onJobs: (j: Job[]) => void; onApproved: (ref: string | null) => void; onSettings: () => void; onNext?: () => void;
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
  const [catalogError, setCatalogError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [fixHand, setFixHand] = useState(false);              // Fix a hand: redraw only the marked part of the approved keyframe
  const [nb3, setNb3] = useState(false);
  const [error, setError] = useState("");
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [auto, setAuto] = useState<Record<string, unknown>>({});
  const [pins, setPins] = useState<Record<string, unknown>>({});
  const [fix, setFix] = useState("");
  const fixRef = useRef<HTMLDivElement>(null);
  const stills = jobs.filter((j) => j.shot_id === shot.id && j.kind === "image" && j.state !== "dismissed")
    .sort((a, b) => b.created - a.created);
  const busy = stills.some((j) => ACTIVE_STATES.includes(j.state));
  const [picked, setPicked] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState(false);
  const [checking, setChecking] = useState(false);
  const checkAgain = async (id: string) => {
    setChecking(true); setError("");
    try { const c = await api.checkStill(dir, id); onJobs(jobs.map((j) => (j.id === id ? { ...j, still_check: c } : j))); } catch (e) { setError(errorText(e)); } finally { setChecking(false); }
  };
  const [compare, setCompare] = useState(false);
  useEffect(() => { setPicked(null); setLightbox(false); setCompare(false); setPins({}); setFix(""); }, [shot.id]);
  // show the chosen version; otherwise the approved one; otherwise the newest finished
  const shownJob = stills.find((j) => j.id === picked)
    ?? stills.find((j) => j.output && `project:${j.output}` === approved)
    ?? stills.find((j) => j.state === "ready") ?? stills[0];
  const shownRef = shownJob?.output ? `project:${shownJob.output}` : null;
  const ready = !!shownJob?.output && shownJob.state === "ready";
  const inUse = ready && shownRef === approved;
  const canCompare = ready && !!approved && !!shownRef && shownRef !== approved;       // a version that is not the one in use: look at it against the one in use
  const comparing = canCompare && compare;

  useEffect(() => { setCatalogError(""); if (director) api.renderCatalog(provider, "image").then(setCatalog).catch((e) => { setCatalog([]); setCatalogError(errorText(e)); }); }, [director, provider]);
  // What would be asked of the model (free; nothing is uploaded), so the shape and the choices can be shown beside the button.
  const [saved, setSaved] = useState(0);                      // a new project default: ask again what would be sent and what it costs
  const [settled, setSettled] = useState(pins);
  useEffect(() => { const t = setTimeout(() => setSettled(pins), 400); return () => clearTimeout(t); }, [pins]);
  useEffect(() => {
    let live = true;
    api.renderPreview(dir, shot.id, provider, model, settled, "image")
      .then((r) => { if (live) { setManifest(r.manifest); setAuto(r.payload); } })
      .catch(() => { if (live) { setManifest(null); setAuto({}); } });
    return () => { live = false; };
  }, [dir, shot.id, provider, model, settled, frame, quality, saved]);
  const est = useEstimate(dir, [shot.id], provider, model, "image", [frame, quality, saved], pins);

  const make = async () => {
    setConfirm(false); setError("");
    try { onJobs(await api.queueRender(dir, [shot.id], provider, model, pins, fix.trim() ? [fix.trim()] : [], "image")); setFix(""); } catch (e) { setError(errorText(e)); }
  };
  const approve = async (ref: string | null) => {
    try { await api.setKeyframe(dir, plan, shot.id, ref); onApproved(ref); } catch (e) { setError(errorText(e)); }
  };
  const hasKey = keys[provider as keyof KeyStatus];
  const shape = sentShape(manifest, { ...auto, ...pins });
  const price = priceLabel(est);
  const again = fix.trim() ? tr("Fix and remake") : null;
  const modelName = manifest?.title ?? model.split("/").slice(-1)[0];
  const detail = detailField(manifest);
  const sharpest = detail ? sizesOf(detail).slice(-1)[0] : "";
  const madeAt = String((detail && shownJob?.payload?.[detail.name]) ?? "1K");

  return (
    <div className="kf-panel">
      <PanelHead icon={<I.ImageIcon size={18} />} title={tr("Keyframe")} tag={inUse ? tr("In use") : undefined}
                 hint={tr("Step 1: make a still of this shot and approve it. The video then starts from it, so faces and wardrobe stay put.")} />
      <OldPictures dir={dir} shotId={shot.id} refresh={`${approved ?? ""}|${jobs.length}`} onChanged={() => setSaved((n) => n + 1)} />
      {ready ? (
        <div className={`kf-hero ${inUse ? "approved" : ""}`}>
          {comparing && <CompareSlider before={api.mediaUrl(`${dir}/${approved!.replace(/^project:/, "")}`)} after={api.mediaUrl(`${dir}/${shownJob!.output}`)}
                                       beforeLabel={tr("In use")} afterLabel={tr("This version")} aspect={aspect} alt={tr("Keyframe for {id}", { id: shot.id })} />}
          {!comparing && <button className="kf-hero-img" onClick={() => setLightbox(true)} title={tr("Open full size")} style={{ aspectRatio: aspect }}>
            <img src={api.mediaUrl(`${dir}/${shownJob!.output}`)} alt={tr("Keyframe for {id}", { id: shot.id })}
                 onError={(e) => { const el = e.currentTarget; el.replaceWith(Object.assign(document.createElement("span"),
                   { className: "img-missing", textContent: tr("Image file missing from the project folder") })); }} />
            {inUse && <span className="kf-badge inuse"><I.Check size={12} />{" "}{tr("In use")}</span>}
            <CheckBadge job={shownJob!} />
          </button>}
          {shownJob!.still_check && checkNotes(shownJob!.still_check).details.length > 0 && <div className="kf-check-detail"><I.Alert size={13} />
            <span>{checkNotes(shownJob!.still_check).state === "look" ? tr("Worth a look before animating: ") : ""}{checkNotes(shownJob!.still_check).details.join(" ")}</span></div>}
          {hasKey && !busy && shownJob!.still_check?.ok === false && shownJob!.still_check.fix && <button className="link kf-again"
            onClick={() => { setFix(shownJob!.still_check!.fix!.slice(0, 400)); setConfirm(true); }}>{tr("Make again with this correction…")}</button>}
          <div className="kf-hero-actions">
            {!busy && <button className="link" disabled={checking} onClick={() => void checkAgain(shownJob!.id)} title={tr("Have the AI brain look at this picture again, and compare it with the shot's 3D set if it has one. No new picture is made")}>{checking ? tr("Checking…") : tr("Check again")}</button>}
            <span className="dim num kf-meta">{shownJob!.model.split("/").slice(-2).join("/")}</span>
            {canCompare && <button className="link" aria-pressed={compare} onClick={() => setCompare(!compare)}
                title={tr("Slide between the keyframe in use and this version. Nothing changes until you press Use this keyframe")}>{compare ? tr("Back to this version") : tr("Compare with the one in use")}</button>}
            {inUse && approved && <button className="link" onClick={() => window.dispatchEvent(new Event("pf-open-rendering"))}
                title={tr("Make this keyframe again in another light-and-surface look. The price is shown first and the original stays")}>{tr("Re-render in another look…")}</button>}
            {inUse && approved && <button className="link" onClick={() => setFixHand(true)} title={tr("Redraw only a hand, and leave the rest of the picture alone")}>{tr("Fix a hand…")}</button>}
            {detail && !busy && hasKey && madeAt < sharpest && <button className="link" onClick={() => { setPins({ ...pins, [detail.name]: sharpest }); setConfirm(true); }}
                title={tr("Make this shot's picture again at the biggest size. It is a new picture, and you see the price first")}>{tr("Remake sharper ({sharpest})…", { sharpest: sharpest })}</button>}
            {inUse && <button className="link" onClick={() => approve(null)}>{tr("Stop using this keyframe")}</button>}
            {inUse && <button className="btn small kf-upscale" onClick={() => openUpscale({ kind: "keyframe", shot: shot.id })} title={tr("Make this keyframe sharper and larger (Topaz, Recraft…)")}><I.Sparkle size={14} />{" "}{tr("Upscale…")}</button>}
          </div>
        </div>
      ) : stills.length ? (
        <div className="kf-hero-wait" style={{ aspectRatio: aspect }}>
          {busy ? <><span className="spin" />{" "}{tr("Making still…")}</> : (stills[0].error ?? tr("No finished still yet"))}</div>
      ) : (
        <div className="kf-empty" style={{ aspectRatio: aspect }}>
          <I.ImageIcon size={30} /><b>{tr("No keyframe yet")}</b>
          <span>{tr("Choose your settings below, then press")}{" "}<em>{tr("Make keyframe")}</em>.</span>
        </div>
      )}
      {stills.length > 1 && <div className="kf-strip" role="listbox" aria-label={tr("Versions")}>
        {stills.map((j, i) => {
          const ref = j.output ? `project:${j.output}` : null;
          return (
            <button key={j.id} role="option" aria-selected={j.id === shownJob?.id} title={tr("Version {n}", { n: stills.length - i })}
                    className={`kf-thumb ${j.id === shownJob?.id ? "sel" : ""}`} onClick={() => setPicked(j.id)} disabled={j.state !== "ready"}>
              {j.state === "ready" && j.output ? <img src={api.mediaUrl(`${dir}/${j.output}`)} alt="" loading="lazy" />
                : <span className="kf-thumb-wait">{ACTIVE_STATES.includes(j.state) ? <span className="spin sm" /> : <I.Alert size={12} />}</span>}
              {ref && ref === approved && <i className="kf-dot inuse" />}
              {j.still_check?.ok === false && <i className="kf-dot bad" />}
            </button>
          );
        })}
      </div>}

      <div className="set-card">
        <div className="set-title"><I.Sliders size={14} />{" "}{tr("Settings")}</div>
        {director ? (
          <>
            <div className="seg" role="group" aria-label={tr("Image service")}>
              {(["fal", "kie", "google", "openai"] as const).map((p) => (
                <button key={p} className={provider === p ? "on" : ""} onClick={() => { setProvider(p); setModel(AUTO_IMAGE_MODEL[p]); setPins({}); }}>
                  <i className={`key-dot ${keys[p] ? "on" : ""}`} title={keys[p] ? tr("Key added") : tr("No key yet")} />{PROVIDER_NAME[p]}</button>
              ))}
            </div>
            <ModelPicker catalog={catalog} value={model} onChange={(m) => { setModel(m); setPins({}); }} label={tr("Image model")} onRefresh={async () => { setCatalog(await api.renderCatalog(provider, "image", true)); setCatalogError(""); }} />
            <div className="hint-row">{catalog.length ? tr("{n} image models", { n: catalog.length }) : catalogError || tr("Loading models…")}</div>
          </>
        ) : (
          <div className="set-line"><I.Sparkle size={14} /> <span>{PROVIDER_NAME[provider]} · {modelName} <span className="dim">{tr("(change it in Director Mode)")}</span></span></div>
        )}
        <FormatRow manifest={manifest} auto={auto} pins={pins} setPins={setPins} frame={frame} quality={quality} kind="image"
                   onFrame={(k, v) => saveFrame(dir, k, v).then(() => setSaved((n) => n + 1)).catch((e) => setError(errorText(e)))} />
      </div>

      {approved && <button type="button" className="btn ghost small" onClick={() => setNb3(true)}><I.Wand size={14} />{" "}{tr("Nano Banana 3 tools…")}</button>}
      {nb3 && approved && <Nb3Tools dir={dir} shot={shot.id} image={approved.replace(/^project:/, "")} onClose={() => setNb3(false)} onChanged={() => { window.dispatchEvent(new Event("pf-media-changed")); window.dispatchEvent(new Event("pf-shot-changed")); }} />}
      <div className="set-card kf-fix" ref={fixRef}>
        <div className="set-title"><I.Wand size={14} />{" "}{tr("See something wrong?")}</div>
        <p className="dim kf-fix-hint">{tr("Say what to fix and the next keyframe is told to correct it. Writing is free; you see the price before anything is made.")}</p>
        <textarea className="text-input" rows={2} maxLength={400} value={fix} onChange={(e) => setFix(e.target.value)} aria-label={tr("What should be fixed in this keyframe")}
                  placeholder={tr("e.g. the hand holds the staff properly, no floating hands")} />
        <div className="pr-ideas">{FIXES.map((t) => <button key={t} className="pr-idea" onClick={() => setFix((f) => (f.includes(t) ? f : (f.trim() ? `${f.trim().replace(/[.,]$/, "")}. ` : "") + t))}>{t}</button>)}</div>
        {fix.trim() && <p className="dim kf-fix-hint">{tr("Added to the prompt as: “Corrections from review:")}{" "}{fix.trim().replace(/\.$/, "")}.”</p>}
      </div>
      <FinalPrompt dir={dir} shot={shot.id} kind="image" provider={provider} model={model} director={director} refresh={stills.length} />
      {error && <div className="error-text">{error}</div>}
      <LockOverride dir={dir} error={error} provider={provider} model={model} onAllowed={() => { setError(""); setConfirm(true); }} />
      <DockSlot tab="keyframe">
        <DockBar chips={<>
          <Pill icon={<I.Sparkle size={12} />} title={tr("The image model")}>{PROVIDER_NAME[provider]} · {modelName}</Pill>
          {shape && <Pill icon={<I.FrameSize size={12} />} title={tr("The shape that will be asked for")}>{shape.label}</Pill>}
        </>}>
          {!hasKey ? <Cta icon={<I.Lock size={16} />} onClick={onSettings}>{tr("Add")}{" "}{PROVIDER_NAME[provider]}{" "}{tr("key")}</Cta>
            : busy ? <Cta busy onClick={() => {}} disabled>{tr("Making still…")}</Cta>
            : ready && !inUse ? <>
                <Cta icon={<I.Check size={16} />} onClick={() => approve(shownRef)}>{tr("Use this keyframe")}</Cta>
                <Cta tone="quiet" icon={<I.Refresh size={15} />} price={price} onClick={() => setConfirm(true)}>{again ?? tr("Another")}</Cta></>
            : inUse && onNext ? <>
                <Cta icon={<I.Clapper size={16} />} onClick={onNext}>{tr("Next: render the video")}</Cta>
                <Cta tone="quiet" icon={<I.Refresh size={15} />} price={price} onClick={() => setConfirm(true)}>{again ?? tr("Another")}</Cta></>
            : <Cta icon={<I.Sparkle size={16} />} price={price} onClick={() => setConfirm(true)}>{again ?? (stills.length ? tr("Make another keyframe") : tr("Make keyframe"))}</Cta>}
        </DockBar>
      </DockSlot>
      {lightbox && shownJob?.output && (
        <div className="overlay" onClick={() => setLightbox(false)}>
          <div className="kf-lightbox" onClick={(e) => e.stopPropagation()}>
            <img src={api.mediaUrl(`${dir}/${shownJob.output}`)} alt={tr("Keyframe for {id}", { id: shot.id })} />
            <div className="wiz-row" style={{ justifyContent: "space-between", marginTop: 10 }}>
              <span className="num">{shot.id}{" "}{tr("· version")}{" "}{stills.length - stills.findIndex((j) => j.id === shownJob.id)}{" "}{tr("of")}{" "}{stills.length}</span>
              <div className="wiz-row">
                <button className="btn" onClick={() => { setLightbox(false); setTimeout(() => fixRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); }}><I.Wand size={14} />{" "}{tr("Fix something…")}</button>
                {shownRef !== approved && <button className="btn primary" onClick={() => { approve(shownRef); setLightbox(false); }}>{tr("Use this keyframe")}</button>}
                <button className="btn ghost" onClick={() => setLightbox(false)}>{tr("Close")}</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {fixHand && approved && <HandFix dir={dir} shot={shot.id} image={approved.replace(/^project:/, "")} onClose={() => setFixHand(false)} />}
      {confirm && <ConfirmRender count={1} seconds={0} provider={provider} model={model} kind="image"
                                 onCancel={() => setConfirm(false)} onConfirm={make} dir={dir} shots={[shot.id]} modelId={model} overrides={pins} />}
    </div>
  );
}

const PROBLEM_NAME: Record<string, string> = { anatomy: tr("hands and body"), collage: "collage", text: tr("text on the picture"), identity: tr("wrong person"), framing: "framing", missing: tr("missing person"), artifact: "artifact", look: "style" };

/** Pure: what the keyframe check says, in words. `look` is a picture that passed but has a minor problem (soft hands) the filmmaker should see. */
export function checkNotes(c: NonNullable<Job["still_check"]>): { state: "pass" | "fail" | "look" | "unchecked"; label: string; details: string[] } {
  const problems = c.problems ?? [];
  if (c.ok === null || c.ok === undefined) return { state: "unchecked", label: tr("Not checked"), details: [] };
  if (c.ok === false) return { state: "fail", label: [...new Set(problems.map((p) => PROBLEM_NAME[p.kind] ?? p.kind))].join(", ") || tr("Check failed"), details: problems.map((p) => p.detail) };
  const minor = problems.filter((p) => p.severity === "minor");
  return minor.length ? { state: "look", label: tr("Passed · look at the {n}", { n: [...new Set(minor.map((p) => PROBLEM_NAME[p.kind] ?? p.kind))].join(", ") }), details: minor.map((p) => p.detail) } : { state: "pass", label: tr("Check passed"), details: [] };
}

/** Keyframe check result on the preview. */
function CheckBadge({ job }: { job: Job }) {
  const c = job.still_check;
  if (!c) return null;
  const n = checkNotes(c);
  if (n.state === "pass") return <span className="kf-badge pass"><I.Check size={11} /> {n.label}</span>;
  if (n.state === "look") return <span className="kf-badge pass"><I.Alert size={11} /> {n.label}</span>;
  if (n.state === "fail") return <span className="kf-badge fail"><I.Alert size={11} /> {n.label}</span>;
  return <span className="kf-badge" title={c.error}>{n.label}</span>;
}
