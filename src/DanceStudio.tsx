import { useCallback, useEffect, useMemo, useState } from "react";
import { artUrl, shortName } from "./danceArt";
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

/** Dance Studio: browse the Move Library by tradition, and design the dance for this song from it. The design is free, local and instant; every prompt for a dance shot then carries the
 *  move, the 8-count it lasts at this song's tempo, and the group's shape. Ceremonial moves are listed for reference and are never chosen. */
export function DanceStudio({ dir, onClose, onDesigned }: { dir: string; onClose: () => void; onDesigned?: () => void }) {
  const [found, setFound] = useState<Found | null>(null);
  const [trad, setTrad] = useState("");
  const [query, setQuery] = useState("");
  const [showRestricted, setShowRestricted] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [signature, setSignature] = useState("");
  const [poseToPose, setPoseToPose] = useState(true);
  const [scope, setScope] = useState<"story" | "all">("story");
  const [seed, setSeed] = useState(1);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<DancePlanResult | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState("");
  const [draft, setDraft] = useState({ name: "", motion: "", start_pose: "", end_pose: "", energy: 5 });

  const load = useCallback(() => {
    api.moves<Found>(dir, "search", { query, tradition: trad, restricted: showRestricted }).then(setFound).catch((e) => setErr(errorText(e)));
  }, [dir, query, trad, showRestricted]);
  useEffect(() => { const t = setTimeout(load, query ? 200 : 0); return () => clearTimeout(t); }, [load, query]);

  const names = useMemo(() => Object.fromEntries((found?.traditions ?? []).map((t) => [t.id, t.name])), [found]);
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

  return (
    <Sheet onDismiss={onClose} label="Dance Studio" className="ds-sheet">
        <div className="rv-head ds-head">
          <img className="ds-hero" src="/art/dance/hip-hop.webp" alt="" draggable={false} />
          <div><h2>Dance Studio</h2><p className="sub">{found ? `${found.moves.length} moves shown` : "Loading the Move Library…"} · pick where the dance comes from, then design it for your song.</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>

        {found?.unfit && Object.keys(found.unfit).length > 0 && (
          <div className="ds-unfit" role="alert">
            <b>{Object.keys(found.unfit).length} {Object.keys(found.unfit).length === 1 ? "shot has" : "shots have"} a dance the story does not call for.</b>
            <span className="dim"> They read as quiet moments (for example {Object.entries(found.unfit).slice(0, 2).map(([s, w]) => `${s}: ${w.replace(/\.$/, "")}`).join("; ")}).</span>
            <button className="btn small" onClick={() => api.moves(dir, "clear_unfit").then(() => { onDesigned?.(); load(); }).catch((e) => setErr(errorText(e)))}>Take the dance off these shots</button>
          </div>)}
        <section className="ds-design" aria-label="Design the dance for this song">
          <h3 className="perf-h">1. Where should the dance come from?</h3>
          <div className="ds-trads" role="group" aria-label="Traditions to use">
            {(found?.traditions ?? []).map((t) => {
              const on = picked.includes(t.id); const [a, b] = shortName(t.id, t.name); const art = artUrl(t.id);
              return (
                <button key={t.id} className={`ds-trad ${on ? "on" : ""}`} aria-pressed={on} aria-label={`${t.name}, ${t.moves} moves`} onClick={() => toggle(t.id)} title={`${t.name}. ${t.feel}`}>
                  <span className="ds-pic">{art ? <img src={art} alt="" loading="lazy" draggable={false} /> : <span className="ds-blank" aria-hidden="true">{a.slice(0, 1)}</span>}</span>
                  {on && <span className="ds-tick" aria-hidden="true"><I.Check size={14} /></span>}
                  <span className="ds-name">{a}</span><span className="ds-sub">{b}</span>
                </button>);
            })}
          </div>
          <p className="dim ds-hint">{picked.length ? `Using ${picked.length} ${picked.length === 1 ? "tradition" : "traditions"}.` : "Nothing chosen: moves from every tradition that fits the song's tempo."}</p>
          <div className="seg" role="radiogroup" aria-label="Where should it dance">
            <button role="radio" aria-checked={scope === "story"} className={scope === "story" ? "on" : ""} onClick={() => setScope("story")} title="Quiet story moments (an embrace, an argument, a memory) stay acted">Where the story calls for it</button>
            <button role="radio" aria-checked={scope === "all"} className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>Every shot</button>
          </div>
          <label className="ds-check"><input type="checkbox" checked={poseToPose} onChange={(e) => setPoseToPose(e.target.checked)} /> Also set each move's last pose as the shot's end picture (pose to pose). Shots that already have an end picture are left alone.</label>
          {signature && <p className="dim ds-hint">Signature move: <b>{found?.moves.find((m) => m.id === signature)?.name ?? signature}</b> <button className="link" onClick={() => setSignature("")}>choose automatically</button></p>}
          <div className="ds-actions">
            <button className="btn primary" disabled={busy} onClick={() => design(false)}>{busy ? "Designing…" : "Design the dance for my song"}</button>
            {done && <button className="btn" disabled={busy} onClick={() => design(true)}>Try different moves</button>}
          </div>
          {done && <div className="status-ok" role="status"><I.Check size={16} /> {planSummary(done)} It is in every dance shot's prompt now.</div>}
          {err && <div className="error-text" role="alert">{err}</div>}
        </section>

        <h3 className="perf-h">2. Browse the moves</h3>
        <div className="ds-bar">
          <input type="search" placeholder="Search a move or a feeling (shuffle, hips, spin)…" aria-label="Search moves" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select aria-label="Tradition" value={trad} onChange={(e) => setTrad(e.target.value)}>
            <option value="">All traditions</option>
            {(found?.traditions ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <label className="ds-check"><input type="checkbox" checked={showRestricted} onChange={(e) => setShowRestricted(e.target.checked)} /> Show ceremonial moves (for reference only; never used in a design)</label>
        {trad && found && <p className="dim ds-hint">{found.traditions.find((t) => t.id === trad)?.feel}. {found.traditions.find((t) => t.id === trad)?.note}</p>}

        <div className="ds-list">
          {(found?.moves ?? []).map((m) => (
            <article key={m.id} className={`ds-move ${m.restricted ? "restricted" : ""}`}>
              <div className="ds-top">
                <span className="ds-thumb" aria-hidden="true">{artUrl(m.tradition) ? <img src={artUrl(m.tradition) as string} alt="" loading="lazy" draggable={false} /> : <span className="ds-blank">{(names[m.tradition] ?? m.name).slice(0, 1)}</span>}</span>
                <div className="ds-title"><b>{m.name}</b><div className="dim ds-meta">{names[m.tradition] ?? m.tradition} · {moveMeta(m)}</div></div>
                <div className="ds-btns">
                  {!m.restricted && <button className={`btn small ${signature === m.id ? "primary" : ""}`} aria-pressed={signature === m.id} onClick={() => setSignature(signature === m.id ? "" : m.id)}>{signature === m.id ? "Signature" : "Make signature"}</button>}
                  <button className="btn small" aria-expanded={open === m.id} onClick={() => setOpen(open === m.id ? null : m.id)}>{open === m.id ? "Less" : "Details"}</button>
                </div>
              </div>
              {m.restricted && <p className="ds-warn" role="note">Ceremonial or sacred. Shown for reference only. Use it only with the permission and guidance of people of that tradition.</p>}
              {open === m.id && (
                <div className="ds-detail">
                  <p><b>Starts:</b> {m.start_pose}</p><p><b>Moves:</b> {m.motion}</p><p><b>Ends:</b> {m.end_pose}</p>
                  {m.note && <p className="dim">{m.note}</p>}
                  <div className="ds-refs" aria-label="Reference clips">
                    {(found?.refs?.[m.id] ?? []).map((r) => (
                      <span key={r.file} className="chip">{r.file.split("/").pop()}{r.note ? ` · ${r.note}` : ""} <button className="link" aria-label={`Remove ${r.file}`} onClick={() => api.moves(dir, "remove_ref", { id: m.id, file: r.file }).then(load)}>remove</button></span>))}
                    <button className="btn small" onClick={() => attach(m.id)}>Attach a reference clip</button>
                  </div>
                  {m.custom && <button className="btn small" onClick={() => api.moves(dir, "remove", { id: m.id }).then(load)}>Remove my version</button>}
                </div>)}
            </article>))}
          {found && found.moves.length === 0 && <p className="dim">No moves match. Try fewer words, or add your own below.</p>}
        </div>

        {adding ? (
          <section className="ds-add" aria-label="Add a move">
            <h3 className="perf-h">Add or correct a move</h3>
            <p className="dim ds-hint">Use the name of a built-in move to correct it. Yours always wins.</p>
            <input placeholder="Name" aria-label="Move name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <textarea rows={2} placeholder="What the body does, over the 8 counts" aria-label="What the body does" value={draft.motion} onChange={(e) => setDraft({ ...draft, motion: e.target.value })} />
            <input placeholder="Starting pose" aria-label="Starting pose" value={draft.start_pose} onChange={(e) => setDraft({ ...draft, start_pose: e.target.value })} />
            <input placeholder="Ending pose" aria-label="Ending pose" value={draft.end_pose} onChange={(e) => setDraft({ ...draft, end_pose: e.target.value })} />
            <label className="ds-check">Energy {draft.energy} of 10 <input type="range" min={1} max={10} aria-label="Energy" value={draft.energy} onChange={(e) => setDraft({ ...draft, energy: +e.target.value })} /></label>
            <div className="ds-actions"><button className="btn primary" disabled={!draft.name.trim() || !draft.motion.trim()} onClick={save}>Save move</button><button className="btn" onClick={() => setAdding(false)}>Cancel</button></div>
          </section>) : null}

        {sheet && <div className="status-ok" role="status"><I.Check size={16} /> {sheet}</div>}
        <div className="rv-foot">
          <span className="dim">Descriptions are written from general knowledge, not reviewed by dancers of each tradition. Correct anything you know better.</span>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={writeSheet} title="Write the designed dance as a printable 8-count sheet in the project folder">Write the 8-count sheet</button>
          {!adding && <button className="btn" onClick={() => setAdding(true)}>Add a move</button>}
          <button className="btn primary" onClick={onClose}>Close</button>
        </div>
      </Sheet>
  );
}
