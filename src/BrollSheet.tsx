import { t as tr, pluralS } from "./i18n";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type Job } from "./api";
import { createPortal } from "react-dom";
import { ConfirmRender } from "./Render";
import { ModelSelect, type Pin } from "./ModelSelect";
import { open as pickFile } from "@tauri-apps/plugin-dialog";
import { openUpscale } from "./UpscaleSheet";
import { CLIP_EXT, IMAGE_EXT } from "./OwnMedia";
import "./simple.css";
import "./broll.css";

type Clip = { id: string; track: string; source: string; at_s: number; seconds: number; name_of_source: string; take: "ready" | "missing" | "none"; locked?: boolean; source_missing: boolean;
  opacity?: number; scale?: number; fade_in?: number; fade_out?: number; graded?: boolean };
type Source = { id: string; name: string; seconds: number; used: boolean; file?: string | null };
type Track = { id: string; name: string; role: string; order: number; visible?: boolean; solo?: boolean; locked?: boolean; audio?: { mute?: boolean } };
type State = { tracks: Track[]; clips: Clip[]; sources: Source[]; can_undo: boolean };
type Drag = { id: string; mode: "move" | "head" | "tail"; x0: number; at: number; len: number; width: number };

const FPS = 24;
const VIDEO = /\.(mp4|mov|webm|mkv|m4v)$/i;
/** The shot the sheet was opened from: cutaways land over it. */
export type OverShot = { id: string; start: number; end: number };
const SHAPES = ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"];

/** The frame shape of what is made from this sheet; the film keeps its own. */
function ShapeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <label className="br-shape">{tr("Shape")}<select aria-label={tr("Shape")} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{tr("Same as the film")}</option>{SHAPES.map((s) => <option key={s} value={s}>{s}</option>)}
  </select></label>;
}
const SNAP = 0.25;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const TAKE: Record<Clip["take"], string> = { ready: tr("Has a take"), missing: tr("Its take file is missing: a card is shown"), none: tr("No take yet: a card is shown until you make it") };

/**
 * B-roll: cutaway shots over your film. The timeline is the whole interface: drag a block to move it, drag its edges to trim, click an empty place to jump there. A shot is directed and made like any
 * shot (you see the price first); a clip only says where on the song it plays. Nothing here renders or charges, and the song always plays on.
 */
export function BrollSheet({ dir, duration, time = 0, onClose, onSeek, selected = null, zoom0 = 1, imagePin: pinProp = null, onQueued, jobs = [], over = null }: { dir: string; duration: number; time?: number; onClose: () => void; onSeek?: (t: number) => void; selected?: string | null; zoom0?: number;
  imagePin?: { provider: string; model: string } | null; onQueued?: (jobs: Job[]) => void; jobs?: Job[]; over?: OverShot | null }) {
  const [find, setFind] = useState("");
  const [st, setSt] = useState<State | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [sel, setSel] = useState<string | null>(selected);
  const [desc, setDesc] = useState("");
  const [secs, setSecs] = useState("4");
  const [drag, setDrag] = useState<Drag | null>(null);
  const [live, setLive] = useState<{ at: number; len: number } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pin, setPin] = useState<{ provider: string; model: string } | null>(null);
  const [vpin, setVpin] = useState<{ provider: string; model: string } | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [vconfirm, setVconfirm] = useState(false);
  const [imgOnce, setImgOnce] = useState<Pin | null>(null);          // a model picked here is for what is sent from this sheet; the project's own choice stays
  const [vidOnce, setVidOnce] = useState<Pin | null>(null);
  const [motion, setMotion] = useState("");
  const [shape, setShape] = useState("");                             // "" = the film's own shape
  const [words, setWords] = useState("");                             // the person's own prompt for these renders
  const [follow, setFollow] = useState<{ ref: string; name: string } | null>(null);   // a video to follow
  const shapeOver = shape ? { _aspect: shape } : {};
  const videoOver = { ...shapeOver, ...(words.trim() ? { prompt: words.trim() } : {}), ...(follow ? { ref_video: follow.ref } : {}) };
  const chooseFollow = async () => {
    setErr("");
    try {
      const f = await pickFile({ multiple: false, filters: [{ name: "Video", extensions: ["mp4", "mov"] }] });
      if (typeof f !== "string") return;
      const r = await api.importReference(dir, f);
      setFollow({ ref: r.ref.startsWith("project:") ? r.ref : `project:${r.ref}`, name: r.name });
    } catch (e) { setErr(errorText(e)); }
  };
  const imagePin = imgOnce ?? pinProp ?? pin;
  const videoPin = vidOnce ?? vpin;
  useEffect(() => { try { void api.routing<{ image?: { provider?: string | null; model?: string }; pins?: { image?: { provider?: string; model?: string }; video?: { provider?: string; model?: string } } }>(dir, "status").then((r) => { const x = r.pins?.image?.provider && r.pins.image.model ? r.pins.image : r.image; if (x?.provider && x.model) setPin({ provider: x.provider, model: x.model }); const v = r.pins?.video; if (v?.provider && v.model) setVpin({ provider: v.provider, model: v.model }); }).catch(() => {}); } catch { /* no routing here */ } }, [dir]);
  const [look, setLook] = useState<Record<string, number>>({});
  const lane = useRef<HTMLDivElement>(null);
  const dur = Math.max(1, duration || 1);
  const [zoom, setZoom] = useState(zoom0);                                // 1 = the whole song; each step shows half as much, centred on the selected clip or the playhead
  const vlen = dur / zoom;
  const centre = clip0(sel);
  function clip0(id: string | null) { const c = st?.clips.find((x) => x.id === id); return c ? c.at_s + c.seconds / 2 : time; }
  const v0 = clamp(centre - vlen / 2, 0, Math.max(0, dur - vlen));

  const load = useCallback(() => api.timeline<State>(dir, "state").then(setSt).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { void load(); }, [load]);
  const act = async (action: Parameters<typeof api.timeline>[1], data: Record<string, unknown>, said = ""): Promise<unknown> => {
    setErr(""); setNote("");
    try { const r = await api.timeline(dir, action, data); setNote(said); await load(); return r; } catch (e) { setErr(errorText(e)); await load(); return null; }
  };

  const broll = useMemo(() => (st?.tracks ?? []).filter((t) => t.role === "broll").sort((a, b) => b.order - a.order), [st]);
  const clip = st?.clips.find((c) => c.id === sel) ?? null;
  // Opened from a shot, a cutaway lands over that shot: at the playhead while it is inside the shot, else where the shot starts
  const here = clamp(snap(over && (time < over.start || time >= over.end) ? Math.ceil(over.start / SNAP) * SNAP : time), 0, Math.max(0, dur - 1));
  const target = broll.find((t) => !t.locked) ?? broll[0];
  const fit = (want: number) => Math.min(want, dur - here, over ? Math.max(0.5, over.end - here) : Infinity);
  const freeTrack = (len: number) => (broll.find((t) => !t.locked && !(st?.clips ?? []).some((c) => c.track === t.id && c.at_s < here + len - 0.02 && c.at_s + c.seconds > here + 0.02)) ?? target)?.id;
  const picOf = (src: string) => jobs.filter((j) => j.shot_id === src && j.kind === "image" && j.state !== "dismissed").sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
  const takeOf = (src: string) => jobs.filter((j) => j.shot_id === src && j.kind !== "image" && j.state === "ready").sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
  const needPicture = [...new Set((st?.clips ?? []).filter((c) => c.take !== "ready" && !c.source_missing).map((c) => c.source))].filter((id) => { const j = picOf(id); return !j || j.state === "failed" && !j.output; });
  const recheck = async (j: Job) => { setErr(""); try { const done = await api.resolveJob(dir, j.id, "recheck"); onQueued?.([done]); setNote(tr("Asked the service for the finished picture again. No charge.")); } catch (e) { setErr(errorText(e)); } };
  const makePictures = async () => {
    if (!imagePin) return;
    setConfirm(false); setErr(""); setNote("");
    try { const jobs = await api.queueRender(dir, needPicture, imagePin.provider, imagePin.model, shapeOver, [], "image"); onQueued?.(jobs); setNote(tr("Sent {n} picture{n2} to {provider}. They appear in the Studio's queue; when ready, approve them and make the video from the shot's own panel.", { n: needPicture.length, n2: needPicture.length === 1 ? "" : "s", provider: imagePin.provider })); }
    catch (e) { setErr(errorText(e)); }
  };
  const secOf = (id: string) => (st?.sources ?? []).find((x) => x.id === id)?.seconds ?? 4;
  const paidSeconds = picked.reduce((n, id) => n + Math.max(5, Math.ceil(secOf(id))), 0);           // the models bill in whole seconds, 5 at least
  const FAL_LISTED_PER_S = 0.2;                                                                    // fal's published rate for Happy Wan (read 2026-12-09); the app has no price for it, so this is a ceiling, never a quote
  const makeVideos = async () => {
    if (!videoPin) return;
    setVconfirm(false); setErr(""); setNote("");
    try {
      for (const id of picked) { const j = picOf(id); if (j?.state === "ready") await api.library(dir, "choose_keyframe", { shot: id, job: j.id }); }
      const out = await api.queueRender(dir, picked, videoPin.provider, videoPin.model, videoOver, motion.trim() ? [`Camera and motion: ${motion.trim()}`] : [], "video");
      onQueued?.(out); setNote(tr("Sent {n} video{n2} to {provider}. They take a few minutes; the Studio's queue shows progress.", { n: picked.length, n2: picked.length === 1 ? "" : "s", provider: videoPin.provider })); setPicked([]);
    } catch (e) { setErr(errorText(e)); }
  };
  // every cutaway that has something to look at, placed or not: videos first
  const gallery = (st?.sources ?? []).map((src) => ({ src, job: picOf(src.id), video: !!src.file && VIDEO.test(src.file), at: (st?.clips ?? []).filter((c) => c.source === src.id) }))
    .filter((x) => x.job || x.src.file)
    .sort((a, b) => Number(b.video) - Number(a.video) || (a.src.name || a.src.id).localeCompare(b.src.name || b.src.id));
  const found = gallery.filter((x) => `${x.src.name} ${x.src.id}`.toLowerCase().includes(find.trim().toLowerCase()));
  const videos = gallery.filter((x) => x.video).length;
  const unplaced = (st?.sources ?? []).filter((s) => !s.used && !gallery.some((g) => g.src.id === s.id));
  const place = (src: Source) => act("place", { source: src.id, at: here, seconds: fit(src.seconds), track: freeTrack(fit(src.seconds)) }, tr("Placed at {n}.", { n: fmt(here) }));

  // ---- quick add: describe it, it lands at the playhead
  const quickAdd = async () => {
    if (!desc.trim() || !target) return;
    const len = clamp(Number(secs) || 4, 0.5, 30);
    setErr(""); setNote("");
    try {
      const made = await api.timeline<{ source: string }>(dir, "add_source", { name: desc.trim().slice(0, 40), description: desc, seconds: len });
      try {
        const placed = await api.timeline<{ clip: string }>(dir, "place", { source: made.source, at: here, seconds: fit(len), track: freeTrack(fit(len)) });
        setSel(placed.clip);
        setNote(tr("Added at {n}. Make its picture in the Studio when you are ready; until then the film shows a card there.", { n: fmt(here) }));
      } catch (e) { setErr(tr("{n} The shot was added; place it from \"Not placed yet\" below.", { n: errorText(e) })); }
      setDesc("");
      await load();
    } catch (e) { setErr(errorText(e)); }
  };

  // ---- your own file as a cutaway: free, nothing is sent anywhere
  const upload = async () => {
    if (!target) return;
    setErr(""); setNote("");
    try {
      const path = await pickFile({ multiple: false, filters: [{ name: tr("Images and video clips"), extensions: [...IMAGE_EXT, ...CLIP_EXT] }] });
      if (typeof path !== "string") return;
      const name = (path.split(/[\\/]/).pop() ?? "My file").slice(0, 40);
      const len = clamp(Number(secs) || 4, 0.5, 30);
      const made = await api.timeline<{ source: string }>(dir, "add_source", { name, description: desc.trim() || name, seconds: len });
      await api.media(dir, "import", { shot: made.source, path });
      const placed = await api.timeline<{ clip: string }>(dir, "place", { source: made.source, at: here, seconds: fit(len), track: freeTrack(fit(len)) });
      setSel(placed.clip); setDesc("");
      setNote(tr("Your file is on the film at {n}. Nothing was sent anywhere.", { n: fmt(here) }));
      window.dispatchEvent(new Event("pf-media-changed"));
    } catch (e) { setErr(errorText(e)); }
    await load();
  };

  // ---- dragging
  const begin = (e: PointerEvent, c: Clip, mode: Drag["mode"]) => {
    if (c.locked || !lane.current) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setSel(c.id);
    setDrag({ id: c.id, mode, x0: e.clientX, at: c.at_s, len: c.seconds, width: lane.current.getBoundingClientRect().width });
    setLive({ at: c.at_s, len: c.seconds });
  };
  const moveDrag = (e: PointerEvent) => {
    if (!drag) return;
    const dt = snap(((e.clientX - drag.x0) / Math.max(1, drag.width)) * vlen);
    if (drag.mode === "move") setLive({ at: clamp(drag.at + dt, 0, dur - drag.len), len: drag.len });
    else if (drag.mode === "head") { const a = clamp(drag.at + dt, 0, drag.at + drag.len - 0.25); setLive({ at: a, len: drag.at + drag.len - a }); }
    else setLive({ at: drag.at, len: clamp(drag.len + dt, 0.25, dur - drag.at) });
  };
  const endDrag = async () => {
    const d = drag, l = live;
    setDrag(null); setLive(null);
    if (!d || !l) return;
    if (d.mode === "move" && Math.abs(l.at - d.at) > 0.01) await act("move", { clip: d.id, at: l.at });
    else if (d.mode === "head" && Math.abs(l.at - d.at) > 0.01) await act("trim", { clip: d.id, head: l.at - d.at });
    else if (d.mode === "tail" && Math.abs(l.len - d.len) > 0.01) await act("trim", { clip: d.id, tail: d.len - l.len });
  };
  const key = (e: KeyboardEvent, c: Clip) => {
    const step = e.shiftKey ? 1 : SNAP;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); void act("move", { clip: c.id, at: clamp(c.at_s + (e.key === "ArrowLeft" ? -step : step), 0, dur - c.seconds) }); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); void act("remove", { clip: c.id }, tr("Taken off the film. The shot and its takes are kept.")); setSel(null); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(c.id); onSeek?.(c.at_s); }
  };

  const shown = (c: Clip) => (drag && drag.id === c.id && live ? live : { at: c.at_s, len: c.seconds });
  const val = (k: "opacity" | "scale" | "fade_in" | "fade_out") => look[`${sel}${k}`] ?? (k === "fade_in" || k === "fade_out" ? (clip?.[k] ?? 0) / FPS : (clip?.[k] ?? 1));
  const commitLook = (k: "opacity" | "scale" | "fade_in" | "fade_out") => { if (clip && look[`${clip.id}${k}`] !== undefined) void act("set_clip", { clip: clip.id, [k]: look[`${clip.id}${k}`] }); };
  const setL = (k: string, v: number) => setLook((cur) => ({ ...cur, [`${sel}${k}`]: v }));
  const pct = (s: number) => `${((clamp(s, v0, v0 + vlen) - v0) / vlen) * 100}%`;
  const track = (t: Track) => (
    <div key={t.id} className="br-trackrow">
      <div className="br-trackhead">
        <b title={t.id}>{t.name}</b>
        <span className="br-toggles" role="group" aria-label={tr("{name} controls", { name: t.name })}>
          <button className="br-tg" aria-pressed={t.visible !== false} onClick={() => act("set_track", { track: t.id, visible: t.visible === false })} title={tr("Show or hide this track's picture. Hiding never silences it.")}>{tr("Shown")}</button>
          <button className="br-tg" aria-pressed={!!t.solo} onClick={() => act("set_track", { track: t.id, solo: !t.solo })} title={tr("Show only this track among the B-roll tracks")}>{tr("Solo")}</button>
          <button className="br-tg" aria-pressed={t.audio?.mute === false} onClick={() => act("set_track", { track: t.id, mute: t.audio?.mute === false })} title={tr("Play this track's own sound (off by default)")}>{tr("Sound")}</button>
          <button className="br-tg" aria-pressed={!!t.locked} onClick={() => act("set_track", { track: t.id, locked: !t.locked })} title={tr("Lock this track so nothing on it can change")}>{tr("Locked")}</button>
        </span>
      </div>
      <div className="br-lane" ref={t.id === broll[0]?.id ? lane : undefined} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek?.(v0 + ((e.clientX - r.left) / r.width) * vlen); setSel(null); }}>
        {(st?.clips ?? []).filter((c) => c.track === t.id).map((c) => { const p = shown(c); return (
          <div key={c.id} role="button" tabIndex={0} className={`br-clip ${c.take} ${sel === c.id ? "sel" : ""} ${c.locked ? "locked" : ""} ${drag?.id === c.id ? "dragging" : ""}`}
            style={{ left: pct(p.at), width: `max(10px, ${(Math.min(p.at + p.len, v0 + vlen) - Math.max(p.at, v0)) / vlen * 100}%)`, display: p.at + p.len < v0 || p.at > v0 + vlen ? "none" : undefined }} aria-pressed={sel === c.id}
            aria-label={tr("{n}, {n2} to {n3}. {n4}{n5}. Arrow keys move it, Delete removes it.", { n: c.name_of_source || c.source, n2: fmt(p.at), n3: fmt(p.at + p.len), n4: TAKE[c.take], n5: c.locked ? tr(". Locked") : "" })}
            onClick={(e) => { e.stopPropagation(); setSel(c.id); }} onKeyDown={(e) => key(e, c)}
            onPointerDown={(e) => begin(e, c, "move")} onPointerMove={moveDrag} onPointerUp={() => void endDrag()}>
            <span className="br-handle head" onPointerDown={(e) => begin(e, c, "head")} onPointerMove={moveDrag} onPointerUp={() => void endDrag()} aria-hidden="true" />
            <span className="br-name">{c.name_of_source || c.source}</span>
            <span className="br-handle tail" onPointerDown={(e) => begin(e, c, "tail")} onPointerMove={moveDrag} onPointerUp={() => void endDrag()} aria-hidden="true" />
          </div>); })}
        <span className="br-playhead" style={{ left: pct(time) }} aria-hidden="true" />
      </div>
    </div>
  );

  return (
    <Sheet onDismiss={onClose} label={tr("B-roll")} className="editpass broll br">
      <h2>{tr("B-roll")}</h2>
      <p className="sub">{tr("Cutaways over your film. Put one you already have on the song from the list below, or describe a new one. The song always plays on, and taking a clip off never deletes its shot.")}</p>
      {over && <p className="br-over" role="status">{tr("Adding over shot")}{" "}<b>{over.id}</b> ({fmt(over.start)}{" "}{tr("to")}{" "}{fmt(over.end)}{tr("). Whatever you place now starts at")}{" "}<b>{fmt(here)}</b>.</p>}
      {err && <div className="error-text" role="alert">{err}</div>}
      {note && <p className="br-note" role="status">{note}</p>}

      <section aria-label={tr("Add a cutaway")} className="br-add">
        <label className="br-field">{tr("What does it show?")}
          <input value={desc} maxLength={300} onChange={(e) => setDesc(e.target.value)} placeholder={tr("Rain running down a window at night")} onKeyDown={(e) => { if (e.key === "Enter") void quickAdd(); }} />
        </label>
        <label className="br-field small">{tr("Seconds")}
          <input type="number" min={0.5} max={30} step={0.5} value={secs} onChange={(e) => setSecs(e.target.value)} />
        </label>
        <button className="btn primary" disabled={!desc.trim() || !target} onClick={() => void quickAdd()}>{tr("Add at")}{" "}{fmt(here)}</button>
        <button className="btn" disabled={!target} onClick={() => void upload()} title={tr("Put your own picture or video on the film at the playhead. Free: nothing is sent anywhere.")}>{tr("Upload image or video…")}</button>
      </section>

      <section aria-label={tr("Timeline")} className="br-tl">
        <div className="br-ruler" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => { const t = v0 + (i * vlen) / 8; return <span key={i} style={{ left: `${(i / 8) * 100}%` }}>{fmt(t)}</span>; })}</div>
        {broll.map(track)}
        <div className="br-trackrow main"><div className="br-trackhead"><b>{tr("Main film")}</b></div><div className="br-lane mainlane" aria-hidden="true"><span className="br-playhead" style={{ left: pct(time) }} /></div></div>
        <div className="br-tlbar">
          <button className="btn small ghost" onClick={() => act("add_track", {}, tr("Track added."))}>{tr("Add a track")}</button>
          <span className="br-zoom" role="group" aria-label={tr("Zoom")}><button className="btn small ghost" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z / 2))} aria-label={tr("Zoom out")}>−</button><span className="dim">{zoom === 1 ? tr("Whole song") : `${zoom}× in`}</span><button className="btn small ghost" disabled={zoom >= 16} onClick={() => setZoom((z) => Math.min(16, z * 2))} aria-label={tr("Zoom in")}>+</button></span>
          <span className="dim">{tr("Drag a block to move it, drag its ends to trim, or select it and use the arrow keys.")}</span>
        </div>
      </section>

      {clip && <section aria-label={tr("Selected clip")} className="br-insp">
        <h3>{clip.name_of_source || clip.source} <span className="dim">{fmt(clip.at_s)}{" "}{tr("to")}{" "}{fmt(clip.at_s + clip.seconds)} · {TAKE[clip.take]}{clip.locked ? tr(" · locked") : ""}</span></h3>
        <div className="br-sliders">
          {([["opacity", "Opacity", 0, 1, 0.05], ["scale", "Size", 0.1, 2, 0.05], ["fade_in", tr("Fade in (s)"), 0, 3, 0.25], ["fade_out", tr("Fade out (s)"), 0, 3, 0.25]] as const).map(([k, label, lo, hi, step]) =>
            <label key={k} className="br-slider">{label}
              <input type="range" min={lo} max={hi} step={step} value={val(k)} disabled={clip.locked} aria-label={tr("{k} of {id}", { k: k, id: clip.id })} onChange={(e) => setL(k, Number(e.target.value))}
                onPointerUp={() => commitLook(k)} onKeyUp={() => commitLook(k)} onBlur={() => commitLook(k)} />
              <output>{k.startsWith("fade") ? `${val(k).toFixed(2)}s` : val(k).toFixed(2)}</output></label>)}
        </div>
        <label className="br-pick"><input type="checkbox" checked={clip.graded !== false} disabled={clip.locked} onChange={(e) => void act("set_clip", { clip: clip.id, graded: e.target.checked }, e.target.checked ? tr("It gets the film's colour grade.") : tr("It keeps its own colours."))} />{" "}{tr("Use the film's colour grade")}</label>
        <div className="br-actions">
          <button className="btn small" onClick={() => act("split", { clip: clip.id, at: clamp(here, clip.at_s + 0.25, clip.at_s + clip.seconds - 0.25) }, tr("Split in two at the playhead."))}>{tr("Split at playhead")}</button>
          <button className="btn small ghost" onClick={() => act("duplicate", { clip: clip.id, at: clamp(clip.at_s + clip.seconds + 0.5, 0, dur - clip.seconds) }, tr("Another clip of the same shot (one picture serves both)."))}>{tr("Use it again")}</button>
          <button className="btn small ghost" onClick={() => act("copy", { clip: clip.id, at: clamp(clip.at_s + clip.seconds + 0.5, 0, dur - clip.seconds) }, tr("A separate copy of the shot, with no takes of its own."))}>{tr("Make an independent copy")}</button>
          <button className="btn small ghost" onClick={() => act("lock", { clip: clip.id, value: !clip.locked })}>{clip.locked ? tr("Unlock") : tr("Lock")}</button>
          <button className="btn small ghost" onClick={() => { void act("remove", { clip: clip.id }, tr("Taken off the film. The shot and its takes are kept.")); setSel(null); }}>{tr("Take off the film")}</button>
        </div>
      </section>}

      {!!needPicture.length && <section aria-label={tr("Pictures")} className="br-pics">
        <b>{needPicture.length === 1 ? tr("{n} cutaway has no picture yet.", { n: needPicture.length }) : tr("{n} cutaways have no picture yet.", { n: needPicture.length })}</b>
        <ModelSelect kind="image" label={tr("Picture model")} value={imagePin} onChange={setImgOnce} />
        <ShapeSelect value={shape} onChange={setShape} />
        <span className="dim">{imagePin ? tr("One picture each with {model}. You see the price before anything is sent.", { model: imagePin.model }) : tr("Choose a picture model first.")}</span>
        <button className="btn primary" disabled={!imagePin} onClick={() => setConfirm(true)}>{tr("Make the")}{" "}{needPicture.length}{" "}{tr("picture")}{needPicture.length === 1 ? "" : pluralS}…</button>
      </section>}
      {!!gallery.length && <section aria-label={tr("Your cutaways")} className="br-gallery">
        <div className="br-gallery-head">
          <h3>{tr("Your cutaways")}{" "}<span className="dim">{videos}{" "}{tr("video")}{videos === 1 ? "" : pluralS}, {gallery.length - videos}{" "}{tr("picture")}{gallery.length - videos === 1 ? "" : pluralS}</span></h3>
          <input type="search" className="br-find" aria-label={tr("Find a cutaway")} placeholder={tr("Find by name")} value={find} onChange={(e) => setFind(e.target.value)} />
        </div>
        {!found.length && <p className="dim">{tr("Nothing is called that.")}</p>}
        <div className="br-pics-grid">{found.map(({ src, job, video, at }) => { const name = src.name || src.id; const still = src.file && !video ? src.file : job?.output && (job.state === "ready" || job.state === "failed") ? job.output : null; return (
          <figure key={src.id} className="br-pic">
            {video ? <video src={api.mediaUrl(`${dir}/${src.file}`)} aria-label={tr("Video of {name}", { name: name })} controls muted playsInline preload="metadata" />
              : still ? <img src={api.mediaUrl(`${dir}/${still}`)} alt={tr("Picture for {name}", { name: name })} /> : <div className="br-ph" aria-hidden="true">{job?.state}</div>}
            <figcaption>
              <span><span className={`br-kind ${video ? "video" : ""}`}>{video ? tr("Video") : tr("Picture")}</span> <b>{name}</b>{job && job.state !== "ready" && <span className="dim"> {job.state === "failed" && job.output ? tr("made, not yet confirmed") : job.state}</span>}</span>
              {at.length ? <span className="br-at">{tr("On the film at")}{" "}{at.map((c) => <button key={c.id} className="link num" onClick={() => { setSel(c.id); onSeek?.(c.at_s); }}>{fmt(c.at_s)}</button>)}</span> : <span className="dim">{tr("Not on the film yet")}</span>}
              <button className="btn small primary br-put" disabled={!target} onClick={() => void place(src)}>{tr("Put on the film at")}{" "}{fmt(here)}</button>
              {job?.state === "ready" && <label className="br-pick"><input type="checkbox" checked={picked.includes(src.id)} onChange={(e) => setPicked((cur) => e.target.checked ? [...cur, src.id] : cur.filter((x) => x !== src.id))} aria-label={tr("Make a video of {name}", { name: name })} /> {video ? tr("Make a new video") : tr("Make a video")}</label>}
              {video && takeOf(src.id) && <button className="btn small ghost" onClick={() => { const job = takeOf(src.id).id; onClose(); openUpscale({ kind: "take", shot: src.id, job }); }} title={tr("Sharpen this video. The price is shown first.")}>{tr("Upscale…")}</button>}
              {job?.state === "failed" && job.output && job.provider_job_id && <button className="btn small" onClick={() => void recheck(job)}>{tr("Check again (no charge)")}</button>}
            </figcaption>
          </figure>); })}</div>
      </section>}
      {!!picked.length && <div className="br-pics" role="group" aria-label={tr("Make videos")}>
        <b>{picked.length}{" "}{tr("video")}{picked.length === 1 ? "" : pluralS}{" "}{tr("chosen (")}{paidSeconds}{" "}{tr("s billed).")}</b>
        <ModelSelect kind="video" label={tr("Video model")} value={videoPin} onChange={setVidOnce} />
        <ShapeSelect value={shape} onChange={setShape} />
        <label className="br-motion">{tr("How it moves (optional)")}<input value={motion} maxLength={300} onChange={(e) => setMotion(e.target.value)} placeholder={tr("Camera pushes in, the ring spins faster")} /></label>
        <label className="br-motion">{tr("Your own prompt (optional)")}<input value={words} maxLength={2000} onChange={(e) => setWords(e.target.value)} placeholder={tr("Replaces the wording the app writes")} /></label>
        {follow ? <span className="dim">{tr("Following")}{" "}{follow.name} <button className="link" onClick={() => setFollow(null)}>{tr("Take it off")}</button></span>
          : <button className="btn small ghost" onClick={() => void chooseFollow()} title={tr("Only reference-to-video models can follow a video. Some bill its seconds too.")}>{tr("Follow a video…")}</button>}
        <span className="dim">{videoPin ? `${videoPin.provider === "fal" ? tr("The app has no price for some fal models; at fal's listed ${n} a second this is at most about ${n2}.", { n: FAL_LISTED_PER_S.toFixed(2), n2: (paidSeconds * FAL_LISTED_PER_S).toFixed(2) }) : tr("The price sheet shows the price (or credits) before anything is sent.")} Each picture is made the shot's keyframe first.` : tr("Choose a video model first.")}</span>
        <button className="btn primary" disabled={!videoPin} onClick={() => setVconfirm(true)}>{tr("Make")}{" "}{picked.length}{" "}{tr("video")}{picked.length === 1 ? "" : pluralS}…</button>
      </div>}
      {vconfirm && videoPin && createPortal(<ConfirmRender count={picked.length} seconds={0} provider={videoPin.provider} model={videoPin.model} kind="video" dir={dir} shots={picked} modelId={videoPin.model} overrides={videoOver}
        onCancel={() => setVconfirm(false)} onConfirm={() => void makeVideos()} />, document.body)}
      {confirm && imagePin && createPortal(<ConfirmRender count={needPicture.length} seconds={0} provider={imagePin.provider} model={imagePin.model} kind="image" dir={dir} shots={needPicture} modelId={imagePin.model} overrides={shapeOver}
        onCancel={() => setConfirm(false)} onConfirm={() => void makePictures()} />, document.body)}
      {!st?.clips.length && !unplaced.length && <p className="br-empty">{tr("Nothing is laid over the film yet. Describe a cutaway above to start.")}</p>}
      {!!unplaced.length && <section aria-label={tr("Not placed yet")} className="br-unplaced">
        <h3>{tr("Not placed yet")}</h3>
        {unplaced.map((s) => <div key={s.id} className="br-chip"><span><b>{s.name || s.id}</b> <span className="dim">{s.seconds}s</span></span>
          <button className="btn small" disabled={!target} onClick={() => void place(s)}>{tr("Place at")}{" "}{fmt(here)}</button></div>)}
      </section>}

      <div className="sheet-actions">
        <button className="btn ghost" onClick={() => act("undo", {}, "Undone.")} disabled={!st?.can_undo}>{tr("Undo")}</button>
        <button className="btn primary" onClick={onClose}>{tr("Done")}</button>
      </div>
    </Sheet>
  );
}
