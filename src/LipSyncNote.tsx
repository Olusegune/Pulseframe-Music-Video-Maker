import { t } from "./i18n";
import "./acting.css";

export type Timing = { verdict: string; detail: string; lag_ms?: number; correlation?: number } | "none";
export type SingSetting = "auto" | "on" | "off" | "silent";
export type LipMode = "first_frame" | "audio_first" | "auto";

const TIMING_TONE: Record<string, string> = { in_time: "ok", late: "warn", early: "warn", loose: "warn", own_audio: "warn", no_audio: "", no_vocal: "" };

/** The result of the free sound check, in words. */
export function TimingLine({ timing }: { timing: Timing }) {
  if (timing === "none") return <p className="dim ls-timing" role="status">{t("There is no take of this shot to check yet.")}</p>;
  return <p className={`ls-timing ${TIMING_TONE[timing.verdict] === "ok" ? "ls-ok" : TIMING_TONE[timing.verdict] === "warn" ? "ls-warn" : "dim"}`} role="status">
    <b>{t("Sound check:")}</b> {timing.detail}{timing.verdict === "own_audio" || timing.verdict === "loose" ? t(" Switch to following the song's audio, then render again.") : ""}
    {timing.verdict === "late" || timing.verdict === "early" ? t(" A small offset can be fixed when you export; a big one needs another take.") : ""}</p>;
}

export const NUDGES = [-0.3, -0.1, 0.1, 0.3];

/** What a lip-sync nudge means, in words. Pure. */
export function nudgeText(v: number): string {
  if (!v) return t("No nudge: the mouth follows the song as the model made it.");
  const s = Math.abs(v).toFixed(2).replace(/0$/, "");
  return v > 0 ? t("The film shows this take {s} s later, so a mouth that comes late arrives sooner.", { s }) : t("The first picture is held {s} s first, so a mouth that comes early arrives later.", { s });
}

/** Mouth early or late against the song? Move it by tenths of a second. It is applied when the film is exported and never changes the take. */
export function NudgeControl({ value, onChange, onMeasure, measured }: { value: number; onChange: (v: number) => void; onMeasure?: (eye?: boolean) => void; measured?: { confident: boolean; suggest: number; note: string } | "busy" | null }) {
  const clamp = (x: number) => Math.round(Math.max(-0.5, Math.min(0.5, x)) * 100) / 100;
  return (
    <div className="ls-nudge" role="group" aria-label={t("Move the mouth against the song")}>
      <span className="dim">{t("Mouth too early or too late?")}</span>
      {NUDGES.map((n) => <button key={n} className="btn small ghost" onClick={() => onChange(clamp(value + n))}>{n > 0 ? `+${n}` : n} s</button>)}
      {value !== 0 && <button className="link" onClick={() => onChange(0)}>{t("reset")}</button>}
      {onMeasure && <button className="btn small" disabled={measured === "busy"} onClick={() => onMeasure()} title={t("Compares the movement in this take with the vocal, on this computer. Free.")}>{measured === "busy" ? t("Measuring…") : t("Measure it for me (free)")}</button>}
      {onMeasure && measured && measured !== "busy" && !measured.confident && <button className="btn small" onClick={() => onMeasure(true)} title={t("Sends about a dozen pictures of this take to your AI brain, which says whether the mouth is open or closed in each. Uses your AI brain's credit; free with a local one.")}>{t("Look at the mouth with the AI brain")}</button>}
      {measured && measured !== "busy" && <span className="ls-nudge-note" role="status">{measured.note}{measured.confident && measured.suggest !== 0 && measured.suggest !== value && <> <button className="link" onClick={() => onChange(measured.suggest)}>{t("Use")}{" "}{measured.suggest > 0 ? "+" : ""}{measured.suggest} s</button></>}</span>}
      <span className="dim ls-nudge-note" role="status">{nudgeText(value)}</span>
    </div>);
}

/** Does someone on screen sing this? The app guesses; this is where the person says. A narrator or a voice-over (a man remembering his childhood) is not sung by the child shown. */
export function SingChoice({ performer, value, onChange }: { performer: string | null; value: SingSetting; onChange: (v: SingSetting) => void }) {
  const who = performer ?? t("someone on screen");
  const opt = (v: SingSetting, label: string, title: string) => <button key={v} role="radio" aria-checked={value === v} className={value === v ? "on" : ""} title={title} onClick={() => onChange(v)}>{label}</button>;
  return (
    <div className="ls-sing" role="radiogroup" aria-label={t("Does {who} sing this on screen?", { who: who })}>
      <span className="dim">{t("Does {who} sing or speak in this shot?", { who: who })}</span>
      <div className="seg ls-seg">
        {opt("auto", "Auto", t("Let PULSEFRAME decide: a lead in a medium shot or closer, or words in the shot that say someone sings or speaks"))}
        {opt("on", t("Sync the mouth"), t("Always sync a mouth to the vocal in this shot"))}
        {opt("silent", "Silent", t("Nobody in this shot sings or speaks: no mouth is synced, no spoken line is sent, and the prompt asks for closed, resting mouths"))}
        {opt("off", "Voice-over", t("Never sync a mouth in this shot: the vocal belongs to someone else, or to a memory"))}
      </div>
    </div>);
}

/** What the Video tab says about the mouth of a sung shot, and the one-click way to change how it is made. */
export function LipSyncNote({ performer, lyrics, lipSync, audioFirst, keyframeBlocksAudio, model, mode = "first_frame", timing = null, timingBusy = false, sing = "auto", vocalHeard = 0, nudge, onNudge, onMeasure, measured, onMode, onTiming, onSing }: {
  performer: string | null; lyrics: string[]; lipSync: boolean; audioFirst: boolean; keyframeBlocksAudio: boolean; model: string; mode?: LipMode;
  timing?: Timing | null; timingBusy?: boolean; sing?: SingSetting; vocalHeard?: number; nudge?: number; onNudge?: (v: number) => void; onMeasure?: (eye?: boolean) => void; measured?: { confident: boolean; suggest: number; note: string } | "busy" | null; onMode: (m: LipMode) => void; onTiming?: () => void; onSing?: (v: SingSetting) => void;
}) {
  const choice = onSing ? <SingChoice performer={performer} value={sing} onChange={onSing} /> : null;
  if (!performer) {
    // a vocal is heard but nobody on screen is treated as singing it: say so, and say how to change it
    return (
      <div className="note" role="note"><div className="ls-body">
        <p>{sing === "off" ? t("You marked this shot as not sung on screen, so no mouth is synced.") : t("A vocal is heard under this shot ({n} s) but nobody on screen is treated as singing it, so no mouth is synced.", { n: vocalHeard.toFixed(1) })}{" "}{t("Right for a narrator, a voice-over or a memory.")}</p>
        {choice}
      </div></div>);
  }
  const nudgeUi = onNudge ? <NudgeControl value={nudge ?? 0} onChange={onNudge} onMeasure={onMeasure} measured={measured} /> : null;
  const check = onTiming && (
    <div className="ls-check">
      <button className="btn small ghost" disabled={timingBusy} onClick={onTiming} title={t("Compares the sound in the take with the song's vocal on this computer. No AI, nothing is sent anywhere.")}>{timingBusy ? t("Checking…") : t("Check this take's sound against the song (free)")}</button>
      {timing && <TimingLine timing={timing} />}
    </div>);
  if (lipSync) {
    return (
      <div className="note" role="note"><div className="ls-body">
        <p>{t("Lip-sync:")}{" "}{performer}{" "}{t("sings “")}{lyrics.join(" / ")}{t("” and the model is given the song's vocal under this shot to follow.")}
          {audioFirst && <>{" "}{t("Your keyframe is a")}{" "}<b>{t("reference picture")}</b>{" "}{t("here, not the first frame, so the opening of the take may differ from it.")}</>}</p>
        {audioFirst && mode === "audio_first" && <div className="ls-choice"><button className="link" onClick={() => onMode("first_frame")}>{t("Use the keyframe as the first frame instead")}</button></div>}
        {audioFirst && mode === "auto" && <div className="ls-choice"><span className="dim">{t("Chosen automatically: this shot shows a mouth.")}{" "}</span><button className="link" onClick={() => onMode("first_frame")}>{t("Always use the keyframe as the first frame instead")}</button></div>}
        {check}
        {nudgeUi}
        {choice}
      </div></div>);
  }
  if (keyframeBlocksAudio) {
    const auto = mode === "auto";
    return (
      <div className="note warn" role="note"><div className="ls-body">
        <p>{performer}{" "}{t("sings here.")}{" "}{model}{" "}{t("can follow the song's audio, but not together with a first frame, and your keyframe is the first frame.")}
          {auto ? <>{" "}{t("This shot is too wide for a mouth to be watched, so Auto keeps the keyframe and the mouth follows the")}{" "}<b>{t("words in the prompt only")}</b>.</>
                : <>{" "}{t("So the mouth follows the")}{" "}<b>{t("words in the prompt only")}</b>{t(": close, but not in time with the music.")}</>}</p>
        <div className="ls-choice">
          <span className="dim">{auto ? t("Close-ups and medium shots with a vocal already follow the song's audio. ")
                                      : t("The keyframe becomes a reference picture and the song's vocal is sent, so the mouth follows the music; the opening may differ from the keyframe. ")}
            {t("This applies to every sung shot in the project, and you can switch back. Or keep the keyframe and run")}{" "}<i>{t("Lip-sync this take…")}</i>{" "}{t("afterwards (priced by the second).")}</span>
          <button className="btn small ls-gold" onClick={() => onMode("audio_first")}>{t("Follow the song's audio instead")}</button>
          {!auto && <button className="link" onClick={() => onMode("auto")}>{t("Or let PULSEFRAME choose shot by shot (close-ups follow the audio)")}</button>}
        </div>
        {check}
        {nudgeUi}
        {choice}
      </div></div>);
  }
  return <div className="note" role="note"><div className="ls-body"><p>{t("{performer} sings here, but this model can't take reference audio, so the mouth follows the words in the prompt only.", { performer: performer })}</p>{check}{nudgeUi}{choice}</div></div>;
}
