import { useState } from "react";
import { api, errorText, type StyleBibleRead } from "./api";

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
      <label className="sb-field"><span>Look for this shot</span>
        <select aria-label="Look for this shot" value={mine} onChange={(e) => set(e.target.value)}>
          <option value="">Same as its {sceneLook !== filmLook ? "scene" : "film"} ({inherited})</option>
          {own.styles.filter((x) => x.id !== sceneLook).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select></label>
      <p className="dim sb-line">{mine ? "This shot is made in its own look. Pictures and takes already made are left as they are." : "Pictures and takes already made are never re-rendered when a look changes."}</p>
      {err && <div className="error-text" role="alert">{err}</div>}
    </div>
  );
}
