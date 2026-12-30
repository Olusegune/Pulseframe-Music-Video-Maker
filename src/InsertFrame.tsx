import { t } from "./i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type CustomFrameMade, type CustomFrameState } from "./api";
import { ask } from "./ask";
import * as I from "./icons";

type Mode = "generate" | "colour" | "text" | "picture" | "clip";
const MODES: { id: Mode; label: string; hint: string; free: boolean }[] = [
  { id: "generate", label: t("Generate it"), hint: t("Describe it; render it like any shot, with the model and quality you choose"), free: false },
  { id: "colour", label: t("Colour card"), hint: t("A colour or gradient"), free: true },
  { id: "text", label: t("Text card"), hint: t("Your words on a colour, a gradient or a picture"), free: true },
  { id: "picture", label: t("My picture"), hint: t("With a slow camera move"), free: true },
  { id: "clip", label: t("My clip"), hint: t("Cut at the end of the frame, repeats if shorter"), free: true },
];
const MOVES = [["zoom_in", t("Zoom in")], ["zoom_out", t("Zoom out")], ["pan_left", t("Pan left")], ["pan_right", t("Pan right")], ["none", "Still"]];
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/**
 * Insert a frame into the timeline: a new shot of the length you choose, next to a shot you pick. It uses time the song already has (the empty
 * stretch beside that shot first; only what is still missing is cut from the shot, which keeps a second), so nothing after it moves.
 */
export function InsertFrameSheet({ dir, shot, at, onClose, onDone }: { dir: string; shot?: string; at?: number | null; onClose: () => void; onDone: (id: string) => void }) {
  const [st, setSt] = useState<CustomFrameState | null>(null);
  const [anchor, setAnchor] = useState(shot ?? "");
  const [where, setWhere] = useState<"before" | "after">("after");
  const [place, setPlace] = useState<"next" | "at">(at != null ? "at" : "next");
  const [when, setWhen] = useState(at != null ? at.toFixed(1) : "");
  const [words, setWords] = useState("");
  const [sub, setSub] = useState("");
  const [ink, setInk] = useState("#ffffff");
  const [size, setSize] = useState(0.09);
  const [length, setLength] = useState(3);
  const [mode, setMode] = useState<Mode>("generate");
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState("");
  const [c1, setC1] = useState("#101820");
  const [c2, setC2] = useState("#101820");
  const [motion, setMotion] = useState("zoom_in");
  const [who, setWho] = useState<"same" | "pick" | "none">("same");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.customFrame(dir, "state").then((s) => { setSt(s); setAnchor((a) => a || s?.shots?.[0]?.id || ""); }).catch((e) => setErr(errorText(e)));
  }, [dir]);

  const choose = async () => {
    const exts = mode === "clip" ? ["mp4", "mov", "webm", "m4v", "mkv"] : ["png", "jpg", "jpeg", "webp"];
    const f = await open({ filters: [{ name: mode === "clip" ? t("Video clip") : "Picture", extensions: exts }] });
    if (typeof f === "string") setFile(f);
  };
  const whenN = Number(when);
  const placed = place === "next" ? !!anchor : when.trim() !== "" && Number.isFinite(whenN) && whenN >= 0;
  const ready = placed && (mode === "generate" ? !!prompt.trim() : mode === "colour" ? true : mode === "text" ? !!words.trim() : !!file);
  const go = async () => {
    setBusy(true); setErr("");
    try {
      const r = await api.customFrame<CustomFrameMade>(dir, "insert", {
        ...(place === "at" ? { at: whenN } : { shot: anchor, where }), length, mode, prompt: mode === "generate" ? prompt : undefined,
        text: mode === "text" ? words : undefined, subtitle: mode === "text" && sub.trim() ? sub : undefined, text_color: ink, size,
        file: file || undefined, color: c1, color2: c2, motion, cast: who === "pick" ? picked : who,
      });
      onDone(r.shot);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const added = (st?.shots ?? []).filter((s) => s.custom || s.intro);
  const same = async (id: string) => {
    setBusy(true); setErr("");
    try { await api.customFrame(dir, "cast", { shot: id }); setSt(await api.customFrame(dir, "state")); onDone(""); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    if (!await ask(t("Remove the frame {id}? Time it took from a neighbouring shot goes back to it. Its picture or video files stay until you use Clean up.", { id: id }), { ok: t("Remove the frame"), danger: true })) return;
    setBusy(true); setErr("");
    try { await api.customFrame(dir, "remove", { shot: id }); setSt(await api.customFrame(dir, "state")); onDone(""); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const a = st?.shots.find((s) => s.id === anchor);

  return (
    <Sheet onDismiss={onClose} label={t("Insert a frame")} className="insert-frame">
        <div className="vs-head"><h2>{t("Insert a frame")}</h2><div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close size={18} /></button></div>
        <p className="sub">{t("A new shot in the film: a card, a held picture, your own clip or something generated. It takes time the song already has, so nothing after it moves and the film stays in sync. It is an ordinary shot afterwards: edit its prompt, camera and model, render takes and review it like any other.")}</p>
        <div className="if-modes" role="tablist" aria-label={t("Where it goes")}>
          <button role="tab" aria-selected={place === "next"} className={`if-mode ${place === "next" ? "on" : ""}`} onClick={() => setPlace("next")}><b>{t("Next to a shot")}</b><span className="dim">{t("Before or after one")}</span></button>
          <button role="tab" aria-selected={place === "at"} className={`if-mode ${place === "at" ? "on" : ""}`} onClick={() => setPlace("at")}><b>{t("At a moment")}</b><span className="dim">{t("Anywhere in the song, even inside a shot")}</span></button>
        </div>
        {place === "at" && <div className="if-row">
          <label className="field"><span>{t("At (seconds)")}</span>
            <input className="text-input" inputMode="decimal" value={when} onChange={(e) => setWhen(e.target.value)} aria-label={t("Moment in seconds")} placeholder="e.g. 62.5" /></label>
          {at != null && <button className="btn small ghost" onClick={() => setWhen(at.toFixed(1))}>{t("Use the playhead (")}{clock(at)})</button>}
        </div>}
        {place === "at" && <p className="dim">{t("Inside a shot, the shot is split there: it keeps the part before, the frame follows, and the rest (a second or more) becomes its own shot. Remove the frame and the shot is put back together.")}</p>}
        <div className="if-row" hidden={place === "at"}>
          <label className="field"><span>{t("Put it")}</span>
            <select className="text-input" value={where} onChange={(e) => setWhere(e.target.value as "before" | "after")}>
              <option value="before">{t("before")}</option><option value="after">{t("after")}</option></select></label>
          <label className="field if-grow"><span>{t("shot")}</span>
            <select className="text-input" value={anchor} onChange={(e) => setAnchor(e.target.value)}>
              {(st?.shots ?? []).map((s) => <option key={s.id} value={s.id}>{s.id} · {clock(s.start)}{" "}{t("to")}{" "}{clock(s.end)}{s.intro || s.custom ? t(" (added)") : ""}</option>)}</select></label>
          <label className="field"><span>{t("Length (s)")}</span>
            <input className="text-input" type="number" min={st?.min ?? 0.5} max={st?.max ?? 15} step={0.5} value={length} onChange={(e) => setLength(Number(e.target.value))} /></label>
        </div>
        {place === "next" && a && <p className="dim">{t("Next to {id}, which lasts {n} s. If the song has no empty stretch there, the missing time is cut from {id2} (it keeps at least a second).", { id: a.id, n: (a.end - a.start).toFixed(1), id2: a.id })}</p>}
        <div className="if-modes" role="tablist" aria-label={t("What the frame shows")}>
          {MODES.map((m) => (
            <button key={m.id} role="tab" aria-selected={mode === m.id} className={`if-mode ${mode === m.id ? "on" : ""}`} onClick={() => { setMode(m.id); setMotion(m.id === "text" || m.id === "colour" ? "none" : "zoom_in"); }} title={m.hint}>
              <b>{m.label}</b><span className="dim">{m.free ? t("Free") : t("Priced when rendered")}</span></button>))}
        </div>
        {mode === "generate" && <>
          <label className="field"><span>{t("What it shows")}</span>
            <textarea className="text-input" rows={3} maxLength={600} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={t("Golden light drifts across burgundy velvet, slow push-in")} /></label>
          <fieldset className="if-who"><legend>{t("Who and where")}</legend>
            <label><input type="radio" name="who" checked={who === "same"} onChange={() => setWho("same")} />{" "}{t("Same people and place as")}{" "}{anchor || t("the neighbouring shot")}{a && a.performers.length ? ` (${a.performers.join(", ")})` : ""}</label>
            <label><input type="radio" name="who" checked={who === "pick"} onChange={() => setWho("pick")} />{" "}{t("Choose the people")}</label>
            {who === "pick" && <div className="if-pick">{(st?.cast ?? []).map((n) => (
              <label key={n} className="chip"><input type="checkbox" checked={picked.includes(n)} onChange={() => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]))} /> {n}</label>))}</div>}
            <label><input type="radio" name="who" checked={who === "none"} onChange={() => setWho("none")} />{" "}{t("Nobody (a place, an object, a texture)")}</label>
            <p className="dim">{t("Without this the video model has no reference and invents the people. Your cast pictures are sent for the people you choose.")}</p>
          </fieldset>
          <div className="if-row"><button className="btn sm ghost" onClick={choose}>{file ? t("Change starting picture…") : t("Starting picture (optional)…")}</button>
            {file && <span className="dim">{file.split(/[\\/]/).pop()} <button className="link" onClick={() => setFile("")}>{t("clear")}</button></span>}</div>
          <p className="dim">{t("You choose the model and see the price when you render it, like any shot. A starting picture becomes its approved keyframe.")}</p></>}
        {mode === "text" && <>
          <label className="field"><span>{t("The words")}</span>
            <input className="text-input" maxLength={80} value={words} onChange={(e) => setWords(e.target.value)} placeholder={t("People get therapy.")} /></label>
          <label className="field"><span>{t("A smaller line under it (optional)")}</span>
            <input className="text-input" maxLength={120} value={sub} onChange={(e) => setSub(e.target.value)} placeholder={t("Sege got a song.")} /></label>
          <div className="if-row">
            <label className="field"><span>{t("Words")}</span><input type="color" value={ink} onChange={(e) => setInk(e.target.value)} /></label>
            <label className="field"><span>{t("Top")}</span><input type="color" value={c1} onChange={(e) => setC1(e.target.value)} /></label>
            <label className="field"><span>{t("Bottom")}</span><input type="color" value={c2} onChange={(e) => setC2(e.target.value)} /></label>
            <label className="field"><span>{t("Size")}</span>
              <select className="text-input" value={size} onChange={(e) => setSize(Number(e.target.value))}><option value={0.06}>{t("Small")}</option><option value={0.09}>{t("Medium")}</option><option value={0.13}>{t("Large")}</option></select></label>
            <label className="field"><span>{t("Movement")}</span>
              <select className="text-input" value={motion === "zoom_in" ? "zoom_in" : "none"} onChange={(e) => setMotion(e.target.value)}><option value="none">{t("Still")}</option><option value="zoom_in">{t("Slow zoom")}</option></select></label>
          </div></>}
        {mode === "colour" && <div className="if-row"><label className="field"><span>{t("Top")}</span><input type="color" value={c1} onChange={(e) => setC1(e.target.value)} /></label>
          <label className="field"><span>{t("Bottom")}</span><input type="color" value={c2} onChange={(e) => setC2(e.target.value)} /></label></div>}
        {(mode === "picture" || mode === "clip") && <div className="if-row">
          <button className="btn sm" onClick={choose}>{file ? t("Change…") : mode === "clip" ? t("Choose a clip…") : t("Choose a picture…")}</button>
          {file && <span className="dim">{file.split(/[\\/]/).pop()}</span>}
          {mode === "picture" && <label className="field"><span>{t("Camera move")}</span>
            <select className="text-input" value={motion} onChange={(e) => setMotion(e.target.value)}>{MOVES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>}</div>}
        {added.length > 0 && <div className="if-added"><b>{t("Frames you added")}</b>
          {added.map((s) => <div key={s.id} className="if-added-row"><span className="num">{s.id}</span><span className="dim">{clock(s.start)}{" "}{t("to")}{" "}{clock(s.end)}</span><div style={{ flex: 1 }} />
            {s.generated && s.performers.length === 0 && <button className="btn small" disabled={busy} onClick={() => same(s.id)} title={t("Nobody is assigned, so a render would invent the people")}>{t("Same people as {neighbour}", { neighbour: s.neighbour })}</button>}
            <button className="btn small ghost danger" disabled={busy} onClick={() => remove(s.id)}><I.Trash size={13} />{" "}{t("Remove")}</button></div>)}</div>}
        {err && <p className="error-text" role="alert">{err}</p>}
        <div className="if-actions"><div style={{ flex: 1 }} />
          <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
          <button className="btn primary" disabled={!ready || busy} onClick={go}>{busy ? t("Adding…") : t("Insert the frame")}</button></div>
      </Sheet>
  );
}
