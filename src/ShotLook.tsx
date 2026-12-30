import { t } from "./i18n";
import { useState } from "react";
import { api, errorText, type StyleBibleRead } from "./api";
import { keyframeLookChanged } from "./styleStale";
import * as I from "./icons";

/** Play this one shot in another look than its scene and the film (a dream, a memory). It only changes what the next picture or take is made from: nothing is re-rendered, and a new take shows its price first. */
export function ShotLook({ dir, shotId, own, filmLook, sceneLook, onChanged }: {
  dir: string; shotId: string; own: StyleBibleRead | null; filmLook: string; sceneLook: string; onChanged: (r: StyleBibleRead) => void;
}) {
  const [err, setErr] = useState("");
  if (!own) return null;
  const mine = own.shots[shotId] ?? "";
  const set = (style: string) => { setErr(""); api.stylebible(dir, "set_shot", { shot: shotId, style: style || null }).then(onChanged).catch((e) => setErr(errorText(e))); };
  const inherited = own.styles.find((x) => x.id === sceneLook)?.name ?? filmLook;
  return (
    <div className="shot-look">
      <label className="sb-field"><span>{t("Look for this shot")}</span>
        <select aria-label={t("Look for this shot")} value={mine} onChange={(e) => set(e.target.value)}>
          <option value="">{t("Same as its")}{" "}{sceneLook !== filmLook ? t("scene") : t("film")} ({inherited})</option>
          {own.styles.filter((x) => x.id !== sceneLook).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select></label>
      <p className="dim sb-line">{mine ? t("This shot is made in its own look. Pictures and takes already made are left as they are.") : t("Pictures and takes already made are never re-rendered when a look changes.")}</p>
      {err && <div className="error-text" role="alert">{err}</div>}
    </div>
  );
}


/** The Keyframe tab's look: the picker (the keyframe is what carries a look into the video), and a plain note when the picture on screen was made in another look than the shot has now. */
export function KeyframeLook({ dir, shotId, own, filmLook, sceneLook, now, madeIn, onChanged }: {
  dir: string; shotId: string; own: StyleBibleRead | null; filmLook: string; sceneLook: string; now: string; madeIn: string | null; onChanged: (r: StyleBibleRead) => void;
}) {
  const name = (id: string) => own?.styles.find((x) => x.id === id)?.name ?? id;
  return (
    <div className="kf-look">
      <ShotLook dir={dir} shotId={shotId} own={own} filmLook={filmLook} sceneLook={sceneLook} onChanged={onChanged} />
      {keyframeLookChanged(madeIn, now) && (
        <div className="flag" role="status"><I.Alert size={14} /><span>{t("The picture below was made in")}{" "}<b>{name(madeIn!)}</b>{t(", and this shot is now")}{" "}<b>{name(now)}</b>{t(". Make a new keyframe to match it (the price is shown first); the old one stays in the versions.")}</span></div>)}
    </div>
  );
}
