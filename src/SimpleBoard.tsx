import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Sheet } from "./Sheet";
import { api, errorText, fmtTime, type CatalogItem, type Job, type Shot } from "./api";
import { ConfirmRender } from "./Render";
import * as I from "./icons";
import "./simple.css";

type Kind = "image" | "video";
type Pin = { provider: string; model: string };
type Route = { image?: Partial<Pin>; video?: Partial<Pin>; pins?: Partial<Record<Kind, Partial<Pin>>> };
const SERVICES = ["kie", "fal", "google"] as const;                     // Kie first: it is the default service
const SERVICE_NAME: Record<string, string> = { kie: "Kie", fal: "fal", google: "Google" };
const OVER = ["ready", "failed", "dismissed", "cancelled"];
const full = (p?: Partial<Pin>): Pin | null => (p?.provider && p.model ? { provider: p.provider, model: p.model } : null);

/**
 * Simple Mode's one screen: story, cast, models, then a card per shot (the lyric, what we see, its picture), and two buttons that make it.
 * Everything here is free until a button that opens the price sheet.
 */
export function SimpleBoard({ dir, shots, jobs, approved, onClose, onChanged, onQueued, onStory, onCast, onExport, onOpenShot }: {
  dir: string; shots: Shot[]; jobs: Job[]; approved: Record<string, string>;
  onClose: () => void; onChanged: () => void; onQueued: (jobs: Job[]) => void;
  onStory: () => void; onCast: () => void; onExport: () => void; onOpenShot: (id: string) => void;
}) {
  const [pins, setPins] = useState<Record<Kind, Pin | null>>({ image: null, video: null });
  const [catalog, setCatalog] = useState<Record<Kind, CatalogItem[]>>({ image: [], video: [] });
  const [words, setWords] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState<Kind | null>(null);

  useEffect(() => {
    api.routing<Route>(dir, "status").then((r) => setPins({ image: full(r.pins?.image) ?? full(r.image), video: full(r.pins?.video) ?? full(r.video) })).catch(() => {});
    (["image", "video"] as const).forEach((kind) => {
      void Promise.all(SERVICES.map((s) => api.renderCatalog(s, kind).catch(() => [] as CatalogItem[])))
        .then((lists) => setCatalog((c) => ({ ...c, [kind]: [...new Map(lists.flat().map((m) => [`${m.provider}|${m.model}`, m])).values()] })));
    });
  }, [dir]);

  const choose = async (kind: Kind, value: string) => {
    const [provider, model] = value.split("|");
    setErr("");
    try { await api.routing(dir, "set", { pin: { kind, provider, model } }); setPins((p) => ({ ...p, [kind]: { provider, model } })); }
    catch (e) { setErr(errorText(e)); }
  };

  const latest = (id: string, kind: Kind) => jobs.filter((j) => j.shot_id === id && (j.kind ?? "video") === kind && j.state !== "dismissed").sort((a, b) => b.created - a.created)[0];
  const picture = (id: string) => {
    if (approved[id]) return approved[id];
    const j = latest(id, "image");
    return j?.state === "ready" ? j.output : null;
  };
  const busy = (id: string, kind: Kind) => { const j = latest(id, kind); return !!j && !OVER.includes(j.state); };
  const hasVideo = (id: string) => jobs.some((j) => j.shot_id === id && (j.kind ?? "video") === "video" && j.state === "ready");

  const needPicture = shots.filter((s) => !picture(s.id) && !busy(s.id, "image")).map((s) => s.id);
  const needVideo = shots.filter((s) => picture(s.id) && !hasVideo(s.id) && !busy(s.id, "video")).map((s) => s.id);
  const pictured = shots.filter((s) => picture(s.id)).length;
  const filmed = shots.filter((s) => hasVideo(s.id)).length;
  const ids = confirm === "video" ? needVideo : needPicture;
  const pin = confirm ? pins[confirm] : null;

  const make = async () => {
    const kind = confirm;
    if (!kind || !pin) return;
    const list = ids;
    setConfirm(null); setErr(""); setNote("");
    try {
      if (kind === "video") for (const id of list) {                    // a video starts from the picture on the card, so that picture is the one approved
        const j = latest(id, "image");
        if (!approved[id] && j?.state === "ready") await api.library(dir, "choose_keyframe", { shot: id, job: j.id });
      }
      const out = await api.queueRender(dir, list, pin.provider, pin.model, {}, [], kind);
      onQueued(out); onChanged();
      setNote(`Sent ${list.length} ${kind === "image" ? "picture" : "video"}${list.length === 1 ? "" : "s"} to ${SERVICE_NAME[pin.provider] ?? pin.provider}. The cards update as they arrive.`);
    } catch (e) { setErr(errorText(e)); }
  };

  const planned = (s: Shot) => s.visual_prompt || s.beats.join(" ") || s.description || "";
  const save = async (s: Shot) => {
    const text = words[s.id];
    if (text === undefined || text.trim() === planned(s).trim() || !text.trim()) return;
    setErr("");
    try { await api.library(dir, "describe_shot", { shot: s.id, text }); setSaved(s.id); onChanged(); }
    catch (e) { setErr(errorText(e)); }
  };

  const picker = (kind: Kind, label: string) => {
    const now = pins[kind] ? `${pins[kind]!.provider}|${pins[kind]!.model}` : "";
    const known = catalog[kind].some((c) => `${c.provider}|${c.model}` === now);
    return (
      <label className="sm-pick">{label}
        <select value={now} onChange={(e) => void choose(kind, e.target.value)}>
          {!now && <option value="">Choose a model</option>}
          {now && !known && <option value={now}>{SERVICE_NAME[pins[kind]!.provider] ?? pins[kind]!.provider}: {pins[kind]!.model}</option>}
          {catalog[kind].map((c) => <option key={`${c.provider}|${c.model}`} value={`${c.provider}|${c.model}`}>{SERVICE_NAME[c.provider] ?? c.provider}: {c.title}</option>)}
        </select>
      </label>
    );
  };

  return (
    <Sheet label="Make your video" onDismiss={onClose} className="sm-sheet">
      <div className="sm-head">
        <div><h2>Make your video</h2><p className="dim">Say what we see in each shot, make the pictures, then the video. You see every price first.</p></div>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>

      <ol className="sm-steps" aria-label="Steps">
        <li><b>1 · Story</b><button className="btn small" onClick={onStory}>Add or change the script</button></li>
        <li><b>2 · Cast and sets</b><button className="btn small" onClick={onCast}>Characters and places</button></li>
        <li><b>3 · Models</b>{picker("image", "Pictures")}{picker("video", "Video")}</li>
      </ol>

      {err && <p className="err-line" role="alert">{err}</p>}
      {note && <p className="sm-note" role="status">{note}</p>}

      <h3>4 · Shots <span className="dim num">{pictured} of {shots.length} have a picture, {filmed} have video</span></h3>
      <div className="sm-grid">
        {shots.map((s) => {
          const pic = picture(s.id);
          const state = hasVideo(s.id) ? "Video ready" : busy(s.id, "video") ? "Making the video…" : busy(s.id, "image") ? "Making the picture…"
            : pic ? "Picture ready" : latest(s.id, "image")?.state === "failed" ? "Picture failed" : "No picture yet";
          return (
            <article key={s.id} className="sm-card" aria-label={`Shot ${s.id}`}>
              <button className="sm-pic" onClick={() => onOpenShot(s.id)} aria-label={`Open shot ${s.id}`}>
                {pic ? <img src={api.mediaUrl(`${dir}/${pic}`)} alt="" loading="lazy" /> : <span><I.ImageIcon size={22} /></span>}
              </button>
              <div className="sm-meta"><b className="num">{s.id}</b><span className="dim num">{fmtTime(s.start)}</span><span className="sm-state">{state}</span></div>
              {!!s.lyrics?.length && <p className="sm-lyric">“{s.lyrics.join(" ")}”</p>}
              <label className="sm-words">What we see
                <textarea rows={3} value={words[s.id] ?? planned(s)} onChange={(e) => { setSaved(""); setWords((w) => ({ ...w, [s.id]: e.target.value })); }} onBlur={() => void save(s)} />
              </label>
              {saved === s.id && <span className="dim" role="status">Saved. Make its picture again to see the change.</span>}
            </article>
          );
        })}
      </div>

      <div className="sm-foot">
        <b>5 · Make it</b>
        <button className="btn primary" disabled={!needPicture.length || !pins.image} onClick={() => setConfirm("image")}>
          {needPicture.length ? `Make ${needPicture.length} picture${needPicture.length === 1 ? "" : "s"}…` : "All pictures made"}</button>
        <button className="btn primary" disabled={!needVideo.length || !pins.video} onClick={() => setConfirm("video")}>
          {needVideo.length ? `Make ${needVideo.length} video${needVideo.length === 1 ? "" : "s"}…` : "No videos to make"}</button>
        <button className="btn" onClick={onExport}>Export the film…</button>
      </div>

      {confirm && pin && createPortal(
        <ConfirmRender count={ids.length} seconds={confirm === "video" ? shots.filter((s) => ids.includes(s.id)).reduce((n, s) => n + (s.end - s.start), 0) : 0}
          provider={pin.provider} model={pin.model} modelId={pin.model} kind={confirm} dir={dir} shots={ids} onCancel={() => setConfirm(null)} onConfirm={() => void make()} />,
        document.body)}
    </Sheet>
  );
}
