import { t as tr } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { api, errorText, type RealCamera, type RealModel, type RealSet, type RealSetList, type RealView } from "./api";
import { BoxRoom } from "./BoxRoom";
import { Sheet } from "./Sheet";
import * as I from "./icons";
import "./sets.css";

const CAMERA: [keyof RealCamera & string, string, number][] = [["x", "Across (m)", 0.1], ["z", "Depth (m)", 0.1], ["y", "Height (m)", 0.1], ["yaw", "Turn (°)", 5], ["pitch", "Tilt (°)", 5], ["fov", "How wide it sees (°)", 5]];
const THING: [keyof RealModel & string, string, number][] = [["x", "Across (m)", 0.1], ["z", "Depth (m)", 0.1], ["y", "Off the floor (m)", 0.1], ["yaw", "Turn (°)", 15]];

/** As shown: whole degrees, centimetres (a lens width comes back as 70.01). */
const tidy = (v: unknown, step: number) => (step >= 5 ? Math.round(Number(v)) : Math.round(Number(v) * 100) / 100);

/** A number that is saved when you leave it or press Enter, so a half-typed one is never sent. */
function Num({ label, value, step, disabled, onSave }: { label: string; value: number; step: number; disabled: boolean; onSave: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const [saved, setSaved] = useState(value);
  if (saved !== value) { setSaved(value); setText(String(value)); }      // follow a new value while drawing, not afterwards: an effect could undo what was just typed
  const save = () => { const n = Number(text); if (text.trim() === "" || !Number.isFinite(n)) setText(String(value)); else if (n !== value) onSave(n); };
  return <label className="dim">{label}<input className="text-input" type="number" step={step} aria-label={label} value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} onBlur={save}
                                              onKeyDown={(e) => { if (e.key === "Enter") save(); }} /></label>;
}

/**
 * 3D sets: rooms with real positions and cameras. A shot given one of these cameras has its picture painted from what that camera sees.
 * Everything here is free and local: nothing is sent or generated.
 */
export function RealSets({ dir, shots, onClose }: { dir: string; shots: string[]; onClose: () => void }) {
  const [list, setList] = useState<RealSetList["sets"] | null>(null);
  const [set, setSet] = useState<RealSet | null>(null);
  const [cam, setCam] = useState("");
  const [thing, setThing] = useState("");
  const [at, setAt] = useState("");
  const first = shots[0] ?? "";      // "the beginning": with no shot named the engine draws the room after every move in the story
  const [view, setView] = useState<RealView | null>(null);
  const [move, setMove] = useState({ shot: "", x: 0, z: 0, y: 0, state: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const go = useCallback(async (f: () => Promise<void>) => { setErr(""); setBusy(true); try { await f(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } }, []);
  const reload = useCallback(async () => { const r = await api.realSets<RealSetList>("list", dir); setList(r.sets); return r.sets; }, [dir]);
  const show = useCallback((s: RealSet | null) => { setSet(s); setCam(s?.cameras[0]?.id ?? ""); setThing(""); setView(null); }, []);
  useEffect(() => { void go(async () => { const all = await reload(); if (all[0]) show(await api.realSets<RealSet>("get", dir, { set: all[0].id })); }); }, [dir, go, reload, show]);

  // the picture follows the set, the camera and the shot: drawing is free and takes a moment
  const id = set?.id, version = set?.version;
  useEffect(() => {
    if (!id || !cam) return;
    let live = true;
    api.realSets<RealView>("render", dir, { set: id, camera: cam, size: [960, 540], ...(at || first ? { shot: at || first } : {}) }).then((v) => { if (live) setView(v); }).catch((e) => { if (live) setErr(errorText(e)); });
    return () => { live = false; };
  }, [dir, id, version, cam, at, first]);

  const change = (action: Parameters<typeof api.realSets>[0], data: Record<string, unknown> = {}) => go(async () => {
    if (!set) return;
    setSet(await api.realSets<RealSet>(action, dir, { set: set.id, ...data }));
    window.dispatchEvent(new Event("pf-media-changed"));
  });
  const give = (shot: string, camera: string) => go(async () => {
    if (!set) return;
    await api.setView(dir, "camera", { shot, set: camera ? set.id : "", camera });
    setSet(await api.realSets<RealSet>("get", dir, { set: set.id }));
    window.dispatchEvent(new Event("pf-media-changed"));
  });
  const camera = set?.cameras.find((c) => c.id === cam);
  const things = (set?.models ?? []).filter((m) => !m.wall);
  const picked = things.find((m) => m.id === thing);
  const named = (mid: string | null | undefined) => set?.models.find((m) => m.id === mid)?.name ?? "";
  const locked = busy || !!set?.locked;

  return (
    <Sheet onDismiss={onClose} label={tr("3D sets")} className="real-sets">
      <div className="as-top"><I.Cube size={22} /><h2>{tr("3D sets")}</h2><div style={{ flex: 1 }} /><button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close size={18} /></button></div>
      <p className="dim">{tr("A room with real positions and cameras. Give a shot one of its cameras and its picture is painted from what that camera sees, so things stay where you put them. Free: nothing is sent or made here.")}</p>
      {err && <p className="error-text" role="alert">{err}</p>}
      {list === null ? (!err && <p className="dim">{tr("Loading…")}</p>) : <>
        {list.length > 0 && <div className="rs-row">
          <select className="text-input" aria-label={tr("3D set")} value={set?.id ?? ""} disabled={busy} onChange={(e) => { const next = e.target.value; void go(async () => show(await api.realSets<RealSet>("get", dir, { set: next }))); }}>
            {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <button className="btn sm ghost" disabled={locked || !set?.can_undo} onClick={() => void change("undo")}>{tr("Undo")}</button>
          <button className="btn sm ghost" disabled={locked || !set?.can_redo} onClick={() => void change("redo")}>{tr("Redo")}</button></div>}
        <BoxRoom dir={dir} disabled={busy} open={list.length === 0} onMade={(s) => { show(s); void go(async () => { await reload(); }); window.dispatchEvent(new Event("pf-media-changed")); }} />
        {set && <div className="rs-body">
          <section aria-label={tr("Cameras")}>
            <div className="rs-chips" role="group" aria-label={tr("Cameras")}>{set.cameras.map((c) => <button key={c.id} className="btn sm" aria-pressed={c.id === cam} onClick={() => setCam(c.id)}>{tr(c.name)}</button>)}
              {camera && <button className="btn sm ghost" disabled={locked} onClick={() => void go(async () => {
                const { id: _, ...copy } = camera;
                const next = await api.realSets<RealSet>("camera_set", dir, { set: set.id, ...copy, name: tr("Camera {n}", { n: set.cameras.length + 1 }) });
                setSet(next); setCam(next.cameras[next.cameras.length - 1]?.id ?? cam);
              })}>{tr("Add a camera")}</button>}</div>
            {view ? <img className="rs-view" src={api.mediaUrl(`${dir}/${view.file}`)} alt={tr("The view from the camera")} /> : <div className="rs-view rs-none dim">{tr("Drawing…")}</div>}
            {view?.warnings.map((w) => <p key={w} className="rs-warn" role="status">{tr(w)}</p>)}
            {camera && <div className="box-fields" role="group" aria-label={tr("Move the camera")}>{CAMERA.map(([k, l, step]) => <Num key={`${cam}-${k}`} label={tr(l)} value={tidy(camera[k], step)} step={step} disabled={locked} onSave={(v) => void change("camera_set", { id: cam, [k]: v })} />)}</div>}
            <p className="dim">{tr("For a low shot, lower the height. Across is measured from the middle of the room, depth from the front wall.")}</p>
          </section>
          <section aria-label={tr("Things in the room")}>
            <label className="dim">{tr("Things in the room")}<select className="text-input" value={thing} onChange={(e) => { const m = things.find((x) => x.id === e.target.value); setThing(e.target.value); if (m) setMove({ shot: "", x: m.x, z: m.z, y: m.y, state: "" }); }}>
              <option value="">{tr("Choose a thing to move…")}</option>{things.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
            {picked && <>
              <div className="box-fields" role="group" aria-label={tr("Move {name}", { name: picked.name })}>{THING.map(([k, l, step]) => <Num key={`${thing}-${k}`} label={tr(l)} value={tidy(picked[k], step)} step={step} disabled={locked} onSave={(v) => void change("model_set", { id: thing, [k]: v })} />)}</div>
              <details><summary>{tr("It moves during the story")}</summary>
                <div className="box-fields" role="group" aria-label={tr("It moves during the story")}>
                  <label className="dim">{tr("After shot")}<select className="text-input" aria-label={tr("After shot")} value={move.shot} onChange={(e) => setMove({ ...move, shot: e.target.value })}><option value="">{tr("Choose…")}</option>{shots.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
                  {([["x", "Across (m)"], ["z", "Depth (m)"], ["y", "Off the floor (m)"]] as const).map(([k, l]) => <Num key={k} label={tr(l)} value={move[k]} step={0.1} disabled={locked} onSave={(v) => setMove((m) => ({ ...m, [k]: v }))} />)}
                  <label className="dim wide">{tr("How it is then")}<input className="text-input" placeholder={tr("e.g. on the floor, open")} value={move.state} maxLength={80} onChange={(e) => setMove({ ...move, state: e.target.value })} /></label></div>
                <button className="btn sm" disabled={locked || !move.shot} onClick={() => void change("event_set", { shot: move.shot, model: thing, kind: "move", to: { x: move.x, y: move.y, z: move.z }, state: move.state })}>{tr("Save the move")}</button></details></>}
            {set.events.length > 0 && <ul className="rs-list">{set.events.map((e) => <li key={e.id} className="rs-row"><span>{tr("After {shot}: {name} moves", { shot: e.shot, name: named(e.model) })}{e.state ? ` (${e.state})` : ""}</span>
              <button className="btn sm ghost" disabled={locked} aria-label={tr("Remove the move after {shot}", { shot: e.shot })} onClick={() => void change("event_remove", { id: e.id })}>{tr("Remove")}</button></li>)}</ul>}
          </section>
          <section aria-label={tr("Shots")}>
            <h3>{tr("Which camera each shot uses")}</h3>
            {shots.length === 0 ? <p className="dim">{tr("This project has no shots yet.")}</p> : <>
              <label className="dim">{tr("Show the room as it is in")}<select className="text-input" value={at} onChange={(e) => setAt(e.target.value)}><option value="">{tr("the beginning")}</option>{shots.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
              <ul className="rs-list rs-shots">{shots.map((s) => <li key={s} className="rs-row"><b>{s}</b>
                <select className="text-input" aria-label={tr("Camera for {s}", { s })} value={set.shots.find((x) => x.shot === s)?.camera ?? ""} disabled={locked} onChange={(e) => void give(s, e.target.value)}>
                  <option value="">{tr("No camera chosen")}</option>{set.cameras.map((c) => <option key={c.id} value={c.id}>{tr(c.name)}</option>)}</select></li>)}</ul></>}
          </section>
        </div>}
      </>}
    </Sheet>
  );
}
