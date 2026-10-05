import "./acting.css";
/** What the Video tab says about the mouth of a sung shot, and the one-click way to change how it is made. */
export function LipSyncNote({ performer, lyrics, lipSync, audioFirst, keyframeBlocksAudio, model, onMode }: {
  performer: string; lyrics: string[]; lipSync: boolean; audioFirst: boolean; keyframeBlocksAudio: boolean; model: string; onMode: (m: "first_frame" | "audio_first") => void;
}) {
  if (lipSync) {
    return (
      <div className="note" role="note">
        Lip-sync: {performer} sings “{lyrics.join(" / ")}” and the model is given the song's vocal under this shot to follow.
        {audioFirst && <> Your keyframe is a <b>reference picture</b> here, not the first frame, so the opening of the take may differ from it. <button className="link" onClick={() => onMode("first_frame")}>Use the keyframe as the first frame instead</button></>}
      </div>);
  }
  if (keyframeBlocksAudio) {
    return (
      <div className="note warn" role="note">
        {performer} sings here. {model} can follow the song's audio, but not together with a first frame, and your keyframe is the first frame. So the mouth follows the <b>words in the prompt only</b>: close, but not in time with the music.
        <div className="ls-choice"><button className="btn small" onClick={() => onMode("audio_first")}>Follow the song's audio instead</button>
          <span className="dim">The keyframe becomes a reference picture and the song's vocal is sent, so the mouth follows the music; the opening may differ from the keyframe. This applies to every sung shot in the project, and you can switch back. Or keep the keyframe and run <i>Lip-sync this take…</i> afterwards (priced by the second).</span></div>
      </div>);
  }
  return <div className="note" role="note">{performer} sings here, but this model can't take reference audio, so the mouth follows the words in the prompt only.</div>;
}
