import { t } from "./i18n";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Sheet } from "./Sheet";
import { api, errorText, fmtTime, type Job, type Shot } from "./api";
import { LockOverride } from "./LockOverride";
import { ModelSelect, SERVICE_NAME, type Pin } from "./ModelSelect";
import { ConfirmRender } from "./Render";
import { openUpscale } from "./UpscaleSheet";
import * as I from "./icons";
import "./simple.css";

type Kind = "image" | "video";
type Route = { image?: Partial<Pin>; video?: Partial<Pin>; pins?: Partial<Record<Kind, Partial<Pin>>> };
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
  const [loading, setLoading] = useState(true);                       // reading the project's models takes a few seconds
  const [words, setWords] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState<Kind | null>(null);

  useEffect(() => {
    api.routing<Route>(dir, "status").then((r) => setPins({ image: full(r.pins?.image) ?? full(r.image), video: full(r.pins?.video) ?? full(r.video) })).catch(() => {}).finally(() => setLoading(false));
  }, [dir]);

  const choose = async (kind: Kind, { provider, model }: Pin) => {
    setErr("");
    try { await api.routing(dir, "set", { pin: { kind, provider, model } }); setPins((p) => ({ ...p, [kind]: { provider, model } })); }
    catch (e) { setErr(errorText(e)); }
  };

  const latest = (id: string, kind: Kind) => jobs.filter((j) => j.shot_id === id && (j.kind ?? "video") === kind && j.state !== "dismissed").sort((a, b) => b.created - a.created)[0];
  const picture = (id: string) => {
    if (approved[id]) return approved[id].replace(/^project:/, "");              // a chosen picture is stored as "project:generations/…"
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
      setNote(t("Sent {n} {n2}{n3} to {n4}. The cards update as they arrive.", { n: list.length, n2: kind === "image" ? t("picture") : t("video"), n3: list.length === 1 ? "" : "s", n4: SERVICE_NAME[pin.provider] ?? pin.provider }));
    } catch (e) { setErr(errorText(e)); }
  };

  const newestVideo = (id: string) => jobs.filter((j) => j.shot_id === id && (j.kind ?? "video") === "video" && j.state === "ready").sort((a, b) => b.created - a.created)[0];
  const upscalePicture = async (id: string) => {
    setErr("");
    try {
      const j = latest(id, "image");                                    // the upscaler works on the chosen picture, so the one on the card is chosen first
      if (!approved[id] && j?.state === "ready") { await api.library(dir, "choose_keyframe", { shot: id, job: j.id }); onChanged(); }
      openUpscale({ kind: "keyframe", shot: id });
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

  return (
    <Sheet label={t("Make your video")} onDismiss={onClose} className="sm-sheet">
      <div className="sm-head">
        <div><h2>{t("Make your video")}</h2><p className="dim">{t("Say what we see in each shot, make the pictures, then the video. You see every price first.")}</p></div>
        <button className="btn ghost" onClick={onClose}>{t("Close")}</button>
      </div>

      <ol className="sm-steps" aria-label={t("Steps")}>
        <li><b>{t("1 · Story")}</b><button className="btn small" onClick={onStory}>{t("Add or change the script")}</button></li>
        <li><b>{t("2 · Cast and sets")}</b><button className="btn small" onClick={onCast}>{t("Characters and places")}</button></li>
        <li><b>{t("3 · Models")}</b><ModelSelect loading={loading} kind="image" label={t("Pictures")} value={pins.image} onChange={(p) => void choose("image", p)} /><ModelSelect loading={loading} kind="video" label={t("Video")} value={pins.video} onChange={(p) => void choose("video", p)} /></li>
      </ol>

      {err && <p className="err-line" role="alert">{err}</p>}
      {pins.image && <LockOverride dir={dir} error={err} provider={pins.image.provider} model={pins.image.model} onAllowed={() => { setErr(""); setConfirm("image"); }} />}
      {note && <p className="sm-note" role="status">{note}</p>}

      <h3>{t("4 · Shots")}{" "}<span className="dim num">{pictured}{" "}{t("of")}{" "}{shots.length} {pictured === 1 ? t("has") : t("have")}{" "}{t("a picture,")}{" "}{filmed} {filmed === 1 ? t("has") : t("have")}{" "}{t("video")}</span></h3>
      <div className="sm-grid">
        {shots.map((s) => {
          const pic = picture(s.id);
          const state = hasVideo(s.id) ? t("Video ready") : busy(s.id, "video") ? t("Making the video…") : busy(s.id, "image") ? t("Making the picture…")
            : pic ? t("Picture ready") : latest(s.id, "image")?.state === "failed" ? t("Picture failed") : t("No picture yet");
          return (
            <article key={s.id} className="sm-card" aria-label={t("Shot {id}", { id: s.id })}>
              <button className="sm-pic" onClick={() => onOpenShot(s.id)} aria-label={t("Open shot {id}", { id: s.id })}>
                {pic ? <img src={api.mediaUrl(`${dir}/${pic}`)} alt="" loading="lazy" /> : <span><I.ImageIcon size={22} /></span>}
              </button>
              <div className="sm-meta"><b className="num">{s.id}</b><span className="dim num">{fmtTime(s.start)}</span><span className="sm-state">{state}</span></div>
              {(pic || hasVideo(s.id)) && <div className="sm-actions">
                {pic && <button className="btn small" onClick={() => void upscalePicture(s.id)} title={t("Make this picture sharper and larger")}><I.Sparkle size={14} />{" "}{t("Upscale picture…")}</button>}
                {hasVideo(s.id) && <button className="btn small" onClick={() => openUpscale({ kind: "take", shot: s.id, job: newestVideo(s.id).id })} title={t("Make the newest video of this shot sharper and larger")}><I.Sparkle size={14} />{" "}{t("Upscale video…")}</button>}
              </div>}
              {!!s.lyrics?.length && <p className="sm-lyric">“{s.lyrics.join(" ")}”</p>}
              <label className="sm-words">{t("What we see")}
                <textarea rows={3} value={words[s.id] ?? planned(s)} onChange={(e) => { setSaved(""); setWords((w) => ({ ...w, [s.id]: e.target.value })); }} onBlur={() => void save(s)} />
              </label>
              {saved === s.id && <span className="dim" role="status">{t("Saved. Make its picture again to see the change.")}</span>}
            </article>
          );
        })}
      </div>

      <div className="sm-foot">
        <b>{t("5 · Make it")}</b>
        <button className="btn primary" disabled={!needPicture.length || !pins.image} onClick={() => setConfirm("image")}>
          {needPicture.length ? t("Make {n} picture{n2}…", { n: needPicture.length, n2: needPicture.length === 1 ? "" : "s" }) : t("All pictures made")}</button>
        <button className="btn primary" disabled={!needVideo.length || !pins.video} onClick={() => setConfirm("video")}>
          {needVideo.length ? t("Make {n} video{n2}…", { n: needVideo.length, n2: needVideo.length === 1 ? "" : "s" }) : t("No videos to make")}</button>
        <button className="btn" onClick={onExport}>{t("Export the film…")}</button>
      </div>

      {confirm && pin && createPortal(
        <ConfirmRender count={ids.length} seconds={confirm === "video" ? shots.filter((s) => ids.includes(s.id)).reduce((n, s) => n + (s.end - s.start), 0) : 0}
          provider={pin.provider} model={pin.model} modelId={pin.model} kind={confirm} dir={dir} shots={ids} onCancel={() => setConfirm(null)} onConfirm={() => void make()} />,
        document.body)}
    </Sheet>
  );
}
