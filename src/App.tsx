import { t as tr } from "./i18n";
import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { offerRecovery } from "./recover";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, errorText, type LoadedProject } from "./api";
import { Home } from "./Home";
import { showDirOf, isProducerPackage, notCarried } from "./paths";
import { EngineSetup } from "./EngineSetup";
import { clearPending, readPending } from "./pendingPresets";
// Every screen except Home loads when it is first opened, so the first paint does not wait for the Studio, the guide and their pictures.
const Wizard = lazy(() => import("./Wizard").then((m) => ({ default: m.Wizard })));
const Analysis = lazy(() => import("./Analysis").then((m) => ({ default: m.Analysis })));
const Studio = lazy(() => import("./Studio").then((m) => ({ default: m.Studio })));
const Settings = lazy(() => import("./Settings").then((m) => ({ default: m.Settings })));
const HelpSheet = lazy(() => import("./Help").then((m) => ({ default: m.HelpSheet })));
const ShowView = lazy(() => import("./ShowView").then((m) => ({ default: m.ShowView })));
const PulseSheet = lazy(() => import("./PulseSheet").then((m) => ({ default: m.PulseSheet })));
const SendToEditor = lazy(() => import("./SendToEditor").then((m) => ({ default: m.SendToEditor })));
const BackupsSheet = lazy(() => import("./Backups").then((m) => ({ default: m.BackupsSheet })));
const ProducerImport = lazy(() => import("./ProducerImport").then((m) => ({ default: m.ProducerImport })));
const Produce = lazy(() => import("./Produce").then((m) => ({ default: m.Produce })));
// The screens' own stylesheets are loaded here, ahead of styles.css, in the order the app always had: wizard.css also styles the Studio's top bar and the others are shared
// between screens, so they must not wait for the screen that happens to import them.
import "./wizard.css";
import "./acting.css";
import "./lanes.css";
import "./sound.css";
import "./palette.css";
import "./styles.css";
import "./motion.css";

const PRODUCE_KEY = (dir: string) => `pf-produce:${dir}`;
const wantsProduce = (dir: string) => { try { return localStorage.getItem(PRODUCE_KEY(dir)) === "1"; } catch { return false; } };
const setProduce = (dir: string, on: boolean) => { try { if (on) localStorage.setItem(PRODUCE_KEY(dir), "1"); else localStorage.removeItem(PRODUCE_KEY(dir)); } catch { /* a convenience only */ } };

type View =
  | { name: "home" }
  | { name: "analysis"; dir: string; title: string }
  | { name: "wizard"; dir: string | null; file?: string | null; produce?: boolean }
  | { name: "produce"; project: LoadedProject }
  | { name: "studio"; project: LoadedProject }
  | { name: "show"; dir: string };

export default function App() {
  const [view, setView] = useState<View>({ name: "home" });
  const newProject = useCallback((file?: string | null, produce?: boolean) => setView({ name: "wizard", dir: null, file: file ?? null, produce: !!produce }), []);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [help, setHelp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [sending, setSending] = useState(false);
  const [packing, setPacking] = useState(false);
  const [importPath, setImportPath] = useState<string | null>(null);
  const [engine, setEngine] = useState<{ ready: boolean; gpu: boolean } | null>(null);
  // Each finished step of opening is reported, for the splash's progress bar.
  const booted = useCallback((step: "ui" | "engine" | "projects", state: "ok" | "setup" | "failed" = "ok") => { api.bootStep(step, state).catch(() => {}); }, []);
  useEffect(() => {
    api.engineStatus().then((s) => { setEngine(s); booted("engine", s.ready ? "ok" : "setup"); }).catch(() => { setEngine({ ready: true, gpu: false }); booted("engine", "failed"); });
    api.listProjects().then(() => booted("projects")).catch(() => booted("projects", "failed"));
  }, [booted]);
  const say = useCallback((t: string, ms = 1800) => { setToast(t); setTimeout(() => setToast(""), ms); }, []);

  // First paint is done: swap the splash window for this one.
  useEffect(() => { booted("ui"); api.appReady().catch(() => {}); }, [booted]);

  const openProject = useCallback(async (dir: string) => {
    setError("");
    if (isProducerPackage(dir)) { setImportPath(dir); setView({ name: "home" }); return; }   // Producer package: review, then a project
    try {
      if (await api.isShow(dir)) { setView({ name: "show", dir: dir.replace(/[\\/]show\.json$/i, "") }); return; }
      if (dir.toLowerCase().endsWith(".pulse")) {   // one-file project: unpack it into the projects folder first
        setToast(tr("Unpacking the project…"));
        dir = await api.openPulse(dir);
        setToast("");
      }
      // A folder that lost its project file (a copy that stopped part way) is offered its backup before the open is given up.
      const p = await api.loadProject(dir).catch(async (e) => {
        if (await offerRecovery(dir)) return api.loadProject(dir);
        throw e;
      });
      // Setup not finished: resume the wizard where it was left (never forced on finished projects).
      if (p.project.onboarding && p.project.onboarding.stage !== "done") { setView({ name: "wizard", dir: p.dir }); return; }
      // A project that was never analysed (or was interrupted) resumes at the listening step.
      if (!p.song_map || p.project.state === "new" || p.project.state === "analyzing") setView({ name: "analysis", dir, title: p.project.title });
      else if (wantsProduce(p.dir)) setView({ name: "produce", project: p });   // chosen in the wizard (or from the Studio): plan the production first
      else setView({ name: "studio", project: p });
    } catch (e) { setError(errorText(e)); }
  }, []);

  // Presets chosen on Home before the song: applied once, to the project the wizard has just made (never to one opened later), and then forgotten. Only settings change; what is already chosen is kept.
  const applyWaitingPresets = useCallback(async (dir: string) => {
    const stack = readPending();
    if (!stack.length) return;
    clearPending();
    try {
      const r = await api.presets<{ changed: string[] }>(dir, "apply", { stack });
      say(r.changed.length ? tr("Your chosen presets are applied. Change or undo them under Shots, Presets.") : tr("Your chosen presets matched what the project already has."));
    } catch (e) { setError(tr("Your chosen presets could not be applied: {n}", { n: errorText(e) })); }
  }, [say]);

  // A project double-clicked in Explorer: at launch, or while the app is already open.
  useEffect(() => {
    api.launchPath().then((p) => { if (p) openProject(p); }).catch(() => {});
    const un = api.onOpenPath((p) => openProject(p));
    return () => { un.then((f) => f()); };
  }, [openProject]);

  // An item of a show goes back to its show; anything else goes Home.
  const backFrom = useCallback(async (dir: string) => {
    const show = showDirOf(dir);
    setView(show && (await api.isShow(show).catch(() => false)) ? { name: "show", dir: show } : { name: "home" });
  }, []);

  const chooseProject = useCallback(async () => {
    const f = await openDialog({ filters: [{ name: "PULSEFRAME Project", extensions: ["pulseframe", "pulse"] }] });
    if (typeof f === "string") openProject(f);
  }, [openProject]);

  // Standard File menu (native menu bar + shortcuts).
  const current = view.name === "studio" ? view.project : null;
  const savePulse = async (slim: boolean) => {
    if (!current) return;
    try {
      const dest = await saveDialog({ defaultPath: `${current.project.title}.pulse`, filters: [{ name: "PULSEFRAME project in one file", extensions: ["pulse"] }] });
      if (!dest) return;
      setToast(tr("Packing the project into one file…"));
      const r = await api.packProject(current.dir, dest, slim);
      say(tr("Saved {files} files as one .pulse ({n} MB){n2}", { files: r.files, n: (r.bytes / 1e6).toFixed(0), n2: notCarried(r.outside) }), r.outside?.length ? 15000 : 1800);
      await revealItemInDir(r.path).catch(() => {});
    } catch (e) { setError(errorText(e)); }
  };

  useEffect(() => {
    const onFile = async (id: string) => {
      try {
        switch (id) {
          case "new": newProject(); break;
          case "open": await chooseProject(); break;
          case "settings": setSettings(true); break;
          case "help": setHelp(true); break;
          case "save":
            if (current) { await api.saveProject(current.dir); await api.backups(current.dir, "backup", "saved").catch(() => {}); say(tr("Saved")); }
            else say(tr("Open a project to save it."));
            break;
          case "save_as": {
            if (!current) { say(tr("Open a project first.")); break; }
            const dest = await saveDialog({ defaultPath: `${current.project.title} copy.pulseframe`,
                                            filters: [{ name: "PULSEFRAME Project", extensions: ["pulseframe"] }] });
            if (dest) { const dir = await api.saveProjectAs(current.dir, dest); await openProject(dir); say(tr("Saved a copy")); }
            break;
          }
          case "save_pulse": if (current) setPacking(true); else say(tr("Open a project first.")); break;
          case "backups": if (current) setRestoring(true); else say(tr("Open a project first.")); break;
          case "send_editor": if (current) setSending(true); else say(tr("Open a project first.")); break;
          case "reveal": if (current) await revealItemInDir(current.doc ?? current.dir); break;
          case "close": setView({ name: "home" }); break;
          default: window.dispatchEvent(new CustomEvent("pf-menu", { detail: id })); // studio-level items
        }
      } catch (e) { setError(errorText(e)); }
    };
    const un = api.onMenu(onFile);
    const inWindow = (e: Event) => void onFile((e as CustomEvent<string>).detail);    // the File menu drawn in the window (FileMenu.tsx)
    window.addEventListener("pf-file", inWindow);
    return () => { window.removeEventListener("pf-file", inWindow); un.then((f) => f()); };
  }, [current, chooseProject, openProject, say, newProject]);

  return (
    <Suspense fallback={<div className="toast glass mini" role="status">{tr("Loading…")}</div>}>
      {engine && !engine.ready && <EngineSetup gpu={engine.gpu} onReady={() => setEngine({ ...engine, ready: true })} />}
      {(!engine || engine.ready) && view.name === "home" && <Home onSong={(f) => newProject(f)} onNew={() => newProject()} onProduce={() => newProject(null, true)} onOpen={openProject}
                                                                     onShow={(d) => setView({ name: "show", dir: d })} onChooseProject={chooseProject} onSettings={() => setSettings(true)} onHelp={() => setHelp(true)}
                                                                     onSample={async () => { setToast(tr("Making the sample project…")); try { const d = await api.makeSample(); setToast(""); await openProject(d); } catch (e) { setToast(""); setError(errorText(e)); } }} />}
      {toast && <div className="toast glass mini" role="status">{toast}</div>}
      {view.name === "analysis" && <Analysis dir={view.dir} title={view.title}
                                             onDone={() => openProject(view.dir)} onBack={() => backFrom(view.dir)} />}
      {view.name === "show" && <ShowView key={view.dir} dir={view.dir} onOpenItem={openProject} onHome={() => setView({ name: "home" })} />}
      {view.name === "studio" && <Studio project={view.project} onHome={() => backFrom(view.project.dir)}
                                         onSettings={() => setSettings(true)} onReload={() => openProject(view.project.dir)}
                                         onProduce={() => { setProduce(view.project.dir, true); setView({ name: "produce", project: view.project }); }} />}
      {view.name === "produce" && <Produce key={view.project.dir} project={view.project} onHome={() => { setProduce(view.project.dir, false); backFrom(view.project.dir); }}
                                           onSettings={() => setSettings(true)}
                                           onStudio={(makePictures) => {
                                             const dir = view.project.dir;
                                             setProduce(dir, false);
                                             try { if (makePictures) localStorage.setItem(`pf-open-refgen:${dir}`, "1"); } catch { /* optional */ }
                                             openProject(dir);
                                           }} />}
      {view.name === "wizard" && <Wizard key={view.dir ?? "new"} initialDir={view.dir} initialFile={view.file} produce={view.produce}
                                         onExit={() => setView({ name: "home" })}
                                         onProduce={(dir) => { setProduce(dir, true); applyWaitingPresets(dir).finally(() => openProject(dir)); }}
                                         onFinish={(dir, director) => {
                                           try {
                                             localStorage.setItem(`pf-open-director:${dir}`, director ? "1" : "0");
                                             if (!director) localStorage.setItem(`pf-autopilot:${dir}`, "1");   // "Direct my video" = autopilot
                                           } catch { /* optional */ }
                                           applyWaitingPresets(dir).finally(() => openProject(dir));
                                         }} />}
      {settings && <Settings onClose={() => setSettings(false)} onHelp={() => { setSettings(false); setHelp(true); }} />}
      {help && <HelpSheet onClose={() => setHelp(false)} />}
      {importPath && <ProducerImport initial={importPath} onClose={() => setImportPath(null)} onOpen={(d) => { setImportPath(null); openProject(d); }} />}
      {sending && current && <SendToEditor dir={current.dir} onClose={() => setSending(false)} onExport={() => { setSending(false); window.dispatchEvent(new CustomEvent("pf-menu", { detail: "export" })); }} />}
      {packing && current && <PulseSheet dir={current.dir} onClose={() => setPacking(false)} onSave={(slim) => { setPacking(false); void savePulse(slim); }} />}
      {restoring && current && <BackupsSheet dir={current.dir} onClose={() => setRestoring(false)}
                                             onRestored={() => { setRestoring(false); openProject(current.dir); say(tr("Restored. The state before is kept as a backup.")); }} />}
      {error && <div className="toast glass" role="alert"><div className="t" style={{ color: "var(--error)" }}>{tr("Could not open")}</div>
        <div className="s">{error}</div><div style={{ textAlign: "right", marginTop: 10 }}><button className="btn" onClick={() => setError("")}>{tr("OK")}</button></div></div>}
    </Suspense>
  );
}
