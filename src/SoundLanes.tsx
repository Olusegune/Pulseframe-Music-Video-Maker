import { useEffect, useState } from "react";
import { api, errorText, fmtTime, type SoundLanes } from "./api";

const W = 1000;
const LANE = { song: { y: 0, h: 74 }, words: { y: 84, h: 20 }, shots: { y: 114, h: 20 }, layers: { y: 144, h: 20 } };
const H = 172;

/** The pure drawing: the song, the words, each shot's own sound and the layers, all on one clock. Click anywhere to go to that moment. */
export function Lanes({ data, time, onSeek }: { data: SoundLanes; time: number; onSeek?: (t: number) => void }) {
  const dur = Math.max(0.1, data.duration);
  const x = (t: number) => Math.max(0, Math.min(W, (t / dur) * W));
  const w = (a: number, b: number) => Math.max(1.5, x(b) - x(a));
  const bars = data.wave.length || 1;
  return (
    <svg className="sl" viewBox={`0 0 ${W} ${H}`} role="img" preserveAspectRatio="none"
         aria-label={`Sound lanes: the song with ${data.beats.length} beats, ${data.words.length} lines of words, ${data.shots.length} shots, ${data.layers.length} layers`}
         onClick={(e) => { if (!onSeek) return; const r = e.currentTarget.getBoundingClientRect(); onSeek(((e.clientX - r.left) / r.width) * dur); }}>
      {data.sections.map((s, i) => (
        <g key={i}><rect x={x(s.start)} y={LANE.song.y} width={w(s.start, s.end)} height={LANE.song.h} className={`sl-sec ${i % 2 ? "b" : "a"}`} />
          <text x={x(s.start) + 3} y={LANE.song.y + 10} className="sl-t">{s.label ?? ""}</text></g>))}
      {data.wave.map((v, i) => { const bw = W / bars; const h = Math.max(1, v * (LANE.song.h - 18)); return <rect key={i} x={i * bw} y={LANE.song.y + LANE.song.h - h} width={Math.max(0.6, bw - 0.4)} height={h} className="sl-wave" />; })}
      {data.beats.map((b, i) => <line key={`b${i}`} x1={x(b)} x2={x(b)} y1={LANE.song.y + LANE.song.h - 6} y2={LANE.song.y + LANE.song.h} className="sl-beat" />)}
      {data.downbeats.map((b, i) => <line key={`d${i}`} x1={x(b)} x2={x(b)} y1={LANE.song.y + LANE.song.h - 14} y2={LANE.song.y + LANE.song.h} className="sl-down" />)}
      <text x={2} y={LANE.words.y + 14} className="sl-l">Words</text>
      {data.words.map((l, i) => <rect key={i} x={x(l.start)} y={LANE.words.y} width={w(l.start, l.end)} height={LANE.words.h} className="sl-word"><title>{`${fmtTime(l.start)} ${l.text}`}</title></rect>)}
      <text x={2} y={LANE.shots.y + 14} className="sl-l">Shot sound</text>
      {data.shots.map((s) => <rect key={s.shot} x={x(s.start)} y={LANE.shots.y} width={Math.max(1, w(s.start, s.end) - 0.8)} height={LANE.shots.h}
                                   className={`sl-shot ${s.own_sound === true ? "on" : s.own_sound === false ? "off" : "unk"}`}>
        <title>{`${s.shot}: ${!s.take ? "no take yet" : s.own_sound === true ? "it has sound of its own" : s.own_sound === false ? "no sound of its own" : "sound not measured yet"}`}</title></rect>)}
      <text x={2} y={LANE.layers.y + 14} className="sl-l">Layers</text>
      {data.layers.map((l) => <rect key={l.id} x={x(l.start)} y={LANE.layers.y} width={w(l.start, l.end)} height={LANE.layers.h} className={`sl-layer ${l.enabled ? "" : "off"}`}><title>{`${l.kind}: ${l.label}`}</title></rect>)}
      <line x1={x(time)} x2={x(time)} y1={0} y2={H} className="sl-head" />
    </svg>
  );
}

/** One place to see whether what you hear lines up with what you see. */
export function SoundLanesSheet({ dir, time, onSeek, onClose }: { dir: string; time: number; onSeek: (t: number) => void; onClose: () => void }) {
  const [data, setData] = useState<SoundLanes | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api.soundLanes(dir).then(setData).catch((e) => setError(errorText(e))); }, [dir]);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass wide" role="dialog" aria-label="Sound lanes" onClick={(e) => e.stopPropagation()}>
        <h2>Sound and words</h2>
        <p className="sub">The song with its beats and sections, the words, which shots bring their own sound, and your text and picture layers, on one clock. Click to go to a moment.</p>
        {!data && !error && <p className="dim">Reading the project…</p>}
        {data && <>
          <Lanes data={data} time={time} onSeek={(t) => onSeek(t)} />
          <p className="dim">{data.bpm ? `${Math.round(data.bpm)} BPM · ` : ""}{fmtTime(data.duration)} · {data.words.length} lines · {data.own_sound_shots} of {data.shots.length} shots have sound of their own · {data.layers.length} layer{data.layers.length === 1 ? "" : "s"}.
            <span className="sl-key"> Shot sound: <i className="on" /> has its own sound <i className="off" /> none <i className="unk" /> not measured (open a shot's Sound to measure it)</span></p></>}
        {error && <div className="error-text">{error}</div>}
        <div className="sheet-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
