import { lightOn } from "./lightmode";
import { t as tr, pluralS } from "./i18n";
import { FileMenu, FileSection } from "./FileMenu";
import { SHORTCUTS, GROUPS, find as findShortcut, isTypingKey } from "./shortcuts";
import { ChangedPictures } from "./ChangedPictures";
import { Sheet } from "./Sheet";
import { KeyframeTools } from "./KeyframeTools";
import { planFit } from "./takeWindowMath";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from "react";
import { toggleShotSound } from "./ShotSound";
import { Palette, type Command } from "./Palette";
import { PlayerOverlays } from "./PlayerOverlays";
import { PlayerBroll } from "./PlayerBroll";
import { api, errorText, fmtTime, type BoardShot, type FitChoice, type EngineEvent, type LoadedProject, type Plan, type Scene, type Shot, type SongMap } from "./api";
import * as I from "./icons";
import { ACTIVE_STATES, ConfirmRender, defaultProvider, JobChip, latestJobs, RenderPanel } from "./Render";
import { AUTO_MODEL, type Job, type KeyStatus, type Overlay, type ShotHistory } from "./api";
import { ExportSheet } from "./Export";
import { ShotCamera } from "./Camera";
import { effectiveLook, keyframeLookChanged, keyframeMadeIn, styleChangedSince } from "./styleStale";
import { KeyframeLook } from "./ShotLook";
import { ShotSummary } from "./ShotSummary";
import { LookPicker, lookName, normalizeLook, useStyles } from "./Looks";
import { RefGenSheet } from "./RefGen";
import { needsAttention, ReviewSheet } from "./Review";
import { ComposeTab } from "./Compose";
import { LightingSheet } from "./Lighting";
import { RenderingSheet } from "./RenderingShading";
import { AgentSheet } from "./AgentSheet";
import { GovernanceSheet } from "./Governance";
import { CheckupSheet } from "./Checkup";
import { WatchFilmSheet } from "./WatchFilm";
import { DanceStudio } from "./DanceStudio";
import type { GuideTip, StyleBibleRead } from "./api";
import { VoicesSheet } from "./Voices";
import { IntegritySheet } from "./Integrity";
import { DirectionSheet } from "./Direction";
import { StyleBibleSheet } from "./StyleBible";
import { InstrumentsSheet } from "./Instruments";
import { SpokenLinesSheet } from "./SpokenLines";
import { SpokenLanes, SPOKEN_CHANGED, SPOKEN_ROW_H } from "./SpokenLanes";
import { AdvisorSheet } from "./Advisor";
import { VersionsSheet } from "./Versions";
import { DirectorsReviewSheet } from "./DirectorsReview";
import { SoundLanesSheet } from "./SoundLanes";
import { CastBoardSheet } from "./CastBoard";
import { readFlag, writeFlag } from "./panelState";
import { neighbours, sectionTrail, shotTrail, type Crumb } from "./inspectorContext";
import { NoticeCentre } from "./NoticeCentre";
import { addMessage, type Logged } from "./messageLog";
import { collectNotices, noticeSummary, type NoticeGo } from "./notices";
import { WorkspaceMenu } from "./WorkspaceMenu";
import { WORKSPACES, WORKSPACE_IDS, activeWorkspace, timelineState, type Layout } from "./workspaces";
import { idlePreview } from "./idlePreview";
import { attentionStarts, COMPACT_HEIGHT, HEIGHT_MAX, HEIGHT_MIN, PPS_MAX, PPS_MIN, readLayout, stepAttention, writeLayout } from "./timelineView";
import { QueueChip, RenderQueueSheet, useQueue } from "./RenderQueue";
import { batchOutcome } from "./queueMath";
import { tellDone } from "./notify";
import { KeyframePanel } from "./Keyframe";
import { addMediaToTimeline, OwnMediaPanel, StillPreview } from "./OwnMedia";
import { ContinuitySheet, ShotContinuity } from "./Continuity";
import { PerformanceSheet, ShotPerformance } from "./Performance";
import { PerformanceDirectorSheet } from "./PerformanceDirector";
import { PresetLibrarySheet } from "./PresetLibrary";
import { RouteChip, RoutingSheet, useRouting } from "./Routing";
import { GoldenStrip, goldenSteps } from "./GoldenStrip";
import { proposalText, useSuggestions } from "./Suggestions";
import { WhatsNext } from "./WhatsNext";
import { primaryAction } from "./primaryAction";
import { phaseOf, railGroups, type ToolId } from "./railTools";
import { useDismiss } from "./useDismiss";
import { pickTestShot } from "./testShot";
import { Tour, tourSeen } from "./Tour";
import { ShotRefs } from "./ShotRefs";
import { Previs } from "./Previs";
import { SupervisorSheet } from "./Supervisor";
import { CleanupSheet } from "./Cleanup";
import { InsertFrameSheet } from "./InsertFrame";
import { LayersPanel } from "./Layers";
import { LayerStrip } from "./LayerStrip";
import { LayerLanes, LANE_H } from "./LayerLanes";
import { ALL_TRACKS, DENSITY_NOTE, PRESETS, TRACKS, densityOf, stack, toggleTrack, type Density, type TrackId } from "./timelineTracks";
import { BrollSheet, type OverShot } from "./BrollSheet";
import { SimpleBoard } from "./SimpleBoard";
import { ProductionSheet } from "./ProductionSheet";
import { UpscaleSheet, type UpscaleRequest } from "./UpscaleSheet";
import { TransitionHandles } from "./TransitionHandles";
import { snapPoints } from "./laneMath";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { PreviewSheet } from "./PreviewSheet";
import { ColourMatchSheet } from "./ColourMatch";
import { ColourStudioSheet } from "./ColourStudio";
import { EditCutsSheet } from "./EditCuts";
import { MotionSheet } from "./MotionPresets";
import { DirectorStyleSheet } from "./DirectorStyle";
import { AssistantPanel } from "./AssistantPanel";
import { MakeMyFilmSheet } from "./MakeMyFilm";
import { beatGrid } from "./overlayMotion";
import { UpgradePanel } from "./Upgrade";
import { DirectionLibrarySheet } from "./DirectionLibrary";
import { CreativeDirections } from "./Directions";
import { CommandToast, DirectorCommand, type CommandResult } from "./Command";
import { MaterialsPanel } from "./Materials";
import { AssetStudio } from "./AssetStudio";
import { RealSets } from "./RealSets";
import { SetViewPanel } from "./SetViewPanel";
import { ApproveKeyframes, LibrarySheet, ShotViewer, StoryCards, useBoard } from "./Board";
import { SelectReview } from "./SelectReview";
import { TestShotSheet, TestShotWatch } from "./OneShotTest";
import { ScriptSheet } from "./ScriptSheet";
import { ChoreoSheet, ShotChoreo } from "./ChoreoSheet";
import { Autopilot } from "./Autopilot";
import { Cta, DockCtx } from "./Dock";
import { Fold } from "./Fold";
import { ASPECTS, aspectCss, PROJECT_EVENT, QUALITY, saveFrame } from "./frame";
import { ask } from "./ask";

type Selection = { kind: "shot"; id: string } | { kind: "section"; index: number } | null;

export function Studio({ project, onHome, onSettings, onReload, onProduce }: {
  project: LoadedProject; onHome: () => void; onSettings: () => void; onReload: () => void; onProduce?: () => void;
}) {
  const map = project.song_map;
  const plan: Plan | null = project.directed ?? project.production;
  const scenes = plan?.scenes ?? [];
  const shots = useMemo(() => scenes.flatMap((s) => s.shots), [scenes]);
  // The project's shape and quality, kept live so every panel (and the preview boxes) follow a change the moment it is made.
  const [frame, setFrame] = useState({ aspect_ratio: project.project.aspect_ratio ?? "16:9", quality: project.project.quality ?? "standard" });
  useEffect(() => { setFrame({ aspect_ratio: project.project.aspect_ratio ?? "16:9", quality: project.project.quality ?? "standard" }); }, [project.dir]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = (e: Event) => setFrame((f) => ({ ...f, ...(e as CustomEvent).detail }));
    window.addEventListener(PROJECT_EVENT, h);
    return () => window.removeEventListener(PROJECT_EVENT, h);
  }, []);

  const audio = useRef<HTMLAudioElement | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pinned, setPinned] = useState(false);     // the viewer shows the shot you clicked, until you play or scrub: then it follows the playhead again
  const [volume, setVolume] = useState(() => { try { const v = Number(localStorage.getItem("pf-volume")); return Number.isFinite(v) && localStorage.getItem("pf-volume") !== null ? v : 0.9; } catch { return 0.9; } });
  const [muted, setMuted] = useState(false);
  const [songError, setSongError] = useState("");
  const [sel, setSel] = useState<Selection>(null);
  // Production Review's "Open Director Mode" (read once for this project)
  // The chosen mode is remembered; Production Review's "Open Director Mode" wins once for its project.
  const [director, setDirectorState] = useState(() => {
    try { const k = `pf-open-director:${project.dir}`; const v = localStorage.getItem(k); localStorage.removeItem(k); return v === "1" || readFlag("pf-director", false); } catch { return false; }
  });
  const setDirector = (v: boolean) => { setDirectorState(v); writeFlag("pf-director", v); };
  const [inspector, setInspectorState] = useState(() => readFlag("pf-inspector", true));     // the inspector open or away, remembered like the timeline
  const setInspector = (v: boolean | ((x: boolean) => boolean)) => setInspectorState((cur) => { const n = typeof v === "function" ? v(cur) : v; writeFlag("pf-inspector", n); return n; });
  const [timelineOpen, setTimelineOpenState] = useState(() => readFlag("pf-timeline", true));     // the timeline can be put away to give the video the room; remembered
  const setTimelineOpen = (v: boolean | ((x: boolean) => boolean)) => setTimelineOpenState((cur) => { const n = typeof v === "function" ? v(cur) : v; writeFlag("pf-timeline", n); return n; });
  const needsRef = useRef<ReadonlySet<string>>(new Set());                                  // the shots that need a look, for the key handler
  const [tlCompact, setTlCompactState] = useState(() => readLayout(project.dir).compact ?? window.innerHeight < 800);     // compact timeline, remembered for this project; on a short screen it starts compact so the picture stays big
  const setTlCompact = (v: boolean | ((x: boolean) => boolean)) => setTlCompactState((cur) => { const n = typeof v === "function" ? v(cur) : v; writeLayout(project.dir, { compact: n }); return n; });
  const [job, setJob] = useState<{ title: string; detail: string } | null>(null);
  const [error, setError] = useState("");
  const [jobs, setJobs] = useState<Job[]>(project.jobs ?? []);
  const [keys, setKeys] = useState<KeyStatus>({ openai: false, fal: false, kie: false, google: false, elevenlabs: false });
  const [confirmAll, setConfirmAll] = useState(false);
  const [testing, setTesting] = useState(false);               // the "Test one shot first" sheet
  const [testShot, setTestShot] = useState<string | null>(() => { try { return localStorage.getItem(`pf-testshot:${project.dir}`); } catch { return null; } });   // the shot rendered as a test of the look
  useEffect(() => { try { if (testShot) localStorage.setItem(`pf-testshot:${project.dir}`, testShot); else localStorage.removeItem(`pf-testshot:${project.dir}`); } catch { /* optional */ } }, [testShot, project.dir]);
  useEffect(() => { if (testShot && jobs.length && !jobs.some((j) => j.shot_id === testShot)) setTestShot(null); }, [jobs, testShot]);   // a remembered test shot whose render is gone
  const [selecting, setSelecting] = useState(false);
  const [selectAll, setSelectAll] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const [redraw, setRedraw] = useState<{ ids: string[]; draft: boolean } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [lightOpen, setLightOpen] = useState(false);
  const [renderLookOpen, setRenderLookOpen] = useState(false);
  useEffect(() => { const h = () => setRenderLookOpen(true); window.addEventListener("pf-open-rendering", h); return () => window.removeEventListener("pf-open-rendering", h); }, []);
  const [agentOpen, setAgentOpen] = useState(false);
  const [govOpen, setGovOpen] = useState(false);
  useEffect(() => { const f = () => setGovOpen(true); window.addEventListener("pf-open-governance", f); return () => window.removeEventListener("pf-open-governance", f); }, []);
  const [checkOpen, setCheckOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [earlier, setEarlier] = useState<Logged[]>([]);          // messages shown as toasts, kept after they are dismissed
  const [watchOpen, setWatchOpen] = useState(false);
  const [danceOpen, setDanceOpen] = useState(false);
  const [prepareFirst, setPrepareFirst] = useState(false);
  const [guideTip, setGuideTip] = useState<GuideTip | null>(null);
  const [voicesOpen, setVoicesOpen] = useState(false);
  const [integrityOpen, setIntegrityOpen] = useState(false);
  const [directionOpen, setDirectionOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [instOpen, setInstOpen] = useState(false);
  const [spokenOpen, setSpokenOpen] = useState(false);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  useEffect(() => {      // the next free step: looked up when the project opens and again after the sheets that can change it close
    if (!project.directed && !project.production) { setGuideTip(null); return; }
    if (checkOpen || voicesOpen || danceOpen) return;
    let live = true;
    api.guide<{ tip: GuideTip | null }>(project.dir, "tip").then((r) => { if (live) setGuideTip(r.tip); }).catch(() => { if (live) setGuideTip(null); });
    return () => { live = false; };
  }, [project.dir, project.directed, project.production, checkOpen, voicesOpen, danceOpen]);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [dreviewOpen, setDreviewOpen] = useState(false);
  const [brollOpen, setBrollOpen] = useState(false);
  const [brollOver, setBrollOver] = useState<OverShot | null>(null);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [prodOpen, setProdOpen] = useState(false);
  const [lanesOpen, setLanesOpen] = useState(false);
  const [castOpen, setCastOpen] = useState(false);
  useEffect(() => { const h = () => setLightOpen(true); window.addEventListener("pf-open-lighting", h); return () => window.removeEventListener("pf-open-lighting", h); }, []);
  const [batch, setBatch] = useState<{ text: string; failed: number } | null>(null);
  const [commanding, setCommanding] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [cmdResult, setCmdResult] = useState<CommandResult | null>(null);
  const [keyframes, setKeyframes] = useState<Record<string, Record<string, string>>>(project.keyframes ?? {});
  const [look, setLook] = useState(normalizeLook(project.project.look));
  // A world used from the Art style sheet changes the look on disk; follow the project when it is reloaded.
  const projectLook = JSON.stringify(project.project.look ?? null);
  useEffect(() => { setLook(normalizeLook(project.project.look)); }, [projectLook]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [viewing, setViewing] = useState<string | null>(null);
  // right after a production is built, "Make the pictures" opens the Library on the picture maker (once)
  const openMake = useMemo(() => { try { const k = `pf-open-refgen:${project.dir}`; const on = localStorage.getItem(k) === "1"; if (on) localStorage.removeItem(k); return on; } catch { return false; } }, [project.dir]);
  const [libraryOpen, setLibraryOpen] = useState(openMake);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [setsOpen, setSetsOpen] = useState(false);
  useEffect(() => {
    const openSets = () => setSetsOpen(true);
    window.addEventListener("pf-open-sets", openSets);
    return () => window.removeEventListener("pf-open-sets", openSets);
  }, []);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [inspW, setInspW] = useState(() => { try { return Math.min(720, Math.max(320, Number(localStorage.getItem("pf-insp-w")) || 400)); } catch { return 400; } });
  const inspRef = useRef(inspW); inspRef.current = inspW;
  const dragInspector = (e: React.PointerEvent) => {
    const x0 = e.clientX, w0 = inspW;
    const move = (ev: PointerEvent) => setInspW(Math.min(720, Math.max(320, w0 + (x0 - ev.clientX))));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      try { localStorage.setItem("pf-insp-w", String(Math.round(inspRef.current))); } catch { /* optional */ } };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const [choreoOpen, setChoreoOpen] = useState(false);
  const [contOpen, setContOpen] = useState(false);
  const [perfOpen, setPerfOpen] = useState(false);
  const [pdOpen, setPdOpen] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const [kfTools, setKfTools] = useState(false);                       // Keyframe tools: check hands in every keyframe, redo on one picture model
  useEffect(() => {                                                    // a panel asks to be shown where a layer is: open the timeline and go there
    const show = () => setTimelineOpen(true);
    const go = (e: Event) => { const t = Number((e as CustomEvent<number>).detail); if (Number.isFinite(t)) seek(t); };
    window.addEventListener("pf-show-timeline", show); window.addEventListener("pf-seek", go);
    return () => { window.removeEventListener("pf-show-timeline", show); window.removeEventListener("pf-seek", go); };
  });   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const on = () => setKfTools(true); window.addEventListener("pf-open-keyframe-tools", on); return () => window.removeEventListener("pf-open-keyframe-tools", on); }, []);
  const [supOpen, setSupOpen] = useState(false);
  const [cleanOpen, setCleanOpen] = useState(false);
  const [picturesOpen, setPicturesOpen] = useState(false);
  const [frameOpen, setFrameOpen] = useState(false);
  const [frameAt, setFrameAt] = useState<number | null>(null);        // the moment a frame is inserted at, when it was opened from the timeline
  const [upscaling, setUpscaling] = useState<UpscaleRequest | null>(null);
  useEffect(() => { const on = (e: Event) => setUpscaling((e as CustomEvent<UpscaleRequest>).detail); window.addEventListener("pf-open-upscale", on); return () => window.removeEventListener("pf-open-upscale", on); }, []);
  const [layersOpen, setLayersOpen] = useState(false);
  useEffect(() => { if (layersOpen) setInspector(true); }, [layersOpen]);   // the panel lives in the inspector column, so open it
  const [previewOpen, setPreviewOpen] = useState(false);
  const [colourOpen, setColourOpen] = useState(false);
  const [gradeOpen, setGradeOpen] = useState(false);
  const [cutsOpen, setCutsOpen] = useState(false);
  const [motionOpen, setMotionOpen] = useState(false);
  const [dstyleOpen, setDstyleOpen] = useState(false);
  const assistOver = useNarrow(1849);            // too narrow for a column of its own: it starts folded and slides over the studio
  const [assistWide, setAssistWide] = useState(() => { try { return localStorage.getItem("pf-assist") === "open"; } catch { return false; } });
  const [assistPop, setAssistPop] = useState(false);
  const [askNow, setAskNow] = useState(0);
  const assistOpen = assistOver ? assistPop : assistWide;
  const showAssist = (on: boolean) => {
    if (assistOver) setAssistPop(on); else { setAssistWide(on); try { localStorage.setItem("pf-assist", on ? "open" : "closed"); } catch { /* remembered for this visit only */ } }
  };
  const askDirector = () => { if (focus) setFocusMode(false); showAssist(true); setAskNow((n) => n + 1); };
  // one key clears both side panels for a wider picture and timeline, and puts back what was there
  const panelsWere = useRef({ inspector: true, assist: false });
  const toggleSidePanels = () => {
    if (inspector || assistOpen) { panelsWere.current = { inspector, assist: assistOpen }; setInspector(false); showAssist(false); }
    else { setInspector(panelsWere.current.inspector || !panelsWere.current.assist); showAssist(panelsWere.current.assist); }
  };
  // workspaces: a named arrangement of the panels above; choosing one only opens and closes panels (and, for Director, sets the mode)
  const layoutNow: Layout & { director: boolean } = { inspector, assistant: assistOpen, timeline: timelineState(timelineOpen, tlCompact), director };
  const applyLayout = (l: Layout) => {
    setInspector(l.inspector); showAssist(l.assistant);
    if (l.timeline === "hidden") setTimelineOpen(false); else { setTimelineOpen(true); setTlCompact(l.timeline === "compact"); }
    if (l.director !== undefined) setDirector(l.director);
  };
  const sidePanels = useRef(toggleSidePanels);
  sidePanels.current = toggleSidePanels;
  const [filmOpen, setFilmOpen] = useState(false);
  const [layerSel, setLayerSel] = useState<string | null>(null);
  const [focusLayer, setFocusLayer] = useState<Overlay | null>(null);
  const [focus, setFocus] = useState(false);
  const [keysHelp, setKeysHelp] = useState(false);
  const [rerender, setRerender] = useState<string | null>(null);
  const [night, setNight] = useState<{ active?: boolean; ready?: boolean; shots?: number; with_video?: number; export?: string | null; finished?: number | null; comfy_video?: string } | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const say = (t: string) => { setToastMsg(t); window.setTimeout(() => setToastMsg(""), 2600); };
  // Undo for changes to a shot (approve, keyframe, end frame, motion, lock): the engine keeps the journal; this offers it
  const [hist, setHist] = useState<ShotHistory | null>(null);
  const [undoOffer, setUndoOffer] = useState<string | null>(null);
  const [histTick, setHistTick] = useState(0);
  const seenHist = useRef<Set<string> | null>(null);                                                  // changes already seen, so only a new one is offered
  const offerTimer = useRef<number | undefined>(undefined);
  const quickApprove = async (id: string) => {   // A: approve this shot's waiting keyframe, or its newest take
    try {
      if (pendingKf[id]) { await api.library(project.dir, "approve_keyframes", { shots: [id] }); say(tr("Keyframe approved for {id}", { id: id })); }
      else { const t = latest.get(id); if (t?.state === "ready") { await api.library(project.dir, "approve", { shot: id, job: t.id }); say(tr("Take approved for {id}", { id: id })); } else say(tr("{id} has nothing new to approve", { id: id })); }
      mediaChanged();
    } catch (e) { say(errorText(e)); }
  };
  useEffect(() => {   // automatic backups: on open, then every 10 minutes (skipped when nothing changed)
    const snap = () => api.backups(project.dir, "backup", "auto").catch(() => {});
    snap();
    const t = setInterval(snap, 10 * 60_000);
    return () => clearInterval(t);
  }, [project.dir]);
  useEffect(() => {   // overnight status: poll while it runs
    let alive = true;
    const pull = () => api.overnight<typeof night>(project.dir, "status").then((s) => alive && setNight(s)).catch(() => {});
    pull(); const t = window.setInterval(pull, 20000);
    return () => { alive = false; window.clearInterval(t); };
  }, [project.dir]);   // eslint-disable-line react-hooks/exhaustive-deps
  const setFocusMode = useCallback(async (on: boolean) => {
    setFocus(on);
    try { const { getCurrentWindow } = await import("@tauri-apps/api/window"); await getCurrentWindow().setFullscreen(on); } catch { /* browser preview */ }
  }, []);
  const [dlOpen, setDlOpen] = useState(false);
  useEffect(() => { const f = () => setDlOpen(true); window.addEventListener("pf-open-directions", f); return () => window.removeEventListener("pf-open-directions", f); }, []);
  useEffect(() => { const f = () => setSupOpen(true); window.addEventListener("pf-open-supervisor", f); return () => window.removeEventListener("pf-open-supervisor", f); }, []);
  const { route } = useRouting(project.dir);
  // Autopilot: from the top bar, or straight after the setup wizard's "Direct my video"
  const [autopilot, setAutopilot] = useState(() => {
    try { const k = `pf-autopilot:${project.dir}`; const v = localStorage.getItem(k) === "1"; localStorage.removeItem(k); return v; } catch { return false; }
  });
  useEffect(() => {
    const on = () => setAutopilot(true);
    window.addEventListener("pf-open-autopilot", on);
    return () => window.removeEventListener("pf-open-autopilot", on);
  }, []);
  useEffect(() => {
    const on = () => setChoreoOpen(true);
    window.addEventListener("pf-open-choreo", on);
    return () => window.removeEventListener("pf-open-choreo", on);
  }, []);
  useEffect(() => {
    const on = () => setScriptOpen(true);
    window.addEventListener("pf-open-script", on);
    return () => window.removeEventListener("pf-open-script", on);
  }, []);
  const [pendingKf, setPendingKf] = useState<Record<string, string>>({});
  const [approvingKf, setApprovingKf] = useState(false);
  const styles = useStyles();
  // the shots and scenes that are played in a look of their own (stylebible.py); a read, never a render
  const [ownLooks, setOwnLooks] = useState<StyleBibleRead | null>(null);
  useEffect(() => { let live = true; api.stylebible(project.dir, "read").then((r) => live && setOwnLooks(r)).catch(() => {}); return () => { live = false; }; }, [project.dir, look.style]);
  // Studio-level File/View menu items.
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id === "export" && plan) setExporting(true);
      if (id === "mode_simple") setDirector(false);
      if (id === "mode_director") setDirector(true);
      if (id === "inspector") setInspector((v) => !v);
      if (id === "command" && plan) setCommanding(true);
    };
    window.addEventListener("pf-menu", on);
    return () => window.removeEventListener("pf-menu", on);
  }, [plan]);
  const saveLook = async (l: typeof look) => {
    setLookOpen(false);
    try { await api.setLook(project.dir, l); setLook(l); } catch (e) { setError(errorText(e)); }
  };
  const planName = project.directed ? "directed" : "production";
  // a picture for each scene in Scene direction: the first keyframe the project already has for one of its shots (nothing is made or paid for)
  const sceneStills = useMemo(() => { const k = keyframes[planName] ?? {}; const out: Record<number, string> = {}; for (const sc of scenes) { const f = sc.shots.map((x) => k[x.id]).find(Boolean); if (f) out[sc.number] = f; } return out; }, [keyframes, planName, scenes]);
  const [tourOpen, setTourOpen] = useState(() => !tourSeen());
  const latest = useMemo(() => latestJobs(jobs, planName), [jobs, planName]);
  // Review judges the newest finished take of each shot (a newer failed attempt doesn't hide it).
  const takes = useMemo(() => latestJobs(jobs.filter((j) => j.state === "ready"), planName), [jobs, planName]);
  const { board, reload: reloadBoard, thumbs, want } = useBoard(project.dir, jobs);
  const refreshPendingKf = useCallback(() => {  // new keyframes waiting for approval
    api.library<Record<string, string>>(project.dir, "pending_keyframes").then((r) => setPendingKf(r ?? {})).catch(() => {});
  }, [project.dir]);
  useEffect(() => { refreshPendingKf(); }, [refreshPendingKf, board]);
  const mediaChanged = useCallback(() => {
    api.loadProject(project.dir).then((p) => { if (p.jobs) mergeJobs(p.jobs); if (p.keyframes) setKeyframes(p.keyframes); }).catch(() => {});
    reloadBoard(); refreshPendingKf();
  }, [project.dir, reloadBoard, refreshPendingKf]);   // eslint-disable-line react-hooks/exhaustive-deps
  const afterHistory = useCallback(() => {
    reloadBoard(); mediaChanged(); setHistTick((t) => t + 1);
    api.loadProject(project.dir).then((p) => { if (p.keyframes) setKeyframes(p.keyframes); }).catch(() => {});
    window.dispatchEvent(new Event("pf-media-changed"));
  }, [project.dir, reloadBoard, mediaChanged]);   // eslint-disable-line react-hooks/exhaustive-deps
  const loadHist = useCallback((offer: boolean) => {
    api.shotHistory(project.dir, "list").then((h) => {
      setHist(h);
      const seen = seenHist.current;
      const fresh = seen ? h.undo.filter((e) => !seen.has(e.id)) : [];
      seenHist.current = new Set([...(seen ?? []), ...h.undo.map((e) => e.id)]);
      if (offer && fresh.length) {
        setUndoOffer(fresh[0].label);
        window.clearTimeout(offerTimer.current);
        offerTimer.current = window.setTimeout(() => setUndoOffer(null), 8000);
      }
    }).catch(() => {});
  }, [project.dir]);
  useEffect(() => { seenHist.current = null; loadHist(false); const on = () => loadHist(true); window.addEventListener("pf-shot-changed", on); return () => window.removeEventListener("pf-shot-changed", on); }, [loadHist]);
  const stepHist = (which: "undo" | "redo") => {
    setUndoOffer(null);
    api.shotHistory(project.dir, which).then((h) => { setHist(h); seenHist.current = new Set([...(seenHist.current ?? []), ...h.undo.map((e) => e.id)]); say(`${which === "undo" ? "Undone" : "Redone"}: ${h.label ?? "change"}`); afterHistory(); }).catch((err) => say(errorText(err)));
  };
  const [mediaNote, setMediaNote] = useState("");
  const [mediaMenu, setMediaMenu] = useState(false);
  const stillable = (board?.shots ?? []).filter((b) => b.keyframe && !b.preview && !b.locked).length;
  // Light mode: small copies of big clips for the player, made quietly when the project opens. The export never reads them.
  useEffect(() => {
    if (!lightOn()) return;
    void api.proxies(project.dir, "build").then((r) => { if (r?.made) window.dispatchEvent(new Event("pf-media-changed")); }).catch(() => { /* the player uses the clips themselves */ });
  }, [project.dir]);

  const boardShot = useMemo(() => new Map((board?.shots ?? []).map((b) => [b.id, b])), [board]);

  const queue = useQueue(jobs);
  const prevActive = useRef(0), batchSince = useRef(0);
  useEffect(() => {   // when a run of renders settles, say so and say what came out (also if the window was in the background)
    if (queue.active > 0 && prevActive.current === 0) batchSince.current = Math.floor(Date.now() / 1000) - 5;
    if (queue.active === 0 && prevActive.current > 0 && batchSince.current) {
      const o = batchOutcome(jobs, batchSince.current);
      setBatch({ text: o.text, failed: o.failed });
      void tellDone(o.ready, o.failed);                     // outside the window too, when you are not looking at it
      batchSince.current = 0;
    }
    prevActive.current = queue.active;
  }, [queue.active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!batch) return; const t = setTimeout(() => setBatch(null), 25000); return () => clearTimeout(t); }, [batch]);

  const mergeJobs = useCallback((incoming: Job[]) => setJobs((cur) => {
    const byId = new Map(cur.map((j) => [j.id, j]));
    for (const j of incoming) byId.set(j.id, { ...byId.get(j.id), ...j });
    return [...byId.values()];
  }), []);

  useEffect(() => {
    let alive = true;
    const pull = () => { if (document.visibilityState === "visible") api.loadProject(project.dir).then((p) => alive && p.jobs && mergeJobs(p.jobs)).catch(() => {}); };
    const t = window.setInterval(pull, 8000);
    window.addEventListener("focus", pull);
    return () => { alive = false; window.clearInterval(t); window.removeEventListener("focus", pull); };
  }, [project.dir, mergeJobs]);

  useEffect(() => {
    const refresh = () => api.keyStatus().then(setKeys).catch(() => {});
    refresh();
    window.addEventListener("pf-keys-changed", refresh);
    // Reconnect to renders that were running when the app closed (PRD §29).
    if ((project.jobs ?? []).some((j) => ACTIVE_STATES.includes(j.state))) api.ensureRenderer(project.dir);
    const un = api.onEngine((e) => { if (e.event === "job" && e.job) mergeJobs([e.job as Job]); });
    return () => { window.removeEventListener("pf-keys-changed", refresh); un.then((f) => f()); };
  }, [project.dir, project.jobs, mergeJobs]);

  useEffect(() => {
    if (!project.song_path) return;
    const a = new Audio(api.mediaUrl(project.song_path));
    a.preload = "auto";
    audio.current = a;
    a.onended = () => setPlaying(false);
    a.onerror = () => setSongError(tr("The song file can't be played. It may have been moved or deleted from the project folder."));
    a.oncanplay = () => setSongError("");
    return () => { a.pause(); audio.current = null; };
  }, [project.song_path]);

  // a window with its own copy of the song asks the Studio's to stop first
  useEffect(() => {
    const stop = () => { audio.current?.pause(); setPlaying(false); };
    window.addEventListener("pf-pause", stop);
    return () => window.removeEventListener("pf-pause", stop);
  }, []);

  useEffect(() => {
    if (audio.current) audio.current.volume = muted ? 0 : volume;
    try { localStorage.setItem("pf-volume", String(volume)); } catch { /* optional */ }
  }, [volume, muted, project.song_path]);

  useEffect(() => {
    let raf = 0;
    const tick = () => { if (audio.current) setTime(audio.current.currentTime); raf = requestAnimationFrame(tick); };
    if (playing) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const toggle = useCallback(() => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      a.play().then(() => setPlaying(true)).catch((e) => {
        setPlaying(false);
        setSongError(a.error ? tr("The song file can't be played. It may have been moved or deleted from the project folder.") : `Couldn't start playback: ${e?.message ?? e}`);
      });
    } else { a.pause(); setPlaying(false); }
  }, []);
  const seek = useCallback((t: number) => {
    const a = audio.current;
    const c = Math.max(0, Math.min(t, map?.duration ?? 0));
    if (a) a.currentTime = c;
    setPinned(false);
    setTime(c);
  }, [map]);
  useEffect(() => { if (playing) setPinned(false); }, [playing]);
  const brollFor = (id: string) => {                              // B-roll over one shot: the sheet opens knowing where it goes
    const sh = shots.find((x) => x.id === id);
    if (!sh) return;
    if (time < sh.start || time >= sh.end) seek(sh.start);
    setBrollOver({ id: sh.id, start: sh.start, end: sh.end }); setBrollOpen(true);
  };
  useEffect(() => { setPinned(true); }, [sel]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = isTypingKey(e);
      const el = e.target as HTMLElement;
      const hit = findShortcut(e, { typing });
      if (e.key === "Escape" && focus) { setFocusMode(false); return; }
      if (!hit) return;
      // behind an open dialog, a letter or arrow must not approve, re-render or move anything
      if (!hit.typingOk && hit.id !== "keys" && !(e.ctrlKey || e.metaKey) && document.querySelector('[aria-modal="true"]')) return;
      // Space (and Enter) on a focused button or link belongs to that control, so keyboard users can press it
      if (e.code === "Space" && /^(BUTTON|A|SUMMARY)$/.test(el.tagName)) return;
      e.preventDefault();
      const starts = shots.map((s) => s.start).sort((a, b) => a - b);
      const cur = shots.find((s) => time >= s.start && time < s.end);
      switch (hit.id) {
        case "command": if (plan) setCommanding(true); break;
        case "play": case "play_k": toggle(); break;
        case "mute": setMuted((m) => !m); break;
        case "focus": setFocusMode(!focus); break;
        case "back5": case "back5s": seek(time - 5); break;
        case "fwd5": case "fwd5s": seek(time + 5); break;
        case "start": seek(0); break;
        case "end": seek(map?.duration ?? 0); break;
        case "prev": { const prev = [...starts].reverse().find((t) => t < time - 0.25); seek(prev ?? 0); break; }
        case "next": { const next = starts.find((t) => t > time + 0.05); if (next !== undefined) seek(next); break; }
        case "prev_flag": case "next_flag": {
          const t = stepAttention(attentionStarts(shots, needsRef.current), time, hit.id === "next_flag" ? 1 : -1);
          if (t === null) say(hit.id === "next_flag" ? tr("No later shot needs attention.") : tr("No earlier shot needs attention.")); else seek(t);
          break;
        }
        case "undo_shot": case "redo_shot": stepHist(hit.id === "undo_shot" ? "undo" : "redo"); break;
        case "approve": if (cur) quickApprove(cur.id); break;
        case "frames": if (cur) { setSel({ kind: "shot", id: cur.id }); setInspector(true); setTimeout(() => window.dispatchEvent(new CustomEvent("pf-open-tab", { detail: "frames" })), 50); } break;
        case "rerender": if (cur) { setSel({ kind: "shot", id: cur.id }); setInspector(true); setRerender(cur.id); } break;
        case "layers": if (plan) setLayersOpen((v) => !v); break;
        case "add_text": if (plan) api.overlays(project.dir, "add", { kind: "text", text: tr("Your text"), y: 0.5, anim: "rise", start: Math.max(0, Math.floor(time * 10) / 10), end: Math.min(map?.duration ?? time + 4, Math.max(0, Math.floor(time * 10) / 10) + 4) })
          .then((r) => { window.dispatchEvent(new Event("pf-overlays-changed")); setLayerSel(r[r.length - 1]?.id ?? null); setLayersOpen(true); }).catch((err) => say(errorText(err))); break;
        case "hide_layer": if (layerSel) api.overlays<Overlay[]>(project.dir, "list").then((all) => { const o = all.find((x) => x.id === layerSel); return o ? api.overlays(project.dir, "update", { id: o.id, enabled: !o.enabled }) : null; })
          .then(() => window.dispatchEvent(new Event("pf-overlays-changed"))).catch((err) => say(errorText(err))); break;
        case "keys": setKeysHelp((v) => !v); break;
        case "wide": sidePanels.current(); break;
        case "timeline": setTimelineOpen((v) => !v); break;
        case "timeline_compact": if (timelineOpen) setTlCompact((v) => !v); break;
        case "palette": setPaletteOpen((v) => !v); break;
        case "undo": case "redo": case "redo_y": if (layersOpen) window.dispatchEvent(new CustomEvent("pf-layers-history", { detail: hit.id === "undo" ? "undo" : "redo" })); else e.preventDefault(); break;
        case "shot_sound": if (cur) toggleShotSound(project.dir, cur.id).then((m) => { say(m); window.dispatchEvent(new Event("pf-media-changed")); }).catch((err) => say(errorText(err))); break;
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [toggle, seek, time, focus, setFocusMode, shots, map, plan, layersOpen, layerSel]);   // eslint-disable-line react-hooks/exhaustive-deps

  const current = shots.find((s) => time >= s.start && time < s.end) ?? null;
  const shown = pinned && sel?.kind === "shot" ? shots.find((s) => s.id === sel.id) ?? current : current;
  const idle = plan ? idlePreview(shots, boardShot, sel?.kind === "shot" ? sel.id : null, playing, !!shown) : null;
  // the player's caption follows your edits (Export > Lyric captions): changed wording, hidden lines
  const [capLines, setCapLines] = useState<{ text: string; start: number; end: number; hidden: boolean }[]>([]);
  useEffect(() => {
    const pull = () => api.captions(project.dir, "get").then((c) => setCapLines(c.lines)).catch(() => setCapLines([]));
    pull();
    window.addEventListener("pf-captions-changed", pull);
    return () => window.removeEventListener("pf-captions-changed", pull);
  }, [project.dir, map]);
  const lyric = capLines.length
    ? capLines.find((l) => !l.hidden && time >= l.start && time <= l.end)
    : map?.lyrics.find((l) => l.start != null && l.end != null && time >= l.start && time <= l.end + 0.3);

  const directVideo = async () => {
    if (!(await api.aiReady())) { onSettings(); return; }
    setError("");
    setJob({ title: tr("Directing"), detail: tr("Reading the script") });
    const un = await api.onEngine((e: EngineEvent) => {
      if (e.task === "director" && e.stage) setJob({ title: tr("Directing"), detail: capital(e.stage) });
    });
    try { await api.directProject(project.dir); onReload(); }
    catch (e) { setError(errorText(e)); }
    finally { un(); setJob(null); }
  };

  const needsLook = new Set(shots.filter((s) => (s.flags?.length ?? 0) > 0 || needsAttention(latest.get(s.id)) || boardShot.get(s.id)?.keyframe_check === "fail").map((s) => s.id));
  needsRef.current = needsLook;
  const flagged = needsLook.size;
  // shots cut from the song alone have nothing described to render yet
  const described = (s: Shot) => !!((s as { visual_prompt?: string }).visual_prompt || s.beats?.length || (s as { description?: string }).description);
  const toRender = shots.filter((s) => { const j = latest.get(s.id); return (!j || j.state === "failed") && described(s); });
  const testPick = pickTestShot(shots.map((x) => ({ id: x.id, start: x.start, end: x.end, framing: x.framing, performers: x.performers, emotion: x.emotion, text: [x.description, x.performance, x.movement].filter(Boolean).join(" ") })),
                                keyframes[planName] ?? {}, new Set([...takes.entries()].filter(([, j]) => j.state === "ready").map(([id]) => id)), map?.lyrics ?? []);
  // the free look check, run again when the keyframes change, so the strip can say what is wrong before any video is paid for
  const kfCount = Object.keys(keyframes[planName] ?? {}).length;
  const [lookFound, setLookFound] = useState<{ title: string; more: number } | null>(null);
  // the notification centre: failed renders, shots to look at, keyframes waiting and the look check, from what is already known (no calls)
  const notices = useMemo(() => collectNotices({
    failed: shots.filter((x) => latest.get(x.id)?.state === "failed").map((x) => ({ shot: x.id, error: latest.get(x.id)?.error ?? null })),
    attention: shots.filter((x) => needsAttention(latest.get(x.id))).map((x) => x.id),
    keyframeFail: shots.filter((x) => boardShot.get(x.id)?.keyframe_check === "fail").map((x) => x.id),
    flagged: shots.filter((x) => (x.flags?.length ?? 0) > 0).map((x) => x.id),
    pendingKeyframes: Object.keys(pendingKf).length, look: lookFound,
  }), [shots, latest, boardShot, pendingKf, lookFound]);
  const noticeInfo = noticeSummary(notices);
  // keep what the toasts said, so pressing OK never loses a message
  useEffect(() => { if (error) setEarlier((l) => addMessage(l, { title: tr("Direction stopped"), text: error, level: "error" })); }, [error]);
  useEffect(() => { if (songError) setEarlier((l) => addMessage(l, { title: tr("Can't play"), text: songError, level: "error" })); }, [songError]);
  useEffect(() => { if (mediaNote) setEarlier((l) => addMessage(l, { title: tr("Your media"), text: mediaNote, level: "info" })); }, [mediaNote]);
  const goNotice = (go: NoticeGo) => {
    setNoticesOpen(false);
    if (go === "queue") setQueueOpen(true);
    else if (go === "review") setReviewing(true);
    else if (go === "approve") setApprovingKf(true);
    else if (go === "look") { setSelectAll(true); setSelecting(true); }
    else if (go.startsWith("shot:")) { setSel({ kind: "shot", id: go.slice(5) }); setInspector(true); }
  };
  useEffect(() => {
    if (!plan || !kfCount) { setLookFound(null); return; }
    let live = true;
    const t = setTimeout(() => api.keyframeCheck(project.dir, "check").then((r) => {
      const open = r.findings.filter((f) => !f.applied);
      if (live) setLookFound(open.length ? { title: open[0].title, more: open.length - 1 } : null);
    }).catch(() => { if (live) setLookFound(null); }), 1500);
    return () => { live = false; clearTimeout(t); };
  }, [project.dir, plan, kfCount]);
  const goldenIn = {
    hasSong: !!map, shots, keyframes: keyframes[planName] ?? {}, videoReady: new Set([...takes.entries()].filter(([, j]) => j.state === "ready").map(([id]) => id)),
    pending: Object.keys(pendingKf).length, exported: false,
    people: (() => { const ppl = (board?.library.items ?? []).filter((i) => i.kind === "character" && !i.sheet); return { total: ppl.length, withPicture: ppl.filter((i) => i.files.length > 0).length }; })(),
  };
  const nextStep = goldenSteps(goldenIn).next?.id ?? null;
  // the left rail shows the tools of the step the film is at; the other tools are in the other groups (the command palette reaches every one)
  const groups = railGroups({ hasPlan: !!plan, phase: phaseOf(nextStep), promote: guideTip?.open === "voices" ? "voices" : guideTip?.open === "dance" ? "dance" : null });
  const [openGroup, setOpenGroup] = useState<string | null>(null);   // which group's flyout is out; none until asked
  const [moreTools, setMoreTools] = useState(() => readFlag("pf-rail-more", false));   // Simple mode keeps them away until asked
  const railTool: Record<ToolId, { icon: React.ReactNode; label: string; onClick: () => void; active?: boolean }> = {
    directions: { icon: <I.Mountain />, label: tr("Directions"), onClick: () => setDlOpen(true) },
    art: { icon: <I.ImageIcon />, label: tr("Art style"), onClick: () => setStyleOpen(true) },
    scenes: { icon: <I.Mask />, label: tr("Scenes"), onClick: () => setDirectionOpen(true) },
    acting: { icon: <I.User />, label: tr("Acting"), onClick: () => setPerfOpen(true) },
    performance: { icon: <I.Sparkle />, label: tr("Performance"), onClick: () => setPdOpen(true) },
    presets: { icon: <I.Wand />, label: tr("Presets"), onClick: () => setPresetsOpen(true) },
    continuity: { icon: <I.Film />, label: tr("Continuity"), onClick: () => setContOpen(true) },
    voices: { icon: <I.Mic />, label: tr("Voices"), onClick: () => setVoicesOpen(true) },
    spoken: { icon: <I.Mic />, label: tr("Spoken lines"), onClick: () => setSpokenOpen(true) },
    dance: { icon: <I.Dance />, label: tr("Dance"), onClick: () => setDanceOpen(true) },
    instruments: { icon: <I.Wave />, label: tr("Instruments"), onClick: () => setInstOpen(true) },
    models: { icon: <I.Rocket />, label: tr("Model plans"), onClick: () => setAdvisorOpen(true) },
    integrity: { icon: <I.Alert />, label: tr("Integrity"), onClick: () => setIntegrityOpen(true) },
    supervisor: { icon: <I.Wand />, label: tr("Supervisor"), onClick: () => setSupOpen(true) },
    watch: { icon: <I.Eye />, label: tr("Watch"), onClick: () => setWatchOpen(true) },
    ai: { icon: <I.Sparkle />, label: "AI", onClick: () => setAgentOpen(true) },
    layers: { icon: <I.Layers />, label: tr("Layers"), onClick: () => setLayersOpen((v) => !v), active: layersOpen },
    lighting: { icon: <I.Light />, label: tr("Lighting"), onClick: () => setLightOpen(true) },
    film: { icon: <I.Rocket />, label: tr("Make my film"), onClick: () => setFilmOpen(true) },
    motion: { icon: <I.Sparkle />, label: tr("Motion"), onClick: () => setMotionOpen(true) },
    dstyle: { icon: <I.Sparkle />, label: tr("Director style"), onClick: () => setDstyleOpen(true) },
    chat: { icon: <I.Sparkle />, label: tr("Ask the director"), onClick: askDirector },
    cuts: { icon: <I.Scissors />, label: tr("Edit cuts"), onClick: () => setCutsOpen(true) },
    grade: { icon: <I.Sliders />, label: tr("Colour Studio"), onClick: () => setGradeOpen(true) },
    colour: { icon: <I.Lens />, label: tr("Colour match"), onClick: () => setColourOpen(true) },
    pictures: { icon: <I.ImageIcon />, label: tr("Changed pictures"), onClick: () => setPicturesOpen(true) },
    cleanup: { icon: <I.Trash />, label: tr("Clean up"), onClick: () => setCleanOpen(true) },
  };
  // the top bar has one orange button: the next step on the way from song to film. Everything else is in the Actions menu.
  const primary = primaryAction({ hasPlan: !!plan, directed: !!project.directed, described: shots.filter(described).length, next: nextStep, pending: Object.keys(pendingKf).length, canRender: !!(keys.fal || keys.kie), toRender: toRender.length, shots: shots.length });
  const runPrimary = () => {
    switch (primary?.id) {
      case "direct": directVideo(); break;
      case "approve": setApprovingKf(true); break;
      case "keyframes": setSelectAll(true); setSelecting(true); break;
      case "render": setConfirmAll(true); break;
      case "setup": onSettings(); break;
      case "export": setExporting(true); break;
    }
  };
  const actionsRef = useRef<HTMLDivElement>(null);
  useDismiss(actionsRef, mediaMenu, () => setMediaMenu(false));
  const renderAll = async () => {
    setConfirmAll(false);
    // the project's mode decides Auto (Local First: ComfyUI; Balanced: cheapest; Premium: best)
    const provider = route?.video.provider ?? defaultProvider(keys);
    const model = route?.video.provider ? route.video.model! : AUTO_MODEL[provider];
    if (route?.mode === "local" && !route.video.provider) { setError(route.video.reason ?? tr("Local First: nothing to render with.")); return; }
    try { mergeJobs(await api.queueRender(project.dir, toRender.map((s) => s.id), provider, model, {})); }
    catch (e) { setError(errorText(e)); }
  };

  const goStep = (step: string) => {
    const open = (id: string | undefined, tab: string) => { if (!id) return; setSel({ kind: "shot", id }); setInspector(true); setTimeout(() => window.dispatchEvent(new CustomEvent("pf-open-tab", { detail: tab })), 30); };
    if (step.startsWith("test:")) open(step.slice(5), "video");
    else if (step === "refs") setLibraryOpen(true);
    else if (step === "export") setExporting(true);
    else if (step === "keyframes") { setSelectAll(true); setSelecting(true); }
    else if (step === "video") open((shots.find((x) => (keyframes[planName] ?? {})[x.id] && takes.get(x.id)?.state !== "ready") ?? shots[0])?.id, "video");
  };
  const upNext = goldenSteps(goldenIn).next;
  const suggested = (useSuggestions(project.dir).list ?? []).filter((p) => p.status === "pending");
  // one place for what to do next: at the top of the assistant while it is open, otherwise above the player
  const whatsNext = plan && <WhatsNext projectKey={project.dir}
    waiting={suggested.length && !assistOpen ? { ids: suggested.map((p) => p.id), first: proposalText(suggested[0]) } : null} onWaiting={() => setAgentOpen(true)}
    test={upNext?.id === "video" && upNext.done === 0 ? testPick : null} onOpenTest={(id) => goStep(`test:${id}`)} onTest={keys.fal || keys.kie ? () => setTesting(true) : undefined}
    look={lookFound} onLook={() => { setSelectAll(true); setSelecting(true); }}
    tip={guideTip} onPrepare={() => { setPrepareFirst(true); setCheckOpen(true); }}
    onTip={() => { if (!guideTip) return; if (guideTip.open === "voices") setVoicesOpen(true); else if (guideTip.open === "dance") setDanceOpen(true); else setCheckOpen(true); }} />;

  return (
    <div className={`studio ${focus ? "focus" : ""} ${assistOpen && !assistOver ? "assisted" : ""}`}>
      {focus && <button className="btn ghost focus-exit" onClick={() => setFocusMode(false)}>{tr("Exit full screen (Esc)")}</button>}
      <nav className="rail" aria-label={tr("Main")}>
        <div className="logo"><I.Mark size={26} /></div>
        <RailBtn icon={<I.Home />} label={tr("Home")} onClick={onHome} />
        <RailBtn icon={<I.Folder />} label={tr("Project")} onClick={() => { setSel(null); setInspector(true); }} />
        <RailBtn icon={<I.Assets />} label={tr("Assets")} onClick={() => setAssetsOpen(true)} />
        <RailBtn icon={<I.Studio />} label={tr("Studio")} active />
        <div className="rail-mid">
          {(director || moreTools) && groups.map((g) => <RailGroup key={g.id} id={g.id} label={g.label} hint={g.hint} current={g.current} open={openGroup === g.id} onOpen={(o) => setOpenGroup((now) => (o ? g.id : now === g.id ? null : now))}>{g.tools.map((id) => <RailBtn key={id} {...railTool[id]} />)}</RailGroup>)}
          {!director && <button className="rail-fold rail-more-toggle" aria-expanded={moreTools} aria-label={moreTools ? tr("Less tools") : tr("More tools")} onClick={() => { setMoreTools(!moreTools); writeFlag("pf-rail-more", !moreTools); }}
                               title={moreTools ? tr("Put the specialist tools away") : tr("Planning, cast, shot and finishing tools. Director Mode shows them always.")}><span>{moreTools ? tr("Less") : tr("More")}</span><I.Chevron size={10} /></button>}
        </div>
        {plan && <RailBtn icon={<I.Check />} label={tr("Check")} onClick={() => setCheckOpen(true)} />}
        {plan && <RailBtn icon={<I.Alert />} label={tr("Alerts")} onClick={() => setNoticesOpen(true)} badge={noticeInfo.count} />}
        {plan && <RailBtn icon={<I.Review />} label={tr("Review")} onClick={() => setReviewing(true)} badge={shots.filter((s) => needsAttention(takes.get(s.id))).length} />}
        {plan && <RailBtn icon={<I.Export />} label={tr("Export")} onClick={() => setExporting(true)} />}
        <RailBtn icon={<I.Gear />} label={tr("Settings")} onClick={onSettings} />
      </nav>

      <main className="center">
        <header className="topbar">
          <div>
            <div className="title">{project.project.title}</div>
            {map && <div className="meta num">{Math.round(map.bpm)}{" "}{tr("BPM ·")}{" "}{fmtTime(map.duration)} · {shots.length}{" "}{tr("shots")}
              {project.directed ? tr(" · Directed") : plan ? tr(" · Planned from script") : ""}</div>}
          </div>
          <div className="grow" />
          <div className="mode-toggle" role="group" aria-label={tr("Mode")}>
            <button className={`mode-simple ${!director ? "on" : ""}`} aria-pressed={!director} onClick={() => setDirector(false)} title={tr("The short path: song, story, cast, shots, make it")}><I.Wand size={14} />{" "}{tr("Simple")}</button>
            <button className={`mode-director ${director ? "on" : ""}`} aria-pressed={director} onClick={() => setDirector(true)} title={tr("Every tool: timeline layers, per-shot models and prompts, budget and agents")}><I.Clapper size={14} />{" "}{tr("Director Mode")}</button>
          </div>
          {night?.active && <button className="spend-chip route-chip" title={tr("Stop the overnight render")} onClick={async () => setNight(await api.overnight(project.dir, "stop"))}>
            <span className="spin sm" />{" "}{tr("Overnight ·")}{" "}{night.with_video}/{night.shots}</button>}
          <QueueChip q={queue} onOpen={() => setQueueOpen(true)} />
          <RouteChip dir={project.dir} onOpen={() => setRouteOpen(true)} sig={jobs.filter((j) => j.state === "ready").length + ":" + jobs.length} />
          <FileMenu folds={!!plan} />
          {plan && <div className="menu-wrap" ref={actionsRef}>
            <button className="btn ghost" onClick={() => setMediaMenu((v) => !v)} aria-expanded={mediaMenu} aria-haspopup="menu" title={tr("Everything else you can do with this film")}>{tr("Actions ▾")}</button>
            {mediaMenu && <div className="menu glass tb-actions" role="menu" onClick={() => setMediaMenu(false)}>
              <button role="menuitem" onClick={() => setCommanding(true)}><b>{tr("Ask the Director…")}</b><span>{tr("Tell it what to change, in plain words.")}{" "}<kbd>Ctrl K</kbd></span></button>
              <div className="menu-h" role="presentation">{tr("Make the film")}</div>
              <button role="menuitem" onClick={() => setAutopilot(true)}><b>{tr("Autopilot…")}</b><span>{tr("Song to finished video, stopping only for your decisions.")}</span></button>
              {board && <button role="menuitem" onClick={() => setSelecting(true)}><b>{tr("Select & review…")}</b><span>{tr("Choose shots, approve their keyframes, then pay for video only where the still is right.")}</span></button>}
              {Object.keys(pendingKf).length > 0 && <button role="menuitem" onClick={() => setApprovingKf(true)}><b>{tr("Approve")}{" "}{Object.keys(pendingKf).length}{" "}{tr("keyframe")}{Object.keys(pendingKf).length === 1 ? "" : pluralS}…</b><span>{tr("The newest keyframe for every shot that has none approved.")}</span></button>}
              {(keys.fal || keys.kie) && toRender.length > 1 && board && <button role="menuitem" onClick={() => setTesting(true)}><b>{tr("Test one shot first…")}</b><span>{tr("Render a single shot to see the look before paying for the rest.")}</span></button>}
              {(keys.fal || keys.kie) && toRender.length > 0 && <button role="menuitem" onClick={() => setConfirmAll(true)}><b>{tr("Render")}{" "}{toRender.length === shots.length ? tr("all") : toRender.length}{" "}{tr("shots…")}</b><span>{tr("Shows the price first.")}</span></button>}
              <button role="menuitem" disabled={!!job} onClick={directVideo}><b>{project.directed ? tr("Direct again…") : tr("Direct My Video…")}</b>
                <span>{project.directed ? tr("Plan the shots again from the song. Your edits to the plan are asked about first.") : tr("Let the Director plan every shot on the beat of the song (free).")}</span></button>
              <div className="menu-h" role="presentation">{tr("Your own media")}</div>
              <button role="menuitem" onClick={async () => {
                try { const r = await addMediaToTimeline(project.dir, sel?.kind === "shot" ? sel.id : undefined); if (r) { mediaChanged();
                  setMediaNote(tr("Placed {n} file{n2}{n3}.", { n: r.placed.length, n2: r.placed.length === 1 ? "" : "s", n3: r.skipped.length ? tr("; {n} not placed ({why})", { n: r.skipped.length, why: r.skipped[0].reason }) : "" })); } }
                catch (e) { setMediaNote(errorText(e)); } }}>
                <b>{tr("Add images and clips…")}</b><span>{tr("One per empty shot, in order")}{sel?.kind === "shot" ? tr(", from {id}", { id: sel.id }) : ""}{tr(". Free.")}</span></button>
              <button role="menuitem" onClick={() => setFrameOpen(true)}>
                <b>{tr("Insert a frame…")}</b><span>{tr("A card, picture, clip or generated shot of your own length")}{sel?.kind === "shot" ? tr(", next to {id}", { id: sel.id }) : ""}.</span></button>
              <button role="menuitem" disabled={stillable === 0} onClick={async () => {
                try { const r = await api.media<{ made: string[] }>(project.dir, "stills"); mediaChanged();
                  setMediaNote(`${r.made.length} moving stills made. Export any time; render video later only where you want it.`); } catch (e) { setMediaNote(errorText(e)); } }}>
                <b>{tr("Moving stills from keyframes ({stillable})", { stillable: stillable })}</b><span>{tr("Shots with a keyframe but no video get a slow camera move. Free.")}</span></button>
              <div className="menu-h" role="presentation">{tr("While you sleep")}</div>
              {plan && <button role="menuitem" disabled={!!night?.active} onClick={() => { setMediaMenu(false); setFilmOpen(true); }}>
                <b>{tr("Make my film, with a spending limit…")}</b><span>{tr("The keyframes and videos on the cloud, then the film, up to the most you allow. You see the price first.")}</span></button>}
              <button role="menuitem" disabled={!night?.ready || !!night?.active} onClick={async () => {
                try {
                  let r = await api.overnight<{ keyframes_queued?: number; needs_confirm?: boolean; keyframes?: number; label?: string; provider?: string; usd?: number }>(project.dir, "start");
                  if (r.needs_confirm) {
                    if (!await ask(tr("Hybrid overnight: {keyframes} keyframes on {label} ({provider}) for about ${n}, then every video free on your ComfyUI, then the export. Start?", { keyframes: r.keyframes, label: r.label, provider: r.provider, n: (r.usd ?? 0).toFixed(2) }))) return;
                    r = await api.overnight(project.dir, "start", true);
                  }
                  setNight(await api.overnight(project.dir, "status"));
                  setMediaNote(tr("Overnight started: {n} keyframes first, then videos on ComfyUI, then an export. Leave PULSEFRAME and ComfyUI running.", { n: r.keyframes_queued ?? 0 })); }
                catch (e) { setMediaNote(errorText(e)); } }}>
                <b>{tr("Render overnight on ComfyUI")}</b><span>{!night?.ready ? tr("Needs ComfyUI with a video workflow (Settings → This computer → Find ComfyUI).")
                  : (night as { keyframes_from?: string }).keyframes_from === "comfyui" ? tr("Keyframes, videos and the final cut on your own computer, while you sleep. Free.")
                  : tr("Hybrid: keyframes on Kie (price shown first), videos free on ComfyUI, then the final cut.")}</span></button>
              <FileSection />
            </div>}
          </div>}
          {plan && <button className="icon-btn cmd-btn" onClick={() => setCommanding(true)} title={tr("Ask the Director: tell it what to change, in plain words (Ctrl+K)")} aria-label={tr("Ask the Director")}><I.Sparkle size={18} /></button>}
          {primary && <button className="btn hero" onClick={runPrimary} disabled={primary.id === "direct" && !!job} title={primary.title} data-primary={primary.id}>{primary.label}</button>}
          <WorkspaceMenu active={activeWorkspace(layoutNow)} current={layoutNow} onApply={applyLayout} />
          <button className="icon-btn" onClick={() => setFocusMode(true)} title={tr("Full screen: just the video (F)")} aria-label={tr("Full screen")}>⛶</button>
          <button className="icon-btn" onClick={() => setTimelineOpen((v) => !v)} title={timelineOpen ? tr("Hide the timeline (Ctrl+J)") : tr("Show the timeline (Ctrl+J)")} aria-label={timelineOpen ? tr("Hide the timeline") : tr("Show the timeline")} aria-pressed={timelineOpen}><I.PanelBottom /></button>
          <button className="icon-btn" onClick={() => setInspector((v) => !v)} title={tr("Inspector")} aria-label={tr("Toggle inspector")}><I.Panel /></button>
        </header>
        {plan && <GoldenStrip calm onTour={() => setTourOpen(true)} input={goldenIn} onGo={goStep}
          extra={!director && <button className="btn small sm-open" onClick={() => setCardsOpen(true)} title={tr("One card per shot. Say what we see, make the pictures, then the video")}><I.Wand size={14} />{" "}{tr("Shot cards")}</button>} />}
        {!assistOpen && whatsNext}

        {!plan && onProduce && <div className="pr-callout">
          <span className="pr-callout-ic"><I.Sparkle size={20} /></span>
          <div><b>{tr("Want the whole production planned for you?")}</b>
            <span>{tr("The Producer designs the cast, outfits, props, places, movement and every shot from your song. You approve each step, and it makes no pictures or videos until you say so.")}</span></div>
          <Cta icon={<I.Rocket size={16} />} onClick={onProduce}>{tr("Create the production")}</Cta></div>}
        {!plan && <CreativeDirections project={project} onPlanned={onReload} onSettings={onSettings} />}
        <div className="viewer-wrap" style={plan ? undefined : { display: "none" }}>
          <div className="stage">
          <div className="viewer" style={{ ["--ar" as string]: aspectNum(project.project.aspect_ratio) }}>
            {shown && boardShot.get(shown.id)?.preview && boardShot.get(shown.id)!.preview_kind === "image" ?
              <StillPreview src={api.mediaUrl(`${project.dir}/${boardShot.get(shown.id)!.preview}`)} motion={boardShot.get(shown.id)!.preview_motion} drift={boardShot.get(shown.id)!.preview_drift} playing={playing}
                            duration={shown.end - shown.start} offset={time - shown.start} /> :
             shown && boardShot.get(shown.id)?.preview && /\.(mp4|mov|webm|m4v)$/i.test(boardShot.get(shown.id)!.preview!) ?
              <Clip key={boardShot.get(shown.id)!.preview_proxy ?? boardShot.get(shown.id)!.preview!} src={api.mediaUrl(`${project.dir}/${boardShot.get(shown.id)!.preview_proxy ?? boardShot.get(shown.id)!.preview}`)} offset={time - shown.start} slot={shown.end - shown.start} fit={boardShot.get(shown.id)!.fit} playing={playing} /> :
              shown && boardShot.get(shown.id)?.keyframe ? <img className="clip" alt="" src={api.mediaUrl(`${project.dir}/${boardShot.get(shown.id)!.keyframe}`)} /> : null}
            {shown ? <Storyboard shot={shown} scene={scenes.find((s) => s.number === shown.scene)} job={latest.get(shown.id)}
                                 hidden={!!boardShot.get(shown.id)?.preview || !!boardShot.get(shown.id)?.keyframe} /> :
              idle ? <><img className="clip" alt="" src={api.mediaUrl(`${project.dir}/${idle.src}`)} /><span className="viewer-idle" role="note">{tr("Preview: {id} {what}, not playing", { id: idle.id, what: idle.what })}</span></> :
              <div className="empty">{plan ? tr("Press play to preview the song map") : tr("Add a script or press Direct My Video to plan shots")}</div>}
            {plan && <PlayerBroll dir={project.dir} time={time} playing={playing} stamp={`${brollOpen}:${jobs.length}:${histTick}`} />}
            <PlayerOverlays dir={project.dir} time={time} beat={beatGrid(map)} accents={map?.accents} selected={layersOpen ? layerSel : null} onSelect={layersOpen ? setLayerSel : undefined} />
            <div className="subtitle" style={{ opacity: lyric ? 1 : 0 }}>{lyric?.text ?? ""}</div>
          </div>
          </div>
          {layersOpen && focusLayer && <LayerStrip layer={focusLayer} duration={map?.duration ?? 0} time={time} onSeek={seek} />}
          <div className="transport glass">
            <button className="icon-btn" onClick={() => seek(0)} aria-label={tr("Back to start")}><I.SkipBack size={18} /></button>
            <button className="play-btn" onClick={toggle} aria-label={playing ? tr("Pause") : tr("Play")}>{playing ? <I.Pause /> : <I.Play />}</button>
            <button className="icon-btn" onClick={() => seek((map?.duration ?? 0))} aria-label={tr("To end")}><I.SkipFwd size={18} /></button>
            <div className="time num">{fmtTime(time)} / {fmtTime(map?.duration ?? 0)}</div>
            <button className="btn small ghost" onClick={() => { if (playing) toggle(); setPreviewOpen(true); }} title={tr("A quick small version of the next few seconds, with layers and sound")} disabled={!plan}>{tr("Preview")}</button>
            {plan && <button className="btn small ghost" onClick={() => { const sh = shots.find((s) => time >= s.start && time < s.end); if (sh) brollFor(sh.id); else { setBrollOver(null); setBrollOpen(true); } }} title={tr("Lay a cutaway video or picture over the shot you are looking at (free: nothing is rendered)")}>{tr("Add B-roll")}</button>}
            <input className="scrub" type="range" min={0} max={map?.duration ?? 0} step={0.04} value={Math.min(time, map?.duration ?? 0)}
                   aria-label={tr("Scrub through the video")} onChange={(e) => seek(Number(e.target.value))}
                   style={{ ["--v" as string]: `${map?.duration ? (time / map.duration) * 100 : 0}%` }} />
            <div className="volume">
              <button className="icon-btn" onClick={() => setMuted((m) => !m)} aria-label={muted ? tr("Unmute") : tr("Mute")} title={muted ? tr("Unmute") : tr("Mute")}>
                {muted || volume === 0 ? <I.Mute size={18} /> : <I.Volume size={18} />}</button>
              <input type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} aria-label={tr("Volume")}
                     onChange={(e) => { setVolume(Number(e.target.value)); setMuted(false); }}
                     style={{ ["--v" as string]: `${(muted ? 0 : volume) * 100}%` }} />
            </div>
          </div>
        </div>
      </main>

      <aside className={`inspector ${inspector ? "" : "collapsed"}`} aria-label={tr("Inspector")} style={inspector ? { width: inspectorWidth(inspW) } : undefined}>
        {inspector && <div className="insp-resize" onPointerDown={dragInspector} title={tr("Drag to resize")} role="separator" aria-orientation="vertical" />}
        {layersOpen && <LayersPanel docked dir={project.dir} time={time} selected={layerSel} onSelect={setLayerSel} onFocus={setFocusLayer} onClose={() => { setLayersOpen(false); setLayerSel(null); setFocusLayer(null); }} />}
        <div className="insp-host" style={layersOpen ? { display: "none" } : { display: "contents" }}>
        <Inspector key={histTick} sel={sel} shots={shots} scenes={scenes} map={map} plan={plan} director={director} project={project}
                   onClose={() => setSel(null)} onSelect={setSel} lookLabel={lookName(styles, look)} onLook={() => setLookOpen(true)}
                   onBroll={plan ? brollFor : undefined}
                   onOpenLibrary={() => setLibraryOpen(true)} onLibraryChanged={reloadBoard}
                   renderPanel={(s: Shot): ShotTabs => {
                     const pj = jobs.filter((j) => j.plan === planName && j.shot_id === s.id && j.state !== "dismissed");
                     const vid = pj.filter((j) => j.kind !== "image");
                     const kfRef = keyframes[planName]?.[s.id] ?? null;
                     return {
                       styleChanged: styleChangedSince(pj, effectiveLook(ownLooks, s.id, s.scene, look.style)),
                       ownLook: ownLooks?.shots?.[s.id] ? ownLooks.styles.find((x) => x.id === ownLooks.shots[s.id])?.name : undefined,
                       keyframeStyleChanged: keyframeLookChanged(keyframeMadeIn(pj, kfRef), effectiveLook(ownLooks, s.id, s.scene, look.style)),
                       badges: {
                         keyframe: pj.some((j) => j.kind === "image" && ACTIVE_STATES.includes(j.state)) ? "busy" : kfRef ? "ok" : "",
                         frames: boardShot.get(s.id)?.end_mode && boardShot.get(s.id)?.end_mode !== "none" ? "ok" : "",
                         video: vid.some((j) => ACTIVE_STATES.includes(j.state)) ? "busy" : vid.some((j) => j.state === "ready") ? "ok" : vid.some((j) => j.state === "failed") ? "bad" : "",
                         media: boardShot.get(s.id)?.versions.some((v) => v.provider === "own") ? "ok" : "",
                       },
                       shot: <>
                         {board && <ShotRefs dir={project.dir} shot={boardShot.get(s.id)} library={board.library} thumbs={thumbs} want={want} onChanged={reloadBoard} />}
                         <Previs dir={project.dir} shotId={s.id} />
                         <ShotCamera dir={project.dir} shotId={s.id} sceneShotIds={shots.filter((x) => x.scene === s.scene).map((x) => x.id)} onChanged={mediaChanged} />
                         <Fold id="shot-acting" title={tr("Acting")} hint={tr("how it is played, beats, dance")}><ShotPerformance dir={project.dir} shotId={s.id} onChanged={reloadBoard} /></Fold>
                         <Fold id="shot-continuity" title={tr("Continuity")} hint={tr("where this shot starts from")}><ShotContinuity dir={project.dir} shotId={s.id} onChanged={mediaChanged} /></Fold>
                       </>,
                       keyframe: (go) => <>
                         <SetViewPanel dir={project.dir} shot={s.id} />
                         <KeyframeLook dir={project.dir} shotId={s.id} own={ownLooks} filmLook={look.style} sceneLook={effectiveLook(ownLooks ? { scenes: ownLooks.scenes } : null, s.id, s.scene, look.style)}
                                       now={effectiveLook(ownLooks, s.id, s.scene, look.style)} madeIn={keyframeMadeIn(pj, kfRef)} onChanged={setOwnLooks} />
                         <KeyframePanel dir={project.dir} shot={s} plan={planName} aspect={aspectCss(frame.aspect_ratio)} frame={frame.aspect_ratio} quality={frame.quality}
                                      jobs={jobs.filter((j) => j.plan === planName)} keys={keys} director={director} approved={kfRef} onJobs={mergeJobs} onSettings={onSettings}
                                      onNext={() => go("video")}
                                      onApproved={(ref) => { setKeyframes((k) => ({ ...k, [planName]: { ...(k[planName] ?? {}), [s.id]: ref ?? "" } })); reloadBoard(); }} />
                       </>,
                       frames: (go) => <ComposeTab dir={project.dir} shot={s.id} keys={keys} onOpenKeyframe={() => go("keyframe")}
                                      refsPanel={board ? <ShotRefs dir={project.dir} shot={boardShot.get(s.id)} library={board.library} thumbs={thumbs} want={want} onChanged={reloadBoard} /> : null}
                                      onChanged={() => { reloadBoard(); api.loadProject(project.dir).then((p) => { if (p.keyframes) setKeyframes(p.keyframes); }).catch(() => {}); }}
                                      onQueued={(j) => { mergeJobs(j); go("video"); }} />,
                       video: (go) => <>
                         <RenderPanel dir={project.dir} shot={s} jobs={jobs.filter((j) => j.plan === planName)}
                                      director={director} keys={keys} onQueued={mergeJobs} onSettings={onSettings} frame={frame.aspect_ratio} quality={frame.quality}
                                      onBack={() => go("keyframe")} lookId={look.style} keyframeKey={kfRef}
                                      approvedTake={boardShot.get(s.id)?.approved ?? null} onTakeChosen={mediaChanged} />
                         <UpgradePanel dir={project.dir} shot={boardShot.get(s.id)} open={rerender === s.id} onDone={() => { setRerender(null); mediaChanged(); }} />
                       </>,
                       media: <OwnMediaPanel dir={project.dir} shot={boardShot.get(s.id)} onChanged={mediaChanged} />,
                     };
                   }} />
        </div>
      </aside>

      {tourOpen && plan && <Tour right={(inspector ? inspW : 0) + 28} onClose={() => setTourOpen(false)} />}
      {!timelineOpen && <button className="tl-restore" onClick={() => setTimelineOpen(true)} aria-label={tr("Show the timeline")} title={tr("Show the timeline (Ctrl+J)")}><I.PanelBottom size={14} />{" "}{tr("Show the timeline")}{" "}<span className="dim num">{fmtTime(time)}{map ? ` / ${fmtTime(map.duration)}` : ""}</span></button>}
      {timelineOpen && <Timeline key={project.dir} onInsertShot={plan ? () => { setFrameAt(time); setFrameOpen(true); } : undefined} onSpoken={() => setSpokenOpen(true)} onBroll={plan ? () => { setBrollOver(null); setBrollOpen(true); } : undefined} compact={tlCompact} onCompact={() => setTlCompact((v) => !v)} map={map} time={time} sel={sel} flagged={flagged} dir={project.dir} board={board?.shots ?? []} thumbs={thumbs} want={want}
                layerSel={layerSel} onLayerSelect={(id) => { setLayerSel(id); if (id) setLayersOpen(true); }} onBoardChanged={reloadBoard}
                onOpen={(id) => setViewing(id)}
                onSeek={seek} onSelect={(s) => { setSel(s); if (s?.kind === "shot") { const sh = shots.find((x) => x.id === s.id); if (sh) seek(sh.start); } }} />}
      {viewing && boardShot.get(viewing) && board && <ShotViewer dir={project.dir} shot={boardShot.get(viewing)!} library={board.library}
                                    onClose={() => setViewing(null)} onChanged={reloadBoard}
                                    onRegenerate={() => { setSel({ kind: "shot", id: viewing }); setInspector(true); setViewing(null); }}
                                    onBroll={plan ? () => { const id = viewing; setViewing(null); brollFor(id); } : undefined} />}
      {approvingKf && <ApproveKeyframes dir={project.dir} pending={pendingKf} onClose={() => setApprovingKf(false)}
                                        onDone={() => { setApprovingKf(false); refreshPendingKf(); reloadBoard(); onReload(); }} />}
      {autopilot && <Autopilot project={project} onClose={() => setAutopilot(false)} onReload={onReload} />}
      {perfOpen && <PerformanceSheet dir={project.dir} scenes={scenes.map((s) => ({ number: s.number, heading: s.heading }))}
                                     characters={[...new Set(shots.flatMap((s) => s.performers ?? []))]}
                                     onClose={() => setPerfOpen(false)} onChanged={reloadBoard} />}
      {contOpen && <ContinuitySheet dir={project.dir} onClose={() => setContOpen(false)} onSelectShot={(id) => setSel({ kind: "shot", id })} />}
      {choreoOpen && <ChoreoSheet project={project} onClose={() => setChoreoOpen(false)} onChanged={() => window.dispatchEvent(new Event("pf-choreo-changed"))} />}
      {scriptOpen && <ScriptSheet project={project} onClose={() => setScriptOpen(false)} onDone={() => { setScriptOpen(false); onReload(); }} />}
      {setsOpen && <RealSets dir={project.dir} shots={shots.map((x) => x.id)} onClose={() => setSetsOpen(false)} />}
      {assetsOpen && <AssetStudio dir={project.dir} scenes={scenes.map((s) => ({ number: s.number, heading: s.heading }))}
                                  onClose={() => setAssetsOpen(false)} onChanged={reloadBoard} />}
      {libraryOpen && <LibrarySheet dir={project.dir} scenes={scenes.map((s) => ({ number: s.number, heading: s.heading }))}
                                    onClose={() => setLibraryOpen(false)} onChanged={reloadBoard} autoMake={openMake} />}

      {commanding && <DirectorCommand dir={project.dir} selected={sel?.kind === "shot" ? sel.id : null} playhead={time}
                                      onJobs={mergeJobs} onChanged={() => { reloadBoard(); refreshPendingKf(); onReload(); }}
                                      onClose={() => setCommanding(false)} onSettings={onSettings}
                                      onApplied={(r) => { setCommanding(false); setCmdResult(r); if (r.changed.length) onReload(); }} />}
      {cmdResult && <CommandToast result={cmdResult} onDismiss={() => setCmdResult(null)}
                                  onSelect={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }}
                                  onUndo={async () => { try { await api.undoCommand(project.dir, cmdResult.id!); setCmdResult(null); onReload(); } catch (e) { setError(errorText(e)); } }} />}
      {castOpen && <CastBoardSheet dir={project.dir} onClose={() => setCastOpen(false)} onSelectShot={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }} />}
      {lanesOpen && <SoundLanesSheet dir={project.dir} time={time} onSeek={(t) => seek(t)} onClose={() => setLanesOpen(false)} />}
      {prodOpen && <ProductionSheet dir={project.dir} onClose={() => setProdOpen(false)} />}
      {cardsOpen && plan && <SimpleBoard dir={project.dir} shots={shots} jobs={jobs.filter((j) => j.plan === planName)} approved={keyframes[planName] ?? {}}
                                  onClose={() => setCardsOpen(false)} onQueued={mergeJobs}
                                  onChanged={() => { reloadBoard(); onReload(); api.loadProject(project.dir).then((p) => { if (p.keyframes) setKeyframes(p.keyframes); }).catch(() => {}); }}
                                  onStory={() => { setCardsOpen(false); setScriptOpen(true); }} onCast={() => { setCardsOpen(false); setLibraryOpen(true); }}
                                  onExport={() => { setCardsOpen(false); setExporting(true); }}
                                  onOpenShot={(id) => { setCardsOpen(false); setSel({ kind: "shot", id }); setInspector(true); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }} />}
      {upscaling && <UpscaleSheet dir={project.dir} req={upscaling} onClose={() => setUpscaling(null)} onChanged={() => { reloadBoard(); onReload(); mediaChanged(); }} />}
      {brollOpen && <BrollSheet dir={project.dir} duration={map?.duration ?? 0} time={time} onClose={() => { setBrollOpen(false); setBrollOver(null); }} onSeek={seek} onQueued={mergeJobs} jobs={jobs} over={brollOver} />}
      {dreviewOpen && <DirectorsReviewSheet dir={project.dir} onClose={() => setDreviewOpen(false)} onSelectShot={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }}
                                            onOpenSuggestions={() => { setDreviewOpen(false); setAgentOpen(true); }} />}
      {versionsOpen && <VersionsSheet dir={project.dir} playhead={time} onClose={() => setVersionsOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {advisorOpen && <AdvisorSheet dir={project.dir} onClose={() => setAdvisorOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {spokenOpen && <SpokenLinesSheet dir={project.dir} time={time} onClose={() => setSpokenOpen(false)} onChanged={() => { window.dispatchEvent(new Event(SPOKEN_CHANGED)); reloadBoard(); }} />}
      {instOpen && <InstrumentsSheet dir={project.dir} onClose={() => setInstOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {styleOpen && <StyleBibleSheet dir={project.dir} onClose={() => setStyleOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} onPickLook={() => { setStyleOpen(false); setLookOpen(true); }} />}
      {presetsOpen && <PresetLibrarySheet dir={project.dir} onClose={() => setPresetsOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {pdOpen && <PerformanceDirectorSheet dir={project.dir} songPath={project.song_path} onClose={() => setPdOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {directionOpen && <DirectionSheet dir={project.dir} stills={sceneStills} onClose={() => setDirectionOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {integrityOpen && <IntegritySheet dir={project.dir} onClose={() => setIntegrityOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} onShot={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); setIntegrityOpen(false); }} />}
      {voicesOpen && <VoicesSheet dir={project.dir} onClose={() => setVoicesOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {danceOpen && <DanceStudio dir={project.dir} onClose={() => setDanceOpen(false)} onDesigned={() => { reloadBoard(); onReload(); }} />}
      {watchOpen && <WatchFilmSheet dir={project.dir} onClose={() => setWatchOpen(false)} onShot={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }} />}
      {picturesOpen && <ChangedPictures dir={project.dir} onClose={() => setPicturesOpen(false)} onChanged={reloadBoard} />}
      {noticesOpen && <NoticeCentre notices={notices} earlier={earlier} onClear={() => setEarlier([])} onClose={() => setNoticesOpen(false)} onGo={goNotice} />}
      {checkOpen && <CheckupSheet dir={project.dir} prepareFirst={prepareFirst} onClose={() => { setCheckOpen(false); setPrepareFirst(false); }}
                                  onShot={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }}
                                  onOpen={(where) => { if (where === "integrity") setIntegrityOpen(true); else if (where === "voices") setVoicesOpen(true); else if (where === "frames") setFrameOpen(true); else if (where === "dance") setDanceOpen(true); else if (where === "export") setExporting(true); else if (where === "supervisor") setSupOpen(true); else if (where === "review") setReviewing(true);
                                    else if (where === "review_cut") setDreviewOpen(true); else if (where === "queue") setQueueOpen(true); else if (where === "keyframes") { setSelectAll(true); setSelecting(true); } else { setSel(null); setInspector(true); } }} />}
      {govOpen && <GovernanceSheet dir={project.dir} onClose={() => setGovOpen(false)} />}
      {agentOpen && <AgentSheet dir={project.dir} onChat={() => { setAgentOpen(false); askDirector(); }} onClose={() => setAgentOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {renderLookOpen && <RenderingSheet dir={project.dir} shots={shots.map((x) => ({ id: x.id }))} onClose={() => setRenderLookOpen(false)} />}
      {lightOpen && <LightingSheet dir={project.dir} onClose={() => setLightOpen(false)} onChanged={mediaChanged}
                                   onSelect={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }} />}
      {queueOpen && <RenderQueueSheet dir={project.dir} jobs={jobs} shots={shots} onJob={(j) => mergeJobs([j])} onClose={() => setQueueOpen(false)} onReview={() => setReviewing(true)}
                                      onShow={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }} />}
      {batch && !reviewing && !queueOpen && <div className="toast glass batch-toast" role="status">
        <div className="t">{batch.failed ? tr("Renders finished, with problems") : tr("Renders finished")}</div>
        <div className="s">{batch.text}{batch.failed ? tr(" The failed ones are listed in the queue with the reason.") : tr(" Each take is being checked; Review shows what needs a second look.")}</div>
        <div className="cmd-changed"><button className="btn small primary" onClick={() => { setBatch(null); setReviewing(true); }}>{tr("Open Review")}</button>
          <button className="btn small ghost" onClick={() => { setBatch(null); setQueueOpen(true); }}>{tr("See the queue")}</button>
          <button className="btn small ghost" onClick={() => setBatch(null)}>{tr("Dismiss")}</button></div>
      </div>}
      {reviewing && <ReviewSheet dir={project.dir} shots={shots} jobs={jobs.filter((j) => j.plan === planName)} inUse={Object.fromEntries((board?.shots ?? []).map((b) => [b.id, b.approved]))} keys={keys} onJobs={mergeJobs} onQueue={() => setQueueOpen(true)}
                                 onChanged={() => { reloadBoard(); mediaChanged(); }}
                                 onOpen={(id) => { setReviewing(false); setViewing(id); }}
                                 onSelect={(id) => { setSel({ kind: "shot", id }); const sh = shots.find((x) => x.id === id); if (sh) seek(sh.start); }}
                                 onClose={() => setReviewing(false)} />}
      {lookOpen && <LookPicker value={look} director={director} dir={project.dir} onCancel={() => setLookOpen(false)} onSave={saveLook}
        onRedraw={(ids, draft) => { setLookOpen(false); setRedraw({ ids, draft }); }} />}
      {redraw && <RefGenSheet dir={project.dir} restyle={redraw.ids} draft={redraw.draft} onClose={() => setRedraw(null)} onChanged={() => { reloadBoard(); }} />}
      {exporting && <ExportSheet dir={project.dir} projectAspect={project.project.aspect_ratio} title={project.project.title} duration={project.song_map?.duration} shots={shots.length}
                                 rendered={shots.filter((s) => latest.get(s.id)?.state === "ready").length}
                                 onClose={() => setExporting(false)} />}
      {selecting && board && <SelectReview dir={project.dir} shots={board.shots} sections={map?.sections ?? []}
                                           initial={selectAll ? board.shots.filter((x) => !x.locked).map((x) => x.id) : sel?.kind === "shot" ? [sel.id] : []} start={selectAll ? "review" : "select"} look={lookName(styles, look)} onClose={() => { setSelecting(false); setSelectAll(false); reloadBoard(); refreshPendingKf(); }}
                                           onQueued={(js) => { mergeJobs(js); reloadBoard(); }} onTested={setTestShot} />}
      {confirmAll && <ConfirmRender count={toRender.length} seconds={0} provider={route?.video.provider ?? defaultProvider(keys)}
                                    model={route?.video.provider ? route.video.label! : AUTO_MODEL[defaultProvider(keys)]} onCancel={() => setConfirmAll(false)} onConfirm={renderAll}
                                    onTestFirst={board ? () => { setConfirmAll(false); setTesting(true); } : undefined}
                                    dir={project.dir} shots={toRender.map((s) => s.id)} modelId={route?.video.provider ? route.video.model! : AUTO_MODEL[defaultProvider(keys)]} />}
      {testing && board && <TestShotSheet dir={project.dir} shots={board.shots} candidates={toRender.map((s) => s.id)} suggested={testPick} provider={route?.video.provider ?? defaultProvider(keys)}
        label={route?.video.provider ? route.video.label! : AUTO_MODEL[defaultProvider(keys)]}
        modelId={route?.video.provider ? route.video.model! : AUTO_MODEL[defaultProvider(keys)]} onCancel={() => setTesting(false)}
        onQueued={(js, id) => { mergeJobs(js); setTesting(false); setTestShot(id); }} />}
      {testShot && !testing && !confirmAll && <TestShotWatch dir={project.dir} shot={testShot} job={latest.get(testShot)} remaining={toRender.filter((s) => s.id !== testShot).length}
        onApplyAll={() => setConfirmAll(true)} onChangeLook={() => setLookOpen(true)} onDismiss={() => setTestShot(null)} />}
      {filmOpen && <MakeMyFilmSheet dir={project.dir} onClose={() => setFilmOpen(false)} />}
      <AssistantPanel key={`assist:${project.dir}`} next={whatsNext} dir={project.dir} open={assistOpen} overlay={assistOver} focusAsk={askNow} onOpen={askDirector} onFold={() => showAssist(false)} onChanged={() => { reloadBoard(); onReload(); }} />
      {dstyleOpen && <DirectorStyleSheet dir={project.dir} onClose={() => setDstyleOpen(false)} onChanged={onReload} />}
      {motionOpen && <MotionSheet dir={project.dir} onClose={() => setMotionOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {cutsOpen && <EditCutsSheet dir={project.dir} initialShot={sel?.kind === "shot" ? sel.id : null} onClose={() => setCutsOpen(false)} onChanged={() => { reloadBoard(); onReload(); }} />}
      {gradeOpen && <ColourStudioSheet dir={project.dir} initialShot={sel?.kind === "shot" ? sel.id : null} onClose={() => setGradeOpen(false)} />}
      {colourOpen && <ColourMatchSheet dir={project.dir} onClose={() => setColourOpen(false)} />}
      {previewOpen && <PreviewSheet dir={project.dir} from={time} duration={map?.duration ?? 0} onClose={() => setPreviewOpen(false)} />}
      {frameOpen && <InsertFrameSheet dir={project.dir} shot={sel?.kind === "shot" ? sel.id : undefined} at={frameAt} onClose={() => { setFrameOpen(false); setFrameAt(null); }}
                                      onDone={(id) => { setFrameOpen(false); setFrameAt(null); onReload(); if (id) setSel({ kind: "shot", id }); }} />}
      {cleanOpen && <CleanupSheet dir={project.dir} onClose={() => setCleanOpen(false)} onChanged={mediaChanged} />}
      {dlOpen && <DirectionLibrarySheet dir={project.dir} onClose={() => setDlOpen(false)} onApplied={onReload} />}
      {supOpen && <SupervisorSheet dir={project.dir} onClose={() => setSupOpen(false)} onChanged={mediaChanged}
                                   onReview={(id) => { setSel({ kind: "shot", id }); setViewing(id); }} />}
      {paletteOpen && <Palette onClose={() => setPaletteOpen(false)}
        shots={shots.map((s) => ({ id: s.id, start: s.start }))}
        onShot={(id) => { const sh = shots.find((x) => x.id === id); setSel({ kind: "shot", id }); setInspector(true); if (sh) seek(sh.start); }}
        commands={([
          plan && { id: "director", label: tr("Ask the Director"), hint: tr("Change the video in plain words"), keys: "Ctrl+K", run: () => setCommanding(true) },
          plan && { id: "direct", label: project.directed ? tr("Direct again") : tr("Direct my video"), hint: tr("Plan every shot on the beat (free)"), run: directVideo },
          plan && (keys.fal || keys.kie) && toRender.length > 0 && { id: "render", label: tr("Render {n} shots", { n: toRender.length === shots.length ? tr("all") : toRender.length }), hint: tr("Shows the price first"), run: () => setConfirmAll(true) },
          plan && board && (keys.fal || keys.kie) && toRender.length > 1 && { id: "testshot", label: tr("Test one shot first"), hint: tr("Render one shot to see the look before paying for the rest"), run: () => setTesting(true) },
          plan && board && { id: "select", label: tr("Select & review"), hint: tr("Choose shots, approve keyframes, pay for video where it is right"), run: () => setSelecting(true) },
          plan && { id: "preview", label: tr("Preview the next seconds"), hint: tr("A small quick version with layers and sound"), run: () => { if (playing) toggle(); setPreviewOpen(true); } },
          plan && { id: "export", label: tr("Export the film"), keys: "Ctrl+E", run: () => setExporting(true) },
          plan && { id: "send_editor", label: tr("Send to Premiere, Resolve or After Effects"), hint: tr("Keep editing the exported film in another program"), run: () => window.dispatchEvent(new CustomEvent("pf-file", { detail: "send_editor" })) },
          plan && { id: "layers", label: layersOpen ? tr("Close the Layers panel") : tr("Open the Layers panel"), hint: tr("Text, pictures, shapes drawn over the film"), keys: "Y", run: () => setLayersOpen((v) => !v) },
          plan && { id: "colour", label: tr("Colour match"), hint: tr("Even out brightness and colour between shots"), run: () => setColourOpen(true) },
          plan && { id: "clean", label: tr("Clean up unused videos and pictures"), run: () => setCleanOpen(true) },
          plan && { id: "frame", label: tr("Insert a frame"), hint: tr("A card, picture, clip or generated shot"), run: () => setFrameOpen(true) },
          plan && { id: "watch", label: tr("Watch my film"), hint: tr("An AI watches a small preview of one part of the film with its sound and writes notes (sends the preview to Google Gemini; shows the price first)"), run: () => setWatchOpen(true) },
          plan && { id: "supervisor", label: tr("Supervisor"), hint: tr("Checks of the whole film"), run: () => setSupOpen(true) },
          plan && { id: "acting", label: tr("Acting"), run: () => setPerfOpen(true) },
          plan && { id: "continuity", label: tr("Continuity"), run: () => setContOpen(true) },
          plan && { id: "pictures", label: tr("Changed pictures"), hint: tr("Shots still holding an earlier picture of a character, set or prop (free)"), run: () => setPicturesOpen(true) },
          plan && { id: "review", label: tr("Review"), run: () => setReviewing(true) },
          plan && { id: "notices", label: noticeInfo.count ? tr("Notifications ({count})", { count: noticeInfo.count }) : tr("Notifications"), hint: tr("Failed renders, shots to look at and keyframes waiting, in one list"), run: () => setNoticesOpen(true) },
          plan && { id: "cast", label: tr("Cast board"), hint: tr("Who wears what, scene by scene, and where it drifts or changes"), run: () => setCastOpen(true) },
          plan && { id: "lanes", label: tr("Sound and words"), hint: tr("The song, beats, words, each shot's own sound and your layers on one clock"), run: () => setLanesOpen(true) },
          plan && { id: "production", label: tr("Production run"), hint: tr("The supervised production: what is left to make, the money reserved, and the one batch waiting for your answer (nothing is queued or charged here)"), run: () => setProdOpen(true) },
          plan && { id: "shot-cards", label: tr("Shot cards"), hint: tr("One card per shot: the lyric, what we see and its picture, with the models and the two buttons that make it"), run: () => setCardsOpen(true) },
          plan && { id: "broll", label: "B-roll", hint: tr("Cutaway shots laid over the film: direct a shot, make it like any other, then place, move, trim and split it on the song (free: nothing is rendered here)"), run: () => { setBrollOver(null); setBrollOpen(true); } },
          plan && { id: "dreview", label: tr("Director's review"), hint: tr("Look at the whole cut: the beat, the pace of the high point, shots that hold too much, footage left out (free, offline)"), run: () => setDreviewOpen(true) },
          plan && { id: "versions", label: tr("Versions and A/B cuts"), hint: tr("Save this cut, try another, and compare the two (your choices only; no media is copied or changed)"), run: () => setVersionsOpen(true) },
          plan && { id: "model-plans", label: tr("Model plans: Economy, Balanced, Premium"), hint: tr("The right model for each shot, three ways, with what each costs; nothing is spent"), run: () => setAdvisorOpen(true) },
          { id: "spoken", label: tr("Spoken lines: characters who talk, a narrator"), hint: tr("Write what people say and when, give each speaker a voice (or your own recording); the lines are laid over the song, shown on the timeline and sent to your editor as their own track"), run: () => setSpokenOpen(true) },
          plan && { id: "instruments", label: tr("Instruments: show what the music plays"), hint: tr("Say which instruments the song has and when; shots where one plays get a recommendation to show it being played"), run: () => setInstOpen(true) },
          { id: "art-style", label: tr("Art style: the look and its rules"), hint: tr("The style of the whole video, its proportions, palette, lighting, materials and animation rules, and a different look for one scene"), run: () => setStyleOpen(true) },
          plan && { id: "make-my-film", label: tr("Make my film: keyframes, videos and export on the cloud, up to a spending limit"), hint: tr("Prices the whole film first, asks for the most it may spend, checks that limit against what was really charged before every batch, and stops there"), run: () => setFilmOpen(true) },
          plan && { id: "chat", label: tr("Ask the director: say what you want"), hint: tr("Chat with an assistant that looks at your project and suggests or makes changes with the film's own tools (direct it like a filmmaker, give a note, check before export). A change is a suggestion you apply; a render is only ever a suggestion with its price"), run: askDirector },
          plan && { id: "dstyle", label: tr("Director style: direct in the manner of a filmmaker"), hint: tr("Choose a manner (Coogler, Nolan, Villeneuve and others) or describe your own; only its craft (pace, camera, light, acting) reaches the Director, never a name, and your look is not changed (free to choose)"), run: () => setDstyleOpen(true) },
          plan && { id: "motion", label: tr("Motion: animated lyrics, titles and section labels"), hint: tr("Recipes that make ordinary layers from your song (lyrics that follow its energy, a title card, a lower third, end credits, section labels); you see what they would make first, and can change every layer by hand (free)"), run: () => setMotionOpen(true) },
          plan && { id: "edit-cuts", label: tr("Edit cuts: move a cut on the song, reverse or freeze a shot"), hint: tr("Move the cut between two shots (the film and the song keep their length), snap it to a beat, bar or phrase, play a shot backwards or hold its picture still, with undo (free; no take is touched)"), run: () => setCutsOpen(true) },
          plan && { id: "colour-studio", label: tr("Colour Studio: grade the film, a scene or a shot, and .cube LUTs"), hint: tr("A creative look on top of your pictures, with before and after, saved looks and undo; applied when you export, never to the takes (free)"), run: () => setGradeOpen(true) },
          { id: "presets", label: tr("Creative presets: recipes for the look, acting and delivery"), hint: tr("Stack a kind of video, a music treatment, an acting style, a look and a delivery; preview what would change, apply it and undo it. Nothing is made or charged, and what you already chose is kept"), run: () => setPresetsOpen(true) },
          plan && { id: "performance-director", label: tr("Performance Director: emotion, characters, acting beats"), hint: tr("What the song feels, what each person feels inside and shows outside, acting beats timed on the song, and dials such as more restrained or longer hesitation; AI drafts show their price first and dancing is never added unasked"), run: () => setPdOpen(true) },
          plan && { id: "direction", label: tr("Scene direction: how each scene is played"), hint: tr("Naturalistic, restrained, expressive, symbolic dance or full choreography for each scene, read from the screenplay, with the reasons; your choice wins"), run: () => setDirectionOpen(true) },
          plan && { id: "integrity", label: tr("Shot integrity: will each shot show its actions?"), hint: tr("Free check of every shot's time and actions before you pay for video; repairs by Start and End frames or by splitting the shot"), run: () => setIntegrityOpen(true) },
          plan && { id: "voices", label: tr("Voices: who sings or speaks each line"), hint: tr("Say who sings, speaks or raps each lyric line (duets, spoken parts); the Director, lip-sync and the dance use it"), run: () => setVoicesOpen(true) },
          plan && { id: "dance", label: tr("Dance Studio"), hint: tr("Browse dances from around the world and design the choreography for your song from them (free, instant, nothing is sent)"), run: () => setDanceOpen(true) },
          plan && { id: "prepare", label: tr("Prepare my video (free)"), hint: tr("Listens to the voices, designs the dance if there is none and runs every free check in one go (nothing is sent or charged)"), run: () => { setPrepareFirst(true); setCheckOpen(true); } },
          plan && { id: "checkup", label: tr("Check my video"), hint: tr("Every free check in one list: the Export check, pacing, the Director's review and the Supervisor (nothing is sent or charged)"), run: () => setCheckOpen(true) },
          plan && { id: "agent", label: tr("Agent suggestions"), hint: tr("What an AI agent has proposed for this project (nothing changes until you apply it)"), run: () => setAgentOpen(true), keys: "" },
          { id: "rendering", label: tr("Rendering & Shading"), hint: tr("How light and surfaces look, beside Art Style (off by default)"), run: () => setRenderLookOpen(true) },
          plan && { id: "governance", label: tr("AI: what it may do, and what it did"), hint: tr("Every AI part in one list: what it can change, what leaves this computer, whether it can spend, and what it has done here (free, read-only)"), run: () => setGovOpen(true), keys: "" },
          plan && { id: "lighting", label: tr("Light the story"), hint: tr("Read each shot's mood and plan the light to match (free)"), run: () => setLightOpen(true) },
          { id: "assets", label: tr("Asset studio"), hint: tr("Pictures, versions and where each is used"), run: () => setAssetsOpen(true) },
          { id: "realsets", label: tr("3D sets"), hint: tr("Rooms with real cameras, so a place stays the same from every side (free)"), run: () => setSetsOpen(true) },
          { id: "library", label: tr("Reference library"), hint: tr("Characters, places, props"), run: () => setLibraryOpen(true) },
          { id: "directions", label: tr("Directions"), run: () => setDlOpen(true) },
          { id: "project", label: tr("Project page"), hint: tr("Title, tempo, cast, look"), run: () => { setSel(null); setInspector(true); } },
          { id: "play", label: playing ? tr("Pause") : tr("Play"), keys: "Space", run: toggle },
          { id: "mute", label: muted ? tr("Unmute the player") : tr("Mute the player"), keys: "M", run: () => setMuted((m) => !m) },
          { id: "focus", label: tr("Full screen: just the video"), keys: "F", run: () => setFocusMode(true) },
          ...WORKSPACE_IDS.map((id) => ({ id: `workspace-${id}`, label: tr("Workspace: {label}", { label: WORKSPACES[id].label }), hint: WORKSPACES[id].note, run: () => applyLayout(WORKSPACES[id].layout) })),
          { id: "inspector", label: inspector ? tr("Hide the inspector") : tr("Show the inspector"), keys: "Ctrl+I", run: () => setInspector((v) => !v) },
          { id: "wide", label: inspector || assistOpen ? tr("Hide both side panels") : tr("Bring the side panels back"), keys: "\\", run: toggleSidePanels },
          { id: "timeline", label: timelineOpen ? tr("Hide the timeline") : tr("Show the timeline"), keys: "Ctrl+J", run: () => setTimelineOpen((v) => !v) },
          ...(timelineOpen ? [{ id: "timeline-compact", label: tlCompact ? tr("Full-height timeline") : tr("Compact timeline"), keys: "Ctrl+Shift+J", run: () => setTlCompact((v) => !v) }] : []),
          ...(hist?.undo_count ? [{ id: "undo-shot", label: tr("Undo: {label}", { label: hist.undo[0].label }), keys: "Ctrl+Shift+U", run: () => stepHist("undo") }] : []),
          ...(hist?.redo_count ? [{ id: "redo-shot", label: tr("Redo: {label}", { label: hist.redo[0].label }), keys: "Ctrl+Shift+Y", run: () => stepHist("redo") }] : []),
          { id: "check-hands", label: tr("Check hands in all keyframes…"), hint: tr("Look at every keyframe's hands before any video is made"), run: () => setKfTools(true) },
          { id: "one-model", label: tr("Redo keyframes on one picture model…"), hint: tr("Keep one look across the cast"), run: () => setKfTools(true) },
          { id: "next-flag", label: tr("Next shot that needs attention"), keys: ".", run: () => { const t = stepAttention(attentionStarts(shots, needsLook), time, 1); if (t !== null) seek(t); else say(tr("No later shot needs attention.")); } },
          { id: "simple", label: tr("Simple mode"), keys: "Ctrl+1", run: () => setDirector(false) },
          { id: "director-mode", label: tr("Director Mode"), keys: "Ctrl+2", run: () => setDirector(true) },
          { id: "shortcuts", label: tr("Keyboard shortcuts"), keys: "?", run: () => setKeysHelp(true) },
          { id: "settings", label: tr("Settings"), keys: "Ctrl+,", run: onSettings },
          { id: "home", label: tr("Back to Home"), run: onHome },
        ].filter(Boolean)) as Command[]} />}
      {keysHelp && <Sheet onDismiss={() => setKeysHelp(false)} label={tr("Keyboard shortcuts")} className="keys-help">
        <h2>{tr("Keyboard shortcuts")}</h2>
        <div className="kh-cols">{GROUPS.map((g) => <section key={g}><h3>{g}</h3>
          <dl>{SHORTCUTS.filter((x) => x.group === g).map((x) => <div key={x.id}><dt><kbd>{x.keys}</kbd></dt><dd>{x.label}</dd></div>)}</dl></section>)}</div>
        <div className="sheet-actions"><button className="btn" onClick={() => setKeysHelp(false)}>{tr("Close")}</button></div></Sheet>}
      {toastMsg && <div className="toast glass mini" role="status">{toastMsg}</div>}
      {undoOffer && !toastMsg && <div className="toast glass mini undo-toast" role="status">{undoOffer} <button className="btn small" onClick={() => stepHist("undo")}>{tr("Undo")}</button> <span className="dim">{tr("Ctrl+Shift+U")}</span></div>}
      {night && !night.active && night.finished && night.export && (Date.now() / 1000 - night.finished < 86400) &&
        <div className="toast glass" role="status"><div className="t">{tr("Overnight render finished")}</div><div className="s">{night.export.split(/[\\/]/).pop()}</div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}><button className="btn" onClick={() => setNight({ ...night, finished: null })}>{tr("OK")}</button></div></div>}
      {routeOpen && <RoutingSheet dir={project.dir} onClose={() => setRouteOpen(false)} />}
      {kfTools && <KeyframeTools dir={project.dir} onClose={() => setKfTools(false)} onChanged={() => { reloadBoard(); api.loadProject(project.dir).then((p) => { if (p.keyframes) setKeyframes(p.keyframes); }).catch(() => {}); window.dispatchEvent(new Event("pf-shot-changed")); }} />}
      {route && !route.online && <div className="offline-banner" role="status">{tr("Offline: cloud renders wait until you are back online. Your own media, moving stills, continuity, acting and export all keep working")}{route.brain.local ? tr(", and so does the local AI brain") : ""}.</div>}
      {job && (
        <div className="toast glass" role="status">
          <div className="t">{job.title}</div>
          <div className="s">{job.detail}</div>
          <div className="progress indet"><i /></div>
        </div>
      )}
      {songError && <div className="toast glass" role="alert" style={{ borderColor: "rgba(239,107,115,0.4)" }}>
        <div className="t" style={{ color: "var(--error)" }}>{tr("Can't play")}</div><div className="s">{songError}</div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}><button className="btn" onClick={() => setSongError("")}>{tr("OK")}</button></div>
      </div>}
      {mediaNote && <div className="toast glass" role="status">
        <div className="t">{tr("Your media")}</div><div className="s">{mediaNote}</div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}><button className="btn" onClick={() => setMediaNote("")}>{tr("OK")}</button></div>
      </div>}
      {error && (
        <div className="toast glass" role="alert" style={{ borderColor: "rgba(239,107,115,0.4)" }}>
          <div className="t" style={{ color: "var(--error)" }}>{tr("Direction stopped")}</div>
          <div className="s">{error}</div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
            <button className="btn" onClick={() => setError("")}>{tr("OK")}</button></div>
        </div>
      )}
    </div>
  );
}

const aspectNum = (r?: string) => {
  const m = r?.match(/^([\d.]+):([\d.]+)$/);
  return m ? String(Number(m[1]) / Number(m[2])) : String(16 / 9);
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One of the rail's four groups (Plan, Cast, Shots, Finish). The rail stays narrow: pressing a group puts its tools in a flyout beside it, which goes away on Escape,
 *  on a click elsewhere, or when a tool is chosen. Every group has a dot to show it holds a menu; the one the film's next step belongs to is also underlined. The middle of the rail scrolls, so Check, Review, Export and Settings stay where they are. */
const GROUP_ICONS: Record<string, React.ReactNode> = { plan: <I.Doc />, cast: <I.User />, shots: <I.Film />, finish: <I.Sliders /> };
function RailGroup({ id, label, hint, current, open, onOpen, children }: { id: string; label: string; hint: string; current: boolean; open: boolean; onOpen: (open: boolean) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const flyout = useRef<HTMLDivElement>(null);
  const close = useCallback(() => { if (ref.current?.contains(document.activeElement)) button.current?.focus(); onOpen(false); }, [onOpen]);
  useDismiss(ref, open, close);
  useLayoutEffect(() => {          // beside its button, kept inside the window
    const el = flyout.current, at = button.current?.getBoundingClientRect();
    if (!open || !el || !at) return;
    el.style.left = `${at.right + 14}px`;
    el.style.top = `${Math.max(8, Math.min(at.top, window.innerHeight - el.offsetHeight - 8))}px`;
  }, [open, children]);
  return (
    <div ref={ref} className={`rail-group ${open ? "open" : ""}`} data-group={id}>
      <button ref={button} className="rail-fold" aria-expanded={open} aria-controls={`rail-group-${id}`} onClick={() => onOpen(!open)} title={`${hint}${current ? tr(" (where the film is now)") : ""}`}>
        {GROUP_ICONS[id]}<i className="rail-menu" aria-hidden="true" /><span>{label}</span>{current && <i className="rail-now" aria-label={tr("where the film is now")} />}</button>
      {open && <div ref={flyout} className="rail-flyout" id={`rail-group-${id}`} role="group" aria-label={tr("{label} tools", { label: label })}
                    onClick={(e) => { if ((e.target as HTMLElement).closest("button")) close(); }}>
        <p aria-hidden="true">{label}</p>{children}</div>}
    </div>);
}

function RailBtn({ icon, label, active, disabled, onClick, badge, why }: {
  icon: React.ReactNode; label: string; active?: boolean; disabled?: boolean; onClick?: () => void; badge?: number; why?: string;
}) {
  return <button className={active ? "active" : ""} data-k={label.toLowerCase()} disabled={disabled} onClick={onClick}
                 title={disabled && why ? `${label}: ${why}` : label} aria-current={active ? "page" : undefined}>
    {icon}<span>{label}</span>{badge ? <i className="rail-badge" aria-label={tr("{badge} need attention", { badge: badge })}>{badge}</i> : null}</button>;
}

export function StateChip({ shot }: { shot: Shot }) {
  if (shot.flags?.length) return <span className="chip review"><I.Alert size={12} />{" "}{tr("Needs review")}</span>;
  const s = shot.state ?? "planned";
  if (s === "ready") return <span className="chip ready"><I.Check size={12} />{" "}{tr("Ready")}</span>;
  if (s === "locked") return <span className="chip"><I.Lock size={12} />{" "}{tr("Locked")}</span>;
  if (s === "failed") return <span className="chip failed"><I.Alert size={12} />{" "}{tr("Failed")}</span>;
  return <span className="chip planned"><I.Circle size={12} />{" "}{tr("Planned")}</span>;
}

/** A rendered take, kept in step with the master audio (the song is the clock). It plays the part of the take the export will use (the shot's take window), at the speed the export will use. */
function Clip({ src, offset, slot, fit, playing }: { src: string; offset: number; slot: number; fit?: FitChoice | null; playing: boolean }) {
  const v = useRef<HTMLVideoElement>(null);
  const [len, setLen] = useState(0);
  const p = planFit(slot, len, fit);
  const want = p.in_s + Math.max(0, offset) * p.speed;
  const at = len > 0 ? Math.min(want, Math.max(0, len - 0.05)) : want;     // past the end of the take the last picture is held (the film holds it too), never restarted
  const held = len > 0 && want >= len - 0.05;
  const seen = useRef({ at: -1, since: 0 });
  if (seen.current.at !== at) seen.current = { at, since: Date.now() };       // when the song's position last changed
  const sync = () => {
    const el = v.current;
    if (!el) return;
    const stalled = playing && Date.now() - seen.current.since > 700;        // the song is the clock: if it is not moving (still loading, or waiting for data) the picture waits for it
    if (el.playbackRate !== p.speed) el.playbackRate = p.speed;
    if (Math.abs(el.currentTime - at) > 0.15 * Math.max(1, p.speed) || (!playing || held) && Math.abs(el.currentTime - at) > 0.04) el.currentTime = Math.max(0, at);
    if (playing && !held && !stalled && el.paused) el.play().catch(() => {});
    if ((!playing || held || stalled) && !el.paused) el.pause();
  };
  const latest = useRef(sync);
  latest.current = sync;
  useEffect(sync, [at, playing, held, src, p.speed, len]);       // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {                                             // while playing, look again several times a second: a seek or a play that was dropped, or a song that stopped, is put right within a fraction of a second
    if (!playing) return;
    const id = window.setInterval(() => latest.current(), 250);
    return () => window.clearInterval(id);
  }, [playing]);
  // a picture that was not ready when the playhead moved (a new take, a seek that was dropped, a play that was refused) is brought into step as soon as it can be
  return <video ref={v} className="clip" src={src} muted playsInline preload="auto"
                onLoadedMetadata={(e) => { setLen((e.target as HTMLVideoElement).duration || 0); latest.current(); }}
                onCanPlay={() => latest.current()} onSeeked={() => latest.current()} onPause={() => { if (playing && !held) window.setTimeout(() => latest.current(), 30); }} />;
}

function Storyboard({ shot, scene, job, hidden }: { shot: Shot; scene?: Scene; job?: Job; hidden?: boolean }) {
  const text = shot.visual_prompt ?? shot.beats.join(" ");
  return (
    <>
      <div className="frame-info">
        <span className="chip num">{shot.id}</span>
        {job ? <JobChip job={job} /> : <StateChip shot={shot} />}
        <span className="chip num">{(shot.end - shot.start).toFixed(1)}s</span>
      </div>
      {!hidden && <div className="board">
        {scene && <div className="scene-head">{scene.heading}</div>}
        <div className="desc">{text}</div>
        <div className="framing">{[shot.framing, shot.camera_movement ?? shot.camera_moves?.join(", ")].filter(Boolean).join(" · ")}</div>
      </div>}
    </>
  );
}

// ---------------- inspector ----------------

function Inspector({ sel, shots, scenes, map, plan, director, project, onClose, onSelect, renderPanel, lookLabel, onLook, onOpenLibrary, onLibraryChanged, onBroll }: {
  onBroll?: (id: string) => void; onSelect?: (s: Selection) => void;
  sel: Selection; shots: Shot[]; scenes: Scene[]; map: SongMap | null; plan: Plan | null; director: boolean;
  project: LoadedProject; onClose: () => void; renderPanel: (s: Shot) => ShotTabs; lookLabel: string; onLook: () => void;
  onOpenLibrary: () => void; onLibraryChanged: () => void;
}) {
  if (sel?.kind === "shot") {
    const s = shots.find((x) => x.id === sel.id);
    if (s) return <ShotInspector shot={s} scene={scenes.find((c) => c.number === s.scene)} director={director} onClose={onClose} project={project}
                                 tabs={renderPanel(s)} lookLabel={lookLabel} onLook={onLook} onBroll={onBroll}
                                 context={onSelect ? { trail: shotTrail(s, scenes.find((c) => c.number === s.scene)), near: neighbours(shots, s.id), onSelect } : undefined} />;
  }
  if (sel?.kind === "section" && map) {
    const sec = map.sections[sel.index];
    const lines = map.lyrics.filter((l) => l.start != null && l.start >= sec.start && l.start < sec.end);
    return (
      <>
        {onSelect && <ContextBar trail={sectionTrail(map, sel.index)} onSelect={onSelect} />}
        <div className="inspector-head"><span className="t">{sec.group || sec.label}</span>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close size={18} /></button></div>
        <div className="inspector-body">
          <div className="insp-section"><div className="kv">
            <span className="k">{tr("Time")}</span><span className="v num">{fmtTime(sec.start)} – {fmtTime(sec.end)}</span>
            <span className="k">{tr("Mood")}</span><span className="v">{sec.mood}</span>
            <span className="k">{tr("Energy")}</span><span className="v"><Meter v={sec.energy} /></span>
          </div></div>
          {lines.length > 0 && <div className="insp-section"><h4>{tr("Lyrics")}</h4>{lines.map((l, i) => <p key={i} className="lyric-q">{l.text}</p>)}</div>}
        </div>
      </>
    );
  }
  return (
    <>
      <div className="inspector-head"><span className="t">{tr("Project")}</span></div>
      <div className="inspector-body">
        <div className="insp-section proj-sum">
          <div className="proj-title" title={project.project.title}>{project.project.title}</div>
          <div className="proj-facts num">{[map && `${Math.round(map.bpm)} BPM`, map && fmtTime(map.duration), map && tr("{n} sections", { n: map.sections.length }), tr("{n} shots", { n: shots.length })].filter(Boolean).join(" · ")}
            {map?.lyric_match != null ? tr(" · lyrics heard {n}%", { n: Math.round(map.lyric_match * 100) }) : ""}</div>
        </div>
        <MaterialsPanel project={project} hasPlan={!!plan} onChanged={onLibraryChanged} onOpenLibrary={onOpenLibrary} />
        <div className="insp-section look-row">
          <h4>{tr("Look")}</h4>
          <div className="file-row"><span className="name">{lookLabel}</span><button className="btn ghost small" onClick={onLook}>{tr("Change")}</button></div>
        </div>
        <Fold id="proj-frame" bare title={tr("Frame & quality")} hint={`${project.project.aspect_ratio ?? "16:9"} · ${tr(project.project.quality ?? "standard")}`}><ProjectSettingsRow project={project} /></Fold>
        {(plan?.meta?.LOGLINE || plan?.meta?.["VISUAL STYLE"] || plan?.characters?.length) ? <Fold id="proj-story" title={tr("Story and cast")} hint={plan?.characters?.length ? `${plan.characters.length} ${plan.characters.length === 1 ? "person" : "people"}` : undefined}>
          <div className="insp-section">
            {plan?.meta?.LOGLINE && <p className="prose"><b style={{ color: "var(--frost)" }}>{tr("Story.")}</b> {plan.meta.LOGLINE}</p>}
            {plan?.meta?.["VISUAL STYLE"] && <p className="prose"><b style={{ color: "var(--frost)" }}>{tr("Visual style.")}</b> {plan.meta["VISUAL STYLE"]}</p>}
            {plan?.characters?.map((c) => <p key={c.name} className="prose"><b style={{ color: "var(--frost)" }}>{c.name}</b>: {c.archetype}</p>)}
          </div></Fold> : null}
        {director && scenes.some((s) => s.director_note) && <Fold id="proj-notes" title={tr("Director notes")} hint={tr("{n} scenes", { n: scenes.filter((s) => s.director_note).length })}>
          <div className="insp-section">{scenes.filter((s) => s.director_note).map((s) => <p key={s.number} className="prose" style={{ marginBottom: 8 }}>
            <b style={{ color: "var(--frost)" }}>{tr("Scene {number}.", { number: s.number })}</b> {s.director_note}</p>)}</div></Fold>}
      </div>
    </>
  );
}

type Tab = "shot" | "keyframe" | "frames" | "video";
type Badge = "" | "ok" | "busy" | "bad";
export type ShotTabs = {
  badges: { keyframe: Badge; frames: Badge; video: Badge; media: Badge };
  shot: React.ReactNode; media: React.ReactNode;
  styleChanged?: boolean;       // a take of this shot was made in another look than the video's current one
  ownLook?: string;             // the name of the look this one shot has been given, if any
  keyframeStyleChanged?: boolean;   // the approved keyframe was made in another look than the shot has now
  keyframe: (go: (t: Tab) => void) => React.ReactNode; frames: (go: (t: Tab) => void) => React.ReactNode; video: (go: (t: Tab) => void) => React.ReactNode;
};
const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "shot", label: tr("Shot"), icon: <I.Camera size={16} /> },
  { id: "keyframe", label: tr("Keyframe"), icon: <I.ImageIcon size={16} /> },
  { id: "frames", label: tr("Compose"), icon: <I.Wand size={16} /> },
  { id: "video", label: tr("Video"), icon: <I.Clapper size={16} /> },
];
const TAB_KEY = "pf-inspector-tab";
const storedTab = (): Tab => { try { const t = localStorage.getItem(TAB_KEY); return TABS.some((x) => x.id === t) ? (t as Tab) : "keyframe"; } catch { return "keyframe"; } };

/** The line above the inspector that says where you are (Project › Scene › Shot), takes you back to the project page, and steps to the shot before or after. */
export function ContextBar({ trail, near, onSelect }: { trail: Crumb[]; near?: { prev: string | null; next: string | null; at: number; of: number }; onSelect: (s: Selection) => void }) {
  return (
    <nav className="ctx-bar" aria-label={tr("Selection location")}>
      <ol>{trail.map((c, i) => <li key={i} aria-current={i === trail.length - 1 ? "location" : undefined}>
        {c.go ? <button className="link" onClick={() => onSelect(null)} title={tr("Back to the project page")}>{c.label}</button> : <span>{c.label}</span>}</li>)}</ol>
      {near && <span className="ctx-step">
        <button className="icon-btn" disabled={!near.prev} onClick={() => near.prev && onSelect({ kind: "shot", id: near.prev })} aria-label={tr("Previous shot")} title={tr("Previous shot")}><I.ArrowLeft size={14} /></button>
        <span className="num" aria-label={tr("Shot {at} of {of}", { at: near.at, of: near.of })}>{near.at}/{near.of}</span>
        <button className="icon-btn" disabled={!near.next} onClick={() => near.next && onSelect({ kind: "shot", id: near.next })} aria-label={tr("Next shot")} title={tr("Next shot")}><I.ArrowRight size={14} /></button></span>}
    </nav>
  );
}

export function ShotInspector({ shot: s, scene, director, onClose, tabs, project, lookLabel, onLook, onBroll, context }: {
  context?: { trail: Crumb[]; near: { prev: string | null; next: string | null; at: number; of: number }; onSelect: (s: Selection) => void };
  shot: Shot; scene?: Scene; director: boolean; onClose: () => void; tabs: ShotTabs; project: LoadedProject; lookLabel?: string; onLook?: () => void; onBroll?: (id: string) => void;
}) {
  const [tab, setTabState] = useState<Tab>(storedTab);
  const [dockEl, setDockEl] = useState<HTMLElement | null>(null);
  const setTab = (t: Tab) => { setTabState(t); try { localStorage.setItem(TAB_KEY, t); } catch { /* remembering the tab is a convenience only */ } };
  useEffect(() => {   // the Golden Path strip can open a tab for you
    const h = (e: Event) => { const d = (e as CustomEvent).detail as string; const t = (d === "media" ? "video" : d) as Tab; if (TABS.some((x) => x.id === t)) setTab(t); };     // "media" is now a part of the Video tab
    window.addEventListener("pf-open-tab", h);
    return () => window.removeEventListener("pf-open-tab", h);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const row = (k: string, v?: string | number | null) => (v === undefined || v === null || v === "" ? null :
    <><span className="k">{k}</span><span className="v">{v}</span></>);
  return (
    <DockCtx.Provider value={{ el: dockEl, tab }}>
      {context && <ContextBar trail={context.trail} near={context.near} onSelect={context.onSelect} />}
      <div className="inspector-head"><span className="t num">{tr("Shot {id}", { id: s.id })}</span>
        {lookLabel && onLook && <button className="chip style-chip" onClick={onLook} title={tr("The video's look. Click to choose another; shots already made are not re-rendered")}>{tr("Look: {lookLabel}", { lookLabel: lookLabel })}</button>}
        <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close size={18} /></button></div>
      <div className="insp-tabs" role="tablist" aria-label={tr("Shot sections")}>
        {TABS.filter((t) => director || t.id !== "frames" || tab === "frames").map((t) => {
          const b = t.id === "shot" ? "" : tabs.badges[t.id as "keyframe" | "frames" | "video" | "media"];
          return (
            <button key={t.id} role="tab" data-tab={t.id} aria-selected={tab === t.id} className={`insp-tab ${tab === t.id ? "on" : ""}`} onClick={() => setTab(t.id)}>
              {t.icon}<span>{t.label}</span>{b ? <i className={`tab-dot ${b}`} title={b === "ok" ? tr("Done") : b === "busy" ? tr("Working") : tr("Needs a look")} /> : null}
            </button>);
        })}
      </div>
      <div className="inspector-body">
        <div hidden={tab !== "shot"}>
          <div className="insp-section" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <StateChip shot={s} />
            {onBroll && <button className="btn small" onClick={() => onBroll(s.id)} title={tr("Lay a cutaway video or picture over this shot (free: nothing is rendered)")}>{tr("Add B-roll over this shot")}</button>}
          </div>
          {tabs.keyframeStyleChanged && <div className="flag"><I.Alert size={14} /><span>{tr("This shot's look changed after its keyframe was made.")}{" "}<button className="link" onClick={() => setTab("keyframe")}>{tr("Make a new keyframe")}</button>{" "}{tr("so the look applies (the price is shown first).")}</span></div>}
          {tabs.styleChanged && !tabs.keyframeStyleChanged && <div className="flag"><I.Alert size={14} /><span>{tr("The video's look changed after this shot was made. Nothing is re-rendered for you:")}{" "}<button className="link" onClick={() => setTab("video")}>{tr("make a new take")}</button>{" "}{tr("(the price is shown first) or leave it.")}</span></div>}
          {s.flags?.map((f) => <div key={f} className="flag"><I.Alert size={14} /> {f}</div>)}
          <ShotSummary shot={s} ownLook={tabs.ownLook} onLook={() => setTab("keyframe")} />
          {s.lyrics?.length ? <div className="insp-section"><h4>{tr("Lyrics under this shot")}</h4>{s.lyrics.map((l, i) => <p key={i} className="lyric-q">{l}</p>)}</div> : null}
          {tabs.shot}
          <ShotChoreo dir={project.dir} shotId={s.id} />
          {(s.performance || s.expression || s.movement) && <Fold id="shot-acting-notes" title={tr("What the Director wrote for the acting")} hint={tr("acting, expression, movement")}><div className="kv">
            {row("Acting", s.performance)}{row("Expression", s.expression)}{row("Movement", s.movement)}</div></Fold>}
          {director && <Fold id="shot-director" title={tr("Director's notes and source")} hint={tr("set, wardrobe, prompt, scene notes")}>
            {(s.environment || s.wardrobe || s.continuity) && <div className="insp-section"><h4>{tr("Set & continuity")}</h4><div className="kv">
              {row("Set", s.environment)}{row("Wardrobe", s.wardrobe)}{row("Continuity", s.continuity)}{row("Sync", s.sync_event)}</div></div>}
            {s.visual_prompt && <div className="insp-section"><h4>{tr("Visual description")}</h4><p className="prose">{s.visual_prompt}</p></div>}
            {s.dropped_beats?.length ? <div className="insp-section"><h4>{tr("Dropped beats")}</h4><ul className="beats">{s.dropped_beats.map((b, i) => <li key={i}>{b}</li>)}</ul></div> : null}
            <div className="insp-section"><h4>{tr("Script source")}</h4><p className="prose num">{s.source_shots.join(", ")}</p></div>
            {scene && <div className="insp-section"><h4>{tr("Scene notes")}</h4><div className="kv">
              {Object.entries(scene.notes).map(([k, v]) => <Fragment key={k}><span className="k">{k.split("/")[0].toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</span><span className="v">{v}</span></Fragment>)}</div></div>}
          </Fold>}
          {!director && <p className="prose" style={{ fontSize: 12.5, color: "var(--smoke)" }}>{tr("Switch to Director Mode to see the set, wardrobe, continuity and every scene note.")}</p>}
        </div>
        <div hidden={tab !== "keyframe"}>{tabs.keyframe(setTab)}</div>
        <div hidden={tab !== "frames"}>{tabs.frames(setTab)}</div>
        <div hidden={tab !== "video"}>{tabs.video(setTab)}
          <Fold id="own-media" bare title={tr("Your own picture or clip")} hint={tabs.badges.media === "ok" ? tr("in use") : tr("instead of generating one")}>{tabs.media}</Fold></div>
      </div>
      <div className="insp-dock" ref={setDockEl} />
    </DockCtx.Provider>
  );
}

const Meter = ({ v }: { v: number }) => <span className="meter" aria-label={tr("{v} of 10", { v: v })}>{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < v ? "on" : ""} />)}</span>;

// ---------------- timeline ----------------

/**
 * The inspector's width: what it was dragged to, but never more than about a third of the window. It comes from the window alone, never from whether the top bar is folded: folding
 * changes the bar's room, so a panel that narrowed with it made the two take turns for ever (the screen flickered on windows of about 1320 to 1500 px).
 */
export const inspectorWidth = (chosen: number) => `min(${chosen}px, max(300px, calc(31vw - 38px)))`;

/** True while the window is narrower than `px`: the Studio folds its secondary buttons into a menu then, instead of letting the top bar run under the inspector. */
function useNarrow(px: number): boolean {
  const q = `(max-width: ${px}px)`;
  const [n, setN] = useState(() => !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setN(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [q]);
  return n;
}

/** How tall a shot's picture is on the timeline at the least, and the height the timeline opens at: tall enough to see what each shot is. */
const CARD_MIN = 96;
const TL_MIN_SAVED = 300;                                   // an older, shorter saved height gave pictures too small to read, so it is not kept
const defaultTimelineHeight = () => Math.max(340, Math.min(480, Math.round(window.innerHeight * 0.42)));

function Timeline({ compact, onCompact, map, time, sel, flagged, dir, board, thumbs, want, layerSel, onLayerSelect, onBoardChanged, onSeek, onSelect, onOpen, onInsertShot, onSpoken, onBroll }: {
  compact: boolean; onCompact: () => void; onInsertShot?: () => void; onSpoken?: () => void; onBroll?: () => void;
  map: SongMap | null; time: number; sel: Selection; flagged: number; dir: string; board: BoardShot[];
  thumbs: Record<string, string | null>; want: (srcs: string[]) => void;
  layerSel: string | null; onLayerSelect: (id: string | null) => void; onBoardChanged: () => void;
  onSeek: (t: number) => void; onSelect: (s: Selection) => void; onOpen: (id: string) => void;
}) {
  const [laneN, setLaneN] = useState(0);
  const [spokenN, setSpokenN] = useState(0);
  const [addMenu, setAddMenu] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);
  useDismiss(addRef, addMenu, () => setAddMenu(false));
  const [addErr, setAddErr] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const wave = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(1200);
  const [left, setLeft] = useState(0);
  const dur = map?.duration ?? 0;
  // zoom: pixels per second; capped so the waveform canvas stays within browser limits
  const maxPps = Math.max(12, Math.floor(30000 / Math.max(1, dur * (window.devicePixelRatio || 1))));
  const [pps, setPpsState] = useState(() => readLayout(dir).pps ?? 24);                 // zoom and height are remembered for this project
  const setPps = (n: number) => { const v = Math.max(PPS_MIN, Math.min(PPS_MAX, n)); setPpsState(v); writeLayout(dir, { pps: v }); };
  const zoom = (f: number, anchorPx?: number) => {
    const s = scroll.current;
    const next = Math.max(6, Math.min(maxPps, Math.round(pps * f)));
    if (next === pps) return;
    const inView = s ? time * pps - s.scrollLeft : -1;                       // the buttons zoom around the playhead when it is in view, else the middle
    const ax = anchorPx ?? (s && inView >= 0 && inView <= s.clientWidth ? inView : s ? s.clientWidth / 2 : 0);
    const t = ((s?.scrollLeft ?? 0) + ax) / pps;
    setPps(next);
    requestAnimationFrame(() => { if (s) s.scrollLeft = Math.max(0, t * next - ax); });
  };
  // which tracks show: every one by default; the presets (Compact, Standard, Professional) and single tracks are remembered for this project. Compact (the button and Ctrl+Shift+J) shows the Compact set.
  const [tracks, setTracksState] = useState<TrackId[]>(() => readLayout(dir).tracks ?? [...ALL_TRACKS]);
  const [densityMenu, setDensityMenu] = useState(false);
  const [maxed, setMaxed] = useState(false);                                           // the timeline takes most of the window, until you put it back
  const densityRef = useRef<HTMLDivElement>(null);
  useDismiss(densityRef, densityMenu, () => setDensityMenu(false));
  const setTracks = (t: TrackId[]) => { setTracksState(t); writeLayout(dir, { tracks: t }); };
  const show: readonly TrackId[] = compact ? PRESETS.compact : tracks;
  const density = densityOf(show);
  const chooseDensity = (d: Exclude<Density, "custom">) => {
    if (d === "compact") { if (!compact) onCompact(); return; }
    setTracks([...PRESETS[d]]); if (compact) onCompact();
  };
  const flipTrack = (id: TrackId) => { const next = toggleTrack(show, id); if (next.length === 0) return; setTracks(next); if (compact) onCompact(); };
  const [sized, setSized] = useState(() => !!readLayout(dir).sized);                 // a height the person chose is kept, however short
  const [fullHeight, setHeight] = useState(() => { const l = readLayout(dir); return l.height && (l.sized || l.height >= TL_MIN_SAVED) ? l.height : defaultTimelineHeight(); });
  const height = compact ? COMPACT_HEIGHT : fullHeight;
  // Ctrl + wheel zooms around the pointer (native listener: React's wheel handler can't stop page zoom); plain wheel scrolls sideways
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const on = (e: WheelEvent) => {
      if (e.ctrlKey) { e.preventDefault(); zoomRef.current(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - el.getBoundingClientRect().left); }
      else if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); el.scrollLeft += e.deltaY; }
    };
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, [map]);
  const heightRef = useRef(fullHeight);
  heightRef.current = fullHeight;
  const drag = (e: React.PointerEvent) => {
    const y0 = e.clientY, h0 = height;
    if (compact) onCompact();                                                 // dragging the edge leaves compact mode
    setSized(true);
    const move = (ev: PointerEvent) => setHeight(Math.max(HEIGHT_MIN, Math.min(window.innerHeight * 0.6, h0 + (y0 - ev.clientY))));
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      writeLayout(dir, { height: Math.max(HEIGHT_MIN, Math.min(HEIGHT_MAX, Math.round(heightRef.current))), sized: true });
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const inner = Math.max(width, dur * pps);
  const x = (t: number) => t * pps;
  const addLayer = async (data: Record<string, unknown>) => {
    setAddMenu(false); setAddErr("");
    const at = Math.max(0, Math.floor(time * 10) / 10);
    try {
      const r = await api.overlays(dir, "add", { start: at, end: Math.min(dur || at + 4, at + 4), ...data });
      window.dispatchEvent(new Event("pf-overlays-changed"));
      onLayerSelect(r[r.length - 1]?.id ?? null);
    } catch (e) { setAddErr(errorText(e)); }
  };
  const addPicture = async () => {
    setAddMenu(false);
    const f = await openDialog({ filters: [{ name: tr("Picture or text sign"), extensions: ["png", "jpg", "jpeg", "webp", "svg"] }] });
    if (typeof f === "string") await addLayer({ image: f, y: 0.5, width: 0.3, anim: "zoom_in" });
  };
  const room = Math.round(window.innerHeight * 0.45);                          // the timeline never takes more than this, so the player keeps its room on a small window
  useEffect(() => { if (!compact && !sized && laneN > 0 && fullHeight < Math.min(400, room)) setHeight(Math.min(400, room)); }, [laneN > 0]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    if (scroll.current) ro.observe(scroll.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = wave.current;
    if (!c || !map) return;
    const dpr = window.devicePixelRatio || 1;
    const W = dur * pps, H = 54;
    c.width = W * dpr; c.height = H * dpr; c.style.width = `${W}px`; c.style.height = `${H}px`;
    const g = c.getContext("2d")!;
    g.scale(dpr, dpr);
    const p = map.peaks ?? [];
    const bw = W / Math.max(1, p.length);
    g.fillStyle = "rgba(232,180,92,0.5)";
    p.forEach((v, i) => { const h = Math.max(0.5, v * (H / 2 - 2)); g.fillRect(i * bw, H / 2 - h, Math.max(1, bw - 0.3), h * 2); });
    g.fillStyle = "rgba(244,247,250,0.10)";
    for (const d of map.downbeats) g.fillRect(x(d), 0, 1, H);
    g.fillStyle = "#E8B45C";
    for (const a of map.accents) g.fillRect(x(a) - 1, H - 5, 3, 3);
  }, [map, dur, pps]);

  // keep the playhead in view while playing
  useEffect(() => {
    const s = scroll.current;
    if (!s) return;
    const px = x(time);
    if (px < s.scrollLeft + 40 || px > s.scrollLeft + s.clientWidth - 80) s.scrollLeft = Math.max(0, px - s.clientWidth * 0.3);
  }, [time]);

  const clickSeek = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onSeek((e.clientX - r.left) / pps);
  };
  /** Drag on the waveform to scrub: the picture and the song follow the pointer. (A plain click still jumps there.) */
  const scrub = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const el = e.currentTarget, inner = el.closest(".tl-inner") as HTMLElement | null;
    if (!inner) return;
    try { el.setPointerCapture(e.pointerId); } catch { /* the drag still works without capture */ }
    const at = (ev: { clientX: number }) => onSeek(Math.max(0, (ev.clientX - inner.getBoundingClientRect().left) / pps));
    at(e);
    const move = (ev: PointerEvent) => at(ev);
    const up = (ev: PointerEvent) => { if (ev.type === "pointerup") at(ev); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  };

  if (!map) return <section className="timeline"><div className="tl-head">{tr("No song map yet.")}</div></section>;
  const on = new Set(show);
  const topH = stack(show, 0, 0, 0).topH;                                 // the rows above the layer lanes
  const reserve = (on.has("transitions") ? 28 : 0) + (on.has("overlays") ? Math.min(Math.max(1, laneN), 3) * LANE_H + 18 : 0);      // the transition row and up to three layer lanes fit without scrolling; more lanes scroll
  const cap = Math.round(window.innerHeight * (maxed ? 0.8 : 0.6));
  const shown = Math.max(Math.min(maxed ? cap : height, cap), compact || sized ? 0 : 34 + topH + 18 + reserve + CARD_MIN);      // unless the person chose a height, never so short that the shot pictures are slivers
  const cardH = Math.max(compact || sized ? 40 : CARD_MIN, shown - 34 - topH - 18 - reserve);
  // top to bottom: sections, waveform, lyrics, the layer lanes (overlay tracks sit above the video, as in an editor), the shots, the transition handles
  const spokenH = spokenN ? spokenN * SPOKEN_ROW_H + 6 : 0;                         // one row per speaker, under the lyrics
  const st = stack(show, spokenH, Math.max(1, laneN) * LANE_H + 10, cardH);
  const laneTop = st.overlays, shotsTop = st.shots, transTop = st.transitions;
  return (
    <section className="timeline" aria-label={tr("Timeline")} style={{ height: shown, ["--card-h" as string]: `${cardH}px` }}>
      <div className="tl-resize" onPointerDown={drag} title={tr("Drag to resize")} />
      <div className="tl-head">
        <span title={tr("The song's sections, its waveform and the lyrics, with your shots under them. Gold is the music, blue is the playhead.")}>{tr("Song Map")}</span>
        <div style={{ flex: 1 }} />
        {flagged > 0 && <span style={{ color: "var(--warning)", display: "flex", gap: 6, alignItems: "center" }}><I.Alert size={14} /> {flagged}{" "}{tr("shots may need attention")}</span>}
        {onBroll && <button className="btn small" onClick={onBroll} title={tr("Cutaway shots laid over the film: describe one, make its picture and video, and drop it at the playhead")}>{tr("B-roll")}</button>}
        <div className="tl-add" ref={addRef}>
          <button className="btn small" onClick={() => setAddMenu((v) => !v)} aria-expanded={addMenu} aria-haspopup="menu" title={tr("Add something at the playhead: a shot, text, a picture, an icon or a shape")}>{tr("+ Add ▾")}</button>
          {addMenu && <div className="tl-add-menu" role="menu">
            {onInsertShot && <button role="menuitem" onClick={() => { setAddMenu(false); onInsertShot(); }} title={tr("A text card, a picture, a clip or a generated shot")}>{tr("Shot…")}</button>}
            {onSpoken && <button role="menuitem" onClick={() => { setAddMenu(false); onSpoken(); }} title={tr("Someone speaks, or a narrator: written here, voiced once, laid over the song at the playhead")}>{tr("Spoken line…")}</button>}
            {onBroll && <button role="menuitem" onClick={() => { setAddMenu(false); onBroll(); }} title={tr("A cutaway shot laid over the film at the playhead")}>{tr("B-roll…")}</button>}
            <div className="menu-h" role="presentation">{tr("On top of the video")}</div>
            <button role="menuitem" onClick={() => addLayer({ kind: "text", text: tr("Your text"), y: 0.5, anim: "rise" })}>{tr("Text")}</button>
            <button role="menuitem" onClick={addPicture}>{tr("Picture…")}</button>
            <button role="menuitem" onClick={() => addLayer({ kind: "icon", icon: "star", x: 0.5, y: 0.5, width: 0.12, color: "#ffd166", anim: "zoom_in" })}>{tr("Icon")}</button>
            <button role="menuitem" onClick={() => addLayer({ kind: "shape", shape: "rounded", x: 0.5, y: 0.5, width: 0.25, height: 0.25, color: "#ffd166", anim: "fade" })}>{tr("Shape")}</button>
            <button role="menuitem" onClick={() => addLayer({ kind: "fill", color: "#000000", opacity: 0.4, anim: "fade" })}>{tr("Colour tint")}</button>
          </div>}
          {addErr && <span role="alert" style={{ color: "var(--warning)", marginLeft: 8 }}>{addErr}</span>}
        </div>
        <div className="zoom" role="group" aria-label={tr("Zoom")}>
          <button className="icon-btn" onClick={() => zoom(1 / 1.5)} aria-label={tr("Zoom out")} title={tr("Zoom out (Ctrl + scroll)")}>−</button>
          <button className="btn ghost small" onClick={() => { const s = scroll.current; if (s && dur) setPps(Math.floor(s.clientWidth / dur)); }}>{tr("Fit")}</button>
          <button className="icon-btn" onClick={() => zoom(1.5)} aria-label={tr("Zoom in")} title={tr("Zoom in (Ctrl + scroll)")}>+</button>
          <div className="tl-density" ref={densityRef}>
            <button className="btn ghost small" onClick={() => setDensityMenu((v) => !v)} aria-expanded={densityMenu} aria-haspopup="menu" title={tr("Which tracks the timeline shows (Compact: Ctrl+Shift+J)")}>{density === "custom" ? tr("Custom") : density[0].toUpperCase() + density.slice(1)} ▾</button>
            {densityMenu && <div className="tl-add-menu tl-density-menu" role="menu" aria-label={tr("Timeline density")}>
              {(Object.keys(PRESETS) as Exclude<Density, "custom">[]).map((d) => <button key={d} role="menuitemradio" aria-checked={density === d} onClick={() => { chooseDensity(d); setDensityMenu(false); }}>
                <b>{d[0].toUpperCase() + d.slice(1)}</b><small>{DENSITY_NOTE[d]}</small></button>)}
              <div className="menu-h" role="presentation">{tr("Tracks")}</div>
              {TRACKS.map(([id, name]) => <button key={id} role="menuitemcheckbox" aria-checked={show.includes(id)} onClick={() => flipTrack(id)}>{show.includes(id) ? "✓ " : "\u2003"}{name}</button>)}
            </div>}
          </div>
          <button className={`btn ghost small ${maxed ? "on" : ""}`} onClick={() => setMaxed((v) => !v)} aria-pressed={maxed} title={maxed ? tr("Put the timeline back") : tr("Give the timeline most of the window")}>{maxed ? tr("Restore") : tr("Maximize")}</button>
        </div>
      </div>
      <div className="tl-scroll" ref={scroll} tabIndex={0} role="region" aria-label={tr("Timeline tracks (arrow keys scroll)")} onScroll={(e) => setLeft((e.currentTarget as HTMLElement).scrollLeft)}>
        <div className="tl-inner" style={{ width: inner, height: Math.max(st.shotsH, 0) }} onClick={clickSeek}>
          {on.has("sections") && <div className="tl-sections" style={{ top: st.sections }}>
            {map.sections.map((s, i) => (
              <div key={i} className="tl-section" style={{ left: x(s.start), width: x(s.end - s.start) - 2 }}
                   onClick={(e) => { e.stopPropagation(); onSelect({ kind: "section", index: i }); onSeek(s.start); }}>
                {(s.group && s.group.length > 2 ? s.group : s.label).toUpperCase()}</div>
            ))}
          </div>}
          <canvas className="tl-wave" ref={wave} onPointerDown={scrub} title={tr("Drag to scrub")} style={{ top: st.music, display: on.has("music") ? undefined : "none" }} />
          {on.has("lyrics") && <div className="tl-lyrics" style={{ top: st.lyrics }}>
            {map.lyrics.filter((l) => l.start != null && x(l.end ?? l.start!) >= left - 200 && x(l.start!) <= left + width + 200).map((l, i) => (
              <div key={i} className="tl-lyric" title={l.text} style={{ left: x(l.start!), width: Math.max(18, x((l.end ?? l.start!) - l.start!)) }}>{l.text}</div>
            ))}
          </div>}
          {on.has("spoken") && <SpokenLanes dir={dir} pps={pps} top={st.spoken} onCount={setSpokenN} onOpen={() => onSpoken?.()} onSeek={onSeek} />}
          <div className="tl-shots" style={{ top: shotsTop }}>
            <StoryCards dir={dir} shots={board} pps={pps} view={[left, left + width]} selected={sel?.kind === "shot" ? sel.id : null}
                        thumbs={thumbs} want={want} onOpen={onOpen} onSelect={(id) => onSelect({ kind: "shot", id })} />
          </div>
          {on.has("transitions") && <TransitionHandles dir={dir} shots={board} pps={pps} top={transTop} onChanged={onBoardChanged} />}
          {on.has("overlays") && <LayerLanes dir={dir} pps={pps} duration={dur} selected={layerSel} onSelect={onLayerSelect} top={laneTop} onCount={setLaneN} time={time} onSeek={onSeek}
                      snap={snapPoints({ downbeats: map.downbeats, lyrics: map.lyrics, shots: board, playhead: time })} />}
          <div className="playhead" style={{ left: x(time) }} />
        </div>
      </div>
    </section>
  );
}

/** Aspect, quality and lip-sync for every render in the project. Changes apply to new takes. */
function ProjectSettingsRow({ project }: { project: LoadedProject }) {
  const [s, setS] = useState({
    aspect_ratio: project.project.aspect_ratio ?? "16:9", quality: project.project.quality ?? "standard",
    lip_sync: project.project.lip_sync ?? "auto",
    vocalist: (project.project as { vocalist?: string }).vocalist ?? "onscreen",
    keyframe_remake: project.project.keyframe_remake ?? "auto",
  });
  const [err, setErr] = useState("");
  const change = async (k: keyof typeof s, v: string) => {
    const next = { ...s, [k]: v };
    setS(next); setErr("");
    try { if (k === "aspect_ratio" || k === "quality") await saveFrame(project.dir, k, v); else if (k === "vocalist") await api.setProjectSettings(project.dir, { vocalist: v as "onscreen" | "offscreen" }); else if (k === "keyframe_remake") await api.setProjectSettings(project.dir, { keyframe_remake: v as "auto" | "off" }); else await api.setProjectSettings(project.dir, { lip_sync: v as "auto" | "closeups" | "off" }); } catch (e) { setErr(errorText(e)); }
  };
  return (
    <div className="insp-section">
      <h4>{tr("Frame & quality")}</h4>
      <div className="kv settings-kv">
        <span className="k">{tr("Aspect")}</span>
        <select className="text-input" value={s.aspect_ratio} onChange={(e) => change("aspect_ratio", e.target.value)}>
          {ASPECTS.map(([v, l]) => <option key={v} value={v}>{v} · {l}</option>)}
        </select>
        <span className="k">{tr("Quality")}</span>
        <select className="text-input" value={s.quality} onChange={(e) => change("quality", e.target.value)}>
          {QUALITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <span className="k">{tr("Lip-sync")}</span>
        <select className="text-input" value={s.lip_sync} onChange={(e) => change("lip_sync", e.target.value)}>
          <option value="auto">{tr("Auto · singing shots follow the vocal")}</option>
          <option value="closeups">{tr("Close-ups get a dedicated lip-sync pass")}</option>
          <option value="off">{tr("Off")}</option>
        </select>
        <span className="k">{tr("Who sings")}</span>
        <select className="text-input" value={s.vocalist} onChange={(e) => change("vocalist", e.target.value)} aria-label={tr("Who sings the vocal")}>
          <option value="onscreen">{tr("The people on screen (the lead, in medium shots and closer)")}</option>
          <option value="offscreen">{tr("A narrator or voice-over: nobody on screen sings")}</option>
        </select>
        <span className="k">{tr("Failed keyframe")}</span>
        <select className="text-input" value={s.keyframe_remake} onChange={(e) => change("keyframe_remake", e.target.value)} aria-label={tr("When a keyframe fails its check")}>
          <option value="auto">{tr("Make it again once (billed again)")}</option>
          <option value="off">{tr("Keep it and tell me")}</option>
        </select>
      </div>
      <p className="dim" style={{ marginTop: 6 }}>{tr("Applies to new takes. Each model uses its closest supported option.")}</p>
      {err && <div className="error-text">{err}</div>}
    </div>
  );
}
