import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorText, fmtTime, type VersionDiff, type VersionInfo } from "./api";

const when = (t: number) => new Date(t * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const CURRENT = "current";

/** How a change reads: a shot, what changed, and what it was and is. */
export const changeLine = (c: VersionDiff["changes"][number]) => `${c.shot ?? "Project"}: ${c.what}, ${c.a} → ${c.b}`;

/** Two cuts played together on one clock. */
function SideBySide({ a, b, nameA, nameB }: { a: string; b: string; nameA: string; nameB: string }) {
  const va = useRef<HTMLVideoElement>(null), vb = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const both = (f: (v: HTMLVideoElement) => void) => [va.current, vb.current].forEach((v) => v && f(v));
  const toggle = () => { if (playing) both((v) => v.pause()); else { both((v) => { v.currentTime = Math.min(v.currentTime, Math.max(0, (v.duration || 0) - 0.05)); v.play().catch(() => {}); }); } setPlaying(!playing); };
  return (
    <div className="ab">
      <div className="ab-pair">
        <figure><video ref={va} src={api.mediaUrl(a)} muted playsInline preload="auto" onEnded={() => setPlaying(false)} /><figcaption>{nameA}</figcaption></figure>
        <figure><video ref={vb} src={api.mediaUrl(b)} muted playsInline preload="auto" /><figcaption>{nameB}</figcaption></figure>
      </div>
      <button className="btn small" onClick={toggle}>{playing ? "Pause both" : "Play both"}</button>
      <button className="btn small" onClick={() => { both((v) => { v.currentTime = 0; }); }}>Back to the start</button>
    </div>
  );
}

/** Named snapshots of the film's choices (which take each shot uses, its window and transition, prompts, layers...). Nothing here copies or removes a take or a picture. */
export function VersionsSheet({ dir, playhead, onClose, onChanged }: { dir: string; playhead: number; onClose: () => void; onChanged: () => void }) {
  const [list, setList] = useState<VersionInfo[] | null>(null);
  const [name, setName] = useState("");
  const [a, setA] = useState<string>("");
  const [b, setB] = useState<string>(CURRENT);
  const [diff, setDiff] = useState<VersionDiff | null>(null);
  const [from, setFrom] = useState(Math.max(0, Math.floor(playhead)));
  const [len, setLen] = useState(8);
  const [films, setFilms] = useState<{ a: string; b: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => api.versions<{ versions: VersionInfo[]; recovered: boolean }>(dir, "list").then((r) => {
    setList(r.versions); setA((x) => x || r.versions[0]?.id || "");
    if (r.recovered) setNote("An earlier comparison was stopped halfway; your choices were put back as they were.");
  }).catch((e) => setError(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);

  const run = async (label: string, f: () => Promise<void>) => { setBusy(label); setError(""); setNote(""); try { await f(); } catch (e) { setError(errorText(e)); } finally { setBusy(""); } };
  const nameOf = (id: string) => id === CURRENT ? "Now" : list?.find((v) => v.id === id)?.name ?? id;
  const save = () => run("save", async () => { await api.versions(dir, "save", { name }); setName(""); await load(); setNote("Saved. Only your choices are kept; no take or picture was copied."); });
  const restore = (v: VersionInfo) => run(v.id, async () => {
    await api.versions(dir, "restore", { id: v.id }); await load(); onChanged(); setNote(`Back to "${v.name}". The choices you had a moment ago are kept as "Before restoring…", so you can return.`);
  });
  const showDiff = () => run("diff", async () => { setFilms(null); setDiff(await api.versions<VersionDiff>(dir, "diff", { a, b })); });
  const compare = () => run("compare", async () => {
    const r = await api.versions<{ a: string; b: string }>(dir, "compare", { a, b, start: from, end: from + len });
    setFilms(r); onChanged();
  });
  const shown = (list ?? []);
  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <div className="sheet glass wide" role="dialog" aria-label="Versions" onClick={(e) => e.stopPropagation()}>
        <h2>Versions</h2>
        <p className="sub">Keep the cut you have, try something else, and compare the two. A version holds your choices only; no take or picture is ever copied, changed or removed.</p>
        <div className="vs-save">
          <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this cut (for example: hug at the end)" maxLength={80} aria-label="Version name" disabled={!!busy} />
          <button className="btn primary" disabled={!!busy} onClick={save}>{busy === "save" ? "Saving…" : "Save this cut"}</button>
        </div>
        {list && !shown.length && <p className="dim">No versions yet.</p>}
        {shown.map((v) => (
          <div key={v.id} className="tw-row vs-row">
            <div><b>{v.name}</b>{v.auto && <span className="dim"> · kept automatically</span>}<div className="dim">{when(v.at)}</div></div>
            <button className="btn small" disabled={!!busy} onClick={() => restore(v)}>{busy === v.id ? "Restoring…" : "Go back to this"}</button>
            <button className="btn small" disabled={!!busy} onClick={() => run("rm" + v.id, async () => { await api.versions(dir, "remove", { id: v.id }); await load(); })}>Forget</button>
          </div>))}
        {shown.length > 0 && (
          <div className="vs-compare">
            <h3>Compare two cuts</h3>
            <div className="vs-pick">
              <label>A <select className="text-input" value={a} onChange={(e) => setA(e.target.value)}>{shown.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}<option value={CURRENT}>Now</option></select></label>
              <label>B <select className="text-input" value={b} onChange={(e) => setB(e.target.value)}><option value={CURRENT}>Now</option>{shown.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
              <button className="btn small" disabled={!!busy || !a || a === b} onClick={showDiff}>What is different</button>
            </div>
            {diff && <div className="vs-diff">{diff.same ? <p className="dim">These two cuts make the same film.</p> : (
              <><p className="dim">{diff.count} difference{diff.count === 1 ? "" : "s"}.</p><ul>{diff.changes.slice(0, 12).map((c, i) => <li key={i}>{changeLine(c)}</li>)}</ul>
                {diff.count > 12 && <p className="dim">…and {diff.count - 12} more.</p>}</>)}</div>}
            <div className="vs-pick">
              <label>Watch from <input className="text-input tw-in" type="number" min={0} step={1} value={from} onChange={(e) => setFrom(Math.max(0, Number(e.target.value) || 0))} aria-label="Start second" /> s</label>
              <label>for <input className="text-input tw-in" type="number" min={1} max={60} step={1} value={len} onChange={(e) => setLen(Math.min(60, Math.max(1, Number(e.target.value) || 1)))} aria-label="Seconds" /> s</label>
              <button className="btn small primary" disabled={!!busy || !a || a === b} onClick={compare}>{busy === "compare" ? "Making both…" : "Make both films"}</button>
            </div>
            {busy === "compare" && <p className="dim">This makes a short film of each cut (free, nothing is sent anywhere). Please don't change the project until it finishes; your choices are put back exactly afterwards.</p>}
            {films && <SideBySide a={films.a} b={films.b} nameA={`A · ${nameOf(a)} (${fmtTime(from)})`} nameB={`B · ${nameOf(b)} (${fmtTime(from)})`} />}
          </div>)}
        {note && <p className="status-ok">{note}</p>}
        {error && <div className="error-text">{error}</div>}
        <div className="sheet-actions"><button className="btn" disabled={!!busy} onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
