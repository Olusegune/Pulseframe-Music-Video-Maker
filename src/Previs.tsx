import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type PrevisAssign, type PrevisInspect, type PrevisItem, type PrevisStatus } from "./api";
import { Fold } from "./Fold";
import { Sheet } from "./Sheet";
import { PrevisRehearsal } from "./PrevisRehearsal";

const facts = (x: { width: number; height: number; fps: number; seconds: number; camera: boolean }) =>
  `${x.width} x ${x.height}, ${x.fps} frames a second, ${x.seconds.toFixed(2)} s, ${x.camera ? "with camera data" : "no camera data"}`;

/** Which library asset each object in the package stands for. */
function Assign({ rows, items, pick, disabled }: { rows: PrevisAssign[]; items: PrevisItem[]; pick: (name: string, item: string | null) => void; disabled: boolean }) {
  return <ul className="pv-assign">{rows.map((r) => (
    <li key={r.objectName}><label>{r.objectName} <span className="dim">({r.role})</span>
      <select value={r.item ?? ""} disabled={disabled} onChange={(e) => pick(r.objectName, e.target.value || null)}>
        <option value="">Not linked</option>
        {items.filter((i) => i.kind === r.role || i.id === r.item).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
      </select></label></li>))}</ul>;
}

/** A shot's rough animation: a .shotbridge package or a plain video, looked at before it is attached. Earlier versions are kept. Free: nothing is rendered or sent. */
export function Previs({ dir, shotId }: { dir: string; shotId: string }) {
  const [st, setSt] = useState<PrevisStatus | null>(null);
  const [found, setFound] = useState<{ path: string; info: PrevisInspect } | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    let live = true;
    setSt(null); setFound(null); setErr(""); setPlaying(false);
    api.previs(dir, "status", { shot: shotId }).then((s) => { if (live && s?.shot === shotId) setSt(s); }).catch((e) => { if (live) setErr(errorText(e)); });
    return () => { live = false; };
  }, [dir, shotId]);
  const act = async (words: string, f: () => Promise<void>) => { setBusy(words); setErr(""); try { await f(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); } };
  const look = async () => {
    const path = await open({ filters: [{ name: "Shot package or video", extensions: ["shotbridge", "mp4", "mov", "webm"] }] });
    if (typeof path === "string") await act("Checking the file…", async () => setFound({ path, info: await api.previs<PrevisInspect>(dir, "inspect", { shot: shotId, path }) }));
  };
  const attach = () => found && act("Attaching…", async () => {
    const mapping = Object.fromEntries(found.info.assignments.map((r) => [r.objectName, r.item]));
    setSt(await api.previs(dir, "attach", { shot: shotId, path: found.path, mapping }));
    setFound(null);
  });
  const choose = (version: number | null) => act("Changing…", async () => setSt(await api.previs(dir, "choose", { shot: shotId, version })));
  const cur = st?.versions.find((v) => v.v === st.current);
  return (
    <Fold id="shot-previs" title="Rough animation" hint={cur ? `version ${cur.v}` : "from Blender or any video"}>
      <div className="previs">
        <p className="dim">Attach a rough version of this shot to plan it by. It is kept with the project; it is not sent to any model, and nothing is billed.</p>
        {cur && <div>
          {cur.missing ? <p className="error-text">The video of this version is missing from the project folder.</p>
            : <video key={cur.video} src={api.mediaUrl(`${dir}/${cur.video}`)} controls muted playsInline aria-label={`Rough animation, version ${cur.v}`} style={{ width: "100%" }} />}
          <p>{facts(cur)}</p>
          {!cur.missing && <button className="btn" onClick={() => { window.dispatchEvent(new CustomEvent("pf-pause")); setPlaying(true); }}>Rehearse with the song</button>}
          {cur.warnings.map((w) => <p className="dim" key={w}>{w}</p>)}
          {!!st!.olderTakes && <p className="warn-text">{st!.olderTakes} take{st!.olderTakes === 1 ? " was" : "s were"} made before this version was chosen.</p>}
          {!!cur.assignments.length && <Assign rows={cur.assignments} items={st!.items} disabled={!!busy}
            pick={(name, item) => act("Saving…", async () => setSt(await api.previs(dir, "map", { shot: shotId, version: cur.v, mapping: { [name]: item } })))} />}
        </div>}
        {!!st?.versions.length && <label>Version in use{" "}
          <select value={st.current ?? ""} disabled={!!busy} onChange={(e) => choose(e.target.value ? Number(e.target.value) : null)}>
            <option value="">None</option>
            {st.versions.map((v) => <option key={v.v} value={v.v}>{v.v}: {v.name}</option>)}
          </select></label>}
        <div><button className="btn ghost" onClick={look} disabled={!!busy}>{st?.versions.length ? "Add a newer version…" : "Choose a package or video…"}</button></div>
        {busy && <p className="dim" role="status">{busy}</p>}
        {err && !found && <p className="error-text" role="alert">{err}</p>}
      </div>
      {playing && cur && createPortal(<PrevisRehearsal dir={dir} shotId={shotId} onClose={() => setPlaying(false)} />, document.body)}
      {found && createPortal(<Sheet label="Attach rough animation" onDismiss={busy ? undefined : () => setFound(null)}>
        <h2>Attach to shot {shotId}</h2>
        <p>{facts(found.info)}{found.info.stills ? `, ${found.info.stills} chosen frame${found.info.stills === 1 ? "" : "s"}` : ""}</p>
        {found.info.warnings.map((w) => <p className="warn-text" key={w}>{w}</p>)}
        {!!found.info.assignments.length && <Assign rows={found.info.assignments} items={found.info.items} disabled={!!busy}
          pick={(name, item) => setFound({ ...found, info: { ...found.info, assignments: found.info.assignments.map((r) => (r.objectName === name ? { ...r, item } : r)) } })} />}
        {err && <p className="error-text" role="alert">{err}</p>}
        <div className="wiz-row">
          <button className="btn primary" onClick={attach} disabled={!!busy}>Attach</button>
          <button className="btn ghost" onClick={() => setFound(null)} disabled={!!busy}>Cancel</button>
        </div>
      </Sheet>, document.body)}
    </Fold>
  );
}
