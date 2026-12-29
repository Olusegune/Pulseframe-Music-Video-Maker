import { t as tr } from "./i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { artLabel, artUrl, moveArtUrl, previewUrl, shortName } from "./danceArt";
import { Sheet } from "./Sheet";
import { open as pickFile } from "@tauri-apps/plugin-dialog";
import { api, errorText, type DanceMove, type DancePlanResult, type DanceRef, type DanceTradition } from "./api";
import * as I from "./icons";

type Found = { moves: DanceMove[]; traditions: DanceTradition[]; refs: Record<string, DanceRef[]>; unfit?: Record<string, string> };

/** How many of ten energy dots to fill. Pure. */
export function energyLabel(n: number): string { return n <= 3 ? "gentle" : n <= 6 ? "medium" : n <= 8 ? "lively" : tr("high energy"); }

/** The line under a move's name. Pure. */
export function moveMeta(m: Pick<DanceMove, "bpm" | "energy" | "mode" | "confidence">): string {
  return [`${m.bpm[0]}–${m.bpm[1]} BPM`, energyLabel(m.energy), m.mode === "both" ? tr("solo or group") : m.mode, m.confidence === "draft" ? tr("draft description") : m.confidence === "yours" ? tr("added by you") : ""].filter(Boolean).join(" · ");
}

/** What a finished design says. Pure. */
export function planSummary(r: DancePlanResult): string {
  const poses = r.end_poses ? ` ${r.end_poses} ${r.end_poses === 1 ? tr("shot has") : tr("shots have")} an end pose to move toward.` : "";
  const kept = r.skipped ? tr(" The story does not call for a dance in {skipped} {n}, so they stay acted.", { skipped: r.skipped, n: r.skipped === 1 ? tr("shot") : tr("shots") }) : "";
  return tr("Designed {shots} {n} with {moves_used} different {n2}. {name} is the signature move of the chorus.{kept}{poses}", { shots: r.shots, n: r.shots === 1 ? tr("shot") : tr("shots"), moves_used: r.moves_used, n2: r.moves_used === 1 ? tr("move") : tr("moves"), name: r.signature.name, kept, poses });
}

/** The count line under the title. The library says how many moves each tradition holds (restricted ones included), so nothing here is a fixed number. Pure. */
export function countLine(shown: number, traditions: Pick<DanceTradition, "moves">[]): string {
  const total = traditions.reduce((n, t) => n + t.moves, 0);
  if (!traditions.length) return tr("Loading the Move Library…");
  return shown === total ? `${total} moves in ${traditions.length} traditions` : `${shown} of ${total} moves shown · ${traditions.length} traditions`;
}

export type EnergyPick = "" | "gentle" | "medium" | "lively" | "high energy";
export type UsePick = "" | "solo" | "group";
/** Narrow the listed moves by how much energy they have and by whether they suit one dancer or a group. A "solo or group" move suits both. Pure. */
export function filterMoves<T extends Pick<DanceMove, "energy" | "mode">>(moves: T[], f: { energy: EnergyPick; use: UsePick }): T[] {
  return moves.filter((m) => (!f.energy || energyLabel(m.energy) === f.energy) && (!f.use || m.mode === "both" || m.mode === f.use));
}

/** Whether a reference file plays as a clip (the others are pictures). Pure. */
export const isClip = (file: string): boolean => /\.(mp4|mov|m4v|webm)$/i.test(file);

/** Dance Studio: a visual library of the Move Library. Pick where the dance comes from (the traditions), browse the moves, read one in full, and design the dance for this song from it.
 *  The design is free, local and instant; every prompt for a dance shot then carries the move, the 8-count it lasts at this song's tempo, and the group's shape.
 *  The pictures stand for whole traditions, never for one move, and are never sent anywhere. Ceremonial moves are listed for reference and are never chosen. */
export function DanceStudio({ dir, onClose, onDesigned }: { dir: string; onClose: () => void; onDesigned?: () => void }) {
  const [found, setFound] = useState<Found | null>(null);
  const [trad, setTrad] = useState("");                 // what the move list is filtered to (browsing)
  const [query, setQuery] = useState("");
  const [showRestricted, setShowRestricted] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);   // what the design draws from (planning)
  const [signature, setSignature] = useState("");
  const [poseToPose, setPoseToPose] = useState(true);
  const [scope, setScope] = useState<"story" | "all">("story");
  const [seed, setSeed] = useState(1);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<DancePlanResult | null>(null);
  const [err, setErr] = useState("");
  const [energy, setEnergy] = useState<EnergyPick>("");
  const [use, setUse] = useState<UsePick>("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState("");
  const [draft, setDraft] = useState({ name: "", motion: "", start_pose: "", end_pose: "", energy: 5 });
  const [playing, setPlaying] = useState(false);   // a motion study plays only when asked, only for the selected move, and stops when the selection changes
  const calm = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => { setPlaying(false); }, [sel, adding]);
  const ask = useRef(0);

  const load = useCallback(() => {
    const n = ++ask.current;   // a slower, older answer never replaces a newer one
    api.moves<Found>(dir, "search", { query, tradition: trad, restricted: showRestricted })
      .then((r) => { if (n === ask.current) setFound(r); })
      .catch((e) => { if (n === ask.current) setErr(errorText(e)); });
  }, [dir, query, trad, showRestricted]);
  useEffect(() => { const t = setTimeout(load, query ? 200 : 0); return () => clearTimeout(t); }, [load, query]);

  const names = useMemo(() => Object.fromEntries((found?.traditions ?? []).map((t) => [t.id, t.name])), [found]);
  const shown = useMemo(() => filterMoves(found?.moves ?? [], { energy, use }), [found, energy, use]);
  const current = useMemo(() => (found?.moves ?? []).find((m) => m.id === sel) ?? null, [found, sel]);
  const tradOf = (id: string) => found?.traditions.find((t) => t.id === id);

  const design = (again = false) => {
    const s = again ? seed + 1 : seed;
    if (again) setSeed(s);
    setBusy(true); setErr(""); setDone(null);
    api.moves<{ plan: unknown } & DancePlanResult>(dir, "plan", { traditions: picked, seed: s, signature, pose_to_pose: poseToPose, scope })
      .then((r) => { setDone(r); onDesigned?.(); }).catch((e) => setErr(errorText(e))).finally(() => setBusy(false));
  };
  const save = () => {
    setErr("");
    api.moves(dir, "add", draft).then(() => { setAdding(false); setDraft({ name: "", motion: "", start_pose: "", end_pose: "", energy: 5 }); load(); }).catch((e) => setErr(errorText(e)));
  };
  const writeSheet = () => { setErr(""); setSheet(""); api.moves<{ file: string; shots: number; moves: number }>(dir, "sheet").then((r) => setSheet(tr("Saved {file} in the project folder: {moves} moves in {shots} shots.", { file: r.file, moves: r.moves, shots: r.shots }))).catch((e) => setErr(errorText(e))); };
  const attach = async (id: string) => {
    setErr("");
    const f = await pickFile({ multiple: false, filters: [{ name: tr("Video or picture"), extensions: ["mp4", "mov", "m4v", "webm", "gif", "png", "jpg", "jpeg"] }] });
    if (typeof f === "string") api.moves(dir, "add_ref", { id, file: f, note: "" }).then(load).catch((e) => setErr(errorText(e)));
  };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const sigName = signature ? (found?.moves.find((m) => m.id === signature)?.name ?? signature) : "";

  const thumb = (m: DanceMove) => {
    const own = moveArtUrl(m.id, m.custom);
    const art = own ?? (m.custom ? null : artUrl(m.tradition));   // a move you added or corrected never wears a built-in picture
    return art
      ? <img src={art} alt="" loading="lazy" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} />
      : <span className="ds-blank" aria-hidden="true">{(names[m.tradition] ?? m.name).slice(0, 1)}</span>;
  };
  const sigBtn = (m: DanceMove) => !m.restricted && (
    <button className={`btn small ${signature === m.id ? "primary" : ""}`} aria-pressed={signature === m.id} onClick={() => setSignature(signature === m.id ? "" : m.id)}>{signature === m.id ? tr("Signature") : tr("Make signature")}</button>);

  return (
    <Sheet onDismiss={onClose} label={tr("Dance Studio")} className="ds-sheet">
      <header className="ds-top-bar">
        <div className="ds-titles"><h2>{tr("Dance Studio")}</h2><p className="sub">{countLine(shown.length, found?.traditions ?? [])}{tr(". Pick where the dance comes from, then design it for your song")}</p></div>
        <div className="ds-search"><I.Search size={16} /><input type="search" placeholder={tr("Search a move or a feeling (shuffle, hips, spin)…")} aria-label={tr("Search moves")} value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close /></button>
      </header>

      <div className="ds-body">
        <nav className="ds-rail" aria-label={tr("Traditions")}>
          <h3 className="ds-h">{tr("Where should the dance come from?")}</h3>
          <div className="ds-trads" role="group" aria-label={tr("Traditions to use in the design")}>
            <button className={`ds-trad ds-auto ${picked.length === 0 ? "on" : ""}`} aria-pressed={picked.length === 0} onClick={() => setPicked([])} title={tr("Every tradition whose moves fit the song's tempo")}>
              <span className="ds-pic"><span className="ds-blank" aria-hidden="true">✦</span></span>
              {picked.length === 0 && <span className="ds-tick" aria-hidden="true"><I.Check size={14} /></span>}
              <span className="ds-name">{tr("Auto")}</span><span className="ds-sub">{tr("Every tradition that fits")}</span>
            </button>
            {(found?.traditions ?? []).map((t) => {
              const on = picked.includes(t.id); const [a, b] = shortName(t.id, t.name); const art = artUrl(t.id); const looking = trad === t.id;
              return (
                <div key={t.id} className={`ds-trad ${on ? "on" : ""} ${looking ? "looking" : ""}`}>
                  <button className="ds-trad-main" aria-pressed={on} aria-label={tr("{name}, {moves} moves", { name: t.name, moves: t.moves })} onClick={() => toggle(t.id)} title={`${t.name}. ${t.feel}`}>
                    <span className="ds-pic">{art ? <img src={art} alt="" loading="lazy" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <span className="ds-blank" aria-hidden="true">{a.slice(0, 1)}</span>}</span>
                    {on && <span className="ds-tick" aria-hidden="true"><I.Check size={14} /></span>}
                    <span className="ds-name">{a}</span><span className="ds-sub">{b}</span>
                  </button>
                  <button className="ds-browse" aria-pressed={looking} aria-label={tr("Show only {name} moves", { name: t.name })} onClick={() => setTrad(looking ? "" : t.id)}>{looking ? tr("Showing") : tr("Browse")} · {t.moves}</button>
                </div>);
            })}
          </div>
          <p className="dim ds-hint">{picked.length ? tr("The design will use {n} {n2}.", { n: picked.length, n2: picked.length === 1 ? tr("tradition") : tr("traditions") }) : tr("Nothing chosen: moves from every tradition that fits the song's tempo.")}</p>
        </nav>

        <section className="ds-moves" aria-label={tr("Moves")}>
          {found?.unfit && Object.keys(found.unfit).length > 0 && (
            <div className="ds-unfit" role="alert">
              <b>{Object.keys(found.unfit).length} {Object.keys(found.unfit).length === 1 ? tr("shot has") : tr("shots have")}{" "}{tr("a dance the story does not call for.")}</b>
              <span className="dim">{" "}{tr("They read as quiet moments (for example")}{" "}{Object.entries(found.unfit).slice(0, 2).map(([s, w]) => `${s}: ${w.replace(/\.$/, "")}`).join("; ")}).</span>
              <button className="btn small" onClick={() => api.moves(dir, "clear_unfit").then(() => { onDesigned?.(); load(); }).catch((e) => setErr(errorText(e)))}>{tr("Take the dance off these shots")}</button>
            </div>)}
          <div className="ds-bar">
            <div className="ds-showing" aria-live="polite">{trad ? <>{tr("Showing")}{" "}<b>{shortName(trad, names[trad] ?? trad)[0]}</b> <button className="link" onClick={() => setTrad("")}>{tr("show all traditions")}</button></> : tr("All traditions")}</div>
            <select aria-label={tr("Energy")} value={energy} onChange={(e) => setEnergy(e.target.value as EnergyPick)}>
              <option value="">{tr("All energy")}</option><option value="gentle">{tr("Gentle")}</option><option value="medium">{tr("Medium")}</option><option value="lively">{tr("Lively")}</option><option value="high energy">{tr("High energy")}</option>
            </select>
            <select aria-label={tr("Use")} value={use} onChange={(e) => setUse(e.target.value as UsePick)}>
              <option value="">{tr("Solo or group")}</option><option value="solo">{tr("Suits one dancer")}</option><option value="group">{tr("Suits a group")}</option>
            </select>
            <label className="ds-check"><input type="checkbox" checked={showRestricted} onChange={(e) => setShowRestricted(e.target.checked)} />{" "}{tr("Show ceremonial moves")}</label>
            <div className="seg" role="radiogroup" aria-label={tr("How to show the moves")}>
              <button role="radio" aria-checked={view === "grid"} className={view === "grid" ? "on" : ""} onClick={() => setView("grid")}>{tr("Grid")}</button>
              <button role="radio" aria-checked={view === "list"} className={view === "list" ? "on" : ""} onClick={() => setView("list")}>{tr("List")}</button>
            </div>
          </div>
          {trad && found && <p className="dim ds-hint">{tradOf(trad)?.feel}. {tradOf(trad)?.note}</p>}

          <div className={`ds-list ${view}`}>
            {shown.map((m) => (
              <article key={m.id} className={`ds-move ${m.restricted ? "restricted" : ""} ${sel === m.id ? "on" : ""}`}>
                <button className="ds-move-main" aria-pressed={sel === m.id} onClick={() => { setSel(m.id); setAdding(false); }} aria-label={`${m.name}. ${names[m.tradition] ?? m.tradition}. ${moveMeta(m)}`}>
                  <span className="ds-thumb" title={moveArtUrl(m.id, m.custom) ? tr("A draft illustration. No dancer has checked it.") : tr("An illustration of the tradition, not of this move")}>{thumb(m)}{(artLabel(m.id, m.custom) ?? (!m.custom && artUrl(m.tradition) ? tr("Tradition art") : null)) && <span className="ds-tag">{artLabel(m.id, m.custom) ?? tr("Tradition art")}</span>}</span>
                  <span className="ds-title"><b>{m.name}</b><span className="dim ds-meta">{names[m.tradition] ?? m.tradition}</span><span className="dim ds-meta">{moveMeta(m)}</span></span>
                </button>
                <div className="ds-btns">{sigBtn(m)}</div>
                {m.restricted && <p className="ds-warn" role="note">{tr("Ceremonial or sacred. Reference only.")}</p>}
              </article>))}
            {found && shown.length === 0 && <p className="dim">{tr("No moves match. Try fewer words or filters, or add your own.")}</p>}
          </div>
        </section>

        <aside className="ds-inspect" aria-label={tr("Move details")}>
          {adding ? (
            <section className="ds-add" aria-label={tr("Add a move")}>
              <h3 className="ds-h">{tr("Add or correct a move")}</h3>
              <p className="dim ds-hint">{tr("Use the name of a built-in move to correct it. Yours always wins.")}</p>
              <input placeholder={tr("Name")} aria-label={tr("Move name")} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <textarea rows={3} placeholder={tr("What the body does, over the 8 counts")} aria-label={tr("What the body does")} value={draft.motion} onChange={(e) => setDraft({ ...draft, motion: e.target.value })} />
              <input placeholder={tr("Starting pose")} aria-label={tr("Starting pose")} value={draft.start_pose} onChange={(e) => setDraft({ ...draft, start_pose: e.target.value })} />
              <input placeholder={tr("Ending pose")} aria-label={tr("Ending pose")} value={draft.end_pose} onChange={(e) => setDraft({ ...draft, end_pose: e.target.value })} />
              <label className="ds-check">{tr("Energy")}{" "}{draft.energy}{" "}{tr("of 10")}{" "}<input type="range" min={1} max={10} aria-label={tr("Energy")} value={draft.energy} onChange={(e) => setDraft({ ...draft, energy: +e.target.value })} /></label>
              <div className="ds-actions"><button className="btn primary" disabled={!draft.name.trim() || !draft.motion.trim()} onClick={save}>{tr("Save move")}</button><button className="btn" onClick={() => setAdding(false)}>{tr("Cancel")}</button></div>
            </section>
          ) : current ? (
            <div className="ds-detail">
              <div className="ds-detail-pic">{(() => { const own = moveArtUrl(current.id, current.custom); const art = own ?? (current.custom ? null : artUrl(current.tradition)); const clip = previewUrl(current.id, current.custom);
                if (playing && clip && !calm) return <img src={clip} alt={tr("Motion study of {name}", { name: current.name })} draggable={false} />;
                return art ? <><img src={art} alt="" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} /><span className="ds-cap">{own ? tr("{n}: a draft, not verified movement", { n: tr(artLabel(current.id) ?? "Illustrative") }) : tr("Illustration of the tradition, not of this move")}</span></> : <span className="ds-blank" aria-hidden="true">{current.name.slice(0, 1)}</span>; })()}</div>
              {previewUrl(current.id, current.custom) && (calm
                ? <p className="dim ds-hint">{tr("A short motion study exists, but your system asks for reduced motion, so it stays off.")}</p>
                : <div className="ds-play"><button className="btn small" aria-pressed={playing} onClick={() => setPlaying(!playing)}>{playing ? tr("Stop the motion study") : tr("Play a motion study")}</button><span className="dim">{tr("An approximate silent loop, not a verified routine and not timed to your song.")}</span></div>)}
              <h3 className="ds-h2">{current.name}</h3>
              <p className="dim ds-meta">{names[current.tradition] ?? current.tradition}</p>
              <dl className="ds-stats" aria-label={tr("At a glance")}>
                <div><dt>{tr("BPM")}</dt><dd>{current.bpm[0]}–{current.bpm[1]}</dd></div>
                <div><dt>{tr("Energy")}</dt><dd>{energyLabel(current.energy)}</dd></div>
                <div><dt>{tr("Use")}</dt><dd>{current.mode === "both" ? tr("Solo or group") : current.mode === "solo" ? tr("Solo") : tr("Group")}</dd></div>
                <div><dt>{tr("Counts")}</dt><dd>{current.counts}</dd></div>
              </dl>
              {current.confidence !== "known" && <p className="dim ds-hint">{current.confidence === "draft" ? tr("Draft description: correct it if you know better.") : tr("Added by you.")}</p>}
              {current.restricted && <p className="ds-warn" role="note">{tr("Ceremonial or sacred. Shown for reference only. Use it only with the permission and guidance of people of that tradition. It is never chosen for a design.")}</p>}
              <dl className="ds-steps">
                <dt>{tr("Starts")}</dt><dd>{current.start_pose}</dd>
                <dt>{tr("Moves")}</dt><dd>{current.motion}</dd>
                <dt>{tr("Ends")}</dt><dd>{current.end_pose}</dd>
              </dl>
              {current.note && <p className="dim ds-note">{current.note}</p>}
              {tradOf(current.tradition) && <p className="dim ds-note"><b>{shortName(current.tradition, names[current.tradition] ?? "")[0]}:</b> {tradOf(current.tradition)?.feel}. {tradOf(current.tradition)?.note}</p>}
              <div className="ds-actions">{sigBtn(current)}{current.custom && <button className="btn small" onClick={() => api.moves(dir, "remove", { id: current.id }).then(load)}>{tr("Remove my version")}</button>}</div>
              <div className="ds-refs" aria-label={tr("Reference clips")}>
                <h4 className="ds-h3">{tr("Your reference clips")}</h4>
                {(found?.refs?.[current.id] ?? []).length === 0 && <p className="dim ds-hint">{tr("None yet. Attach a video of a teacher or a photo of the pose; it is copied into the project and stays yours.")}</p>}
                {(found?.refs?.[current.id] ?? []).map((r) => (
                  <figure key={r.file} className="ds-ref">
                    {isClip(r.file) ? <video src={api.mediaUrl(`${dir}/${r.file}`)} controls preload="none" playsInline aria-label={tr("Reference clip {n}", { n: r.file.split("/").pop() })} /> : <img src={api.mediaUrl(`${dir}/${r.file}`)} alt={tr("Reference {n}", { n: r.file.split("/").pop() })} loading="lazy" />}
                    <figcaption>{r.file.split("/").pop()}{r.note ? ` · ${r.note}` : ""} <button className="link" aria-label={tr("Remove {file}", { file: r.file })} onClick={() => api.moves(dir, "remove_ref", { id: current.id, file: r.file }).then(load)}>{tr("remove")}</button></figcaption>
                  </figure>))}
                <button className="btn small" onClick={() => attach(current.id)}>{tr("Attach a reference clip")}</button>
              </div>
            </div>
          ) : (
            <div className="ds-empty"><h3 className="ds-h2">{tr("Choose a move")}</h3><p className="dim">{tr("Its starting pose, how it moves and where it ends appear here, with any reference clips you have attached.")}</p><button className="btn small" onClick={() => setAdding(true)}>{tr("Add a move")}</button></div>
          )}
        </aside>
      </div>

      <footer className="ds-plan" aria-label={tr("Design the dance for this song")}>
        <div className="seg" role="radiogroup" aria-label={tr("Where should it dance")}>
          <button role="radio" aria-checked={scope === "story"} className={scope === "story" ? "on" : ""} onClick={() => setScope("story")} title={tr("Quiet story moments (an embrace, an argument, a memory) stay acted")}>{tr("Where the story calls for it")}</button>
          <button role="radio" aria-checked={scope === "all"} className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>{tr("Every shot")}</button>
        </div>
        <label className="ds-check"><input type="checkbox" checked={poseToPose} onChange={(e) => setPoseToPose(e.target.checked)} />{" "}{tr("Also set each move's last pose as the shot's end picture (pose to pose). Shots that already have an end picture are left alone.")}</label>
        {signature && <span className="ds-sig dim">{tr("Signature:")}{" "}<b>{sigName}</b> <button className="link" onClick={() => setSignature("")}>{tr("choose automatically")}</button></span>}
        <div className="ds-plan-go">
          {done && <button className="btn" disabled={busy} onClick={() => design(true)}>{tr("Try different moves")}</button>}
          <button className="btn primary" disabled={busy} onClick={() => design(false)}>{busy ? tr("Designing…") : tr("Design the dance for my song")}</button>
        </div>
        {done && <div className="status-ok ds-msg" role="status"><I.Check size={16} /> {planSummary(done)}{" "}{tr("It is in every dance shot's prompt now.")}</div>}
        {sheet && <div className="status-ok ds-msg" role="status"><I.Check size={16} /> {sheet}</div>}
        {err && <div className="error-text ds-msg" role="alert">{err}</div>}
        <div className="ds-foot">
          <span className="dim ds-fine">{tr("Descriptions are written from general knowledge, not reviewed by dancers of each tradition. The pictures are illustrations of traditions, not instructions. Correct anything you know better.")}</span>
          <button className="btn" onClick={writeSheet} title={tr("Write the designed dance as a printable 8-count sheet in the project folder")}>{tr("Write the 8-count sheet")}</button>
          {!adding && <button className="btn" onClick={() => setAdding(true)}>{tr("Add a move")}</button>}
          <button className="btn primary" onClick={onClose}>{tr("Close")}</button>
        </div>
      </footer>
    </Sheet>
  );
}
