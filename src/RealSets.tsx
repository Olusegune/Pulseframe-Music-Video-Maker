import { t as tr } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { api, errorText, type RealCamera, type RealModel, type RealPerson, type RealSet, type RealSetList, type RealView } from "./api";
import { BoxRoom } from "./BoxRoom";
import { SetAsk, type SetPreview } from "./SetAsk";
import { planItems, planRoom, SetPlan, type PlanItem } from "./SetPlan";
import { Sheet } from "./Sheet";
import * as I from "./icons";
import "./sets.css";

const CAMERA: [keyof RealCamera & string, string, number][] = [["x", "Across (m)", 0.1], ["z", "Depth (m)", 0.1], ["y", "Height (m)", 0.1], ["yaw", "Turn (°)", 5], ["pitch", "Tilt (°)", 5], ["fov", "How wide it sees (°)", 5]];
const THING: [keyof RealModel & string, string, number][] = [["x", "Across (m)", 0.1], ["z", "Depth (m)", 0.1], ["y", "Off the floor (m)", 0.1], ["yaw", "Turn (°)", 15]];

const PERSON: [keyof RealPerson & string, string, number][] = [["x", "Across (m)", 0.1], ["z", "Depth (m)", 0.1], ["facing", "Facing (°)", 15], ["height", "How tall (m)", 0.05]];
const TALL = 1.75;      // as setkit/people.py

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

type Spot = { x: number; z: number; y?: number; facing?: number };

/** Something or someone stands elsewhere from the shot after the one chosen. */
function StoryMove({ shots, start, disabled, onSave }: { shots: string[]; start: Spot; disabled: boolean; onSave: (shot: string, to: Spot, state: string) => void }) {
  const [shot, setShot] = useState("");
  const [to, setTo] = useState(start);
  const [state, setState] = useState("");
  const fields: [keyof Spot, string, number][] = [["x", "Across (m)", 0.1], ["z", "Depth (m)", 0.1], ...(start.facing === undefined ? [["y", "Off the floor (m)", 0.1]] : [["facing", "Facing (°)", 15]]) as [keyof Spot, string, number][]];
  return <details><summary>{start.facing === undefined ? tr("It moves during the story") : tr("They move during the story")}</summary>
    <div className="box-fields" role="group" aria-label={tr("Where to")}>
      <label className="dim">{tr("After shot")}<select className="text-input" aria-label={tr("After shot")} value={shot} onChange={(e) => setShot(e.target.value)}><option value="">{tr("Choose…")}</option>{shots.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
      {fields.map(([k, l, step]) => <Num key={k} label={tr(l)} value={to[k] ?? 0} step={step} disabled={disabled} onSave={(v) => setTo((m) => ({ ...m, [k]: v }))} />)}
      <label className="dim wide">{tr("How it is then")}<input className="text-input" placeholder={start.facing === undefined ? tr("e.g. on the floor, open") : tr("e.g. holding the basket")} value={state} maxLength={80} onChange={(e) => setState(e.target.value)} /></label></div>
    <button className="btn sm" disabled={disabled || !shot} onClick={() => onSave(shot, to, state)}>{tr("Save the move")}</button></details>;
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
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [look, setLook] = useState<SetPreview<RealSet> | null>(null);      // a change that was asked for, being looked at
  const [inside, setInside] = useState<{ name: string; other: string }[]>([]);

  const go = useCallback(async (f: () => Promise<void>) => { setErr(""); setBusy(true); try { await f(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } }, []);
  const reload = useCallback(async () => { const r = await api.realSets<RealSetList>("list", dir); setList(r.sets); return r.sets; }, [dir]);
  const show = useCallback((s: RealSet | null) => { setSet(s); setCam(s?.cameras[0]?.id ?? ""); setThing(""); setWho(""); setView(null); setLook(null); setInside([]); }, []);
  useEffect(() => { void go(async () => { const all = await reload(); if (all[0]) show(await api.realSets<RealSet>("get", dir, { set: all[0].id })); }); }, [dir, go, reload, show]);

  // the picture follows the set, the camera and the shot: drawing is free and takes a moment
  const id = set?.id, version = set?.version;
  useEffect(() => {
    if (!id || !cam) return;
    let live = true;
    api.realSets<RealView>("render", dir, { set: id, camera: cam, people: true, size: [960, 540], ...(at || first ? { shot: at || first } : {}) }).then((v) => { if (live) setView(v); }).catch((e) => { if (live) setErr(errorText(e)); });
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
  const arrange = async (steps: Record<string, unknown>[], version?: number) => {
    if (!set) return;
    setErr(""); setBusy(true);
    try {
      const next = await api.realSets<RealSet & { inside?: { name: string; other: string }[] }>("arrange", dir, { set: set.id, steps, ...(version ? { version } : {}) });
      setSet(next); setInside(next.inside ?? []);
      window.dispatchEvent(new Event("pf-media-changed"));
    } finally { setBusy(false); }
  };
  const put = (i: PlanItem, to: { x: number; z: number } | { turn: number }) => arrange([{ do: "put", what: i.id, ...to }]).catch((e) => setErr(errorText(e)));
  const pick = (i: PlanItem) => { if (i.kind === "camera") setCam(i.id); else if (i.kind === "person") { setWho(i.name); setThing(""); } else { setThing(i.id); setWho(""); } };
  const camera = set?.cameras.find((c) => c.id === cam);
  const things = (set?.models ?? []).filter((m) => !m.wall);
  const picked = things.find((m) => m.id === thing);
  const people = set?.characters ?? [];
  const person = people.find((p) => p.name === who);
  const names = [...new Set([...people.map((p) => p.name), ...(set?.cast ?? [])])];
  const middle = Math.round(Math.max(3, ...(set?.models ?? []).filter((m) => m.wall).map((m) => m.z)) * 6) / 10;      // a little past the middle of the room
  const named = (e: RealSet["events"][number]) => [...(set?.models ?? []), ...people].find((m) => m.id === (e.model || e.character))?.name ?? "";
  const locked = busy || !!set?.locked;

  return (
    <Sheet onDismiss={onClose} label={tr("3D sets")} className="real-sets">
      <div className="as-top"><I.Cube size={22} /><h2>{tr("3D sets")}</h2><div style={{ flex: 1 }} /><button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close size={18} /></button></div>
      <p className="dim">{tr("A room with real positions and cameras. Give a shot one of its cameras and its picture is painted from what that camera sees, so things stay where you put them. Moving things is free and stays on this computer.")}</p>
      {err && <p className="error-text" role="alert">{err}</p>}
      {list === null ? (!err && <p className="dim">{tr("Loading…")}</p>) : <>
        {list.length > 0 && <div className="rs-row">
          <select className="text-input" aria-label={tr("3D set")} value={set?.id ?? ""} disabled={busy} onChange={(e) => { const next = e.target.value; void go(async () => show(await api.realSets<RealSet>("get", dir, { set: next }))); }}>
            {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <button className="btn sm ghost" disabled={locked || !set?.can_undo} onClick={() => void change("undo")}>{tr("Undo")}</button>
          <button className="btn sm ghost" disabled={locked || !set?.can_redo} onClick={() => void change("redo")}>{tr("Redo")}</button></div>}
        <BoxRoom dir={dir} disabled={busy} open={list.length === 0} onMade={(s) => { show(s); void go(async () => { await reload(); }); window.dispatchEvent(new Event("pf-media-changed")); }} />
        {set && <div className="rs-body">
          <SetAsk<RealSet> dir={dir} disabled={locked} example={names.length ? tr("e.g. put {name} by the door, facing the camera", { name: names[0] }) : tr("e.g. move the table to the left, and lower the camera")} onLook={setLook}
                  ask={(words) => api.realSets<SetPreview<RealSet>>("ask", dir, { set: set.id, words, camera: cam, selected: person?.id ?? (thing || cam), ...(at || first ? { shot: at || first } : {}) })}
                  onDo={(p) => arrange(p.steps, p.version)} />
          <section aria-label={tr("Cameras")}>
            <div className="rs-chips" role="group" aria-label={tr("Cameras")}>{set.cameras.map((c) => <button key={c.id} className="btn sm" aria-pressed={c.id === cam} onClick={() => setCam(c.id)}>{tr(c.name)}</button>)}
              {camera && <button className="btn sm ghost" disabled={locked} onClick={() => void go(async () => {
                const { id: _, ...copy } = camera;
                const next = await api.realSets<RealSet>("camera_set", dir, { set: set.id, ...copy, name: tr("Camera {n}", { n: set.cameras.length + 1 }) });
                setSet(next); setCam(next.cameras[next.cameras.length - 1]?.id ?? cam);
              })}>{tr("Add a camera")}</button>}</div>
            <div className="set-two">
              {view ? <img className="rs-view" src={api.mediaUrl(`${dir}/${view.file}`)} alt={tr("The view from the camera")} /> : <div className="rs-view rs-none dim">{tr("Drawing…")}</div>}
              <SetPlan items={planItems(set)} ghosts={look ? planItems(look) : undefined} room={planRoom(set)} selected={person?.id ?? (thing || cam)} disabled={locked || !!look} onSelect={pick} onPut={put} /></div>
            {inside.map((x) => <p key={`${x.name}-${x.other}`} className="rs-warn" role="status">{tr("{name} and {other} are in the same spot.", { name: x.name, other: x.other })}</p>)}
            {view?.warnings.map((w) => <p key={w} className="rs-warn" role="status">{tr(w)}</p>)}
            {camera && <div className="box-fields" role="group" aria-label={tr("Move the camera")}>{CAMERA.map(([k, l, step]) => <Num key={`${cam}-${k}`} label={tr(l)} value={tidy(camera[k], step)} step={step} disabled={locked} onSave={(v) => void change("camera_set", { id: cam, [k]: v })} />)}</div>}
            <p className="dim">{tr("For a low shot, lower the height. Across is measured from the middle of the room, depth from the front wall.")}</p>
          </section>
          <section aria-label={tr("Things in the room")}>
            <label className="dim">{tr("Things in the room")}<select className="text-input" value={thing} onChange={(e) => { setThing(e.target.value); }}>
              <option value="">{tr("Choose a thing to move…")}</option>{things.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
            {picked && <>
              <div className="box-fields" role="group" aria-label={tr("Move {name}", { name: picked.name })}>{THING.map(([k, l, step]) => <Num key={`${thing}-${k}`} label={tr(l)} value={tidy(picked[k], step)} step={step} disabled={locked} onSave={(v) => void change("model_set", { id: thing, [k]: v })} />)}</div>
              <StoryMove key={thing} shots={shots} start={{ x: picked.x, z: picked.z, y: picked.y }} disabled={locked} onSave={(shot, to, state) => void change("event_set", { shot, model: thing, kind: "move", to, state })} /></>}
          </section>
          <section aria-label={tr("People in the room")}>
            <label className="dim">{tr("People in the room")}<select className="text-input" value={who} disabled={names.length === 0} onChange={(e) => setWho(e.target.value)}>
              <option value="">{names.length ? tr("Choose someone…") : tr("Nobody is in this project's shots yet")}</option>{names.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            {who && !person && <button className="btn sm" disabled={locked} onClick={() => void change("character_set", { name: who, x: 0, z: middle })}>{tr("Stand {name} in the room", { name: who })}</button>}
            {person && <>
              <div className="box-fields" role="group" aria-label={tr("Move {name}", { name: person.name })}>{PERSON.map(([k, l, step]) => <Num key={`${person.id}-${k}`} label={tr(l)} value={tidy(person[k] ?? TALL, step)} step={step} disabled={locked} onSave={(v) => void change("character_set", { id: person.id, [k]: v })} />)}</div>
              <p className="dim">{tr("Facing 0 looks toward the front of the room. Here a person is a plain figure; in a picture they are painted as themselves, and only in the shots they are in.")}</p>
              <StoryMove key={person.id} shots={shots} start={{ x: person.x, z: person.z, facing: person.facing }} disabled={locked} onSave={(shot, to, state) => void change("event_set", { shot, character: person.id, kind: "move", to, state })} />
              <button className="btn sm ghost" disabled={locked} onClick={() => void change("character_remove", { id: person.id })}>{tr("Take {name} out of the room", { name: person.name })}</button></>}
            {set.events.length > 0 && <ul className="rs-list">{set.events.map((e) => <li key={e.id} className="rs-row"><span>{tr("After {shot}: {name} moves", { shot: e.shot, name: named(e) })}{e.state ? ` (${e.state})` : ""}</span>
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
