import "./acting.css";

export type Timing = { verdict: string; detail: string; lag_ms?: number; correlation?: number } | "none";
export type LipMode = "first_frame" | "audio_first" | "auto";

const TIMING_TONE: Record<string, string> = { in_time: "ok", late: "warn", early: "warn", loose: "warn", own_audio: "warn", no_audio: "", no_vocal: "" };

/** The result of the free sound check, in words. */
export function TimingLine({ timing }: { timing: Timing }) {
  if (timing === "none") return <p className="dim ls-timing" role="status">There is no take of this shot to check yet.</p>;
  return <p className={`ls-timing ${TIMING_TONE[timing.verdict] === "ok" ? "ls-ok" : TIMING_TONE[timing.verdict] === "warn" ? "ls-warn" : "dim"}`} role="status">
    <b>Sound check:</b> {timing.detail}{timing.verdict === "own_audio" || timing.verdict === "loose" ? " Switch to following the song's audio, then render again." : ""}
    {timing.verdict === "late" || timing.verdict === "early" ? " A small offset can be fixed when you export; a big one needs another take." : ""}</p>;
}

/** What the Video tab says about the mouth of a sung shot, and the one-click way to change how it is made. */
export function LipSyncNote({ performer, lyrics, lipSync, audioFirst, keyframeBlocksAudio, model, mode = "first_frame", timing = null, timingBusy = false, onMode, onTiming }: {
  performer: string; lyrics: string[]; lipSync: boolean; audioFirst: boolean; keyframeBlocksAudio: boolean; model: string; mode?: LipMode;
  timing?: Timing | null; timingBusy?: boolean; onMode: (m: LipMode) => void; onTiming?: () => void;
}) {
  const check = onTiming && (
    <div className="ls-check">
      <button className="btn small ghost" disabled={timingBusy} onClick={onTiming} title="Compares the sound in the take with the song's vocal on this computer. No AI, nothing is sent anywhere.">{timingBusy ? "Checking…" : "Check this take's sound against the song (free)"}</button>
      {timing && <TimingLine timing={timing} />}
    </div>);
  if (lipSync) {
    return (
      <div className="note" role="note"><div className="ls-body">
        <p>Lip-sync: {performer} sings “{lyrics.join(" / ")}” and the model is given the song's vocal under this shot to follow.
          {audioFirst && <> Your keyframe is a <b>reference picture</b> here, not the first frame, so the opening of the take may differ from it.</>}</p>
        {audioFirst && mode === "audio_first" && <div className="ls-choice"><button className="link" onClick={() => onMode("first_frame")}>Use the keyframe as the first frame instead</button></div>}
        {audioFirst && mode === "auto" && <div className="ls-choice"><span className="dim">Chosen automatically: this shot shows a mouth. </span><button className="link" onClick={() => onMode("first_frame")}>Always use the keyframe as the first frame instead</button></div>}
        {check}
      </div></div>);
  }
  if (keyframeBlocksAudio) {
    const auto = mode === "auto";
    return (
      <div className="note warn" role="note"><div className="ls-body">
        <p>{performer} sings here. {model} can follow the song's audio, but not together with a first frame, and your keyframe is the first frame.
          {auto ? <> This shot is too wide for a mouth to be watched, so Auto keeps the keyframe and the mouth follows the <b>words in the prompt only</b>.</>
                : <> So the mouth follows the <b>words in the prompt only</b>: close, but not in time with the music.</>}</p>
        <div className="ls-choice">
          <span className="dim">{auto ? "Close-ups and medium shots with a vocal already follow the song's audio. "
                                      : "The keyframe becomes a reference picture and the song's vocal is sent, so the mouth follows the music; the opening may differ from the keyframe. "}
            This applies to every sung shot in the project, and you can switch back. Or keep the keyframe and run <i>Lip-sync this take…</i> afterwards (priced by the second).</span>
          <button className="btn small ls-gold" onClick={() => onMode("audio_first")}>Follow the song's audio instead</button>
          {!auto && <button className="link" onClick={() => onMode("auto")}>Or let PULSEFRAME choose shot by shot (close-ups follow the audio)</button>}
        </div>
        {check}
      </div></div>);
  }
  return <div className="note" role="note"><div className="ls-body"><p>{performer} sings here, but this model can't take reference audio, so the mouth follows the words in the prompt only.</p>{check}</div></div>;
}
