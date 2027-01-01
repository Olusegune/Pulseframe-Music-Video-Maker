import { t as tr } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { api, errorText, type SetViewStatus } from "./api";
import { Fold } from "./Fold";

/**
 * The shot's set as its camera sees it: the layout the starting picture is painted from. A project with no set yet is offered one.
 * Drawing is free and local; nothing is made again by itself when the set changes.
 */
export function SetViewPanel({ dir, shot }: { dir: string; shot: string | undefined }) {
  const [state, setState] = useState<SetViewStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async (f: () => Promise<SetViewStatus>, changes = true) => {
    setBusy(true); setErr("");
    try { const r = await f(); setState(r ?? null); if (changes) window.dispatchEvent(new Event("pf-setview-changed")); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }, []);

  useEffect(() => {
    setState(null);
    if (!shot) return;
    const read = () => { void load(async () => api.setView(dir, "status", { shot }), false); };
    read();
    window.addEventListener("pf-media-changed", read);
    return () => window.removeEventListener("pf-media-changed", read);
  }, [dir, shot, load]);

  const manage = <button className="btn sm" onClick={() => window.dispatchEvent(new Event("pf-open-sets"))}>{state?.sets?.length ? tr("Open 3D sets…") : tr("Make a 3D set…")}</button>;
  if (!shot || !state?.film) return err ? <p className="error-text">{err}</p> : null;
  if (!state.sets?.length) return (
    <Fold id="setview" title={tr("3D set")} hint={tr("none yet")}>
      <p className="dim">{tr("A simple 3D room with real cameras. The shot's picture is painted from the camera you choose, so the walls and furniture stay where you put them, from any side. Free to make.")}</p>{manage}
      {err && <p className="error-text">{err}</p>}
    </Fold>);
  const chosen = state.chosen ? `${state.chosen.set}/${state.chosen.camera}` : "";
  const view = state.view;
  const pick = (v: string) => { const [set, camera] = v.split("/"); void load(() => api.setView(dir, "camera", { shot, set: set ?? "", camera: camera ?? "" })); };
  return (
    <Fold id="setview" title={tr("3D set")} hint={view?.file ? `${view.set_name}: ${view.camera_name}` : tr("off")}>
      <select className="text-input" aria-label={tr("Set camera for this shot")} value={chosen} disabled={busy} onChange={(e) => pick(e.target.value)}>
        <option value="">{tr("Pick a camera")}</option>
        {state.sets.map((s) => <optgroup key={s.id} label={s.name}>{s.cameras.map((c) => <option key={c.id} value={`${s.id}/${c.id}`}>{s.name}: {c.name}</option>)}</optgroup>)}
      </select>
      {chosen && <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
        <input type="checkbox" checked={state.on} disabled={busy} onChange={(e) => { const on = e.target.checked; void load(() => api.setView(dir, "use", { shot, on })); }} />
        {tr("Use the set for this shot's picture")}
      </label>}
      {chosen && state.on && state.picture_camera && <label style={{ display: "block", marginTop: 8 }}>
        <span className="dim">{tr("The place picture shows the view from")}</span>
        <select className="text-input" aria-label={tr("The place picture shows the view from")} value={state.picture_camera} disabled={busy}
                onChange={(e) => { const camera = e.target.value; void load(() => api.setView(dir, "picture", { shot, set: state.chosen!.set, camera })); }}>
          {state.sets.find((s) => s.id === state.chosen!.set)?.cameras.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value="any">{tr("Any angle (always use it)")}</option>
        </select>
      </label>}
      {view?.file && view.other_angle && <p className="dim">{tr("This camera sees the place from another angle, so the place picture does not set the layout here.")}</p>}
      {view?.file && <img src={api.mediaUrl(`${dir}/${view.file}`)} alt={tr("The set from this shot's camera")} style={{ width: "100%", borderRadius: 6, marginTop: 8 }} />}
      {view?.file && view.warning && <p className="rs-warn" role="status">{tr(view.warning)} {tr("Or switch the set off for this shot's picture.")}</p>}
      {view?.words && <p className="dim">{view.words}</p>}
      {view?.reason && <p className="dim">{tr(view.reason)}</p>}
      {state.changed && <p className="error-text" role="status">{tr("The set has changed since this shot's picture was made.")}</p>}
      {manage}
      {err && <p className="error-text">{err}</p>}
    </Fold>
  );
}
