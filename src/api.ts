import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { hwExportOn } from "./lightmode";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type Section = { start: number; end: number; label: string; group: string; energy: number; mood: string };
export type LyricLine = { section: string; text: string; start: number | null; end: number | null };
export type SongMap = {
  duration: number; bpm: number; beats: number[]; downbeats: number[];
  energy_curve: [number, number][]; accents: number[]; sections: Section[];
  lyrics: LyricLine[]; lyric_match: number | null; peaks: number[]; analyzer: string;
};

/** A shot as shown in the studio: planned (script import) or directed (Director Engine). */
export type Shot = {
  id: string; scene: number; number: number; start: number; end: number;
  beats: string[]; source_shots: string[]; performers: string[];
  framing: string; state: string; renderer: string;
  description?: string; camera_moves?: string[]; lyrics?: string[]; section?: string;
  flags?: string[]; sync_accents?: number[];
  // directed-only
  purpose?: string; emotion?: string; performance_intensity?: number; performance?: string;
  expression?: string; movement?: string; lens?: string; camera_movement?: string; camera_energy?: string;
  lighting?: string; environment?: string; wardrobe?: string; continuity?: string; sync_event?: string;
  visual_prompt?: string; dropped_beats?: string[]; revised?: number;
};
export type Scene = {
  number: number; heading: string; start: number; end: number; notes: Record<string, string>;
  fields?: Record<string, string>; characters?: string[]; shots: Shot[];
  director_note?: string; issues?: string[];
};
export type Character = { name: string; archetype: string; appearance: string; motivation: string; acting_notes: string };
export type Plan = { meta: Record<string, string>; characters: Character[]; scenes: Scene[]; model?: string };

export type ProjectSummary = { dir: string; title: string; state: string; modified: number; song: string; art?: string | null; onboarding?: { stage: string } };
export type LoadedProject = {
  dir: string;
  project: { title: string; state: string; song: string; lyrics?: string; script?: string; aspect_ratio?: string; artist?: string; look?: Look | string;
    quality?: ProjectSettings["quality"]; lip_sync?: ProjectSettings["lip_sync"]; keyframe_remake?: ProjectSettings["keyframe_remake"]; onboarding?: Onboarding; source_song?: string };
  song_path: string | null;
  song_map: SongMap | null;
  production: Plan | null;
  directed: Plan | null;
  jobs: Job[];
  doc?: string | null;
  keyframes?: Record<string, Record<string, string>>;
  concepts?: { concepts: Concept[]; model?: string } | null;
  treatment?: { concept: Concept; notes?: string } | null;
};
export type Concept = {
  title: string; premise: string; mood: string; performance_approach: string; cinematic_style: string; palette: string[];
  environment: string; wardrobe: string; movement: string; narrative_level: "performance" | "hybrid" | "narrative";
  hero_frame: string; suggested_look: string;
};
export type JobState = "queued" | "submitting" | "submitted" | "ready" | "failed" | "uncertain" | "dismissed";
export type Job = {
  id: string; shot_id: string; plan: string; provider: "fal" | "kie" | "google"; model: string; state: JobState; kind?: "video" | "image" | "lipsync" | "asset"; source_job?: string | null;
  overrides: Record<string, unknown>; payload?: Record<string, unknown>; provider_job_id: string | null;
  output: string | null; error: string | null; cost: number | null; cost_unit?: string | null;
  /** While a waiting job is prepared: what the renderer is doing with it. `t` is its last heartbeat (seconds). */
  sending?: { stage: "preparing" | "shrinking" | "uploading"; name?: string | null; pct?: number | null; since: number; t: number } | null;
  created: number; updated: number; attempts: number; shot_start: number; shot_end: number; look?: string;
  fix_notes?: string[]; review?: Review; error_kind?: string; restyle?: { source: string; resolution: string; prompt: string; seconds: number; max_usd: number };
  extend_of?: string; extension_part?: string; end_frame?: string | null; submitted?: number; detail?: string | null; progress?: number | null; estimate_usd?: number | null; asset_name?: string; retry_note?: string; retried_as?: string | null; retry_of?: string; auto_retried?: boolean;
  still_check?: { ok: boolean | null; problems?: { kind: string; severity?: "minor" | "major"; detail: string }[]; fix?: string; error?: string; model?: string };
};
export type ProjectSettings = { aspect_ratio: string; quality: "draft" | "standard" | "high" | "max"; lip_sync: "auto" | "closeups" | "off"; lip_sync_mode: "first_frame" | "audio_first" | "auto"; vocalist: "onscreen" | "offscreen"; sing_shot: { id: string; value: "auto" | "on" | "off" | "silent" }; title: string; keyframe_remake: "auto" | "off" };
export type LastFilm = { path: string; name: string; made_at: number };
export type Estimate = { provider: string; model: string; shots: number; usd: number | null; usd_known: number;
  unknown: number; basis: string; kie_credits?: number; kie_credits_est?: number; kie_usd_est?: number; lipsync_shots?: number; unheard_shots?: string[];
  lip_notes?: string[];
  native_shots?: number; native_note?: string; rough_note?: string; native_blocked?: string[]; native_crowded?: string[];
  paid_s?: number; used_s?: number; wasted_s?: number; wasted_pct?: number; wasted_usd?: number; waste_note?: string; longer_than_shot_count?: number };
export type ReviewIssue = { kind: string; severity: "minor" | "major"; detail: string; fix: string; at_s?: number; constraint?: string; sure?: "high" | "medium" | "low" };
export type Checked = "passed" | "findings" | "unable" | "not_run";
export type Review = {
  reviewed: boolean; status?: "good" | "minor" | "needs_attention" | "unchecked"; summary?: string; issues?: ReviewIssue[];
  fixes?: string[]; visual?: { model: string; frames_at?: number[] } | null; visual_error?: string; coverage?: { technical: Checked; visual: Checked; performance: Checked }; accepted?: boolean; error?: string;
};
export type ManifestInput = {
  name: string; type: string; items: string | null; enum: (string | number)[] | null; default: unknown; max_length?: number | null;
  minimum: number | null; maximum: number | null; max_items: number | null; description: string; required: boolean;
};
export type Manifest = {
  provider: string; model: string; title: string; category: string; inputs: ManifestInput[];
  roles: Record<string, string>; ref_syntax: string | null;
};
export type CatalogItem = { provider: string; model: string; title: string; category: string; sees?: boolean; text?: boolean; rec?: number | null; fresh?: boolean; video?: boolean };
/** What Simple Mode renders with unless the person asks for more: Kling, close to Seedance 2 at about a third of the price per shot. */
export const AUTO_MODEL: Record<string, string> = {
  fal: "fal-ai/kling-video/v3/turbo/pro/image-to-video",
  kie: "kling-2.6/image-to-video",
  google: "veo-3.1-fast-generate-preview",
};
/** What Simple Mode offers on request: Seedance 2, the most capable and about three times the price per shot. */
export const PREMIUM_MODEL: Record<string, string> = {
  fal: "bytedance/seedance-2.0/reference-to-video",
  kie: "bytedance/seedance-2",
};
export const AUTO_LIPSYNC_MODEL: Record<string, string> = { fal: "fal-ai/sync-lipsync/v3", kie: "volcengine/video-to-video-lip-sync" };
export const AUTO_IMAGE_MODEL: Record<string, string> = {
  openai: "gpt-image-2.5-flare",
  fal: "fal-ai/nano-banana/edit",
  kie: "google/nano-banana-edit",
  google: "gemini-3.1-flash-image",
};
/** A character sheet needs a larger picture and a model that will really change the body, not copy the old sheet. */
export const AUTO_SHEET_MODEL: Record<string, string> = { ...AUTO_IMAGE_MODEL, kie: "nano-banana-pro", fal: "fal-ai/nano-banana-pro/edit" };

export type Style = { id: string; name: string; group: string; description: string; prompt: string; avoid: string; fit?: string };
export type LookStrength = "subtle" | "standard" | "strict";
export type Look = { style: string; notes?: string; prompt?: string; avoid?: string; strength?: LookStrength; skin?: "on" | "off"; [more: string]: unknown };
export type WatchPlan = { recipient: string; model: string; start: number; end: number; seconds: number; usd: number; code: string; total: number; max_seconds: number; sends: string; keeps: string; changes: string };
export type WatchFinding = { id: string; start: number; end: number; level: "fix" | "look" | "note"; kind: string; kind_label: string; title: string; detail: string; shots: string[] };
export type WatchResult = { summary: string; findings: WatchFinding[]; start?: number; end?: number; model?: string; recipient?: string; usd_estimate?: number; at: string | null };
export type LookCheck = { look: { id: string; name: string; family: "real" | "unsure" | "stylised" }; strength: LookStrength;
  items: { id: string; name: string; kind: string; picture: string; state: "match" | "other" | "unrecorded" | "yours" | "free" }[];
  counts: Record<"match" | "other" | "unrecorded" | "yours", number>; flagged_shots: string[]; redraw: string[]; lead: string | null; advice: string };

export type GuardFinding = { level: "info" | "warn" | "error"; code: string; shot: string | null; message: string; fix?: string; unused_s?: number; frozen_s?: number };
export type GuardLevel = "ok" | "info" | "warn" | "error";
/** How a shot uses its take: from the start (the default), to the end, from a chosen second, or by playing the whole usable part faster or slower. */
export type FitChoice = { mode: "head" | "tail" | "window" | "speed"; in_s?: number; speed?: number };
export type FitPlan = { mode: string; in_s: number; speed: number; used_s: number; unused_s: number; frozen_s: number };
export type FitRow = { shot: string; scene: string | null; start: number; end: number; slot_s: number; approved: boolean; locked: boolean; fit: FitChoice | null; plan: FitPlan | null; leftover_s: number; flags: string[];
  take: { id: string; output: string; model?: string; provider?: string; kind: string; seconds: number } | null };
export type FitSummary = { shots: number; with_take: number; no_take: number; unused_shots: number; unused_s: number; frozen_shots: number; frozen_s: number; not_approved: number; unreadable: number };
export type CheckItem = { id: string; kind: string; level: "fix" | "look" | "note"; title: string; detail: string; shots: string[]; more: number; open?: "integrity" | "voices" | "frames" | "dance" | "export" | "supervisor" | "review" | "review_cut" | "queue" | "project" | "shots" | "keyframes"; label?: string };
export type Checkup = { items: CheckItem[]; summary: { fix: number; look: number; note: number }; ran: { name: string; ok: boolean; found?: number; error?: string }[]; clean: boolean };
export type DanceTradition = { id: string; name: string; region: string; bpm: [number, number]; feel: string; note: string; moves: number };
export type DanceMove = { id: string; name: string; tradition: string; bpm: [number, number]; energy: number; counts: string; start_pose: string; motion: string; end_pose: string; note: string; tags: string[];
  confidence: "known" | "draft" | "yours"; restricted: boolean; mode: "solo" | "group" | "both"; custom?: boolean };
export type VoiceLine = { index: number; section: string; text: string; start: number | null; end: number | null; singers: string[]; mode: string; guess?: { mode: string; steady: number; sure: boolean; voice?: number; hz?: number } | null };
export type LinePeaks = { source: "voice" | "song"; audio: string; bars: Record<string, number[]> };
export type VoiceGroups = { separable: boolean; semitones: number; groups: { id: number; hz: number; lines: number }[] };
export type VoiceList = { lines: VoiceLine[]; cast: string[]; modes: string[]; tagged: number; has_vocals: boolean; changed?: number; guessed?: number; voices?: VoiceGroups };
export type FoundModel = { provider: "kie" | "fal"; model: string; title: string; family: string; label: string; new: boolean; known: boolean; price_usd: number | null; cheap: boolean; flagship?: boolean; newer?: boolean };
export type Discovery = { cloud: FoundModel[]; local: { reachable: boolean; installed: { file: string; family: string; ready: boolean }[]; advice: string }; notes: string[]; new: number; newer?: number; cheap: number; checked: number; cheap_usd: number };
export type LipMeasure = { shot: string; r: number | null; confident: boolean; lag_s: number | null; suggest: number; note: string };
export type GuideTip = { id: "voices" | "dance" | "check"; open: string; label: string; text: string };
export type FinishMode = { usd: number | null; free: boolean; approx: boolean; label: string; reason: string };
export type FinishEstimate = { shots: number; keyframes: number; modes: Record<string, FinishMode> };
export type PrepareResult = { ok: boolean; steps: { step: string; ok: boolean; note: string; skipped?: boolean }[] };
export type ScriptPreview = { ok: boolean; format?: "strict" | "flexible"; reason: string; example: string; shots: number; numbered_shots?: number; characters?: string[]; info?: string[];
  found: { scene_headings: number; sluglines: number; numbered_shots: number; camera_notes: number; time_ranges: number; characters: number };
  scenes: { number: number; heading: string; shots: number; numbered: number; hint: [number, number] | null; first: string }[];
  planned: { shots: number; per_scene: number[]; merged: number; starts: number[]; ends: number } | null };
export type IntegrityIssue = { kind: string; text: string };
export type IntegrityRow = { shot: string; scene: string | null; intended_s: number; take_s: number | null; used_s: number | null; left_out_s: number | null; held_s: number | null; model: string | null; actions: number | null; issues: IntegrityIssue[] };
export type IntegrityTable = { shots: IntegrityRow[]; with_issues: number; intended_s: number };
export type IntegrityCoverage = { shots: { shot: string; scene: number | null; actions: number; seconds: number; per_action: number | null; issues: IntegrityIssue[]; repairs: ("start_end" | "split")[] }[]; flagged: number };
export type ArtMode = "live" | "anime" | "cartoon" | "3d";
export type ArtChoice = { mode: ArtMode; look: string | null; words: string; name: string };
export type FeelSettings = { personality: string; cadence: 1 | 2 | 3; squash: number; anticipation: number; overshoot: number; smear: number; comic_pause: number; face: number };
export type FeelOptions = { levels: string[]; controls: { id: keyof FeelSettings; name: string; words: string[] }[]; personalities: Record<string, Omit<FeelSettings, "personality">>; cadences: Record<string, string>; cycles: { name: string; kind: "walk" | "dance"; words: string }[] };
export type FeelState = { feel: FeelSettings | null; cycles: Record<string, string> };
export type ArtOptions = { modes: { id: ArtMode; name: string }[]; looks: Record<string, { n: number; name: string; words: string }[]> };
export type StyleBibleRead = { style: { id: string; name: string; prompt: string }; styles: { id: string; name: string; group: string; description: string }[]; bible: Record<string, string>; scenes: { scene: number; heading: string; style: string | null }[]; shots: Record<string, string>; precedence: string[]; line: string; impact: { style: string; keyframes: number; takes: number; shots: string[] }; characters_added?: string[]; characters_skipped?: string[] };
export type InstrumentInsert = { state: "suggested" | "added" | "rejected"; player: string | null; players: string[]; length: number; prompt: string; frame: string | null };
export type InstrumentsRead = { declared: { name: string; from?: number | null; to?: number | null; player?: string }[]; to_confirm: string[]; heard: string[]; listened: boolean;
  shots: { shot: string; scene: number; start: number; end: number; instrument: string; cue: string; reason: string; applied: boolean; source: "declared" | "heard"; level: number | null; insert: InstrumentInsert | null }[];
  unnamed: { shot: string; start: number; end: number; level: number }[]; name_candidates: string[]; skipped: { shot: string; why: string }[]; applied_now?: number; added_frame?: string };
export type AdvisorModel = { label: string; provider: string; model: string; tier: string; verified: boolean; key: boolean; price_usd: number | null; price_basis: string };
export type AdvisorRead = { generated_at: string; budget_usd: number | null; retry_rate: Record<string, number>; basis: Record<string, string>; plans: Record<string, {
  label: string; video_usd: number; keyframe_usd: number; retries_usd: number; total_usd: number; per_scene: Record<string, number>; image_model: { label: string; provider: string; model: string; price_usd: number | null; price_basis: string } | null;
  models_used: Record<string, number>; unmet: { shot: string; needs: string[]; why: string }[]; reused: number; keys_missing: string[]; notes: string[]; over_budget: boolean;
  shots: { shot: string; scene: number; kinds: string[]; model: AdvisorModel | null; usd: number; reused: boolean; unmet: string[]; why: string }[] }> };
export type SceneReading = { scene: number; heading: string; start: number; end: number; mode: string; auto_mode: string; overridden: boolean; dominant: string; secondary: string; motivation: string; subtext: string;
  tension: number; vulnerability: number; energy: number; dance: boolean | null; intensity: number; why: string[]; section?: string };
export type DanceRef = { file: string; note: string; added: number };
export type SongPreset = { id: string; name: string; style: string; avoid: string; prompt: string; bpm: number };
export type DancePlanResult = { signature: { id: string; name: string }; shots: number; skipped?: number; end_poses: number; moves_used: number; seconds_per_8_count: number };
export type AgentConnect = { python: string; engine: string; project: string; ready: boolean; desktop_config: string; http_command: string };
export type AgentProposal = { id: string; tool: string; args: { shots?: string[]; shot?: string; style?: string; scene?: number; fit?: FitChoice; take_id?: string; provider?: string; model?: string; kind?: "video" | "image" }; reason: string; status: "pending" | "applied" | "rejected" | "stale"; actor: string; created: number; says?: string; cost?: { usd: number | null; shots: number; provider: string; model?: string } };
export type PacingShot = { shot: string; scene: number | null; start: number; seconds: number; beats: string[]; budget: number; fits: boolean; needs_s: number; take_seconds: number | null; issues: string[];
  advice?: { focus_beat: number; focus_text: string; or_lengthen_to_s: number; message: string } };
export type EditStyle = { id: string; label: string; blurb: string };
export type EditPassItem = { id: string; group: "cuts" | "transitions" | "footage" | "colour"; shots: string[]; what: string; why: string; before: string; after: string };
export type EditPassPlan = { id: string; style: string; label: string; items: EditPassItem[]; needs: { kind: string; title: string; shots: string[]; open: string | null }[]; scenes: number[];
  numbers: { cuts_on_beat: { before: number | null; after: number | null }; footage_left_out_s: { before: number; after: number }; transition_kinds: { before: number; after: number } } };
export type PacingReport = { shots: PacingShot[]; summary: { shots: number; too_many_beats: number; clip_longer: number; short: number } };
export type VersionInfo = { id: string; name: string; at: number; auto: boolean; files: number };
export type VersionDiff = { a: string; b: string; count: number; same: boolean; changes: { shot: string | null; what: string; a: string; b: string }[] };
export type ReviewFinding = { id: string; kind: string; level: "warn" | "info"; title: string; detail: string; shots: string[]; proposal?: { tool: string; args: Record<string, unknown>; label: string } };
export type DirectorsReview = { findings: ReviewFinding[]; summary: { shots: number; findings: number; with_fix: number; warnings: number } };
export type SoundLanes = { duration: number; bpm: number | null; wave: number[]; beats: number[]; downbeats: number[]; own_sound_shots: number;
  sections: { start: number; end: number; label: string | null; energy: number | null }[]; words: { start: number; end: number; text: string }[];
  shots: { shot: string; start: number; end: number; take: boolean; own_sound: boolean | null; own_gain: number | null }[];
  layers: { id: string; kind: string; label: string; start: number; end: number; enabled: boolean }[] };
export type CastCell = { words: string[]; shots: string[]; drift: string[][]; changed: boolean; unknown: boolean };
export type CastBoard = { scenes: { number: number; heading: string }[]; people: { person: string; cells: Record<string, CastCell> }[];
  issues: { person: string; scene: number; kind: "drift" | "change"; shots: string[]; detail: string }[]; summary: { people: number; drift: number; changes: number } };
export type GuardCheck = { level: GuardLevel; findings: GuardFinding[]; summary: FitSummary; rows: FitRow[] };
export type GuardReport = { level: GuardLevel; counts: { error: number; warn: number; info: number }; unused_s?: number; frozen_s?: number; unused_shots?: number; checked_shots?: number; wrong_shots?: number; findings: GuardFinding[]; report?: string };

export type ValidationCheck = { id: string; title: string; status: "pass" | "warn" | "fail" | "skip"; summary: string; details: Record<string, unknown>[] };
export type ValidationReport = { status: "pass" | "warn" | "fail"; summary: string; counts?: Record<string, number>; lost_s?: number; undecided_shots?: string[]; checks: ValidationCheck[]; report?: string };

export type ExportResult = {
  path: string; preset: string; width: number; height: number; fps: number; duration: number;
  shots: number; rendered: number; draft: boolean; loudness?: { lufs: number; range_lu: number | null; true_peak_db: number | null } | null; overlays?: number; captions?: number; subtitles?: string | null; overlay_error?: string; overlay_skipped?: { id: string | null; name: string; why: string }[];
  guardian?: GuardReport; validation?: ValidationReport; phone?: string; phone_bytes?: number; phone_error?: string;
  delivery?: { path: string; quality: string; same_as_film: boolean; audio: string; audio_from?: string; container: string; bytes?: number; info: { video: string | null; audio: string | null; audio_hz: number | null; w: number | null; h: number | null; bytes: number } }; delivery_error?: string };

/** The sound layers of one shot: the song under it and the take's own sound (whole, or split into voices and effects). Nothing here renders again. */
export type SoundLayer = { id: "song" | "all" | "voice" | "other"; label: string; on: boolean; gain: number | null; removed: boolean; effective_gain?: number; auto?: boolean; note?: string };
/** How loud each layer is under a shot in the film (dB below full scale, RMS over the shot; null when off or silent), the mix of them, and its peak. */
export type ShotLevels = { shot: string; layers: Record<string, number | null>; mix_db: number | null; peak_db: number | null; seconds: number | null };
export type ShotSound = { shot: string; native: boolean; take: { id: string; model?: string; output: string } | null; has_audio: boolean; silent: boolean; split: boolean; changed: boolean;
  layers: SoundLayer[]; note?: string };

export type KeyStatus = { openai: boolean; fal: boolean; kie: boolean; google: boolean; elevenlabs: boolean; openrouter?: boolean; topaz?: boolean; anthropic?: boolean };
export type EngineEvent = { task: string; event: string; job?: unknown; stage?: string; progress?: number; message?: string; [k: string]: unknown };

export type RefKind = "character" | "set" | "prop" | "wardrobe" | "lighting" | "style" | "video" | "audio";
export type RefItem = { id: string; kind: RefKind; name: string; files: string[]; notes?: string; sheet?: boolean; roles?: Record<string, string>; current?: string; revisions?: Revision[]; views?: Record<string, string>; view_sheet?: string;
  canonical?: boolean; locked_rules?: string[]; flexible_rules?: string[]; owner?: string; external_id?: string; prompt?: string;
  proportions?: { profile: unknown; words: string } };
export type Revision = { id: string; state: string; at?: number; files: { path: string; from?: string }[]; source?: { how?: string; model?: string } };
export type LookSuggestion = { shot: string; emotion: string; intensity: number; why: string; proposals: { group: string; term: string; label: string; wording: string }[] };
export type ModelInput = { role: "first_frame" | "reference" | "end_frame" | "audio"; label: string; path: string | null; sent: boolean };
export type UpscaleTool = { id: string; provider: "kie" | "fal" | "google" | "topaz"; model: string; media: "image" | "video"; label: string; blurb: string; ready: boolean; factors: number[];
  /** Only for tools that let the model be chosen (your own Topaz key). */ models?: { id: string; name: string; note: string }[]; /** Frames a second when smoother motion is offered. */ smooth?: number | null };
export type UpscaleRun = { id: string; tool: string; provider: string; model: string; kind: "keyframe" | "take"; shot: string; source: string; factor: number; state: "queued" | "submitted" | "ready" | "failed" | "undone";
  output: string | null; error: string | null; cost: number | null; job?: string };
export type ModelTrack = { provider: string; model: string; takes: number; failed: number; failures: Record<string, number>; cost: number; reviews: Record<string, number>; sound: Record<string, number>; sung: number };
export type TrackStats = { models: ModelTrack[]; checked_now: number };
export type TakeChange = { kind: string; text: string };
export type ChangesSince = { has_take: boolean; same: boolean; changes: TakeChange[]; note: string; take?: { id: string; model: string | null; created: number | null } };
export type DanceIssue = { kind: "close" | "nobody" | "short" | "long" | "off_beat"; text: string; fix: string };
export type DanceCheck = { dance_shots: number; clean: number; note: string; shots: { shot: string; start: number; end: number; framing: string; issues: DanceIssue[] }[] };
export type Library = { items: RefItem[]; assign: { project: string[]; scenes: Record<string, { add?: string[]; remove?: string[] }>;
  shots: Record<string, { add?: string[]; remove?: string[] }> }; pinned?: Record<string, string[]>; behind?: Record<string, string[]> };
export type Affected = { id: string; name: string; current: string | null; shots: { id: string; picture: string | null; locked: boolean; approved: boolean; assumed: boolean }[] };
export type ShotStatus = "planned" | "queued" | "generating" | "ready" | "failed" | "needs_review" | "locked";
export type Version = { id: string; n: number; state: string; provider: string; model: string; output: string | null; kind: string;
  created: number; error?: string | null; error_kind?: string | null; cost?: number | null; cost_unit?: string | null; estimate_usd?: number | null; approved: boolean;
  review?: Job["review"]; media_kind?: "image" | "video" | null; motion?: string | null };
export type BoardShot = { earlier?: string[]; id: string; scene: number; heading?: string; start: number; end: number; framing?: string; beat: string;
  performers: string[]; status: ShotStatus; locked: boolean; approved: string | null; end_mode?: "none" | "own" | "next"; thumb_src: string | null;
  thumb_source: "render" | "keyframe" | "storyboard" | "placeholder"; preview: string | null; keyframe: string | null;
  transition?: string; transition_s?: number | null; fit?: FitChoice | null; take_seconds?: number | null; preview_drift?: { amp: number; period: number } | null; preview_kind?: "image" | "video" | null; preview_motion?: string | null; preview_proxy?: string | null; keyframe_check?: "fail" | "look" | "pass" | null; keyframe_model?: string | null;
  versions: Version[]; references: { id: string; kind: RefKind; name: string; from: string }[] };
export type RealCamera = { id: string; name: string; x: number; y: number; z: number; yaw: number; pitch: number; fov: number };
export type RealModel = { id: string; name: string; x: number; y: number; z: number; yaw: number; wall?: boolean; visible?: boolean; scale?: number; summary?: { bbox: number[][] } };
/** Someone standing in a set: drawn as a plain figure, painted as themselves in the shots they are in. `facing` 0 is toward the front of the room. */
export type RealPerson = { id: string; name: string; x: number; z: number; facing: number; height?: number };
export type RealSet = { id: string; name: string; version: number; locked: boolean; cameras: RealCamera[]; models: RealModel[]; characters?: RealPerson[]; cast?: string[]; events: { id: string; shot: string; model?: string | null; character?: string | null; state: string }[];
  shots: { shot: string; camera: string }[]; can_undo: boolean; can_redo: boolean };
export type RealSetList = { sets: { id: string; name: string }[] };
export type RealView = { file: string; warnings: string[]; uncovered: number };
export type SetViewStatus = { film: boolean; on: boolean; changed: boolean; chosen?: { set: string; camera: string } | null; picture_camera?: string | null;
  view: { set: string; set_name: string; camera: string; camera_name: string; file: string | null; words: string; reason: string; warning?: string; other_angle?: boolean } | null;
  sets: { id: string; name: string; locked: boolean; cameras: { id: string; name: string }[] }[] };
export type Board = { plan: string; shots: BoardShot[]; library: Library };

export type ProposedAction = { type: "action" | "direction" | "error"; message?: string; action?: "render" | "lock" | "unlock" | "approve_latest" | "approve_keyframes";
  render_kind?: "video" | "image" | "lipsync"; shots?: string[]; skipped?: { id: string; reason: string }[]; what?: string;
  provider?: string; model?: string; label?: string; verified?: string | null; sources?: Record<string, string>; billable?: boolean; summary?: string; warning?: string | null };
export type ProviderStatus = { providers: { provider: string; name: string; connected: boolean; families: string[]; verified: string[] }[];
  comfyui: { url: string; connected: boolean; device?: string; error?: string; workflows: { model: string; title: string; kind: string; placeholders: string[] }[] } };

/** Seedream 5.0 Pro: the routes the picture picker offers, what is known about each (docs only until a real render), and Auto's cheapest connected pick. */
export type SeedreamRoute = { provider: string; name: string; available: boolean; listed_usd?: number; models: { text: string; edit: string }; source: "docs"; verified: boolean; why_not: string | null };
export type SeedreamStatus = { model: string; auto: { available: boolean; recommended: boolean }; routes: SeedreamRoute[];
  direct: { name: string; available: boolean; state: string; reason: string; needs: string } };
export type SeedreamPick = { provider: string; model: string; usd: number | null; basis: string; reason: string; alternatives: { provider: string; usd: number | null }[]; needs_confirmation: boolean };

/** Performance Director: the song's emotion map, character profiles, beats on the song's clock, each shot's kind of moment and the creative controls (performance_director.py). */
export type PdSource = "you" | "ai" | "keywords";
export type PdSegment = { id: string; start: number; end: number; section: string; lines: number[]; felt: string; shown: string; meaning: string; intensity: number; tension: number; turning_point: boolean; note: string; source: PdSource };
export type PdProfile = { inner: string; outer: string; motivation: string; history: string; movement: string; voice: string; style: string; fears: string[]; vulnerabilities: string[]; triggers: string[];
  defenses: string[]; mannerisms: string[]; changes: { section: string; shift: string }[]; source: PdSource };
export type PdBeat = { id: string; t: number; duration: number; cue: "lyric" | "instrumental" | "silence"; anchor: "before" | "on" | "after"; lyric: number | null; character: string; intention: string; obstacle: string; tactic: string; action: string;
  face: string; eyes: string; posture: string; gesture: string; intensity: number; camera: string; continuity: string; hold: boolean; source: PdSource };
export type PdLine = { index: number; text: string; section: string; start: number | null; end: number | null };
export type PdState = { emotion_map: PdSegment[]; profiles: Record<string, PdProfile>; beats: PdBeat[]; cast: string[]; lines: PdLine[]; duration: number; mode_labels: Record<string, string>; presets: Record<string, string> };
export type PdShot = { shot: string; scene: number | null; start: number; end: number; performers: string[]; mode: { mode: string; label: string; source: "you" | "auto"; why: string }; settings: Record<string, number | string>;
  beats: number; text: string | null; state?: { name: string; felt: string; shown: string; size: number | null; turning_point: boolean }[] };
export type PdOverview = { shots: PdShot[]; modes: Record<string, string>; presets: Record<string, string>; overrides: { project: Record<string, number | string> } };
export type PdFit = { shot: string; needs: { mode: string; people: number; seconds: number; start_picture: boolean; mouth: boolean }; honest: string; unknown: string[];
  models: { label: string; provider: string; model: string; price_usd: number; proven: boolean; fits: string[]; gaps: string[]; readable: boolean; note: string }[] };
export type PdPrice = { calls: number; usd: number; local: boolean; note: string };

/** Creative presets (presets.py): recipes for the look, acting, performance controls and delivery, stackable, previewed, applied and undone. */
export type PresetRow = { id: string; type: "production" | "treatment" | "performance" | "visual" | "delivery" | "custom"; group: string; name: string; description: string; use: string; version: number;
  includes: string[]; settings: Record<string, unknown>; fits?: { bpm?: number[]; energy?: string }; complexity: number; mine: boolean; favorite: boolean; recent: boolean; in_stack: boolean;
  suggested: { score: number; why: string } | null };
export type PresetCatalog = { presets: PresetRow[]; stack: string[]; types: string[]; applied: number; has_project: boolean; song: { bpm?: number; energy?: string; energy_mean?: number };
  current: Record<string, { value: unknown; set: boolean }> | null; look_names: Record<string, string> };
export type PresetChange = { key: string; status: "new" | "same" | "yours" | "replace"; now: unknown; to: unknown; by: string; set: boolean };
export type PresetPlan = { stack: string[]; order: string[]; changes: PresetChange[]; notes: string[] };

export type Probe = { duration: number; peaks: number[]; title?: string | null; artist?: string | null; kind: "audio" | "video" };
export type Onboarding = { stage: WizardStage; done: WizardStage[]; skipped: WizardStage[]; concept?: "propose" | null;
  concept_notes?: string; source_video?: string | null; song_name?: string; probe?: { duration: number; peaks: number[] } };
export type WizardStage = "music" | "lyrics" | "script" | "assets" | "choreography" | "review" | "done";
export type ChoreoPlan = { concept: string; dancers: string[]; bpm: number; source: "sheet" | "designed"; made: number; model: string;
  sections: { section: string; feel: string; counts: { counts: string; move: string }[] }[];
  shots: Record<string, { dancing: boolean; pose: string; motion: string; energy: number }> };
export type Choreography = { mode: "none" | "upload" | "written" | "style" | "ai" | null; style: string | null; notes: string;
  files: string[]; sections: { section: string; performers: string[]; notes: string }[]; precise: boolean; plan?: ChoreoPlan };

export type Brain = { provider: "anthropic" | "openai" | "openrouter" | "gemini" | "ollama" | "lmstudio"; base_url: string; model: string; vision_model: string; auto?: boolean };

export type PrevisItem = { id: string; name: string; kind: string };
export type PrevisAssign = { objectName: string; assetId: string; role: string; item: string | null };
export type PrevisFacts = { source: "package" | "video"; camera: boolean; seconds: number; shotSeconds: number; width: number; height: number; fps: number; frames: number;
  warnings: string[]; assignments: PrevisAssign[]; cues: { frame: number; text: string }[] };
export type PrevisInspect = PrevisFacts & { stills: number; items: PrevisItem[] };
export type PrevisVersion = PrevisFacts & { cameraWords?: string; v: number; added: number; name: string; video: string; missing: boolean; stills: { file: string; frame: number }[] };
export type PrevisRehearsal = { shot: string; version: number; video: string; seconds: number; start: number; end: number; planned: number; song: string | null; notes: string[];
  lyrics: { start: number; end: number; text: string }[]; cues: { t: number; text: string }[]; stills: { t: number; file: string }[] };
export type PrevisRoute = "planning" | "frames" | "video" | "words";
export type PrevisSent = { route: PrevisRoute; version: number; keyframe_as_reference?: boolean; words?: string };
export type PrevisCompare = { shot: string; version: number; rough: string; seconds: number; takes: { id: string; model: string; video: string; sent: PrevisSent | null }[]; review: "not run" };
export type PrevisStatus = { shot: string; current: number | null; versions: PrevisVersion[]; olderTakes: number; items: PrevisItem[]; route?: PrevisRoute };

export type Balance = { provider: string; amount: number | null; unit: "usd" | "credits" | null; known: boolean; usd?: number };
/** Saving a camera, a thing or a move answers with the set under the `id` of what was saved: put the set's own id back, or the next action asks for a set that does not exist. */
export const keepSetId = <T,>(r: T, set: unknown): T => (r && typeof r === "object" && "cameras" in r && typeof set === "string" ? { ...r, id: set } : r);
export type BudgetStatus = { balances: Record<string, Balance>;
  spent: { fal_usd: number; kie_credits: number; kie_usd: number; total_usd: number; renders: number; openai_images: number } | null;
  fits: Record<string, { fits: boolean | null; short?: number; reason?: string }> };

/** The engine commands that change a shot's settings and can be undone (shothistory.py): after one of them succeeds the Studio is told, so it can offer Undo. */
const TRACKED: Record<string, string[]> = {
  library: ["approve", "approve_keyframes", "choose_keyframe", "lock", "adopt", "follow_latest"],
  frames: ["set", "start", "chain", "choose", "use_image", "use_start"],
  compose: ["set_motion", "clear_motion", "prompt_set", "library_use"],
};
export function isTracked(command: string, action: string): boolean { return TRACKED[command]?.includes(action) ?? false; }
/** The engine commands whose actions can queue a billable render (S-01). Each of those carries a one-use spend token: the shell is asked what the action would queue
 *  (`spend_plan`), `confirm_spend` binds a token to exactly that batch, and the command runs with it. Call them only from the handler of a confirmation that showed the
 *  price (`ask`, a Sheet's Confirm, or the price beside the button); spendgate.test.ts lists the files that do. The shell has the same table (`spend_needed`) and refuses without a token. */
export const PAID_ACTIONS: Record<string, string[]> = {
  retry_cheaper: ["retry"], restyle: ["queue"], hand_fix: ["queue"], rerender: ["queue"], nb3_tools: ["run"], keyframe_set: ["remake_run", "remodel_run", "style_remake_run"], supervisor: ["decide", "decide_many"], compose: ["queue_motion"], overnight: ["start"], budget: ["reroute"],
};
export function isPaid(command: string, action: string, data: Record<string, unknown> = {}): boolean {
  if (!PAID_ACTIONS[command]?.includes(action)) return false;
  return command !== "supervisor" || data.action === "fix" || data.action === "regenerate";
}
async function spendTokenFor(command: string, dir: string, action: string, data: Record<string, unknown>): Promise<string | null> {
  const plan = await invoke<{ provider: string; kind: string; shots: string[] }>("spend_plan", { command, action, dir, data });
  if (plan.provider === "comfyui") return null;   // local work costs nothing
  return invoke<string>("confirm_spend", { dir, shots: plan.shots, provider: plan.provider, kind: plan.kind });
}
async function engine<T>(command: string, dir: string, action: string, data: Record<string, unknown>): Promise<T> {
  const spendToken = isPaid(command, action, data) ? await spendTokenFor(command, dir, action, data) : null;
  return invoke<T>(command, { dir, action, data, spendToken });
}

function noteChange<T>(command: string, action: string, p: Promise<T>): Promise<T> {
  if (isTracked(command, action)) p.then(() => window.dispatchEvent(new Event("pf-shot-changed")), () => { /* the caller reports the failure */ });
  return p;
}

export const api = {
  media: <T = unknown>(dir: string, action: "import" | "fill" | "stills" | "motion" | "transition" | "plan", data: Record<string, unknown> = {}) =>
    invoke<T>("media", { dir, action, data }),
  continuity: <T = unknown>(dir: string, action: "get" | "set" | "shot" | "chain" | "check" | "ai_check", data: Record<string, unknown> = {}) =>
    invoke<T>("continuity", { dir, action, data }),
  performance: <T = unknown>(dir: string, action: "get" | "set", data: Record<string, unknown> = {}) => invoke<T>("performance", { dir, action, data }),
  routing: <T = unknown>(dir: string, action: "status" | "set" | "pick" | "models" | "history", data: Record<string, unknown> = {}) => invoke<T>("routing", { dir, action, data }),
  localModels: <T = unknown>(action: "status" | "pull" | "delete" | "use" | "start" | "lms_get" | "unload" | "test", data: Record<string, unknown> = {}) => invoke<T>("local_models", { action, data }),
  reviewBacklog: (dir: string, run: boolean) => invoke<{ unchecked: number }>("review_backlog", { dir, run }),
  nb3: <T = unknown>(dir: string, action: "status" | "run" | "use" | "undo", data: Record<string, unknown>) => engine<T>("nb3_tools", dir, action, data),
  handFix: <T = unknown>(dir: string, action: "plan" | "queue" | "locate", data: Record<string, unknown>) => engine<T>("hand_fix", dir, action, data),
  keyframeSet: <T = unknown>(dir: string, action: "check_plan" | "check_run" | "remake_plan" | "remake_run" | "remodel_plan" | "remodel_run" | "swap_status" | "swap_apply" | "style_remake_run" | "style_status" | "style_check_run" | "style_anchors", data: Record<string, unknown> = {}) => engine<T>("keyframe_set", dir, action, data),
  restyle: <T = unknown>(dir: string, action: "options" | "queue", data: Record<string, unknown>) => engine<T>("restyle", dir, action, data),
  retryCheaper: <T = unknown>(dir: string, action: "options" | "retry", data: Record<string, unknown>) => engine<T>("retry_cheaper", dir, action, data),
  shotHistory: (dir: string, action: "list" | "undo" | "redo") => invoke<ShotHistory>("shot_history", { dir, action }),
  proof: <T = unknown>(dir: string, action: "check" | "record" | "forget" | "report", data: Record<string, unknown> = {}) => invoke<T>("proof", { dir, action, data }),
  compose: <T = ComposeState>(dir: string, action: "state" | "set_motion" | "clear_motion" | "models" | "queue_motion" | "library_list" | "library_add" | "library_rename" | "library_remove" | "library_restore" | "library_use" | "library_tag" | "library_export" | "library_import" | "prompt_set" | "prompt_write" | "prompt_lint" | "prompt_recipes" | "prompt_preview" | "final_get" | "final_set", data: Record<string, unknown> = {}) => noteChange("compose", action, engine<T>("compose", dir, action, data)),
  comfyInstall: <T = ComfyInstallPlan>(action: "plan" | "install", data: Record<string, unknown> = {}) => invoke<T>("comfy_install", { action, data }),
  comfySetup: <T = unknown>(action: "detect" | "start" | "setup" | "downloads" | "download" | "health" | "test", data: Record<string, unknown> = {}) => invoke<T>("comfy_setup", { action, data }),
  /** `confirmed` is for the second call, after the first reported what the keyframes cost and the person agreed: it carries a spend token for exactly those keyframes. `{ cloud: true, cap }` is Make my film: keyframes and videos on the cloud inside a cap the engine keeps. */
  overnight: async <T = unknown>(dir: string, action: "start" | "stop" | "status", confirmed = false, opts: { cloud?: boolean; cap?: number } = {}) =>
    invoke<T>("overnight", { dir, action, spendToken: confirmed && action === "start" ? await spendTokenFor("overnight", dir, action, opts.cloud ? { cloud: true } : {}) : null,
                             cloud: opts.cloud ?? null, capUsd: opts.cap ?? null }),
  directorAudit: <T = DirectorAudit>(dir: string, action: "audit" | "split", data: Record<string, unknown> = {}) => invoke<T>("director_audit", { dir, action, data }),
  captions: <T = CaptionsState>(dir: string, action: "get" | "set" | "edit" | "preview" | "section", data: Record<string, unknown> = {}) =>
    invoke<T>("captions", { dir, action, data }),
  overlays: <T = Overlay[]>(dir: string, action: "list" | "add" | "update" | "remove" | "preview" | "sync" | "reorder" | "duplicate" | "history" | "undo" | "redo", data: Record<string, unknown> = {}) =>
    invoke<T>("overlays", { dir, action, data }),
  refgen: <T = RefGenStatus>(dir: string, action: "candidates" | "estimate" | "queue" | "use" | "discard" | "status" | "cards" | "own" | "sheet" | "improve" | "pack" | "pack_master" | "pack_route" | "pack_cancel" | "pack_use" | "pack_unuse", data: Record<string, unknown> = {}) =>
    invoke<T>("refgen", { dir, action, data }),
  previs: <T = PrevisStatus>(dir: string, action: "status" | "inspect" | "attach" | "choose" | "map" | "rehearse" | "route" | "compare", data: Record<string, unknown>) => invoke<T>("previs", { dir, action, data }),
  producerPlan: <T = ProducerPlanView>(dir: string, action: "get" | "assets" | "revise" | "edit" | "remove" | "shots" | "build" | "reset" | "export" | "edit_shot" | "approve", data: Record<string, unknown> = {}) =>
    invoke<T>("producer_plan", { dir, action, data }),
  lighting: <T = LightingPlan>(dir: string, action: "plan" | "apply" | "undo" | "moods", data: Record<string, unknown> = {}) => invoke<T>("lighting", { dir, action, data }),
  camera: <T = ShotCamera>(dir: string, action: "vocab" | "get" | "set" | "reset" | "suggest" | "suggest_apply", data: Record<string, unknown> = {}) => invoke<T>("camera", { dir, action, data }),
  editorExport: <T = EditorPackage>(dir: string, target: "premiere" | "resolve" | "aftereffects", film?: string, stems = false) =>
    invoke<T>("editor_export", { dir, action: "package", data: { target, film, stems } }),
  editorBridge: <T = unknown>(dir: string, action: "otio" | "estimate" | "portable" | "validate", data: Record<string, unknown> = {}) => invoke<T>("editor_bridge", { dir, action, data }),
  rendering: <T = unknown>(dir: string, action: string, data: Record<string, unknown> = {}) => invoke<T>("rendering", { dir, action, data }),
  rerenderPlan: <T = unknown>(dir: string, data: Record<string, unknown>) => engine<T>("rerender", dir, "plan", data),
  rerenderQueue: <T = unknown>(dir: string, data: Record<string, unknown>) => engine<T>("rerender", dir, "queue", data),
  aiGovernance: <T = unknown>(dir: string, action: "registry" | "standing" | "activity", data: Record<string, unknown> = {}) => invoke<T>("ai_governance", { dir, action, data }),
  enhanceAdvice: <T = unknown>(dir: string, data: Record<string, unknown> = {}) => invoke<T>("enhance_advice", { dir, action: "advise", data }),
  lastFilm: (dir: string) => invoke<LastFilm | null>("editor_export", { dir, action: "last", data: {} }),
  spoken: <T = SpokenRead>(dir: string, action: "read" | "set_lines" | "set_voice" | "set_recording" | "clear_recording" | "estimate" | "generate" | "preview" | "eleven_voices", data: Record<string, unknown> = {}) =>
    invoke<T>("spoken", { dir, action, data }),
  fonts: <T = FontList>(dir: string, action: "list" | "add", data: Record<string, unknown> = {}) => invoke<T>("fonts", { dir, action, data }),
  songgen: <T = SongMade>(action: "plan" | "make" | "presets", data: Record<string, unknown> = {}) => invoke<T>("songgen", { action, data }),
  producer: <T = unknown>(action: "inspect" | "apply", path: string, dir: string | null = null, pick: { only?: string[]; skip?: string[] } = {}) =>
    invoke<T>("producer", { action, path, dir, ...pick }),
  golden: <T = unknown>(dir: string, action: "status" | "preview" | "split" | "changes", data: Record<string, unknown> = {}) => invoke<T>("golden", { dir, action, data }),
  upscale: <T = unknown>(dir: string, action: "tools" | "status" | "resume" | "revert" | "run" | "quote", data: Record<string, unknown> = {}) => invoke<T>("upscale", { dir, action, data }),
  track: (dir: string) => invoke<TrackStats>("track", { dir, action: "stats" }),
  dance: (dir: string) => invoke<DanceCheck>("dance", { dir, action: "check" }),
  lipsyncCheck: <T = unknown>(dir: string, action: "count" | "run" | "timing", data: Record<string, unknown> = {}) => invoke<T>("lipsync_check", { dir, action, data }),
  supervisor: <T = unknown>(dir: string, action: "list" | "decide" | "decide_many", data: Record<string, unknown> = {}) => engine<T>("supervisor", dir, action, data),
  directionLibrary: <T = unknown>(action: "list" | "match" | "apply" | "save" | "delete", dir: string | null, data: Record<string, unknown> = {}) =>
    invoke<T>("direction_library", { action, dir, data }),
  diagnostics: () => invoke<{ providers: Diagnosis[] }>("diagnostics"),
  budget: (dir: string | null, need: Record<string, number> = {}) => invoke<BudgetStatus>("budget", { action: "status", dir, need, provider: null }),
  reroute: async (dir: string, provider: string) =>
    invoke<{ moved: { shot: string; to: string; model: string; same_family: boolean }[]; stuck: string[] }>("budget", { action: "reroute", dir, need: null, provider, spendToken: await spendTokenFor("budget", dir, "reroute", { provider }) }),
  aiBrain: <T = Brain>(action: "get" | "set" | "models" | "test", data: Record<string, unknown> = {}) => invoke<T>("ai_brain", { action, data }),
  /** Is the chosen AI brain ready: OpenAI with its key, OpenRouter with its key and a model, or a local model chosen? */
  aiReady: async () => {
    const [k, b] = await Promise.all([invoke<KeyStatus>("key_status"), invoke<Brain>("ai_brain", { action: "get", data: {} }).catch(() => null)]);
    if (!b || b.provider === "openai") return !!k.openai;                                  // OpenAI: its key
    if (b.provider === "anthropic") return !!k.anthropic && !!b.model;                       // Claude: its key and a model chosen
    if (b.provider === "openrouter") return !!k.openrouter && !!b.model;                     // OpenRouter: its key and a model chosen
    if (b.provider === "gemini") return !!k.google && !!b.model;                              // Gemini: its key and a model chosen
    return !!b.model;                                                                         // Ollama / LM Studio: a model chosen
  },
  probeMedia: (path: string) => invoke<Probe>("onboarding", { action: "probe", target: path }),
  extractSoundtrack: (path: string) => invoke<{ path: string; duration: number }>("onboarding", { action: "extract", target: path }),
  transcribeLyrics: (dir: string) => invoke<{ text: string; lines: { text: string; start: number; end: number }[] }>("onboarding", { action: "transcribe", target: dir }),
  getChoreography: (dir: string) => invoke<Choreography>("onboarding", { action: "choreo_get", target: dir }),
  setChoreography: (dir: string, data: Partial<Choreography>) => invoke<Choreography>("onboarding", { action: "choreo_set", target: dir, data }),
  designChoreography: (dir: string, notes = "") => invoke<ChoreoPlan>("choreography", { dir, action: "design", notes }),
  clearChoreography: (dir: string) => invoke<Choreography>("choreography", { dir, action: "clear", notes: null }),
  titleCard: <T = TitleCardState>(dir: string, action: "state" | "preview" | "make" | "remove" | "intro_shot", data: Record<string, unknown> = {}) => invoke<T>("title_card", { dir, action, data }),
  cleanup: <T = CleanupScan>(dir: string, action: "scan" | "discard" | "restore" | "empty", data: Record<string, unknown> = {}) => invoke<T>("cleanup", { dir, action, data }),
  customFrame: <T = CustomFrameState>(dir: string, action: "state" | "insert" | "remove" | "cast", data: Record<string, unknown> = {}) => invoke<T>("custom_frame", { dir, action, data }),
  layerKit: <T = { styles: LayerStyle[] }>(dir: string, action: "styles" | "save" | "apply" | "delete_style" | "lyrics" | "lyrics_remove" | "templates" | "template_save" | "template_apply" | "template_delete" | "template_remove", data: Record<string, unknown> = {}) => invoke<T>("layer_kit", { dir, action, data }),
  shotSound: (dir: string, action: "get" | "set" | "delete" | "restore" | "reset" | "split", data: Record<string, unknown>) => invoke<ShotSound>("shot_sound", { dir, action, data }),
  presets: <T = unknown>(dir: string, /* "" while browsing before a project exists (catalog only) */ action: "catalog" | "plan" | "apply" | "undo" | "save_mine" | "delete_mine" | "favorite" | "export" | "import_file" | "stack_get", data: Record<string, unknown> = {}) =>
    invoke<T>("presets", { dir, action, data }),
  performanceDirector: <T = unknown>(dir: string, action: "get" | "emotion_set" | "emotion_guess" | "emotion_estimate" | "emotion_write" | "profile_set" | "profile_clear" | "profile_estimate" | "profile_write"
    | "beats_set" | "beats_add" | "beats_remove" | "beats_estimate" | "beats_write" | "shot_text" | "overview" | "preset" | "reset" | "mode_set" | "rehearsal" | "drafts" | "video_fit" | "review", data: Record<string, unknown> = {}) =>
    invoke<T>("performance_director", { dir, action, data }),
  acting: <T = unknown>(dir: string, action: "get" | "beats_get" | "beats_set" | "beats_clear" | "beats_estimate" | "beats_write" | "arc_set" | "arc_clear" | "arc_estimate" | "arc_write" | "business_set",
                        data: Record<string, unknown> = {}) => invoke<T>("acting", { dir, action, data }),
  shotLevels: (dir: string, shot: string) => invoke<ShotLevels>("shot_sound", { dir, action: "levels", data: { shot } }),
  shotSoundOverview: (dir: string) => invoke<Record<string, true>>("shot_sound", { dir, action: "overview", data: {} }),
  /** The free, local look check over the keyframes (cast, noise, waxy skin, shots that stand out). `fix` only switches on a colour-match export option; it queues nothing. */
  keyframeCheck: (dir: string, action: "check" | "fix", data: Record<string, unknown> = {}) => invoke<KeyframeCheck>("keyframe_check", { dir, action, data }),
  /** Opt-in: compare each person's keyframes. `faces_plan` is free; `faces` sends small copies of the pictures to the AI brain's vision model (a few cents; the screen asks first). It renders nothing. */
  keyframeFaces: <A extends "faces_plan" | "faces">(dir: string, action: A, data: Record<string, unknown> = {}) =>
    invoke<A extends "faces" ? FacesResult : FacesPlan>("keyframe_check", { dir, action, data }),
  colourMatch: (dir: string, action: "state" | "analyze" | "set" | "clear", data: Record<string, unknown> = {}) => invoke<ColourMatchState>("colour_match", { dir, action, data }),
  /** Motion presets: animated lyrics, titles and section labels made from the song as ordinary layers. `plan` shows what would be made; nothing is sent anywhere or charged. */
  motion: <T = MotionCatalog>(dir: string, action: "catalog" | "plan" | "apply" | "remove", data: Record<string, unknown> = {}) => invoke<T>("motion", { dir, action, data }),
  /** Editing on the song's grid: rolling edits of a cut, snapping to the song's marks, reverse and freeze, undo. Free; the film and the song keep their length and no take is touched. */
  editing: (dir: string, action: EditAction, data: Record<string, unknown> = {}) => invoke<EditState>("editing", { dir, action, data }),
  /** Colour Studio: creative grades per film, scene or shot, and .cube LUTs. Free and local; the takes are never changed, and the export applies the same filter text the preview frame uses. */
  grading: <T = GradingState>(dir: string, action: GradingAction, data: Record<string, unknown> = {}) => invoke<T>("grading", { dir, action, data }),
  checkUpdate: () => invoke<UpdateInfo>("check_update"),
  installUpdate: () => invoke<void>("install_update"),
  docText: (path: string) => invoke<{ name: string; text: string; truncated: boolean }>("onboarding", { action: "doc_text", target: path }),
  choreographyStyles: () => invoke<{ styles: string[] }>("onboarding", { action: "styles" }),
  replaceSong: (dir: string, path: string) => invoke<{ song: string }>("replace_song", { dir, path }),
  writeProjectText: (dir: string, kind: "lyrics" | "script", text: string) => invoke<Record<string, string | null>>("write_project_text", { dir, kind, text }),
  attachScript: (dir: string, path: string) => invoke<{ script: string }>("attach_script", { dir, path }),
  setOnboarding: (dir: string, value: Onboarding) => invoke<void>("set_onboarding", { dir, value }),
  previewScript: (dir: string, source: { path?: string; text?: string }) => invoke<ScriptPreview>("preview_script", { dir, path: source.path ?? null, text: source.text ?? null }),
  adoptScript: (dir: string, source: { path?: string; text?: string }) =>
    invoke<{ scenes: number; shots: number; archived: string[] }>("adopt_script", { dir, path: source.path ?? null, text: source.text ?? null }),
  parseAction: (dir: string, note: string, selected: string | null, playhead: number | null) =>
    invoke<ProposedAction>("parse_action", { dir, note, selected, playhead }),
  providers: <T = ProviderStatus | ProviderStatus["comfyui"]>(action: "status" | "comfy_config" | "comfy_add" | "comfy_remove" | "seedream" | "seedream_auto", data: Record<string, unknown> = {}) =>
    invoke<T>("providers", { action, data }),
  /** 3D sets (setkit/worldlock.py): rooms with positions and cameras, drawn on this computer. Free; nothing is sent or generated. */
  realSets: <T = RealSet>(action: "list" | "get" | "box_room" | "camera_set" | "camera_remove" | "character_set" | "character_remove" | "model_set" | "model_remove" | "event_set" | "event_remove" | "render" | "undo" | "redo" | "set_remove" | "arrange" | "preview" | "ask", dir: string, data: Record<string, unknown> = {}) => invoke<T>("real_sets", { dir, action, data }).then((r) => keepSetId(r, data.set)),
  /** What a 3D set gives one shot (setkit/setview.py). Free and local. */
  /** Look at a finished keyframe again with the AI brain, and compare it with the shot's 3D set. Makes no picture. */
  checkStill: (dir: string, job: string) => invoke<NonNullable<Job["still_check"]>>("check_still", { dir, job }),
  setView: (dir: string, action: "status" | "use" | "camera" | "picture", data: Record<string, unknown>) => invoke<SetViewStatus>("set_view", { dir, action, data }),
  library: <T = unknown>(dir: string, action: string, data: Record<string, unknown> = {}) => noteChange("library", action, invoke<T>("library", { dir, action, data })),
  storyboard: (dir: string) => invoke<Board>("library", { dir, action: "storyboard", data: {} }),
  thumbs: (dir: string, srcs: string[]) => invoke<Record<string, string | null>>("library", { dir, action: "thumbs", data: { srcs } }),
  appReady: () => invoke<void>("app_ready"),
  bootStep: (step: "ui" | "engine" | "projects", state: "ok" | "setup" | "failed") => invoke<void>("boot_step", { step, state }),
  engineStatus: () => invoke<{ ready: boolean; dev: boolean; gpu: boolean }>("engine_status"),
  engineSetupSize: () => invoke<number>("engine_setup_size"),
  setupEngine: () => invoke<{ ready: boolean }>("setup_engine"),
  setProjectSettings: (dir: string, settings: Partial<ProjectSettings>) => invoke<void>("set_project_settings", { dir, settings }),
  importReference: (dir: string, path: string) =>
    invoke<{ ref: string; kind: string; name: string; path: string }>("import_reference", { dir, path }),
  creativeDirections: (dir: string, notes = "") => invoke<{ concepts: Concept[] }>("creative_directions", { dir, notes }),
  writeTreatment: (dir: string, index: number, notes = "") =>
    invoke<{ scenes: number; shots: number; title: string }>("write_treatment", { dir, index, notes }),
  directorCommand: (dir: string, note: string, selected: string | null, playhead: number | null) =>
    invoke<{ id: string | null; summary: string; not_done: string; changed: string[] }>("director_command", { dir, note, selected, playhead }),
  undoCommand: (dir: string, id: string) => invoke<{ id: string; restored: string[] }>("undo_command", { dir, id }),
  addReference: (dir: string, path: string, role: "cast" | "characters" | "sets", name: string | null) =>
    invoke<{ characters?: string; sets?: string; cast?: Record<string, string> }>("add_reference", { dir, path, role, name }),
  removeReference: (dir: string, role: string, name: string | null) =>
    invoke<{ characters?: string; sets?: string; cast?: Record<string, string> }>("remove_reference", { dir, role, name }),
  saveProject: (dir: string) => invoke<{ saved: number }>("save_project", { dir }),
  saveProjectAs: (dir: string, dest: string) => invoke<string>("save_project_as", { dir, dest }),
  launchPath: () => invoke<string | null>("launch_path"),
  onMenu: (fn: (id: string) => void): Promise<UnlistenFn> => listen<string>("menu", (e) => fn(e.payload)),
  onOpenPath: (fn: (path: string) => void): Promise<UnlistenFn> => listen<string>("open-path", (e) => fn(e.payload)),
  keyStatus: () => invoke<KeyStatus>("key_status"),
  readText: (path: string) => invoke<string | null>("read_text", { path }).then((t) => t ?? ""),
  setKey: (provider: string, key: string) => invoke<void>("set_key", { provider, key }),
  deleteKey: (provider: string) => invoke<void>("delete_key", { provider }),
  frames: <T = unknown>(dir: string, action: "get" | "set" | "start" | "chain" | "support" | "options" | "choose" | "use_image" | "use_start" | "extend_info" | "ideas",
                        data: Record<string, unknown> = {}) => noteChange("frames", action, invoke<T>("frames", { dir, action, data })),
  show: <T = ShowStatus>(action: "create" | "status" | "add_number" | "add_existing" | "add_scene" | "move" | "set_act" | "add_act" | "remove_act" | "attach_song" | "set_costume" | "preview_script" | "import_script" | "add_intermission" | "set_card" | "set_ambience" | "set_budget" |
                         "rename" | "transition" | "remove" | "settings" | "sync" | "export", target: string | null, data: Record<string, unknown> = {}) =>
    invoke<T>("show", { action, target, data }),
  voices: <T = unknown>(action: "voices" | "set_voice" | "dialogue" | "set_dialogue" | "estimate" | "preview" | "generate" | "set_recording" | "clear_recording" | "eleven_voices", target: string,
                        data: Record<string, unknown> = {}) => invoke<T>("voices", { action, target, data }),
  isShow: (path: string) => invoke<boolean>("is_show", { path }),
  backups: <T = unknown>(dir: string, action: "backup" | "backups" | "restore", name: string | null = null) => invoke<T>("backups", { dir, action, name }),
  packProject: (dir: string, dest: string, slim = false) => invoke<{ path: string; files: number; bytes: number; outside?: { what: string; name: string }[] }>("pack_project", { dir, dest, slim }),
  packSize: (dir: string) => invoke<{ full: number; slim: number; spare_takes: number; films: number }>("pack_size", { dir }),
  openPulse: (path: string) => invoke<string>("open_pulse", { path }),
  importVideo: <T = unknown>(action: "inspect" | "scan", path: string) => invoke<T>("import_video", { action, path }),
  importVideoMake: <T = unknown>(path: string, title: string, cuts: number[], convert: boolean) => invoke<T>("import_video_make", { path, title, cuts, convert }),
  recoverProject: (path: string, apply: boolean) => invoke<{ available?: boolean; at?: number; files?: number; recovered?: number }>("recover_project", { path, apply }),
  listProjects: () => invoke<ProjectSummary[]>("list_projects"),
  recents: (action: "remove" | "clear" | "restore", dir: string | null = null) => invoke<{ hidden: number }>("recents", { action, dir }),
  hiddenCount: () => invoke<number>("hidden_count"),
  createProject: (songPath: string, title: string, lyrics: string | null, scriptPath: string | null, look: Look | null) =>
    invoke<string>("create_project", { songPath, title, lyrics, scriptPath, look }),
  listStyles: () => invoke<Style[]>("list_styles"),
  setLook: (dir: string, look: Look) => invoke<void>("set_look", { dir, look }),
  loadProject: (dir: string) => invoke<LoadedProject>("load_project", { dir }),
  analyzeProject: (dir: string) => invoke<void>("analyze_project", { dir }),
  directProject: (dir: string) => invoke<void>("direct_project", { dir }),
  ensureRenderer: (dir: string) => invoke<void>("ensure_renderer", { dir }),
  renderCatalog: (provider: string, kind: "video" | "image" | "lipsync" | "upscale" = "video", refresh = false) => invoke<CatalogItem[]>("render_catalog", { provider, kind, refresh }),
  setKeyframe: (dir: string, plan: string, shot: string, image: string | null) => invoke<void>("set_keyframe", { dir, plan, shot, image }),
  modelManifest: (provider: string, model: string) => invoke<Manifest>("model_manifest", { provider, model }),
  renderPreview: (dir: string, shot: string, provider: string, model: string | null, overrides: Record<string, unknown>,
                  kind: "video" | "image" = "video") =>
    invoke<{ manifest: Manifest; payload: Record<string, unknown>; problems?: string[]; references?: { label: string; media: string; path?: string }[]; dropped_references?: string[]; audio_first?: boolean; lip_sync_mode?: string; sing_setting?: "auto" | "on" | "off" | "silent"; vocal_heard?: number; inputs?: ModelInput[]; keyframe_blocks_audio?: boolean; prompt_blocks?: { priority: number; text: string; kept: boolean }[]; lip_sync?: boolean; lip_notes?: string[]; singing?: { performer: string; lyrics: string[] } | null }>("render_preview", { dir, shot, provider, model, overrides, kind }),
  /** The one-use token the shell requires before it queues paid work (S-01). It is bound to this project, provider, kind and these shots, and runs out after two minutes. Empty for free ComfyUI work. */
  confirmSpend: (dir: string, shots: string[], provider: string, kind: "video" | "image" | "lipsync" = "video") =>
    invoke<string>("confirm_spend", { dir, shots, provider, kind }),
  /** Queue a batch. Call it only from the handler of a confirmation that showed the price (`ask`, a Sheet's Confirm, or a price shown beside the button):
   *  the token is obtained here, at that click, and the shell refuses the batch without it. A test lists the files allowed to call this (spendgate.test.ts). */
  queueRender: async (dir: string, shots: string[], provider: string, model: string | null, overrides: Record<string, unknown>,
                      fixNotes: string[] = [], kind: "video" | "image" | "lipsync" = "video", sourceJob: string | null = null) => {
    const spendToken = await invoke<string>("confirm_spend", { dir, shots, provider, kind });
    return invoke<Job[]>("queue_render", { dir, shots, provider, model, overrides, fixNotes, kind, sourceJob, spendToken });
  },
  renderEstimate: (dir: string, shots: string[], provider: string, model: string | null, kind: "video" | "image" | "lipsync" = "video", overrides?: Record<string, unknown>) =>
    invoke<Estimate>("render_estimate", { dir, shots, provider, model, kind, overrides }),
  resolveJob: (dir: string, job: string, action: "dismiss" | "accept" | "recheck" | "cancel") => invoke<Job>("resolve_job", { dir, job, action }),
  /** A paid resend: only `retryRender` (retry.ts) calls this, after the price has been shown and agreed to. */
  retryRender: async (dir: string, job: string, shot: string, provider: string, kind: string) => {
    const spendToken = await invoke<string>("confirm_spend", { dir, shots: [shot], provider, kind });
    return invoke<Job>("resolve_job", { dir, job, action: "retry", spendToken });
  },
  onRenderIdle: (fn: (e: { dir: string; error: string | null }) => void): Promise<UnlistenFn> =>
    listen<{ dir: string; error: string | null }>("render-idle", (e) => fn(e.payload)),
  exportProject: (dir: string, preset: string, opts: { size?: string; force?: boolean; folder?: string | null; name?: string; phone?: boolean; quality?: string | null; audio?: string | null; fit?: string; focus?: number; clean?: boolean } = {}) =>
    invoke<ExportResult>("export_project", { dir, preset, window: null, size: opts.size ?? null, force: opts.force ?? false, folder: opts.folder ?? null, name: opts.name?.trim() || null, phone: opts.phone ?? false,
      quality: opts.quality ?? null, audio: opts.audio ?? null, fit: opts.fit ?? null, focus: opts.focus ?? null, clean: opts.clean ?? false, hardware: hwExportOn() }),
  /** `spendToken` (from `confirmSpend`) is needed to apply an agent's request to render; the shell checks it against the request's own shots and provider. */
  agent: <T = unknown>(dir: string, action: "proposals" | "apply" | "reject", id?: string, spendToken?: string | null) => invoke<T>("agent", { dir, action, id: id ?? null, spendToken: spendToken ?? null }),
  moves: <T = unknown>(dir: string | null, action: "traditions" | "search" | "add" | "remove" | "plan" | "sheet" | "add_ref" | "remove_ref" | "clear_unfit", data: Record<string, unknown> = {}) => invoke<T>("moves", { dir, action, data }),
  singers: <T = VoiceList>(dir: string, action: "list" | "set" | "guess" | "review" | "peaks", data: Record<string, unknown> = {}) => invoke<T>("singers", { dir, action, data }),
  discover: (refresh = false) => invoke<Discovery>("discover", { refresh }),
  guide: <T = unknown>(dir: string, action: "tip" | "finish" | "prepare") => invoke<T>("guide", { dir, action }),
  makeSample: () => invoke<string>("make_sample"),
  integrity: <T = unknown>(dir: string, action: "table" | "coverage" | "start_end" | "split" | "survival", data: Record<string, unknown> = {}) => invoke<T>("integrity", { dir, action, data }),
  directorChat: (dir: string, data: { message: string; history: ChatTurn[]; mode: "propose" | "apply"; files?: string[] }) => invoke<ChatReply>("director_chat", { dir, action: "send", data }),
  chatHistory: (dir: string) => invoke<{ messages: (ChatTurn & { steps?: ChatStep[]; files?: string[] })[] }>("director_chat", { dir, action: "history", data: {} }),
  chatClear: (dir: string) => invoke<{ messages: [] }>("director_chat", { dir, action: "clear", data: {} }),
  chatAttach: (dir: string, path: string) => invoke<{ name: string; cut: boolean; chars: number; thumb?: string }>("director_chat", { dir, action: "attach", data: { path } }),
  chatWho: (dir: string) => invoke<ChatWho>("director_chat", { dir, action: "who", data: {} }),
  directorStyle: <T = DirectorStyleResult>(dir: string, action: "list" | "get" | "set" | "clear" | "expand", data: Record<string, unknown> = {}) => invoke<T>("director_style", { dir, action, data }),
  watchPlan: (dir: string, start: number, end: number) => invoke<WatchPlan>("watch_film", { dir, action: "plan", data: { start, end } }),
  watchRun: (dir: string, start: number, end: number, confirm: string) => invoke<WatchResult>("watch_film", { dir, action: "run", data: { start, end, confirm } }),
  watchLast: (dir: string) => invoke<WatchResult>("watch_film", { dir, action: "last", data: {} }),
  watchClear: (dir: string) => invoke<WatchResult>("watch_film", { dir, action: "clear", data: {} }),
  lookcheck: (dir: string, action: "status" | "strength", data: Record<string, unknown> = {}) => invoke<LookCheck>("lookcheck", { dir, action, data }),
  stylebible: (dir: string, action: "read" | "set_bible" | "set_scene" | "set_shot" | "impact" | "use_world", data: Record<string, unknown> = {}) => invoke<StyleBibleRead>("stylebible", { dir, action, data }),
  /** The film's Visual DNA (free, local, read-only). */
  artOptions: (dir: string) => invoke<ArtOptions>("stylebible", { dir, action: "art_options", data: {} }),
  artGet: (dir: string) => invoke<ArtChoice>("stylebible", { dir, action: "art_get", data: {} }),
  feelOptions: (dir: string) => invoke<FeelOptions>("stylebible", { dir, action: "feel_options", data: {} }),
  feelGet: (dir: string) => invoke<FeelState>("stylebible", { dir, action: "feel_get", data: {} }),
  feelSet: (dir: string, feel: Partial<FeelSettings> | null) => invoke<FeelState>("stylebible", { dir, action: "feel_set", data: { feel } }),
  feelCycle: (dir: string, shot: string, cycle: string) => invoke<FeelState>("stylebible", { dir, action: "feel_cycle", data: { shot, cycle } }),
  artSet: (dir: string, mode: ArtMode, look?: string) => invoke<ArtChoice & { style?: string; note: string; impact: { keyframes: number; takes: number } }>("stylebible", { dir, action: "art_set", data: { mode, look } }),
  visualDna: (dir: string) => invoke<unknown>("stylebible", { dir, action: "dna", data: {} }),
  worlds: (dir: string, action: "worlds" | "save_world" | "delete_world", data: Record<string, unknown> = {}) => invoke<{ worlds: { id: string; name: string; style: string; characters?: string[] }[] }>("stylebible", { dir, action, data }),
  worldPeople: (dir: string) => invoke<{ characters: { id: string; name: string; pictures: number }[] }>("stylebible", { dir, action: "project_characters", data: {} }),
  instruments: (dir: string, action: "read" | "set" | "apply" | "clear" | "listen" | "insert_add" | "insert_reject" | "insert_undo" | "insert_remove", data: Record<string, unknown> = {}) => invoke<InstrumentsRead>("instruments", { dir, action, data }),
  advisor: (dir: string, action: "advise" | "apply" | "shot" | "recommend" | "direct" | "director_shot", data: Record<string, unknown> = {}) => invoke<unknown>("advisor", { dir, action, data }),
  direction: <T = { project: { profile: string }; song?: { bpm: number; moods: string[] }; scenes: SceneReading[] }>(dir: string, action: "read" | "set" | "apply", data: Record<string, unknown> = {}) => invoke<T>("direction", { dir, action, data }),
  checkup: (dir: string) => invoke<Checkup>("checkup", { dir }),
  agentConnect: (dir: string) => invoke<AgentConnect>("agent_connect", { dir }),
  directorsCut: <T = unknown>(dir: string, action: "plan" | "make" | "put_back" | "status", data: Record<string, unknown> = {}) => invoke<T>("directors_cut", { dir, action, data }),
  editPass: <T = unknown>(dir: string, action: "styles" | "plan" | "apply" | "undo", data: Record<string, unknown> = {}) => invoke<T>("edit_pass", { dir, action, data }),
  pacing: <T = PacingReport>(dir: string, action: "report" | "focus", data: Record<string, unknown> = {}) => invoke<T>("pacing", { dir, action, data }),
  timeline: <T = unknown>(dir: string, action: "state" | "add_source" | "place" | "move" | "trim" | "split" | "remove" | "duplicate" | "copy" | "lock" | "undo" | "add_track" | "set_track" | "reorder" | "remove_track" | "set_clip" | "composition" | "seen" | "show_whole", data: Record<string, unknown> = {}) => invoke<T>("timeline", { dir, action, data }),
  productionLedger: <T = unknown>(dir: string, action: "status" | "get" | "set" | "sign" | "release" | "resolve" | "reconcile", data: Record<string, unknown> = {}) => invoke<T>("production_ledger", { dir, action, data }),
  productionRun: <T = unknown>(dir: string, action: "status" | "plan" | "propose" | "decline" | "record_queued" | "observe" | "pause" | "resume" | "stop", data: Record<string, unknown> = {}) => invoke<T>("production_run", { dir, action, data }),
  autonomy: <T = unknown>(dir: string, action: "status" | "authorize" | "halt" | "step", data: Record<string, unknown> = {}) => invoke<T>("autonomy", { dir, action, data }),
  versions: <T = unknown>(dir: string, action: "list" | "save" | "restore" | "diff" | "compare" | "remove", data: Record<string, unknown> = {}) => invoke<T>("versions", { dir, action, data }),
  directorsReview: <T = DirectorsReview>(dir: string, action: "review" | "propose", data: Record<string, unknown> = {}) => invoke<T>("directors_review", { dir, action, data }),
  castBoard: (dir: string) => invoke<CastBoard>("cast_board", { dir }),
  soundLanes: (dir: string) => invoke<SoundLanes>("sound_lanes", { dir }),
  proxies: (dir: string, action: "status" | "build" | "clear") => invoke<{ made?: number }>("proxies", { dir, action, data: {} }),
  guardian: (dir: string) => invoke<GuardCheck>("guardian", { dir, action: "check" }),
  fit: <T = unknown>(dir: string, action: "list" | "set" | "clear" | "suggest" | "nudge" | "measure", data: Record<string, unknown> = {}) => invoke<T>("fit", { dir, action, data }),
  exportPreview: (dir: string, start: number, end: number) => invoke<ExportResult>("export_project", { dir, preset: "preview", window: [start, end], size: null, force: false, folder: null, name: null, hardware: hwExportOn() }),
  onEngine: (fn: (e: EngineEvent) => void): Promise<UnlistenFn> => listen<EngineEvent>("engine-progress", (e) => fn(e.payload)),
  mediaUrl: (path: string) => ((typeof window !== "undefined" && (window as unknown as { __PF_MOCK__?: boolean }).__PF_MOCK__) ? path : convertFileSrc(path)),
};

export const fmtTime = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
};

/** What to show for a failure. The engine's own messages are already written for people. A fault in the program itself (a TypeError and the like) is wrapped in plain words, keeping the technical text for a bug report. */
/** A fault in the program itself (as opposed to a message from the engine or a provider, which is already in plain words). */
export const isProgramFault = (e: unknown): e is Error => e instanceof TypeError || e instanceof RangeError || e instanceof ReferenceError || e instanceof SyntaxError;

export const errorText = (e: unknown): string => {
  if (typeof e === "string") return /^(Type|Range|Reference|Syntax)Error: /.test(e) ? FAULT_TEXT : e;        // an error that was turned into text on its way here
  if (isProgramFault(e)) {
    console.error(e);                          // the technical text is for whoever supports the app, not for the screen
    return FAULT_TEXT;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
};
export const FAULT_TEXT = "Something unexpected happened on this screen. Your project is safe. Try again, and if it keeps happening restart PULSEFRAME and tell us what you were doing.";

export type Diagnosis = {
  provider: string; name: string; status: "verified" | "unverified" | "blocked" | "unavailable";
  message: string; error_kind: string | null; explanation: string; recovery: string | null;
  history: { ready: number; failed: number;
    last_ok: { project: string; shot: string; model: string; at: number } | null;
    last_fail: { project: string; shot: string; model: string; at: number; error_kind: string; error: string; recovery: string } | null };
};

export type ShowItem = { id: string; kind: "number" | "scene" | "intermission"; title: string; dir: string; path: string; transition: "cut" | "black" | "flow";
  state: string; duration: number; shots: number; rendered: number; analysed: boolean; cost: { usd: number; kie_credits: number };
  lines: number; has_audio: boolean; problems: string[]; song_pending: boolean;
  seconds?: number; subtitle?: string; ambience?: { file: string; volume_db: number } };
export type Overlay = { id: string; kind: "text" | "chapter" | "svg" | "image" | "fill" | "shape" | "icon"; text: string; file?: string; source: string; section?: string; start: number | null; end: number | null;
  x: number; y: number; size: number; width: number; color: string; font?: string; fade: number; shape?: string; icon?: string; height?: number; stroke?: string; stroke_w?: number; opacity?: number; rotation?: number; radius?: number; filled?: boolean; keys?: Key[]; scale?: number; angle?: number; gradient?: boolean; shadow?: boolean; name?: string; color2?: string; anim?: string; cover?: boolean; group?: string; enabled: boolean; placed: boolean; reason: string; explicit: boolean; explicit_end: boolean };
export type DirectorAudit = { planned: number; directed: number; ok: boolean;
  merges: { shot: string; scene: number; start: number; end: number; duration: number; check: boolean; risks: string[]; note: string;
            sources: { id: string; cue: string[]; people: string[]; description: string }[] }[];
  drops: { shot: string; beats: string[] }[]; uncovered: { id: string; description: string; cue: string[] }[] };
export type CaptionLook = { size: number; y: number; color: string; font: string };
export type CaptionLine = { key: string; text: string; original: string; start: number; end: number; hidden: boolean; edited: boolean; section: string; performer: string;
  look: CaptionLook; own: Partial<CaptionLook> };
export type CaptionsState = { enabled: boolean; available: boolean; reason: string; lines: CaptionLine[]; sections: Record<string, Partial<CaptionLook>>; section_names: string[];
  style: { size: number; y: number; color: string; font: string; names: boolean; srt: boolean; uppercase: boolean } };
export type RefCandidate = { id: string; name: string; kind: string; reason: string; prompt: string; prompt_from: string; refs: { path: string; label: string }[] };
export type RefJob = { id: string; asset_id: string; asset_name: string; asset_kind: string; state: string; output: string | null; error: string | null;
  model: string; provider: string; cost: number | null; cost_unit: string | null; used?: boolean };
export type PlanCharacter = { id: string; name: string; role: string; identity: string[]; outfit: string; performance: string; classification: string; library_id?: string };
export type PlanProp = { id: string; name: string; description: string; owner: string; library_id?: string };
export type PlanPlace = { id: string; name: string; layout: string; light: string; variant_of: string; library_id?: string };
export type PlanMove = { id: string; name: string; song_section: string; lyric_cue: string; action: string; footwork: string; arms: string; torso: string; head_gaze: string; energy: number };
export type PlanChoreo = { id: string; character_id: string; classification: string; moves: PlanMove[] };
export type PlanAssets = { visual_style: string; world: string; always: string; palette: string; never_show: string; rules: string[];
  characters: PlanCharacter[]; props: PlanProp[]; environments: PlanPlace[]; choreography: PlanChoreo[] };
export type PlanShot = { id: string; section: string; start: number; end: number; cue: string; action: string; framing: string; camera: string; place: string; people: string[]; props: string[];
  performance: string; lighting: string; place_id: string; people_ids: string[]; prop_ids: string[] };
export type PlanMoveView = { who: string; name: string; action: string; footwork: string; arms: string; energy: number };
export type ProducerPlanView = { stage: "start" | "assets" | "shots" | "built"; assets: PlanAssets | null; shots: PlanShot[]; warnings: string[]; shots_stale: boolean; built: number | null;
  report: { imported?: Record<string, unknown>; untimed_shots?: string[]; without_images?: { name: string; kind: string }[] } | null; model: string | null;
  history: { at: number; what: string }[]; brief: { direction_index?: number | null; concept?: Concept | null; notes?: string; cast?: string; dance?: string };
  counts: { people: number; props: number; places: number; dancers: number; shots: number }; has_renders: boolean; supplied: string[];
  approved: string[]; moves: Record<string, PlanMoveView[]>;
  script: { name: string; characters: number; scenes: number; logline: string } | null };
export type UpdateInfo = { status: "update" | "up_to_date" | "offline" | "unavailable"; current: string; latest: string | null; url: string; notes: string; published: string | null; prerelease: boolean; self_install?: boolean };
export type MotionOption = { key: string; label: string; type: "choice" | "bool" | "colour" | "number" | "text"; choices?: string[]; default?: string | number | boolean | null; min?: number; max?: number; required?: boolean; multiline?: boolean };
export type MotionPreset = { id: string; name: string; kind: "lyrics" | "title" | "structure"; description: string; options: MotionOption[] };
export type MotionCatalog = { presets: MotionPreset[]; applied: Record<string, number>; song: { lines: number; sections: number; duration: number; tempo: boolean }; layers: number; max_layers: number };
export type MotionPlan = { preset: string; count: number; replaces: number; notes: string[]; sample: { text: string; start: number; end: number; anim: string; kind: string }[] };
export type EditAction = "state" | "move_cut" | "step_cut" | "set_recipe" | "clear_recipe" | "switch_takes" | "undo" | "redo";
export type EditCut = { left: string; right: string; at: number; left_s: number; right_s: number };
export type BeatEvery = "beat" | "bar" | "2bars";
export type EditRecipe = { reverse?: boolean; freeze?: { where: "start" | "end"; seconds: number }; punch?: { every: BeatEvery; zoom: number } };
export type EditState = {
  takes?: Record<string, { id: string; model: string; created: number; output: string; in_use: boolean }[]>; made?: { job: string; shot: string; pieces: number };
  revision: number; cuts: EditCut[]; shots: { id: string; start: number; end: number; scene: number | null }[]; recipes: Record<string, EditRecipe>; grid: { t: number; kind: string }[];
  history: { rev: number; at: number; what: string }[]; can_undo: boolean; can_redo: boolean; snap_s: number; min_shot_s: number; total_s: number;
};
export type GradingAction = "state" | "set_grade" | "clear_grade" | "lut_import" | "lut_remove" | "lut_favorite" | "preset_save" | "preset_apply" | "preset_delete" | "undo" | "redo" | "preview" | "preview_clip";
export type Grade = { [k: string]: unknown; lut?: { id: string; intensity: number }; lift_rgb?: number[]; gamma_rgb?: number[]; gain_rgb?: number[]; off?: boolean };
export type GradingLut = { id: string; name: string; kind: "creative" | "technical"; space_in: string; space_out: string; dims: number; size: number; favorite: boolean };
export type GradingState = {
  revision: number; grades: { film: Grade; scenes: Record<string, Grade>; shots: Record<string, Grade> }; luts: GradingLut[]; presets: { name: string; grade: Grade }[];
  ranges: Record<string, [number, number, number]>; swing: Record<string, { clipped_whites: boolean; crushed_blacks: boolean }>; history: { rev: number; at: number; what: string }[];
  can_undo: boolean; can_redo: boolean; spaces: string[]; picture_space: string; shots: { id: string; scene: number | null; heading: string }[];
};
export type ColourMatchState = { enabled: boolean; strength: number; reference: string | null; analysed: number | null; adjusted: number;
  rows: { shot: string; distance: number; bright: number; adjusted: boolean; is_reference: boolean; cast?: string }[];
  cast?: { du: number; dv: number; amount: number; name: string } | null; cast_found?: boolean; neutralise?: boolean; denoise?: "off" | "light" | "medium" };
export type LookFinding = { id: string; level: "fix" | "warn"; title: string; advice: string; shots: string[];
  fix: "neutralise" | "denoise" | "colour_match" | null; applied: boolean; reroll: string[]; reroll_note: string };
export type FacesPlan = { people: Record<string, number>; pictures: number; can: boolean; reason: string; empty: string };
export type FacesResult = { people: Record<string, number>; pictures: number; findings: LookFinding[]; model: string };
export type KeyframeCheck = { checked: number; total: number; findings: LookFinding[]; ok: boolean; cast: { name: string; amount: number } | null; faces_compared: false };
export type LayerTemplate ={ name: string; layers: number; seconds: number; saved: number };
export type LayerStyle = { name: string; kind: string; saved: number; has_keys: boolean };
export type CustomFrameState = { shots: { id: string; start: number; end: number; intro: boolean; custom: boolean; performers: string[]; neighbour: string; generated: boolean }[]; min: number; max: number; keep: number; cast: string[] };
export type CustomFrameMade = { shot: string; plan: string; start: number; end: number; trimmed: { shot: string; by: number } | null; split?: { from: string; to: string } | null; mode: string; keyframe: boolean };
export type CleanupItem = { path: string; name: string; kind: "video" | "image" | "audio"; size: number; shot: string | null; model: string | null; created: number; cost: number | null; cost_unit: string | null; what: string };
export type CleanupScan = { items: CleanupItem[]; bytes: number; kept: number; rendering: number; trash: { batches: number; files: number; bytes: number } };
import type { Key } from "./overlayKeys";
export type TitleCardSpec = { title: string; subtitle: string; anim: string; color: string; size: number; font?: string | null; start?: number | null; end?: number | null;
  background: { type: "none" | "colour" | "picture"; color?: string; color2?: string; picture?: string; file?: string } };
export type TitleCardState = { gap: [number, number] | null; span: [number, number] | null; card: (TitleCardSpec & { start: number; end: number }) | null; title: string; animations: { id: string; name: string }[] };
export type CameraGroup = "size" | "angle" | "movement" | "lens" | "lighting" | "focus" | "energy";
export type CameraVocab = Record<CameraGroup, { label: string; terms: { id: string; label: string; video_only: boolean }[] }>;
export type ShotCamera = { shot: string; picked: Partial<Record<CameraGroup, string>>; detected: Record<CameraGroup, string | null>;
  director: { framing: string; lens: string; movement: string; lighting: string; energy: string };
  effective: { framing: string; movement: string; lens: string; lighting: string; focus: string }; changed_since_take: boolean };
export type EditorPackage ={ path: string; folder: string; target: "premiere" | "resolve" | "aftereffects"; app: string; film: string; sequences: number; shot_clips: number; cutaway_clips?: number;
  missing: string[]; steps: string; markers?: number; stems?: { name: string; kind: "music" | "vocals" | "dialogue" | "mix"; speaker?: string | null }[]; captions?: string | null; edl?: string | null };
export type SpokenLine = { id: string; character: string; text: string; start: number; emotion?: string | null; onscreen?: boolean; duck?: boolean; gain_db?: number; recording?: string; recording_name?: string;
  state?: "recorded" | "voiced" | "to voice" | "no voice" | "stale"; duration?: number | null; end?: number | null };
export type SpokenRead = { lines: SpokenLine[]; voices: Record<string, VoiceEntry>; muted: string[]; speakers: string[]; duration: number; presets: { id: string; label: string }[]; emotions: string[];
  eleven_models: { id: string; label: string }[]; eleven_key: boolean; to_make: number; missing_voice: string[]; voiced?: number; recorded?: number; reused?: number };
export type SpokenEstimate = { lines: number; characters: number; usd: number | null; basis: string; model: string; eleven_characters?: number; eleven_credits?: number };
export type FontEntry ={ id: string; name: string; file: string };
export type FontList = { installed: FontEntry[]; project: FontEntry[]; default: string };
export type SongPlan ={ sections: { name: string; lines: number; seconds: number }[]; seconds: number; warnings: string[] };
export type SongMade = { path: string; seconds: number; asked_seconds: number; model: string; bytes: number };
export type RefGenStatus ={ candidates: RefCandidate[]; jobs: RefJob[] };
export type PictureCard = { id: string; name: string; kind: "character" | "set" | "prop" | "wardrobe" | "choreo"; picture: string | null; yours: boolean; owner: string; owner_ready: boolean;
  state: "missing" | "making" | "waiting" | "approved" | "yours"; pending: { job: string; output: string; model: string } | null; error: string | null; prompt: string; prompt_from: string };
export type PictureCards = { cards: PictureCard[]; working: boolean };
export type ScriptPlan = { title: string; format?: string; characters: string[]; warnings: string[];
  totals: { acts: number; numbers: number; scenes: number; lines: number; songs_matched: number; songs_missing: number };
  acts: { name: string; items: { kind: "number" | "scene"; title: string; lines?: unknown[]; song?: string | null }[] }[] };
export type VoiceEntry = { voice_id: string; speed: number; pitch?: number; emotion?: string | null; provider?: "elevenlabs"; voice_name?: string; model?: string;
  stability?: number; similarity?: number; style?: number };
export type ShowStatus = { dir: string; title: string; duration: number; acts: { index: number; name: string; items: ShowItem[]; costumes: Record<string, { file?: string; note?: string }> }[];
  voices: Record<string, VoiceEntry>; characters: string[];
  look?: unknown; aspect_ratio?: string; routing?: unknown; cast_dir: string;
  budget: { cap_usd: number | null; spent_usd: number; rate_per_shot: number | null; remaining_shots: number; estimate_remaining_usd: number | null;
            remaining_usd: number | null; over: boolean; near: boolean; estimate_over: boolean } };

export type LightDesign = { term: string; label: string; kelvin: number; contrast: string; level: number; key: string; accent: string; motion: string; practical: boolean; haze: boolean; wording: string };
export type LightShot = { shot: string; scene: number; start: number; end: number; section: string; mood: string; label: string; valence: number; arousal: number; intensity: number;
  confidence: number; also: string[]; held: boolean; user_set: boolean; director: string; design: LightDesign; why: string };
export type LightingPlan = { shots: LightShot[]; scenes: { scene: number; heading: string; from: string; to: string; arc: string; terms: string[] }[]; count: number; user_set: number };

export type ComfyInstallPlan = { dest: string; source: string; ok: boolean; reason: string; warnings: string[]; installed?: boolean; path?: string; start?: string | null; manual_url?: string;
  gpu?: string; vendor?: string | null; vram_gb?: number | null; tag?: string; asset?: { name: string; size: number; url: string; sha256: string | null }; download_gb?: number; need_gb?: number; free_gb?: number | null };

export type ComposeState = { shot: string; shot_seconds: number; video: string | null; video_seconds: number | null; image: string | null; image_is_start: boolean;
  orientation: "video" | "image"; quality: "std" | "pro"; background: "video" | "image"; note: string; notes: string[]; ready: boolean; missing: string[]; prompt: TakePrompt };
export type TakePrompt = { mode: "auto" | "mine"; text: string; only: boolean };
export type PromptIssue = { level: "problem" | "warn" | "tip"; text: string };
export type PromptRecipe = { id: string; title: string; blurb: string; text: string };
export type PromptWrite = { prompt: string; why: string; tips: string[]; source: "ai" | "template"; issues: PromptIssue[] };
export type PromptPreview = { prompt: string; chars: number; limit: number; left_out: string[] };
export type ComposeModels = { start_end: CatalogItem[]; references: CatalogItem[]; motion: CatalogItem[] };

export type HistoryEntry = { id: string; at: number | null; label: string };
export type ShotHistory = { undo: HistoryEntry[]; redo: HistoryEntry[]; undo_count: number; redo_count: number; label?: string };
export type MotionClip = { id: string; name: string; seconds: number | null; width: number | null; height: number | null; added: number | null; thumb: string | null; tags?: string[]; path?: string; already?: boolean };

export type DirectorStyle = { id: string; name: string; tagline: string; craft: string[]; shot_seconds: [number, number]; cutting: string; camera: string; light: string; performance: string; motifs: string[]; look: string | null };
export type DirectorStyleResult = { style: DirectorStyle | null; treatment: string; styles?: { id: string; name: string; tagline: string; region?: string; look: string | null }[]; look_note?: string; model?: string };
export type ChatWho = { provider: string; name: string; local: boolean; model: string };
export type ChatTurn = { role: "user" | "assistant"; content: string };
export type ChatStep = { tool: string; args?: Record<string, unknown>; status: "done" | "proposed" | "refused"; detail?: string; proposal?: string; cost?: { usd?: number | null } | null };
export type ChatReply = { reply: string; steps: ChatStep[]; proposals: string[]; mode: "propose" | "apply"; model?: string; not_saved?: boolean };
