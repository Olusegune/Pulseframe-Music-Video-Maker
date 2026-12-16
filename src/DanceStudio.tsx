import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { artLabel, artUrl, moveArtUrl, previewUrl, shortName } from "./danceArt";
import { Sheet } from "./Sheet";
import { open as pickFile } from "@tauri-apps/plugin-dialog";
import { api, errorText, type DanceMove, type DancePlanResult, type DanceRef, type DanceTradition } from "./api";
import * as I from "./icons";

type Found = { moves: DanceMove[]; traditions: DanceTradition[]; refs: Record<string, DanceRef[]>; unfit?: Record<string, string> };

/** How many of ten energy dots to fill. Pure. */
export function energyLabel(n: number): string { return n <= 3 ? "gentle" : n <= 6 ? "medium" : n <= 8 ? "lively" : "high energy"; }

/** The line under a move's name. Pure. */
export function moveMeta(m: Pick<DanceMove, "bpm" | "energy" | "mode" | "confidence">): string {
  return [`${m.bpm[0]}–${m.bpm[1]} BPM`, energyLabel(m.energy), m.mode === "both" ? "solo or group" : m.mode, m.confidence === "draft" ? "draft description" : m.confidence === "yours" ? "added by you" : ""].filter(Boolean).join(" · ");
}

/** What a finished design says. Pure. */
export function planSummary(r: DancePlanResult): string {
  const poses = r.end_poses ? ` ${r.end_poses} ${r.end_poses === 1 ? "shot has" : "shots have"} an end pose to move toward.` : "";
  const kept = r.skipped ? ` The story does not call for a dance in ${r.skipped} ${r.skipped === 1 ? "shot" : "shots"}, so they stay acted.` : "";
  return `Designed ${r.shots} ${r.shots === 1 ? "shot" : "shots"} with ${r.moves_used} different ${r.moves_used === 1 ? "move" : "moves"}. ${r.signature.name} is the signature move of the chorus.${kept}${poses}`;
}

/** The count line under the title. The library says how many moves each tradition holds (restricted ones included), so nothing here is a fixed number. Pure. */
export function countLine(shown: number, traditions: Pick<DanceTradition, "moves">[]): string {
  const total = traditions.reduce((n, t) => n + t.moves, 0);
  if (!traditions.length) return "Loading the Move Library…";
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
  const writeSheet = () => { setErr(""); setSheet(""); api.moves<{ file: string; shots: number; moves: number }>(dir, "sheet").then((r) => setSheet(`Saved ${r.file} in the project folder: ${r.moves} moves in ${r.shots} shots.`)).catch((e) => setErr(errorText(e))); };
  const attach = async (id: string) => {
    setErr("");
    const f = await pickFile({ multiple: false, filters: [{ name: "Video or picture", extensions: ["mp4", "mov", "m4v", "webm", "gif", "png", "jpg", "jpeg"] }] });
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
    <button className={`btn small ${signature === m.id ? "primary" : ""}`} aria-pressed={signature === m.id} onClick={() => setSignature(signature === m.id ? "" : m.id)}>{signature === m.id ? "Signature" : "Make signature"}</button>);

  return (
    <Sheet onDismiss={onClose} label="Dance Studio" className="ds-sheet">
      <header className="ds-top-bar">
        <div className="ds-titles"><h2>Dance Studio</h2><p className="sub">{countLine(shown.length, found?.traditions ?? [])}. Pick where the dance comes from, then design it for your song</p></div>
        <div className="ds-search"><I.Search size={16} /><input type="search" placeholder="Search a move or a feeling (shuffle, hips, spin)…" aria-label="Search moves" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
      </header>

      <div className="ds-body">
        <nav className="ds-rail" aria-label="Traditions">
          <h3 className="ds-h">Where should the dance come from?</h3>
          <div className="ds-trads" role="group" aria-label="Traditions to use in the design">
            <button className={`ds-trad ds-auto ${picked.length === 0 ? "on" : ""}`} aria-pressed={picked.length === 0} onClick={() => setPicked([])} title="Every tradition whose moves fit the song's tempo">
              <span className="ds-pic"><span className="ds-blank" aria-hidden="true">✦</span></span>
              {picked.length === 0 && <span className="ds-tick" aria-hidden="true"><I.Check size={14} /></span>}
              <span className="ds-name">Auto</span><span className="ds-sub">Every tradition that fits</span>
            </button>
            {(found?.traditions ?? []).map((t) => {
              const on = picked.includes(t.id); const [a, b] = shortName(t.id, t.name); const art = artUrl(t.id); const looking = trad === t.id;
              return (
                <div key={t.id} className={`ds-trad ${on ? "on" : ""} ${looking ? "looking" : ""}`}>
                  <button className="ds-trad-main" aria-pressed={on} aria-label={`${t.name}, ${t.moves} moves`} onClick={() => toggle(t.id)} title={`${t.name}. ${t.feel}`}>
                    <span className="ds-pic">{art ? <img src={art} alt="" loading="lazy" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <span className="ds-blank" aria-hidden="true">{a.slice(0, 1)}</span>}</span>
                    {on && <span className="ds-tick" aria-hidden="true"><I.Check size={14} /></span>}
                    <span className="ds-name">{a}</span><span className="ds-sub">{b}</span>
                  </button>
                  <button className="ds-browse" aria-pressed={looking} aria-label={`Show only ${t.name} moves`} onClick={() => setTrad(looking ? "" : t.id)}>{looking ? "Showing" : "Browse"} · {t.moves}</button>
                </div>);
            })}
          </div>
          <p className="dim ds-hint">{picked.length ? `The design will use ${picked.length} ${picked.length === 1 ? "tradition" : "traditions"}.` : "Nothing chosen: moves from every tradition that fits the song's tempo."}</p>
        </nav>

        <section className="ds-moves" aria-label="Moves">
          {found?.unfit && Object.keys(found.unfit).length > 0 && (
            <div className="ds-unfit" role="alert">
              <b>{Object.keys(found.unfit).length} {Object.keys(found.unfit).length === 1 ? "shot has" : "shots have"} a dance the story does not call for.</b>
              <span className="dim"> They read as quiet moments (for example {Object.entries(found.unfit).slice(0, 2).map(([s, w]) => `${s}: ${w.replace(/\.$/, "")}`).join("; ")}).</span>
              <button className="btn small" onClick={() => api.moves(dir, "clear_unfit").then(() => { onDesigned?.(); load(); }).catch((e) => setErr(errorText(e)))}>Take the dance off these shots</button>
            </div>)}
          <div className="ds-bar">
            <div className="ds-showing" aria-live="polite">{trad ? <>Showing <b>{shortName(trad, names[trad] ?? trad)[0]}</b> <button className="link" onClick={() => setTrad("")}>show all traditions</button></> : "All traditions"}</div>
            <select aria-label="Energy" value={energy} onChange={(e) => setEnergy(e.target.value as EnergyPick)}>
              <option value="">All energy</option><option value="gentle">Gentle</option><option value="medium">Medium</option><option value="lively">Lively</option><option value="high energy">High energy</option>
            </select>
            <select aria-label="Use" value={use} onChange={(e) => setUse(e.target.value as UsePick)}>
              <option value="">Solo or group</option><option value="solo">Suits one dancer</option><option value="group">Suits a group</option>
            </select>
            <label className="ds-check"><input type="checkbox" checked={showRestricted} onChange={(e) => setShowRestricted(e.target.checked)} /> Show ceremonial moves</label>
            <div className="seg" role="radiogroup" aria-label="How to show the moves">
              <button role="radio" aria-checked={view === "grid"} className={view === "grid" ? "on" : ""} onClick={() => setView("grid")}>Grid</button>
              <button role="radio" aria-checked={view === "list"} className={view === "list" ? "on" : ""} onClick={() => setView("list")}>List</button>
            </div>
          </div>
          {trad && found && <p className="dim ds-hint">{tradOf(trad)?.feel}. {tradOf(trad)?.note}</p>}

          <div className={`ds-list ${view}`}>
            {shown.map((m) => (
              <article key={m.id} className={`ds-move ${m.restricted ? "restricted" : ""} ${sel === m.id ? "on" : ""}`}>
                <button className="ds-move-main" aria-pressed={sel === m.id} onClick={() => { setSel(m.id); setAdding(false); }} aria-label={`${m.name}. ${names[m.tradition] ?? m.tradition}. ${moveMeta(m)}`}>
                  <span className="ds-thumb" title={moveArtUrl(m.id, m.custom) ? "A draft illustration. No dancer has checked it." : "An illustration of the tradition, not of this move"}>{thumb(m)}{(artLabel(m.id, m.custom) ?? (!m.custom && artUrl(m.tradition) ? "Tradition art" : null)) && <span className="ds-tag">{artLabel(m.id, m.custom) ?? "Tradition art"}</span>}</span>
                  <span className="ds-title"><b>{m.name}</b><span className="dim ds-meta">{names[m.tradition] ?? m.tradition}</span><span className="dim ds-meta">{moveMeta(m)}</span></span>
                </button>
                <div className="ds-btns">{sigBtn(m)}</div>
                {m.restricted && <p className="ds-warn" role="note">Ceremonial or sacred. Reference only.</p>}
              </article>))}
            {found && shown.length === 0 && <p className="dim">No moves match. Try fewer words or filters, or add your own.</p>}
          </div>
        </section>

        <aside className="ds-inspect" aria-label="Move details">
          {adding ? (
            <section className="ds-add" aria-label="Add a move">
              <h3 className="ds-h">Add or correct a move</h3>
              <p className="dim ds-hint">Use the name of a built-in move to correct it. Yours always wins.</p>
              <input placeholder="Name" aria-label="Move name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <textarea rows={3} placeholder="What the body does, over the 8 counts" aria-label="What the body does" value={draft.motion} onChange={(e) => setDraft({ ...draft, motion: e.target.value })} />
              <input placeholder="Starting pose" aria-label="Starting pose" value={draft.start_pose} onChange={(e) => setDraft({ ...draft, start_pose: e.target.value })} />
              <input placeholder="Ending pose" aria-label="Ending pose" value={draft.end_pose} onChange={(e) => setDraft({ ...draft, end_pose: e.target.value })} />
              <label className="ds-check">Energy {draft.energy} of 10 <input type="range" min={1} max={10} aria-label="Energy" value={draft.energy} onChange={(e) => setDraft({ ...draft, energy: +e.target.value })} /></label>
              <div className="ds-actions"><button className="btn primary" disabled={!draft.name.trim() || !draft.motion.trim()} onClick={save}>Save move</button><button className="btn" onClick={() => setAdding(false)}>Cancel</button></div>
            </section>
          ) : current ? (
            <div className="ds-detail">
              <div className="ds-detail-pic">{(() => { const own = moveArtUrl(current.id, current.custom); const art = own ?? (current.custom ? null : artUrl(current.tradition)); const clip = previewUrl(current.id, current.custom);
                if (playing && clip && !calm) return <img src={clip} alt={`Motion study of ${current.name}`} draggable={false} />;
                return art ? <><img src={art} alt="" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} /><span className="ds-cap">{own ? `${artLabel(current.id) ?? "Illustrative"}: a draft, not verified movement` : "Illustration of the tradition, not of this move"}</span></> : <span className="ds-blank" aria-hidden="true">{current.name.slice(0, 1)}</span>; })()}</div>
              {previewUrl(current.id, current.custom) && (calm
                ? <p className="dim ds-hint">A short motion study exists, but your system asks for reduced motion, so it stays off.</p>
                : <div className="ds-play"><button className="btn small" aria-pressed={playing} onClick={() => setPlaying(!playing)}>{playing ? "Stop the motion study" : "Play a motion study"}</button><span className="dim">An approximate silent loop, not a verified routine and not timed to your song.</span></div>)}
              <h3 className="ds-h2">{current.name}</h3>
              <p className="dim ds-meta">{names[current.tradition] ?? current.tradition}</p>
              <dl className="ds-stats" aria-label="At a glance">
                <div><dt>BPM</dt><dd>{current.bpm[0]}–{current.bpm[1]}</dd></div>
                <div><dt>Energy</dt><dd>{energyLabel(current.energy)}</dd></div>
                <div><dt>Use</dt><dd>{current.mode === "both" ? "Solo or group" : current.mode === "solo" ? "Solo" : "Group"}</dd></div>
                <div><dt>Counts</dt><dd>{current.counts}</dd></div>
              </dl>
              {current.confidence !== "known" && <p className="dim ds-hint">{current.confidence === "draft" ? "Draft description: correct it if you know better." : "Added by you."}</p>}
              {current.restricted && <p className="ds-warn" role="note">Ceremonial or sacred. Shown for reference only. Use it only with the permission and guidance of people of that tradition. It is never chosen for a design.</p>}
              <dl className="ds-steps">
                <dt>Starts</dt><dd>{current.start_pose}</dd>
                <dt>Moves</dt><dd>{current.motion}</dd>
                <dt>Ends</dt><dd>{current.end_pose}</dd>
              </dl>
              {current.note && <p className="dim ds-note">{current.note}</p>}
              {tradOf(current.tradition) && <p className="dim ds-note"><b>{shortName(current.tradition, names[current.tradition] ?? "")[0]}:</b> {tradOf(current.tradition)?.feel}. {tradOf(current.tradition)?.note}</p>}
              <div className="ds-actions">{sigBtn(current)}{current.custom && <button className="btn small" onClick={() => api.moves(dir, "remove", { id: current.id }).then(load)}>Remove my version</button>}</div>
              <div className="ds-refs" aria-label="Reference clips">
                <h4 className="ds-h3">Your reference clips</h4>
                {(found?.refs?.[current.id] ?? []).length === 0 && <p className="dim ds-hint">None yet. Attach a video of a teacher or a photo of the pose; it is copied into the project and stays yours.</p>}
                {(found?.refs?.[current.id] ?? []).map((r) => (
                  <figure key={r.file} className="ds-ref">
                    {isClip(r.file) ? <video src={api.mediaUrl(`${dir}/${r.file}`)} controls preload="none" playsInline aria-label={`Reference clip ${r.file.split("/").pop()}`} /> : <img src={api.mediaUrl(`${dir}/${r.file}`)} alt={`Reference ${r.file.split("/").pop()}`} loading="lazy" />}
                    <figcaption>{r.file.split("/").pop()}{r.note ? ` · ${r.note}` : ""} <button className="link" aria-label={`Remove ${r.file}`} onClick={() => api.moves(dir, "remove_ref", { id: current.id, file: r.file }).then(load)}>remove</button></figcaption>
                  </figure>))}
                <button className="btn small" onClick={() => attach(current.id)}>Attach a reference clip</button>
              </div>
            </div>
          ) : (
            <div className="ds-empty"><h3 className="ds-h2">Choose a move</h3><p className="dim">Its starting pose, how it moves and where it ends appear here, with any reference clips you have attached.</p><button className="btn small" onClick={() => setAdding(true)}>Add a move</button></div>
          )}
        </aside>
      </div>

      <footer className="ds-plan" aria-label="Design the dance for this song">
        <div className="seg" role="radiogroup" aria-label="Where should it dance">
          <button role="radio" aria-checked={scope === "story"} className={scope === "story" ? "on" : ""} onClick={() => setScope("story")} title="Quiet story moments (an embrace, an argument, a memory) stay acted">Where the story calls for it</button>
          <button role="radio" aria-checked={scope === "all"} className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>Every shot</button>
        </div>
        <label className="ds-check"><input type="checkbox" checked={poseToPose} onChange={(e) => setPoseToPose(e.target.checked)} /> Also set each move's last pose as the shot's end picture (pose to pose). Shots that already have an end picture are left alone.</label>
        {signature && <span className="ds-sig dim">Signature: <b>{sigName}</b> <button className="link" onClick={() => setSignature("")}>choose automatically</button></span>}
        <div className="ds-plan-go">
          {done && <button className="btn" disabled={busy} onClick={() => design(true)}>Try different moves</button>}
          <button className="btn primary" disabled={busy} onClick={() => design(false)}>{busy ? "Designing…" : "Design the dance for my song"}</button>
        </div>
        {done && <div className="status-ok ds-msg" role="status"><I.Check size={16} /> {planSummary(done)} It is in every dance shot's prompt now.</div>}
        {sheet && <div className="status-ok ds-msg" role="status"><I.Check size={16} /> {sheet}</div>}
        {err && <div className="error-text ds-msg" role="alert">{err}</div>}
        <div className="ds-foot">
          <span className="dim ds-fine">Descriptions are written from general knowledge, not reviewed by dancers of each tradition. The pictures are illustrations of traditions, not instructions. Correct anything you know better.</span>
          <button className="btn" onClick={writeSheet} title="Write the designed dance as a printable 8-count sheet in the project folder">Write the 8-count sheet</button>
          {!adding && <button className="btn" onClick={() => setAdding(true)}>Add a move</button>}
          <button className="btn primary" onClick={onClose}>Close</button>
        </div>
      </footer>
    </Sheet>
  );
}
