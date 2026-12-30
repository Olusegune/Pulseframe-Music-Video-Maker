import { t as tr } from "./i18n";
import { LanguagePicker } from "./LanguagePicker";
import { LivingWave } from "./LivingWave";
import { Sheet } from "./Sheet";
import { useEffect, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type ProjectSummary } from "./api";
import { Gear, Mark, Sparkle } from "./icons";
import * as I from "./icons";
import { isProducerPackage } from "./paths";
import { ProducerImport } from "./ProducerImport";
import { SongMaker } from "./SongMaker";
import { VideoImport } from "./VideoImport";
import { ask } from "./ask";
import { UpdatePill } from "./Updates";
import { projectStatus, relativeDay } from "./homeInfo";
import { PresetLibrarySheet } from "./PresetLibrary";
import { clearPending, pendingLabel, readPending, writePending } from "./pendingPresets";

const AUDIO = ["mp3", "wav", "m4a", "flac", "aac", "ogg", "mp4", "mov", "m4v"];
const DEFAULT_HINT = tr("or click to choose one · MP3, WAV, M4A, FLAC, or a video's soundtrack");

const MiniWave = ({ title, tall }: { title: string; tall?: boolean }) => (
  <div className={`mini-wave ${tall ? "tall" : ""}`} aria-hidden>{Array.from({ length: tall ? 56 : 36 }, (_, i) =>
    <i key={i} style={{ height: `${25 + 70 * Math.abs(Math.sin(i * 1.7 + title.length))}%` }} />)}</div>
);

/** The project's own picture, shrunk on this computer; its waveform until then, and for a project with none. */
const Cover = ({ project, tall }: { project: ProjectSummary; tall?: boolean }) => {
  const [src, setSrc] = useState("");
  const { dir, art } = project;
  useEffect(() => {
    let live = true;
    setSrc("");
    if (art) api.thumbs(dir, [art]).then((t) => { const f = t?.[art]; if (live && f) setSrc(api.mediaUrl(`${dir}/${f}`)); }).catch(() => {});
    return () => { live = false; };
  }, [dir, art]);
  return <div className={`cover ${tall ? "tall" : ""}`} aria-hidden>
    {src ? <img src={src} alt="" onError={() => setSrc("")} /> : <MiniWave title={project.title} tall={tall} />}</div>;
};

export function Home({ onSong, onNew, onProduce, onOpen, onShow, onChooseProject, onSettings, onHelp, onSample }: {
  onSong: (path: string) => void; onNew: () => void; onProduce: () => void; onOpen: (dir: string) => void; onShow: (dir: string) => void;
  onChooseProject: () => void; onSettings: () => void; onHelp: () => void; onSample?: () => void;
}) {
  const [newShow, setNewShow] = useState<string | null>(null);
  const [showErr, setShowErr] = useState("");
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [over, setOver] = useState(false);
  const [hint, setHint] = useState("");
  const [importing, setImporting] = useState(false);
  const [making, setMaking] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [waiting, setWaiting] = useState<string[]>(() => readPending());       // presets chosen before a song: applied once to the next project
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => { if (waiting.length) api.presets<{ presets: { id: string; name: string }[] }>("", "catalog").then((c) => setNames(Object.fromEntries(c.presets.map((p) => [p.id, p.name])))).catch(() => {}); }, [waiting]);

  const [hiddenN, setHiddenN] = useState(0);
  const reloadList = () => { api.listProjects().then(setProjects).catch(() => setProjects([])); api.hiddenCount().then(setHiddenN).catch(() => {}); };
  useEffect(reloadList, []);
  const recent = async (action: "remove" | "clear" | "restore", dir: string | null = null) => { await api.recents(action, dir).catch(() => {}); reloadList(); };

  useEffect(() => {
    const un = getCurrentWebview().onDragDropEvent((e) => {
      const p = e.payload;
      if (p.type === "enter" || p.type === "over") setOver(true);
      else if (p.type === "leave") setOver(false);
      else if (p.type === "drop") {
        setOver(false);
        const proj = p.paths.find((f) => /\.(pulseframe|pulse)$/i.test(f) || isProducerPackage(f));
        const song = p.paths.find((f) => AUDIO.includes(f.split(".").pop()!.toLowerCase()));
        if (proj) onOpen(proj);
        else if (song) onSong(song);
        else setHint(tr("PULSEFRAME accepts songs (MP3, WAV, M4A, FLAC), a video with a soundtrack, a project, or a Producer package."));
      }
    });
    return () => { un.then((f) => f()); };
  }, [onSong, onOpen]);

  const choose = async () => {
    const f = await open({ multiple: false, filters: [{ name: "Music", extensions: AUDIO }] });
    if (typeof f === "string") onSong(f);
  };

  // someone who has projects wants to carry on with the last one; someone new wants to know where to start
  const byNewest = [...projects].sort((a, b) => b.modified - a.modified);
  const last = byNewest[0] ?? null;
  const lastStatus = last ? projectStatus(last) : null;
  const others = byNewest.slice(1);
  // two projects with one name (a copy, say) are told apart by their folders
  const folder = (p: ProjectSummary) => (byNewest.filter((x) => x.title === p.title).length > 1 ? p.dir.split(/[\\/]/).filter(Boolean).pop() ?? "" : "");

  return (
    <div className={`home ${last ? "returning" : ""}`}>
      <div className="home-top">
        <div className="wordmark"><Mark size={24} />{" "}{tr("PULSEFRAME")}</div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <UpdatePill />
          <LanguagePicker />
          <button className="btn ghost" onClick={onHelp} title={tr("The user guide (F1)")}>{tr("Documentation")}</button>
          <button className="icon-btn" onClick={onSettings} title={tr("Settings")} aria-label={tr("Settings")}><Gear /></button>
        </div>
      </div>

      <div className="home-main">
      {last && lastStatus && (
        <section className="home-continue" aria-label={tr("Continue where you left off")}>
          <Cover project={last} tall />
          <div className="hc-main">
            <div className="hc-eyebrow">{tr("Continue where you left off")}</div>
            <h2 title={last.title}>{last.title}</h2>
            <div className="hc-meta"><span className={`status-pill ${lastStatus.tone}`}>{lastStatus.label}</span><span>{relativeDay(last.modified)}</span></div>
            {folder(last) && <div className="hc-folder">{tr("Folder:")}{" "}{folder(last)}</div>}
            <div className="hc-next">{lastStatus.next}</div>
          </div>
          <button className="btn hero hc-go" onClick={() => onOpen(last.dir)}>{tr("Continue")}</button>
        </section>
      )}

      <div className="home-hero">
        {last ? null : <h1>{tr("DIRECT MUSIC")}<br />{tr("INTO MOTION")}</h1>}
        <div className={`dropcard ${over ? "over" : ""}`}>
          {last && <p className="home-new-title">{tr("Start something new")}</p>}
          <button className="drop-hit" onClick={choose}>
            <LivingWave active={over} />
            <span className="big">{tr("Drop a song here")}</span>
            <span className={`hint ${hint ? "warn" : ""}`}>{hint || DEFAULT_HINT}</span>
          </button>
          <div className="home-choices">
            <button className="home-choice main" onClick={onProduce} title={tr("The Producer plans the cast, outfits, props, places, movement and every shot from your song")}>
              <span className="hc-ic"><Sparkle size={20} /></span>
              <b>{tr("Create from song")}</b>
              <span>{tr("The AI plans the cast, places and every shot. You approve each step.")}</span>
            </button>
            <button className="home-choice" onClick={() => setPresetsOpen(true)} title={tr("Browse recipes for the look, acting and delivery of a music video before you have a song. Nothing is made or charged.")}>
              <span className="hc-ic"><I.Wand size={20} /></span>
              <b>{tr("Start from a preset")}</b>
              <span>{tr("Pick a kind of video, a music treatment, an acting style and a look. Applied to your next song.")}</span>
            </button>
            <button className="home-choice" onClick={onNew}>
              <span className="hc-ic"><I.Doc size={20} /></span>
              <b>{tr("New project")}</b>
              <span>{tr("You bring the song, script and pictures; the Director plans from them.")}</span>
            </button>
          </div>
          {waiting.length > 0 && <p className="home-presets-waiting" role="status"><I.Wand size={14} />{" "}{tr("Presets ready for your next song:")}{" "}<b>{pendingLabel(waiting, names) || tr("{n} chosen", { n: waiting.length })}</b>
            <button className="link" onClick={() => setPresetsOpen(true)}>{tr("Change")}</button><button className="link" onClick={() => { clearPending(); setWaiting([]); }}>{tr("Clear")}</button></p>}
          {onSample && <button className="sample-btn" onClick={onSample} title={tr("A 24-second sample song with a shot plan, two people and a colour card on every shot. Free: nothing is generated or sent.")}>
            <I.Film size={15} />{" "}{tr("Try the free sample project")}{" "}<span className="dim">{tr("· nothing is sent or billed")}</span></button>}
        </div>
      </div>
      </div>
        <div className="home-secondary">
          <button className="btn ghost chip-btn" data-c="blue" onClick={onChooseProject}><I.Folder size={15} />{" "}{tr("Open Project")}</button>
          <button className="btn ghost chip-btn" data-c="violet" onClick={() => setImporting(true)} title={tr("A package from PULSEFRAME Producer (ZIP, folder or manifest)")}><I.Cube size={15} />{" "}{tr("Import production package")}</button>
          <button className="btn ghost chip-btn" data-c="blue" onClick={() => setVideoOpen(true)} title={tr("Bring in a finished music video: PULSEFRAME finds its shots and makes a project you can edit. Free.")}><I.Film size={15} />{" "}{tr("Import a finished video")}</button>
          <button className="btn ghost chip-btn" data-c="pink" onClick={() => setMaking(true)} title={tr("Optional: compose a song with ElevenLabs Music, from your lyrics or a description")}><I.Wave size={15} />{" "}{tr("Make a song")}</button>
          <button className="btn ghost chip-btn" data-c="teal" onClick={() => setNewShow("")} title={tr("A musical or multi-song production: numbers and spoken scenes with one cast")}><I.Mask size={15} />{" "}{tr("New show")}</button>
        </div>
        {newShow !== null && <Sheet onDismiss={() => setNewShow(null)} label={tr("New show")} onSubmit={async (e) => { e.preventDefault(); setShowErr("");
                  try { const r = await api.show<{ dir: string }>("create", null, { title: newShow.trim() || "My Show" }); setNewShow(null); onShow(r.dir); }
                  catch (x) { setShowErr(errorText(x)); } }} style={{ width: "min(520px, calc(100vw - 48px))" }}>
            <h2>{tr("New show")}</h2>
            <p className="sub">{tr("A musical, a visual album or a stage show: songs and spoken scenes in acts, with one cast and one look, exported as one film.")}</p>
            <label className="field"><span>{tr("Title")}</span><input className="text-input" autoFocus value={newShow} onChange={(e) => setNewShow(e.target.value)} placeholder={tr("My Musical")} /></label>
            {showErr && <p className="error-text">{showErr}</p>}
            <div className="sheet-actions"><button type="button" className="btn ghost" onClick={() => setNewShow(null)}>{tr("Cancel")}</button>
              <button className="btn primary" type="submit">{tr("Create show")}</button></div>
          </Sheet>}
        {making && <SongMaker onClose={() => setMaking(false)}
          onUse={async (s) => { try { const d = await api.createProject(s.path, s.title, s.lyrics.trim() || null, null, null); setMaking(false); onOpen(d); }
                                catch (x) { setHint(errorText(x)); setMaking(false); } }} />}
        {presetsOpen && <PresetLibrarySheet dir={null} initialStack={waiting} onClose={() => setPresetsOpen(false)} onUse={(s) => { writePending(s); setWaiting(s); setPresetsOpen(false); }} />}
        {videoOpen && <VideoImport onClose={() => setVideoOpen(false)} onOpen={(d) => { setVideoOpen(false); onOpen(d); }} />}
        {importing && <ProducerImport onClose={() => setImporting(false)} onOpen={(d) => { setImporting(false); onOpen(d); }} />}

      {(others.length > 0 || hiddenN > 0) && (
        <div className="recent">
          <div className="recent-head"><h2>{last ? tr("Earlier projects") : tr("Recent")}</h2>
            {projects.length > 0 && <button className="link" onClick={async () => { if (await ask(tr("Clear the Recent list? Your projects stay on disk; open them any time with Open Project."))) recent("clear"); }}>{tr("Clear list")}</button>}
            {hiddenN > 0 && <button className="link" onClick={() => recent("restore")}>{tr("Show {hiddenN} hidden", { hiddenN: hiddenN })}</button>}
          </div>
          <div className="recent-row">
            {others.map((p) => {
              const s = projectStatus(p);
              return (
                <div key={p.dir} className="project-card-wrap">
                  <button className="recent-x" title={tr("Remove from Recent (the project stays on disk)")} aria-label={tr("Remove {title} from Recent", { title: p.title })}
                          onClick={() => recent("remove", p.dir)}>×</button>
                  <button className="project-card" onClick={() => onOpen(p.dir)} title={`${p.title}\n${s.next}`}>
                    <Cover project={p} />
                    <div className="t">{p.title}</div>
                    <div className="m"><span className={`status-pill ${s.tone}`}>{s.label}</span><span>{relativeDay(p.modified)}</span></div>
                    {folder(p) && <div className="m">{tr("Folder:")}{" "}{folder(p)}</div>}
                  </button>
                </div>);
            })}
          </div>
        </div>
      )}
      <p className="home-local">{tr("Projects saved locally")}</p>
    </div>
  );
}
