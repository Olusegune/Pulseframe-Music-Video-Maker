import { t } from "./i18n";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type PrevisAssign, type PrevisInspect, type PrevisItem, type PrevisRoute, type PrevisStatus } from "./api";
import { Fold } from "./Fold";
import { Sheet } from "./Sheet";
import { PrevisRehearsal } from "./PrevisRehearsal";
import { PrevisCompare } from "./PrevisCompare";

const ROUTES: [PrevisRoute, string, string][] = [
  ["planning", t("Planning only"), t("Nothing of it is sent to the model.")],
  ["frames", t("Send its chosen frames"), t("As composition guides. Needs a package with chosen frames and a model that takes reference pictures.")],
  ["words", t("Describe its camera move"), t("In the prompt, in words, so any video model can follow it. Needs a package with camera data.")],
  ["video", t("Send the video"), t("As a motion reference. Needs a model that takes a reference video, and some services bill its seconds too.")],
];

const facts = (x: { width: number; height: number; fps: number; seconds: number; camera: boolean }) =>
  `${x.width} x ${x.height}, ${x.fps} frames a second, ${x.seconds.toFixed(2)} s, ${x.camera ? t("with camera data") : t("no camera data")}`;

/** Which library asset each object in the package stands for. */
function Assign({ rows, items, pick, disabled }: { rows: PrevisAssign[]; items: PrevisItem[]; pick: (name: string, item: string | null) => void; disabled: boolean }) {
  return <ul className="pv-assign">{rows.map((r) => (
    <li key={r.objectName}><label>{r.objectName} <span className="dim">({r.role})</span>
      <select value={r.item ?? ""} disabled={disabled} onChange={(e) => pick(r.objectName, e.target.value || null)}>
        <option value="">{t("Not linked")}</option>
        {items.filter((i) => i.kind === r.role || i.id === r.item).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
      </select></label></li>))}</ul>;
}

/** A shot's rough animation: a .shotbridge package or a plain video, looked at before it is attached. Earlier versions are kept. Nothing here renders or bills; the choice below says what a later render is sent. */
export function Previs({ dir, shotId }: { dir: string; shotId: string }) {
  const [st, setSt] = useState<PrevisStatus | null>(null);
  const [found, setFound] = useState<{ path: string; info: PrevisInspect } | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [playing, setPlaying] = useState(false);
  const [comparing, setComparing] = useState(false);
  useEffect(() => {
    let live = true;
    setSt(null); setFound(null); setErr(""); setPlaying(false); setComparing(false);
    api.previs(dir, "status", { shot: shotId }).then((s) => { if (live && s?.shot === shotId) setSt(s); }).catch((e) => { if (live) setErr(errorText(e)); });
    return () => { live = false; };
  }, [dir, shotId]);
  const act = async (words: string, f: () => Promise<void>) => { setBusy(words); setErr(""); try { await f(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); } };
  const look = async () => {
    const path = await open({ filters: [{ name: t("Shot package or video"), extensions: ["shotbridge", "mp4", "mov", "webm"] }] });
    if (typeof path === "string") await act(t("Checking the file…"), async () => setFound({ path, info: await api.previs<PrevisInspect>(dir, "inspect", { shot: shotId, path }) }));
  };
  const attach = () => found && act("Attaching…", async () => {
    const mapping = Object.fromEntries(found.info.assignments.map((r) => [r.objectName, r.item]));
    setSt(await api.previs(dir, "attach", { shot: shotId, path: found.path, mapping }));
    setFound(null);
  });
  const choose = (version: number | null) => act("Changing…", async () => setSt(await api.previs(dir, "choose", { shot: shotId, version })));
  const cur = st?.versions.find((v) => v.v === st.current);
  return (
    <Fold id="shot-previs" title={t("Rough animation")} hint={cur ? t("version {v}", { v: cur.v }) : t("from Blender or any video")}>
      <div className="previs">
        <p className="dim">{t("Attach a rough version of this shot to plan it by. It is kept with the project, and attaching costs nothing. No model is sent it unless you choose so below.")}</p>
        {cur && <div>
          {cur.missing ? <p className="error-text">{t("The video of this version is missing from the project folder.")}</p>
            : <video key={cur.video} src={api.mediaUrl(`${dir}/${cur.video}`)} controls muted playsInline aria-label={t("Rough animation, version {v}", { v: cur.v })} style={{ width: "100%" }} />}
          <p>{facts(cur)}</p>
          {!cur.missing && <button className="btn" onClick={() => { window.dispatchEvent(new CustomEvent("pf-pause")); setPlaying(true); }}>{t("Rehearse with the song")}</button>}
          {!cur.missing && <button className="btn ghost" onClick={() => { window.dispatchEvent(new CustomEvent("pf-pause")); setComparing(true); }}>{t("Compare with a take")}</button>}
          <fieldset className="pv-route" disabled={!!busy}>
            <legend>{t("When this shot is rendered")}</legend>
            {ROUTES.map(([id, title, hint]) => <label key={id}><input type="radio" name={`pv-route-${shotId}`} checked={(st!.route ?? "planning") === id}
              onChange={() => act("Saving…", async () => setSt(await api.previs(dir, "route", { shot: shotId, route: id })))} /> {title}<span className="dim">{hint}</span></label>)}
            <p className="dim" role="note">{cur.cameraWords ? <>{t("Its camera in words: “{cameraWords}”", { cameraWords: cur.cameraWords })}</> : t("No camera data to put into words.")}</p>
            {(st!.route ?? "planning") !== "planning" && <p className="dim" role="note">{t("The Video tab shows what the chosen model will be told or sent, or why it cannot be. A model follows a reference as far as it can: it may not copy it.")}</p>}
          </fieldset>
          {cur.warnings.map((w) => <p className="dim" key={w}>{w}</p>)}
          {!!st!.olderTakes && <p className="warn-text">{st!.olderTakes === 1 ? t("{n} take was made before this version was chosen.", { n: st!.olderTakes }) : t("{n} takes were made before this version was chosen.", { n: st!.olderTakes })}</p>}
          {!!cur.assignments.length && <Assign rows={cur.assignments} items={st!.items} disabled={!!busy}
            pick={(name, item) => act("Saving…", async () => setSt(await api.previs(dir, "map", { shot: shotId, version: cur.v, mapping: { [name]: item } })))} />}
        </div>}
        {!!st?.versions.length && <label>{t("Version in use")}{" "}
          <select value={st.current ?? ""} disabled={!!busy} onChange={(e) => choose(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t("None")}</option>
            {st.versions.map((v) => <option key={v.v} value={v.v}>{v.v}: {v.name}</option>)}
          </select></label>}
        <div><button className="btn ghost" onClick={look} disabled={!!busy}>{st?.versions.length ? t("Add a newer version…") : t("Choose a package or video…")}</button></div>
        {busy && <p className="dim" role="status">{busy}</p>}
        {err && !found && <p className="error-text" role="alert">{err}</p>}
      </div>
      {playing && cur && createPortal(<PrevisRehearsal dir={dir} shotId={shotId} onClose={() => setPlaying(false)} />, document.body)}
      {comparing && cur && createPortal(<PrevisCompare dir={dir} shotId={shotId} onClose={() => setComparing(false)} />, document.body)}
      {found && createPortal(<Sheet label={t("Attach rough animation")} onDismiss={busy ? undefined : () => setFound(null)}>
        <h2>{t("Attach to shot {shotId}", { shotId: shotId })}</h2>
        <p>{facts(found.info)}{found.info.stills ? t(", {stills} chosen frame{n}", { stills: found.info.stills, n: found.info.stills === 1 ? "" : "s" }) : ""}</p>
        {found.info.warnings.map((w) => <p className="warn-text" key={w}>{w}</p>)}
        {!!found.info.assignments.length && <Assign rows={found.info.assignments} items={found.info.items} disabled={!!busy}
          pick={(name, item) => setFound({ ...found, info: { ...found.info, assignments: found.info.assignments.map((r) => (r.objectName === name ? { ...r, item } : r)) } })} />}
        {err && <p className="error-text" role="alert">{err}</p>}
        <div className="wiz-row">
          <button className="btn primary" onClick={attach} disabled={!!busy}>{t("Attach")}</button>
          <button className="btn ghost" onClick={() => setFound(null)} disabled={!!busy}>{t("Cancel")}</button>
        </div>
      </Sheet>, document.body)}
    </Fold>
  );
}
