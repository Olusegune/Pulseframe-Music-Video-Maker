import { useEffect, useRef, useState } from "react";
import { api } from "./api";

type Track = { id: string; role: string; order: number; visible?: boolean; solo?: boolean };
type Clip = { id: string; track: string; source: string; at_s: number; seconds: number; src_in?: number; opacity?: number; scale?: number; x?: number; y?: number; fade_in?: number; fade_out?: number };
type State = { tracks?: Track[]; clips?: Clip[]; sources?: { id: string; file?: string | null }[] };
const FPS = 24;
const VIDEO = /\.(mp4|mov|webm|mkv|m4v)$/i;

/** The cutaway on the film at this moment (the top track wins), so the player shows what the export will: B-roll used to be visible only in Preview and in the finished file. */
export function cutawayAt(st: State, time: number): { clip: Clip; file: string; alpha: number } | null {
  let tracks = (st.tracks ?? []).filter((t) => t.role === "broll" && t.visible !== false);
  if (tracks.some((t) => t.solo)) tracks = tracks.filter((t) => t.solo);
  const order = new Map(tracks.map((t) => [t.id, t.order]));
  const on = (st.clips ?? []).filter((c) => order.has(c.track) && time >= c.at_s && time < c.at_s + c.seconds).sort((a, b) => order.get(b.track)! - order.get(a.track)!);
  for (const clip of on) {
    const file = st.sources?.find((s) => s.id === clip.source)?.file;
    if (!file) continue;
    const since = time - clip.at_s, left = clip.at_s + clip.seconds - time;
    const fade = (frames: number | undefined, t: number) => (frames ? Math.min(1, t / (frames / FPS)) : 1);
    return { clip, file, alpha: (clip.opacity ?? 1) * fade(clip.fade_in, since) * fade(clip.fade_out, left) };
  }
  return null;
}

export function PlayerBroll({ dir, time, playing, stamp }: { dir: string; time: number; playing: boolean; stamp?: string }) {
  const [st, setSt] = useState<State>({});
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let live = true;
    const pull = () => Promise.resolve(api.timeline<State>(dir, "state")).then((s) => { if (live) setSt(s ?? {}); }).catch(() => { if (live) setSt({}); });
    pull();
    window.addEventListener("focus", pull);                              // the project can be changed outside this window
    window.addEventListener("pf-cutaways", pull);
    return () => { live = false; window.removeEventListener("focus", pull); window.removeEventListener("pf-cutaways", pull); };
  }, [dir, stamp]);
  const now = cutawayAt(st, time);
  const at = now ? (now.clip.src_in ?? 0) / FPS + (time - now.clip.at_s) : 0;
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const want = Number.isFinite(v.duration) ? Math.min(at, Math.max(0, v.duration - 0.05)) : at;
    if (Math.abs(v.currentTime - want) > (playing ? 0.3 : 0.05)) v.currentTime = want;          // while playing it runs on its own and is only pulled back when it drifts
    if (playing && want < (v.duration || Infinity) - 0.1) void v.play()?.catch(() => {});
    else v.pause();
  }, [at, playing, now?.clip.id]);
  if (!now) return null;
  const { clip } = now;
  const style = { opacity: now.alpha, transform: `translate(${(clip.x ?? 0) * 100}%, ${(clip.y ?? 0) * 100}%) scale(${clip.scale ?? 1})` };
  const src = api.mediaUrl(`${dir}/${now.file}`);
  return VIDEO.test(now.file)
    ? <video key={clip.id} ref={video} className="clip player-broll" data-testid="player-broll" src={src} style={style} muted playsInline preload="auto" />
    : <img key={clip.id} className="clip player-broll" data-testid="player-broll" alt="" src={src} style={style} />;
}
