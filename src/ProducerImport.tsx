import { t, pluralS } from "./i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText } from "./api";
import * as I from "./icons";

type Inspect = { title: string; counts: Record<string, number>; files: number; missing: { asset: string; file: string }[];
  song_file: string | null; readiness: string | null; qa_report: string | null; without_images?: { name: string; kind: string }[]; lyrics_text?: string; shots_with_cues?: number;
  source?: "production-one"; mode?: "draft" | "verified"; skipped?: { name: string; why: string }[];
  items?: { id: string; name: string; kind: string; preview: string }[] };
type Done = { added: string[]; updated: string[]; unchanged: string[]; skipped: { name: string; why: string }[] };

const AUDIO = ["mp3", "wav", "m4a", "flac", "aac", "ogg", "mp4", "mov", "m4v"];
const LABEL: Record<string, string> = { characters: "characters", wardrobe: "wardrobe", props: "props", environments: "environments",
  references: t("style references"), choreography: "choreography", shots: "shots" };

/** A Producer package opened from Explorer, dropped on the window, or handed over by the Producer plugin. */
export { isProducerPackage } from "./paths";

/** Import a PULSEFRAME Producer package → review → a normal project (listening, then the Studio). */
export function ProducerImport({ onClose, onOpen, initial, into, onImported }: { onClose: () => void; onOpen: (dir: string) => void; initial?: string;
  /** An open project to bring a ProducerOne package into, instead of making a new project. */
  into?: string; onImported?: () => void }) {
  const [done, setDone] = useState<Done | null>(null);
  const [pkg, setPkg] = useState("");
  const [info, setInfo] = useState<Inspect | null>(null);
  const [song, setSong] = useState("");
  const [out, setOut] = useState<string[]>([]);          // unticked, by id
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const read = async (path: string) => {
    setBusy(t("Reading the package…")); setErr(""); setInfo(null); setOut([]);
    try { const r = await api.producer<Inspect>("inspect", path); setPkg(path); setInfo(r); setSong(r.song_file ?? ""); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  useEffect(() => { if (initial) read(initial); }, [initial]);   // eslint-disable-line react-hooks/exhaustive-deps
  const pickFile = async () => {
    const f = await open({ filters: [{ name: "PULSEFRAME Producer package", extensions: ["pfproducer", "zip", "json"] }] });
    if (typeof f === "string") read(f);
  };
  const pickFolder = async () => { const f = await open({ directory: true }); if (typeof f === "string") read(f); };
  const pickSong = async () => { const f = await open({ filters: [{ name: "Song", extensions: AUDIO }] }); if (typeof f === "string") setSong(f); };
  const update = async () => {
    if (!info || !into) return;
    setBusy(t("Adding the pictures to this project…")); setErr("");
    // send whichever list is shorter: a long one would not fit on a command line
    const ticked = (info.items ?? []).map((i) => i.id).filter((id) => !out.includes(id));
    const pick = !out.length ? null : out.length <= ticked.length ? { skip: out } : { only: ticked };
    try { setDone(await (pick ? api.producer<Done>("apply", pkg, into, pick) : api.producer<Done>("apply", pkg, into))); onImported?.(); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const theirs = info?.source === "production-one";
  const choices = into && theirs ? info?.items ?? [] : [];
  const picked = choices.length ? choices.length - out.length : info?.files ?? 0;
  const go = async () => {
    if (!info || !song) return;
    setBusy(t("Creating the project…")); setErr("");
    try {
      const dir = await api.createProject(song, info.title, info.lyrics_text || null, null, null);
      setBusy(t("Importing characters, assets, choreography and shots…"));
      await api.producer("apply", pkg, dir);
      onOpen(dir);   // the song is listened to next; the shots are placed on it right after
    } catch (e) { setErr(errorText(e)); setBusy(""); }
  };
  return (
    <Sheet onDismiss={() => !busy && onClose()} label={into ? t("Update from ProducerOne") : t("Import a production package")} className="pi-sheet">
        <div className="vs-head"><h2>{into ? t("Update from ProducerOne") : t("Import a production package")}</h2><div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")} disabled={!!busy}><I.Close size={18} /></button></div>
        {into ? <p className="sub">{t("Choose a ProducerOne package (ZIP or folder). Approved, current pictures go to this project's Reference library. A changed picture becomes a new version; approved shots keep the one they were made with. Nothing is rendered or billed.")}</p>
        : <p className="sub">{t("From PULSEFRAME Producer (the ChatGPT plugin): a ZIP, a folder or a manifest. Characters, wardrobe, props and places go to the Reference library; continuity rules to the Production Bible; choreography and acting to their characters; and the shot plan is placed on your song. A ProducerOne package brings its approved pictures. Everything stays editable, and nothing is rendered or billed.")}</p>}
        {!info && <div className="wiz-row"><button className="btn primary" onClick={pickFile} disabled={!!busy}>{t("Choose a ZIP or manifest…")}</button>
          <button className="btn ghost" onClick={pickFolder} disabled={!!busy}>{t("Choose a folder…")}</button></div>}
        {info && <div className="pi-body">
          <div className="pi-title"><b>{info.title}</b>{info.readiness && <span className={`chip pi-ready ${info.readiness.startsWith("READY") ? (info.readiness === "READY" ? "ok" : "warn") : "no"}`}>{info.readiness}</span>}</div>
          <div className="pi-counts">{Object.entries(info.counts).filter(([, n]) => n > 0).map(([k, n]) => <span key={k}><b>{n}</b> {LABEL[k] ?? k}</span>)}
            {Object.values(info.counts).every((n) => !n) && <span className="dim">{t("The package is empty.")}</span>}</div>
          {theirs && <div className="dim">{t("ProducerOne package")}{info.mode === "draft" ? t(", marked draft") : ""}: {info.files}{" "}{t("approved picture")}{info.files === 1 ? "" : pluralS}{" "}{t("to bring in.")}</div>}
          {into && !theirs && <div className="pi-missing"><I.Alert size={13} />{" "}{t("This is not a ProducerOne package. Import it from the home screen, as a new project.")}</div>}
          {!done && choices.length > 0 && <>
            <div className="wiz-row"><span className="dim">{t("{picked} of {n} chosen", { picked: picked, n: choices.length })}</span>
              <button className="btn small ghost" onClick={() => setOut(out.length ? [] : choices.map((c) => c.id))} disabled={!!busy}>{out.length ? t("Choose all") : t("Choose none")}</button></div>
            <ul className="pi-pick">{choices.map((c) => <li key={c.id}><label>
              <input type="checkbox" checked={!out.includes(c.id)} disabled={!!busy} onChange={() => setOut(out.includes(c.id) ? out.filter((x) => x !== c.id) : [...out, c.id])} />
              {c.preview ? <img src={c.preview} alt="" /> : <span className="pi-noimg" aria-hidden="true"><I.ImageIcon size={16} /></span>}
              <span>{c.name}</span><span className="dim">{c.kind}</span></label></li>)}</ul>
          </>}
          {!done && (info.skipped?.length ?? 0) > 0 && <LeftOut rows={info.skipped!} />}
          {done && <div role="status">
            <div>{t("{n} added, {n2} updated, {n3} unchanged.", { n: done.added.length, n2: done.updated.length, n3: done.unchanged.length })}</div>
            {done.skipped.length > 0 && <LeftOut rows={done.skipped} />}
          </div>}
          {info.qa_report && <div className="dim">{t("Producer's note: {qa_report}", { qa_report: info.qa_report })}</div>}
          {info.lyrics_text
            ? <div className="dim">{t("Lyrics: included (")}{info.lyrics_text.split(/\r?\n/).filter((l) => l.trim() && !/^\[.*\]$/.test(l.trim())).length}{" "}{t("lines); the song is aligned to them so shots land on their cues.")}</div>
            : (info.shots_with_cues ?? 0) > 0 && <div className="pi-missing"><I.Alert size={13} /> {info.shots_with_cues}{" "}{t("shots are placed by lyric cues, but this package has no plain-text lyrics file, so those shots will be spread by section instead. Add lyrics in the Studio after importing, then re-import to place them.")}</div>}
          {(info.without_images?.length ?? 0) > 0 && <div className="pi-missing"><I.Alert size={13} /> {info.without_images!.length}{" "}{t("of the")}
            {" "}{(info.counts.characters ?? 0) + (info.counts.wardrobe ?? 0) + (info.counts.props ?? 0) + (info.counts.environments ?? 0)}{" "}{t("characters, outfits, props and places have no picture in this package (written specs only):")}{" "}{info.without_images!.slice(0, 5).map((x) => x.name).join(", ")}{info.without_images!.length > 5 ? "…" : ""}{t(". They reach the prompts as words, but a model has nothing to look at for them. Add an image to each in the Reference library, or have this package's producer include them.")}</div>}
          {info.missing.length > 0 && <div className="pi-missing"><I.Alert size={13} /> {info.missing.length}{" "}{t("file")}{info.missing.length === 1 ? "" : pluralS}{" "}{t("named in the package")}
            {info.missing.length === 1 ? t(" isn't") : t(" aren't")}{" "}{t("in it:")}{" "}{info.missing.slice(0, 4).map((m) => `${m.asset} (${m.file.split(/[\\/]/).pop()})`).join(", ")}
            {info.missing.length > 4 ? "…" : ""}{t(". You can still import; they're listed in the Production Supervisor to add later.")}</div>}
          {!theirs && !info.counts.shots && <div className="dim">{t("No shot plan in this package: after importing, plan the shots in the Studio as usual (Direct My Video, a script, or cut on the beat).")}</div>}
          {!into && <div className="pi-song">
            <span className="wiz-label">{t("Song")}</span>
            {song ? <span><b>{song.split(/[\\/]/).pop()}</b>{info.song_file === song ? <span className="dim">{" "}{t("· from the package")}</span> : null}</span>
              : <span className="dim">{t("The package has no song file. Choose it:")}</span>}
            <button className="btn small ghost" onClick={pickSong} disabled={!!busy}>{song ? t("Change") : t("Choose the song…")}</button>
          </div>}
          <div className="sheet-actions">
            <button className="btn ghost" onClick={() => { setInfo(null); setPkg(""); setDone(null); }} disabled={!!busy}>{t("Another package")}</button>
            {!into ? <button className="btn primary" onClick={go} disabled={!song || !!busy}>{busy || t("Import")}</button>
              : done ? <button className="btn primary" onClick={onClose}>{t("Done")}</button>
              : <button className="btn primary" onClick={update} disabled={!theirs || !picked || !!busy}>{busy || t("Add to this project")}</button>}
          </div>
        </div>}
        {busy && !info && <div className="dim">{busy}</div>}
        {err && <div className="error-text">{err}</div>}
      </Sheet>
  );
}

/** What a ProducerOne package holds that is not brought in, and why. */
function LeftOut({ rows }: { rows: { name: string; why: string }[] }) {
  return <div className="pi-missing"><I.Alert size={13} /> {rows.length}{" "}{t("left out:")}
    <ul>{rows.slice(0, 50).map((r, i) => <li key={i}>{r.name}: {r.why}</li>)}</ul>{rows.length > 50 && <span>{t("and")}{" "}{rows.length - 50}{" "}{t("more.")}</span>}</div>;
}
