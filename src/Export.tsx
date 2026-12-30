import { t as tr, pluralS } from "./i18n";
import { EnhanceAdvice } from "./EnhanceAdvice";
import { EditorBridge } from "./EditorBridge";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, errorText, fmtTime, type EditorPackage, type LastFilm, type ExportResult, type GuardCheck, type GuardFinding, type ValidationReport } from "./api";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { EXPORT_FPS, EXPORT_PRESETS, cleanFileName, estimateSizeMB, exportFileName, parseSize, presetForAspect, sizeText } from "./exportPresets";
import { TakeWindowPanel } from "./TakeWindow";
import { PacingPanel } from "./Pacing";
import { CaptionsPanel } from "./Captions";
import { OverlaysPanel } from "./Overlays";
import { readFlag, writeFlag } from "./panelState";
import { PLATFORMS, QUALITIES, SOUNDS, deliveryEstimate, platformPreset, type Fit, type Quality, type SoundId } from "./deliverProfiles";
import * as I from "./icons";

const PRESETS = EXPORT_PRESETS;
const CUSTOM = "custom";

/** PRD §31: simple presets. The song is the clock; every cut lands on its frame. */
export function ExportSheet({ dir, projectAspect, shots, rendered, title, duration, onClose }: {
  dir: string; projectAspect?: string; shots: number; rendered: number; title?: string; duration?: number; onClose: () => void;
}) {
  const natural = presetForAspect(projectAspect);
  const [preset, setPreset] = useState(natural);
  const [customSize, setCustomSize] = useState("1920x1080");
  const [check, setCheck] = useState<GuardCheck | null>(null);
  const [windowOpen, setWindowOpen] = useState(false);
  const [goAnyway, setGoAnyway] = useState(false);
  const refreshCheck = () => { api.guardian(dir).then(setCheck).catch(() => {}); };
  useEffect(refreshCheck, [dir]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [progress, setProgress] = useState<{ stage: string; p: number; detail?: string } | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState("");
  const [folder, setFolderState] = useState<string | null>(savedFolder(dir));      // null: the project's own exports folder
  const [fileName, setFileName] = useState("");                                    // empty: the engine's own name
  const setFolder = (f: string | null) => { setFolderState(f); rememberFolder(dir, f); };
  const [pkg, setPkg] = useState<EditorPackage | null>(null);
  const [last, setLast] = useState<LastFilm | null>(null);                             // the film made before, so its buttons are still here next time
  useEffect(() => { Promise.resolve(api.lastFilm(dir)).then((f) => setLast(f?.path ? f : null)).catch(() => {}); }, [dir]);
  const [sending, setSending] = useState("");
  const [stems, setStemsState] = useState(() => readFlag("pf-editor-stems", true));       // the sound as separate tracks: music, vocals, dialogue
  const setStems = (v: boolean) => { setStemsState(v); writeFlag("pf-editor-stems", v); };
  const [phone, setPhoneState] = useState(() => readFlag("pf-export-phone", false));     // also a small copy for phones
  const setPhone = (v: boolean) => { setPhoneState(v); writeFlag("pf-export-phone", v); };
  const [clean, setClean] = useState(false);                                             // no text on the picture; never remembered, so a later export is not bare by surprise
  const [quality, setQuality] = useState<Quality | "">("");                              // empty: the film as it is made, no extra file
  const [sound, setSound] = useState<SoundId | "">("");                                 // empty: the quality's own sound
  const [fit, setFit] = useState<Fit>("fill");
  const [focus, setFocus] = useState(0.5);
  const [platformId, setPlatformId] = useState("");
  const [sum, setSum] = useState<null | { video: number; still: number; none: number; stale: number; major: number; minor: number }>(null);
  useEffect(() => {   // before exporting: what's in the cut, and what's still open
    Promise.all([api.golden<{ video: string[]; still: string[]; none: string[]; stale: string[] }>(dir, "status"),
                 api.supervisor<{ summary: { major: number; minor: number } }>(dir, "list").catch(() => null)])
      .then(([g, s]) => setSum({ video: g.video.length, still: g.still.length, none: g.none.length, stale: g.stale.length,
                                 major: s?.summary.major ?? 0, minor: s?.summary.minor ?? 0 })).catch(() => {});
  }, [dir]);

  useEffect(() => {
    const un = api.onEngine((e) => {
      if (e.task === "export" && e.stage) setProgress({ stage: e.stage, p: (e.progress as number) ?? 0, detail: e.detail as string });
    });
    return () => { un.then((f) => f()); };
  }, []);

  const toEditor = async (target: "premiere" | "resolve" | "aftereffects") => {
    const film = result?.path ?? last?.path;
    if (!film) return;
    setError(""); setSending(target);
    try { const r = await api.editorExport(dir, target, film, stems); setPkg(r); await revealItemInDir(r.path).catch(() => {}); }
    catch (e) { setError(errorText(e)); } finally { setSending(""); }
  };
  const run = async () => {
    setPkg(null); setError(""); setResult(null); setProgress({ stage: "starting", p: 0 });
    try {
      setResult(await api.exportProject(dir, preset === CUSTOM ? "youtube" : preset, { size: preset === CUSTOM ? `${size?.w}x${size?.h}` : undefined, force: goAnyway, folder, name: fileName, phone, quality: quality || null, audio: sound || null, fit, focus, clean }));
      refreshCheck();
    } catch (e) { setError(errorText(e)); }
    finally { setProgress(null); }
  };

  const handoff = (<>
    <div className="editor-send">
      <span className="dim">{tr("Edit it further:")}</span>
      <label className="sp-check" title={tr("Music, the singer, and every speaker's dialogue as their own audio tracks, so you can balance them yourself. The exported film's own mix is included, switched off.")}>
        <input type="checkbox" checked={stems} onChange={(e) => setStems(e.target.checked)} />{" "}{tr("separate audio tracks")}</label>
      <button className="btn sm" disabled={!!sending} onClick={() => toEditor("premiere")} title={tr("Writes one import file: a bin with this film and its shots as timelines")}>
        {sending === "premiere" ? tr("Preparing…") : tr("Send to Premiere Pro")}</button>
      <button className="btn sm" disabled={!!sending} onClick={() => toEditor("resolve")} title={tr("Writes one import file: a media pool with this film and its shots as timelines")}>
        {sending === "resolve" ? tr("Preparing…") : tr("Send to DaVinci Resolve")}</button>
      <button className="btn sm" disabled={!!sending} onClick={() => toEditor("aftereffects")} title={tr("After Effects cannot read the import file: this writes a folder with a script that builds the composition")}>
        {sending === "aftereffects" ? tr("Preparing…") : tr("Send to After Effects")}</button>
    </div>
    <EditorBridge dir={dir} film={result?.path ?? last?.path} stems={stems} />
    {pkg && <div className="editor-done">
      <div className="status-ok"><I.Check size={16} /> {pkg.target === "aftereffects" ? tr("Script and lists for {app} are ready", { app: pkg.app }) : tr("Import file for {app} is ready", { app: pkg.app })}</div>
      <div className="dim">{pkg.steps}</div>
      <div className="dim">{pkg.target === "aftereffects" ? tr("One composition with {shot_clips} shot{n} and the audio tracks", { shot_clips: pkg.shot_clips, n: pkg.shot_clips === 1 ? "" : "s" }) : pkg.sequences === 2 ? tr("Two timelines: the finished film, and {shot_clips} shot{n} laid out to re-edit", { shot_clips: pkg.shot_clips, n: pkg.shot_clips === 1 ? "" : "s" }) : tr("One timeline: the finished film")}{pkg.cutaway_clips ? tr(", with {cutaway_clips} cutaway{n} on top", { cutaway_clips: pkg.cutaway_clips, n: pkg.cutaway_clips === 1 ? "" : "s" }) : ""}.
        {pkg.missing.length > 0 ? tr(" {n} shot{n2} no take yet and {n3} left out of the shots timeline.", { n: pkg.missing.length, n2: pkg.missing.length === 1 ? " has" : "s have", n3: pkg.missing.length === 1 ? "is" : "are" }) : ""}
        {" "}{tr("The files are used where they are: keep them in place, or relink in")}{" "}{pkg.app}{" "}{tr("if you move them.")}</div>
      {!!pkg.stems?.length && <div className="dim">{tr("Audio tracks:")}{" "}{pkg.stems.map((s) => s.name.replace(/\.wav$/, "")).join(", ")}.</div>}
      {!!pkg.markers && <div className="dim">{pkg.markers}{" "}{tr("marker")}{pkg.markers === 1 ? "" : pluralS}{" "}{tr("for the song's sections and the spoken lines.")}</div>}
      {(pkg.captions || pkg.edl) && <div className="dim">{tr("Also written:")}{" "}{[pkg.captions && tr("captions (.srt)"), pkg.edl && tr("the cuts (.edl)")].filter(Boolean).join(" and ")}.</div>}
      <button className="link" onClick={() => revealItemInDir(pkg.path)}>{pkg.target === "aftereffects" ? tr("Show the script") : tr("Show the import file")}</button>
    </div>}
  </>);

  const size = parseSize(customSize);
  const withTake = check?.summary.with_take ?? rendered;       // a shot counts when it has a take the film can use, not when its latest job happened to succeed
  const draft = withTake < shots;
  const blocked = (check?.findings ?? []).filter((f) => f.level === "error");
  const summary = check?.summary;
  type Tab = "check" | "format" | "deliver" | "hand";
  const [tab, setTab] = useState<Tab>("format");
  useEffect(() => { if (result) setTab("hand"); }, [result]);                          // a film was made: what to do with it is next
  const attention = (sum ? sum.major + sum.none + sum.stale : 0) + blocked.length;
  const tabs: { id: Tab; label: string; badge?: string }[] = [
    { id: "check", label: tr("Check"), badge: attention ? String(attention) : undefined },
    { id: "format", label: tr("Format") },
    { id: "deliver", label: tr("Deliver") },
    { id: "hand", label: tr("Hand off") },
  ];
  const nowSize = preset === CUSTOM ? (size ? `${size.w}×${size.h}` : tr("custom size")) : `${PRESETS.find((x) => x.id === preset)?.label ?? ""} ${PRESETS.find((x) => x.id === preset)?.sub ?? ""}`.trim();
  const choice = `${nowSize} · ${quality ? QUALITIES.find((q) => q.id === quality)!.label : tr("as made")}${phone ? tr(" · phone copy") : ""}${clean ? tr(" · no text") : ""}`;
  const moveTab = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length].id;
    setTab(n); document.getElementById(`deliver-tab-${n}`)?.focus();
  };

  return (
    <Sheet onDismiss={progress ? undefined : onClose} label={tr("Export")}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
          <div>
            <h2>{tr("Export")}</h2>
            <p className="sub">{withTake}{" "}{tr("of")}{" "}{shots}{" "}{tr("shots have a take.")}
              {draft ? tr(" Shots without a take appear as storyboard cards, so this will be a draft cut.") : tr(" Ready for a final export.")}</p>
          </div>
          {!progress && <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>}
        </div>

        {!progress && blocked.length > 0 && !goAnyway && <div className="guard error" role="status">{tr("This film can't be made yet.")}{" "}<button className="link" onClick={() => setTab("check")}>{tr("See why")}</button></div>}
        <div className="deliver-tabs" role="tablist" aria-label={tr("Deliver your film")}>
          {tabs.map((t, i) => (
            <button key={t.id} id={`deliver-tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`deliver-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1}
                    className={`deliver-tab ${tab === t.id ? "on" : ""}`} onClick={() => setTab(t.id)} onKeyDown={(e) => moveTab(e, i)}>
              {t.label}{t.badge && <span className="deliver-badge" aria-label={tr("{badge} to look at", { badge: t.badge })}>{t.badge}</span>}
            </button>))}
        </div>
        <p className="dim deliver-choice" aria-live="polite">{choice}</p>

        <div role="tabpanel" id="deliver-panel-check" aria-labelledby="deliver-tab-check" hidden={tab !== "check"}>
        {sum && !result && <div className={`exp-sum ${sum.major || sum.none || sum.stale ? "warn" : "ok"}`}>
          <div className="exp-counts"><span><b>{sum.video}</b>{" "}{tr("video")}</span><span><b>{sum.still}</b>{" "}{tr("moving stills")}</span>
            <span><b>{sum.none}</b>{" "}{tr("storyboard cards")}</span></div>
          {(sum.major > 0 || sum.stale > 0) ? <div>{sum.major > 0 && <>{sum.major}{" "}{tr("serious finding")}{sum.major === 1 ? "" : pluralS}{" "}{tr("still open.")}{" "}</>}
            {sum.stale > 0 && <>{sum.stale === 1 ? tr("{n} video was made from an older keyframe.", { n: sum.stale }) : tr("{n} videos were made from an older keyframe.", { n: sum.stale })}{" "}</>}
            <button className="link" onClick={() => { onClose(); window.dispatchEvent(new Event("pf-open-supervisor")); }}>{tr("Review in the Supervisor")}</button>{" "}{tr("or export as it is.")}</div>
            : <div>{tr("Nothing serious is open")}{sum.minor ? tr(" ({minor} minor notes)", { minor: sum.minor }) : ""}.</div>}
        </div>}
        {check && !result && !progress && summary && (summary.unused_shots > 0 || summary.frozen_shots > 0 || blocked.length > 0) && (
          <div className={`guard ${blocked.length ? "error" : "warn"}`}>
            {blocked.length > 0 && <div><b>{tr("This film can't be made yet.")}</b><ul>{blocked.map((f, i) => <li key={i}>{f.message}</li>)}</ul>
              <label className="dim"><input type="checkbox" checked={goAnyway} onChange={(e) => setGoAnyway(e.target.checked)} />{" "}{tr("Export anyway")}</label></div>}
            {summary.unused_shots > 0 && <div>
              <b>{tr("{n} s of footage you generated won't appear.", { n: Math.round(summary.unused_s) })}</b> {summary.unused_shots === 1 ? tr("{n} shot has a take longer than the shot, and the film shows each from its first picture.", { n: summary.unused_shots }) : tr("{n} shots have a take longer than the shot, and the film shows each from its first picture.", { n: summary.unused_shots })}{" "}<button className="link" onClick={() => setWindowOpen(!windowOpen)}>{windowOpen ? tr("Hide") : tr("Choose which part to use")}</button></div>}
            {summary.frozen_shots > 0 && <div>{summary.frozen_shots === 1 ? tr("{n} shot has a take shorter than the shot, so its last picture is held for {s} s in all.", { n: summary.frozen_shots, s: summary.frozen_s.toFixed(1) }) : tr("{n} shots have a take shorter than the shot, so its last picture is held for {s} s in all.", { n: summary.frozen_shots, s: summary.frozen_s.toFixed(1) })}</div>}
            {windowOpen && <TakeWindowPanel dir={dir} rows={check.rows} onChanged={refreshCheck} />}
            {summary.not_approved > 0 && <div className="dim">{summary.not_approved}{" "}{tr("shot")}{summary.not_approved === 1 ? tr(" uses") : tr("s use")}{" "}{tr("the newest take because none was approved.")}</div>}
          </div>)}
        {!result && !progress && <PacingPanel dir={dir} onChanged={refreshCheck} />}
        {!progress && !result && <EnhanceAdvice dir={dir} />}
        </div>

        <div role="tabpanel" id="deliver-panel-format" aria-labelledby="deliver-tab-format" hidden={tab !== "format"}>
        <div className="preset-grid" role="radiogroup" aria-label={tr("Format")}>
          {PRESETS.map((p) => (
            <button key={p.id} role="radio" aria-checked={preset === p.id} className={`preset ${preset === p.id ? "on" : ""}`}
                    onClick={() => setPreset(p.id)} disabled={!!progress}>
              <span className="frame" style={{ aspectRatio: String(p.ar) }} />
              <span className="pl">{p.label}{p.id === natural && <span className="rec">{" "}{tr("· recommended")}</span>}</span>
              <span className="ps">{p.sub}</span>
              <span className="pu">{p.use}</span>
            </button>
          ))}
          <button role="radio" aria-checked={preset === CUSTOM} className={`preset ${preset === CUSTOM ? "on" : ""}`} onClick={() => setPreset(CUSTOM)} disabled={!!progress}>
            <span className="frame" style={{ aspectRatio: String(size ? size.w / size.h : 16 / 9) }} />
            <span className="pl">{tr("Custom size")}</span>
            <span className="ps">{size ? `${size.w}×${size.h}` : tr("width × height")}</span>
            <span className="pu">{tr("Any size from 160 to 7680 pixels")}</span>
          </button>
        </div>
        {preset === CUSTOM && <div className="custom-size"><label htmlFor="custom-size">{tr("Size")}</label>
          <input id="custom-size" className="text-input" value={customSize} onChange={(e) => setCustomSize(e.target.value)} aria-invalid={!size} placeholder="1920x1080" disabled={!!progress} />
          <span className="dim">{size ? tr("Shots are cropped to fill this shape.") : tr("Use width x height, each between 160 and 7680.")}</span></div>}
        {!progress && <CaptionsPanel dir={dir} />}
        {!progress && <OverlaysPanel dir={dir} />}
        {preset !== natural && preset !== CUSTOM && <p className="dim" style={{ marginTop: 10 }}>{tr("Shots are framed for")}{" "}{projectAspect ?? "16:9"}{tr("; this format crops them to fill the frame.")}</p>}
            {!progress && !result && preset !== natural && <div className="deliver-fit" role="radiogroup" aria-label={tr("When the shape is different")}>
              <span className="dim">{tr("Shots are framed for")}{" "}{projectAspect ?? "16:9"}{tr(". For this shape:")}</span>
              <label className="sp-check"><input type="radio" name="deliver-fit" checked={fit === "fill"} onChange={() => setFit("fill")} />{" "}{tr("Crop to fill the frame")}</label>
              <label className="sp-check"><input type="radio" name="deliver-fit" checked={fit === "blur"} onChange={() => setFit("blur")} />{" "}{tr("Keep the whole picture over a blurred copy")}</label>
              {fit === "fill" && <label className="sp-check">{tr("Crop sits")}{" "}<input type="range" min={0} max={1} step={0.05} value={focus} onChange={(e) => setFocus(parseFloat(e.target.value))} aria-label={tr("Where the crop sits, left to right")} /> {focus < 0.4 ? tr("left") : focus > 0.6 ? tr("right") : tr("centre")}</label>}
            </div>}
        </div>

        <div role="tabpanel" id="deliver-panel-deliver" aria-labelledby="deliver-tab-deliver" hidden={tab !== "deliver"}>
        {!progress && !result && <OutputDetails dir={dir} title={title} duration={duration} draft={draft}
          preset={preset === CUSTOM ? null : PRESETS.find((p) => p.id === preset) ?? null} size={preset === CUSTOM ? size : null}
          folder={folder} onFolder={setFolder} name={fileName} onName={setFileName} />}
        {!progress && !result && <div className="exp-block"><h3 className="exp-h">{tr("Quality, sound and where it is going")}</h3>
          <div className="exp-deliver">
            <label className="dim" htmlFor="deliver-platform">{tr("Made for")}</label>
            <select id="deliver-platform" className="text-input" value={platformId} onChange={(e) => {
              const id = e.target.value; setPlatformId(id);
              const p = PLATFORMS.find((x) => x.id === id);
              if (p) { setPreset(platformPreset(p.preset, natural)); setQuality(p.quality); }
            }}>
              <option value="">{tr("Choose a place (optional)")}</option>
              {PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            {platformId && <p className="dim">{PLATFORMS.find((p) => p.id === platformId)!.note}{" "}{tr("These are common settings, not a promise: check the site's current upload rules.")}</p>}
            <div className="deliver-q" role="radiogroup" aria-label={tr("Quality")}>
              {[{ id: "", label: tr("As made"), use: tr("The film as it is, with no extra file") }, ...QUALITIES].map((q) => (
                <button key={q.id} role="radio" aria-checked={quality === q.id} className={`preset ${quality === q.id ? "on" : ""}`} onClick={() => setQuality(q.id as Quality | "")}>
                  <span className="pl">{q.label}</span><span className="pu">{q.use}</span>
                </button>))}
            </div>
            {quality && <>
              <label className="dim" htmlFor="deliver-sound">{tr("Sound")}</label>
              <select id="deliver-sound" className="text-input" value={sound} onChange={(e) => setSound(e.target.value as SoundId | "")}>
                <option value="">{tr("The quality's own (")}{SOUNDS.find((s) => s.id === QUALITIES.find((q) => q.id === quality)!.audio)!.label})</option>
                {SOUNDS.map((s) => <option key={s.id} value={s.id}>{s.label}{s.needsMov ? tr(" (in a .mov file)") : ""}</option>)}
              </select>
              <p className="dim">{tr("Your music is never levelled, compressed or limited, and the sound's quality does not change with the picture's. It is made from the soundtrack itself, not from a copy of a copy.")}</p>
              {size || preset !== CUSTOM ? (() => { const dim = preset === CUSTOM ? size! : PRESETS.find((p) => p.id === preset)!; const e = deliveryEstimate(dim.w, dim.h, duration ?? 0, quality, sound || undefined);
                return <p className="deliver-est">{e.video} · {e.sound} · .{e.container} · {dim.w}×{dim.h}{" "}{tr("at 24 frames a second")}{duration ? tr(" · {n} (a rough guess)", { n: sizeText({ low: e.low, high: e.high }) }) : ""}</p>; })() : null}
            </>}
          </div>
        </div>}
        {!progress && !result && <label className="sp-check exp-phone" title={tr("Leaves out titles, on-screen text and captions on the picture. The captions file (.srt) is still written, and your text stays as it is in the project.")}>
          <input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} />{" "}{tr("No text on the picture (for editing elsewhere)")}</label>}
        {!progress && !result && <label className="sp-check exp-phone"><input type="checkbox" checked={phone} onChange={(e) => setPhone(e.target.checked)} />{" "}{tr("Also make a small copy for phones (easy to download or send)")}</label>}
        </div>

        <div role="tabpanel" id="deliver-panel-hand" aria-labelledby="deliver-tab-hand" hidden={tab !== "hand"}>
          {!result && !last && <p className="dim">{tr("Nothing to hand off yet. Make the film first: then it can go to Premiere Pro, DaVinci Resolve, After Effects, or an open timeline or portable package.")}</p>}
        {last && !result && !progress && <section className="export-done exp-last" aria-label={tr("Your last film")}>
          <div><b>{tr("Your last film")}</b> <span className="dim">{tr("made {n}", { n: new Date(last.made_at * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) })}</span></div>
          <div className="dim" style={{ wordBreak: "break-all" }}>{last.name} <button className="link" onClick={() => revealItemInDir(last.path)}>{tr("Show in folder")}</button></div>
          {handoff}
        </section>}
        {result && (
          <div className="export-done">
            <div className="status-ok"><I.Check size={16} />{" "}{tr("Exported")}{" "}{result.draft ? tr("draft ") : ""}— {result.width}×{result.height}, {result.fps}{" "}{tr("fps,")}{" "}{fmtTime(result.duration)}</div>
            <div className="dim" style={{ wordBreak: "break-all", marginTop: 6 }}>{result.path}</div>
            {result.delivery && <div className="dim" style={{ wordBreak: "break-all" }}>{result.delivery.quality}{" "}{tr("file")}{result.delivery.same_as_film ? tr(" (the film itself, not encoded again)") : ""}: {result.delivery.path}<br />
              {result.delivery.info.video} · {result.delivery.audio}{result.delivery.audio_from ? tr(", from {audio_from}", { audio_from: result.delivery.audio_from }) : ""}{result.delivery.info.audio_hz ? ` · ${result.delivery.info.audio_hz / 1000} kHz` : ""} · {Math.max(1, Math.round(result.delivery.info.bytes / 1e6))}{" "}{tr("MB")}</div>}
            {result.delivery_error && <div className="error-text">{tr("The {quality} file wasn't made: {delivery_error} The film itself is fine.", { quality: quality, delivery_error: result.delivery_error })}</div>}
            {result.phone && <div className="dim" style={{ wordBreak: "break-all" }}>{tr("Phone copy (")}{Math.max(1, Math.round((result.phone_bytes ?? 0) / 1e6))}{" "}{tr("MB):")}{" "}{result.phone}</div>}
            {result.phone_error && <div className="error-text">{tr("The phone copy wasn't made: {phone_error} The film itself is fine.", { phone_error: result.phone_error })}</div>}
            {result.validation ? <ValidationResult v={result.validation} /> : result.guardian && <GuardResult g={result.guardian} />}
            {result.loudness && <div className="dim" title={tr("Integrated loudness of the whole film in LUFS, its loudness range in LU, and its highest peak")}>
              {tr("Loudness")}{" "}{result.loudness.lufs}{" "}{tr("LUFS")}{result.loudness.true_peak_db != null ? tr(", peak {true_peak_db} dB", { true_peak_db: result.loudness.true_peak_db }) : ""}.
              {result.loudness.lufs > -11 ? tr(" Louder than most streaming sites play (about -14 LUFS), so they will turn it down.") : result.loudness.lufs < -20 ? tr(" Quiet next to most films (streaming sites play at about -14 LUFS).") : tr(" Close to what streaming sites play (about -14 LUFS).")}</div>}
            {!!result.captions && <div className="dim">{tr("Lyric captions drawn")}{result.subtitles ? <>{tr("; subtitles file written:")}{" "}<span style={{ wordBreak: "break-all" }}>{result.subtitles}</span></> : "."}</div>}
            {!!result.overlays && <div className="dim">{result.overlays}{" "}{tr("on-screen text")}{result.overlays === 1 ? "" : pluralS}{" "}{tr("drawn.")}</div>}
            {!!result.overlay_skipped?.length && <div className="error-text" role="alert">{result.overlay_skipped.length === 1 ? tr("One on-screen layer was left out") : tr("{n} on-screen layers were left out", { n: result.overlay_skipped.length })}: {result.overlay_skipped.slice(0, 4).map((x) => `${x.name} (${x.why})`).join(" ")}{" "}{tr("The rest are in the film.")}</div>}
            {result.overlay_error && <div className="error-text">{tr("On-screen text wasn't added: {overlay_error} The film itself is fine.", { overlay_error: result.overlay_error })}</div>}
            {handoff}
          </div>
        )}
        </div>

        {progress && (
          <div style={{ marginTop: 18 }}>
            <div className="dim">{progress.stage === "assembling" ? tr("Assembling {n}", { n: progress.detail ?? "" }) : cap(progress.stage)}</div>
            <div className="progress"><i style={{ width: `${Math.round(progress.p * 100)}%` }} /></div>
          </div>
        )}
        {error && <div className="error-text">{error}</div>}

        <div className="sheet-actions exp-actions">
          {result && <button className="btn" onClick={() => revealItemInDir(result.path)}>{tr("Show in folder")}</button>}
          <button className="btn primary" onClick={run} disabled={!!progress || (preset === CUSTOM && !size) || (blocked.length > 0 && !goAnyway)}>{progress ? tr("Exporting…") : result ? tr("Export again") : tr("Export video")}</button>
        </div>
      </Sheet>
  );
}


const FOLDER_KEY = (dir: string) => `pf-export-folder:${dir}`;
const savedFolder = (dir: string): string | null => { try { return localStorage.getItem(FOLDER_KEY(dir)) || null; } catch { return null; } };
const rememberFolder = (dir: string, f: string | null) => { try { if (f) localStorage.setItem(FOLDER_KEY(dir), f); else localStorage.removeItem(FOLDER_KEY(dir)); } catch { /* a convenience only */ } };

/** What pressing Export will make, before it is made: where it goes (and a way to choose), what it is called (and a way to name it), how long it is and roughly how big. */
export function OutputDetails({ dir, title, duration, draft, preset, size, folder = null, onFolder, name = "", onName, disabled }: {
  dir: string; title?: string; duration?: number; draft: boolean; preset: { label: string; w: number; h: number } | null; size: { w: number; h: number } | null;
  folder?: string | null; onFolder?: (f: string | null) => void; name?: string; onName?: (n: string) => void; disabled?: boolean;
}) {
  const sep = (folder ?? dir).includes("\\") ? "\\" : "/";
  const defaultFolder = `${dir.replace(/[\\/]+$/, "")}${sep}exports`;
  const where = folder ?? defaultFolder;
  const w = preset?.w ?? size?.w, h = preset?.h ?? size?.h;
  const defaultName = exportFileName(title, preset?.label ?? "YouTube", draft);
  const clean = cleanFileName(name);
  const show = () => revealItemInDir(where).catch(() => revealItemInDir(dir)).catch(() => {});     // the folder is made by the first export: until then show the project
  const choose = async () => {
    try {
      const f = await openDialog({ directory: true, multiple: false, defaultPath: folder ?? undefined, title: tr("Where should the film be saved?") });
      if (typeof f === "string" && f) onFolder?.(f);
    } catch { /* the dialog was closed or could not open: the folder stays as it was */ }
  };
  return (
    <section className="exp-out" aria-label={tr("What will be made")}>
      <dl>
        <dt>{tr("Saved in")}</dt>
        <dd><span className="path">{where}</span>
          {onFolder && <> <button className="btn small" onClick={choose} disabled={disabled}>{tr("Choose…")}</button></>}
          {folder && onFolder && <> <button className="link" onClick={() => onFolder(null)} disabled={disabled}>{tr("Use the project's folder")}</button></>}
          {" "}<button className="link" onClick={show}>{tr("Show folder")}</button></dd>
        <dt><label htmlFor="export-name">{tr("File name")}</label></dt>
        <dd>{onName
          ? <>
              <span className="name-row"><input id="export-name" className="text-input" value={name} maxLength={120} spellCheck={false} disabled={disabled}
                onChange={(e) => onName(e.target.value)} placeholder={tr("Leave empty for the usual name")} aria-describedby="export-name-hint" /><span className="dim">{tr(".mp4")}</span></span>
              <span id="export-name-hint" className="dim name-hint">{name.trim()
                ? (clean ? (clean !== name.trim().replace(/\.mp4$/i, "") ? tr("Saved as {clean}.mp4 (some characters are not allowed in file names). ", { clean }) : "") + tr("If a file with this name is already there, a number is added; nothing is replaced.")
                  : tr("Nothing usable here: use letters, numbers, spaces, - _ ( )"))
                : tr("Usually: {defaultName} (date and time are added when it is made)", { defaultName: defaultName })}</span>
            </>
          : <><span className="path">{defaultName}</span><span className="dim">{" "}{tr("(date and time are added when it is made)")}</span></>}</dd>
        <dt>{tr("Length")}</dt>
        <dd>{duration ? tr("{n} · the length of your song · {EXPORT_FPS} frames a second", { n: fmtTime(duration).slice(0, -3), EXPORT_FPS: EXPORT_FPS }) : tr("The length of your song")}</dd>
        <dt>{tr("Size")}</dt>
        <dd>{w && h ? <>{w}×{h} · {duration ? tr("{n} (a rough guess)", { n: sizeText(estimateSizeMB(w, h, duration)) }) : tr("depends on the length")}</> : tr("Choose a valid size above")}</dd>
      </dl>
    </section>
  );
}

const MARK = { pass: "✓", warn: "!", fail: "✕", skip: "–" } as const;
/** The export validator's eight checks: one sentence when all is well, the checks that need a look first, every check's detail behind a click. */
export function ValidationResult({ v }: { v: ValidationReport }) {
  const [open, setOpen] = useState(false);
  const order = { fail: 0, warn: 1, skip: 2, pass: 3 } as const;
  const checks = [...v.checks].sort((a, b) => order[a.status] - order[b.status]);
  const bad = v.status !== "pass";
  return (
    <div className={`guard ${v.status === "fail" ? "error" : bad ? "warn" : ""}`} role={v.status === "fail" ? "alert" : undefined}>
      <b>{v.status === "fail" ? tr("The finished film does not match the plan.") : bad ? tr("The film is made; a few things to look at.") : tr("Checked: the film matches the plan.")}</b>
      <div className="dim">{v.summary}{v.lost_s ? tr(" {n} s of generated footage is left out.", { n: Math.round(v.lost_s) }) : ""}</div>
      <button className="link" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? tr("Hide the checks") : tr("Show the checks")}</button>
      {open && <ul className="val-checks">{checks.map((c) => (
        <li key={c.id} className={`val-${c.status}`}><span aria-label={c.status}>{MARK[c.status]}</span> <b>{c.title}.</b> {c.summary}
          {c.status !== "pass" && c.details.length > 0 && <div className="dim">{c.details.slice(0, 6).map((d) => String(d.shot ?? "")).filter(Boolean).join(", ")}{c.details.length > 6 ? tr(" and {n} more", { n: c.details.length - 6 }) : ""}</div>}
        </li>))}</ul>}
      {v.report && <div className="dim" style={{ wordBreak: "break-all" }}>{tr("Report: {report}", { report: v.report })}</div>}
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const SKIP_IN_RESULT = new Set(["footage_unused", "not_approved", "no_take"]);       // these were shown before exporting
/** What the Export Guardian found in the finished film. */
function GuardResult({ g }: { g: NonNullable<ExportResult["guardian"]> }) {
  const found: GuardFinding[] = g.findings.filter((f) => !SKIP_IN_RESULT.has(f.code) && f.level !== "info");
  const bad = g.level === "error";
  return (
    <div className={`guard ${bad ? "error" : found.length ? "warn" : ""}`} role={bad ? "alert" : undefined}>
      {bad ? <b>{tr("The finished film does not match the plan.")}</b> : found.length ? <b>{tr("The film is made; a few things to look at.")}</b>
        : <b>{tr("Checked:")}{" "}{g.checked_shots ?? 0}{" "}{tr("shots show the footage the plan promised, and nothing is missing.")}</b>}
      {found.length > 0 && <ul>{found.slice(0, 8).map((f, i) => <li key={i}>{f.message}</li>)}{found.length > 8 && <li>{tr("…and")}{" "}{found.length - 8}{" "}{tr("more in the report.")}</li>}</ul>}
      {!!g.unused_s && g.unused_s > 0 && <div className="dim">{Math.round(g.unused_s)}{" "}{tr("s of generated footage was left out of")}{" "}{g.unused_shots}{" "}{tr("shot")}{g.unused_shots === 1 ? "" : pluralS}.</div>}
      {g.report && <div className="dim" style={{ wordBreak: "break-all" }}>{tr("Report: {report}", { report: g.report })}</div>}
    </div>
  );
}
