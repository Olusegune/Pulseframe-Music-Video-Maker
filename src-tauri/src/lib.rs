//! PULSEFRAME desktop core: projects on disk, OS keychain, and the analysis/director engine.
//!
//! The engine (Python) runs as a hidden background process; its JSON-line progress is
//! forwarded to the UI as `engine-progress` events. Provider keys live only in the OS
//! credential store and are handed to an engine process through its environment.

use serde_json::{json, Value};
use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter, Manager};

const KEY_SERVICE: &str = "pulseframe";
const PROVIDERS: [&str; 8] = ["openai", "fal", "kie", "google", "elevenlabs", "openrouter", "topaz", "anthropic"];

// ---- S-01: the spend confirmation -------------------------------------------------------------------------------------------------------
// A billable batch is queued only with a token that the confirmation sheet's Confirm button obtained from `confirm_spend`. A token is
// random, single-use, short-lived and bound to one batch (project folder, provider, kind and the shots, sorted), so it cannot be reused
// for a different or bigger batch. It does not prove a human clicked (the UI is trusted code), but a screen that forgets to ask is
// refused here instead of charging, and a stray `invoke("queue_render")` cannot spend.
const SPEND_TTL: std::time::Duration = std::time::Duration::from_secs(120);
const SPEND_MAX_OPEN: usize = 64;

#[derive(Default)]
struct SpendLedger {
    open: Vec<(String, String, std::time::Instant)>,   // (token, batch key, issued)
}

impl SpendLedger {
    fn prune(&mut self, now: std::time::Instant) {
        self.open.retain(|(_, _, at)| now.saturating_duration_since(*at) < SPEND_TTL);
        if self.open.len() > SPEND_MAX_OPEN {
            let extra = self.open.len() - SPEND_MAX_OPEN;
            self.open.drain(..extra);
        }
    }
    fn mint(&mut self, token: String, key: String, now: std::time::Instant) -> String {
        self.prune(now);
        self.open.push((token.clone(), key, now));
        token
    }
    /// Spends the token (it is gone whether or not the rest of the queueing succeeds) when it exists, is fresh and was issued for this exact batch.
    fn redeem(&mut self, token: &str, key: &str, now: std::time::Instant) -> bool {
        self.prune(now);
        match self.open.iter().position(|(t, _, _)| t == token) {
            Some(i) => self.open.remove(i).1 == key,
            None => false,
        }
    }
}

static SPEND: std::sync::Mutex<SpendLedger> = std::sync::Mutex::new(SpendLedger { open: Vec::new() });

/// The batch a token is bound to. The shots are sorted, so the order a screen lists them in does not matter.
fn spend_key(dir: &str, provider: &str, kind: &str, shots: &[String]) -> String {
    let mut s: Vec<&str> = shots.iter().map(String::as_str).collect();
    s.sort_unstable();
    json!([dir, provider, kind, s]).to_string()
}

/// Local ComfyUI renders cost nothing, so they need no confirmation.
fn spend_free(provider: &str) -> bool {
    provider == "comfyui"
}

fn new_spend_token() -> Result<String, String> {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b).map_err(|_| "The computer could not make a safe random number, so nothing was queued.".to_string())?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}

fn redeem_spend(token: Option<&str>, dir: &str, provider: &str, kind: &str, shots: &[String]) -> Result<(), String> {
    if spend_free(provider) {
        return Ok(());
    }
    let key = spend_key(dir, provider, kind, shots);
    let ok = token.map(|t| SPEND.lock().map(|mut l| l.redeem(t, &key, std::time::Instant::now())).unwrap_or(false)).unwrap_or(false);
    if ok {
        Ok(())
    } else {
        Err("This render was not confirmed, or the confirmation ran out or was for a different batch. Nothing was queued: open the render sheet, check the price and confirm again.".into())
    }
}

/// The batch a retry would send, read from the project's own job record rather than from what the screen says.
fn retry_batch(record: &str, job: &str) -> Result<(String, String, String), String> {
    let bad = || "That render job could not be found in the project's record, so nothing was sent.".to_string();
    let v: Value = serde_json::from_str(record).map_err(|_| bad())?;
    let j = v["jobs"].as_array().and_then(|a| a.iter().find(|j| j["id"].as_str() == Some(job))).ok_or_else(bad)?;
    Ok((j["provider"].as_str().ok_or_else(bad)?.to_string(),
        j["kind"].as_str().filter(|k| !k.is_empty()).unwrap_or("video").to_string(),
        j["shot_id"].as_str().ok_or_else(bad)?.to_string()))
}

/// Called by a confirmation sheet's Confirm button, just before it queues the batch it showed the price of. Returns a one-use token
/// (empty for free ComfyUI work) that `queue_render` (and applying an agent's render request) requires.
#[tauri::command]
fn confirm_spend(dir: String, shots: Vec<String>, provider: String, kind: Option<String>) -> Result<String, String> {
    let dir = project_dir(&dir)?.to_string_lossy().to_string();
    if spend_free(&provider) {
        return Ok(String::new());
    }
    let key = spend_key(&dir, &provider, &kind.unwrap_or_else(|| "video".into()), &shots);
    let token = new_spend_token()?;
    let mut l = SPEND.lock().map_err(|_| "Could not record the confirmation.".to_string())?;
    Ok(l.mint(token, key, std::time::Instant::now()))
}

/// The batch an engine command is about to queue, as `pulseframe_analysis.spendplan` reports it (the S-01 follow-up paths). Free work has provider "comfyui".
#[derive(Debug, PartialEq)]
struct SpendPlan {
    provider: String,
    kind: String,
    shots: Vec<String>,
}

fn spend_plan_from(v: &Value) -> Result<SpendPlan, String> {
    let bad = || "The engine did not say what this would queue, so nothing was queued.".to_string();
    Ok(SpendPlan {
        provider: v["provider"].as_str().ok_or_else(bad)?.to_string(),
        kind: v["kind"].as_str().ok_or_else(bad)?.to_string(),
        shots: v["shots"].as_array().ok_or_else(bad)?.iter().map(|s| s.as_str().map(String::from).ok_or_else(bad)).collect::<Result<_, _>>()?,
    })
}

/// Whether an engine command's action can queue a billable render, so it needs a spend token. Everything else is free and never asks the engine for a plan.
fn spend_needed(command: &str, action: &str, data: &Value) -> bool {
    match command {
        "retry_cheaper" => action == "retry",
        "restyle" => action == "queue",
        "hand_fix" => action == "queue",
        "rerender" => action == "queue",
        "nb3_tools" => action == "run",
        "keyframe_set" => matches!(action, "remake_run" | "remodel_run" | "style_remake_run"),
        "supervisor" => matches!(action, "decide" | "decide_many") && matches!(data["action"].as_str(), Some("fix") | Some("regenerate")),
        "compose" => action == "queue_motion",
        "overnight" => action == "start",
        "budget" => action == "reroute",
        _ => false,
    }
}

fn engine_spend_plan(app: &AppHandle, command: &str, dir: &str, action: &str, data: &Value) -> Result<Value, String> {
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.spendplan".into(), command.into(), action.into(), dir.into(), "--data".into(), data.to_string()];
    run_engine_result(app, "spend_plan", &args, &provider_env())
}

/// What `command`/`action` would queue, exactly (nothing is queued or sent). A confirmation sheet's Confirm button asks this, then `confirm_spend`
/// for that batch, then runs the command with the token.
#[tauri::command]
async fn spend_plan(app: AppHandle, command: String, action: String, dir: String, data: Option<Value>) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let data = data.unwrap_or_else(|| json!({}));
    tauri::async_runtime::spawn_blocking(move || engine_spend_plan(&app, &command, &d, &action, &data)).await.map_err(err)?
}

/// Before an engine command that can spend runs: asks the engine for the exact batch it would queue and spends the token on it. Free work passes.
/// `dir` is the project folder as `project_dir` gave it.
fn gate_spend(app: &AppHandle, command: &str, dir: &str, action: &str, data: &Value, token: Option<&str>) -> Result<(), String> {
    if !spend_needed(command, action, data) {
        return Ok(());
    }
    let plan = spend_plan_from(&engine_spend_plan(app, command, dir, action, data)?)?;
    redeem_spend(token, dir, &plan.provider, &plan.kind, &plan.shots)
}

async fn gate_spend_async(app: &AppHandle, command: &'static str, dir: &str, action: &str, data: &Value, token: Option<String>) -> Result<(), String> {
    if !spend_needed(command, action, data) {
        return Ok(());
    }
    let (app, dir, action, data) = (app.clone(), dir.to_string(), action.to_string(), data.clone());
    tauri::async_runtime::spawn_blocking(move || gate_spend(&app, command, &dir, &action, &data, token.as_deref())).await.map_err(err)?
}

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

fn projects_root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().document_dir().map_err(err)?.join("PULSEFRAME");
    fs::create_dir_all(&dir).map_err(err)?;
    Ok(dir)
}

/// Where the engine lives.
/// - Development: the repo's `analysis/` folder with its `.venv`.
/// - Installed app: engine code ships as app resources (`engine/`), and a private Python environment is
///   set up once, on first launch, in the user's local app-data folder (see `setup_engine`).
static ENGINE: std::sync::OnceLock<(PathBuf, PathBuf)> = std::sync::OnceLock::new();

fn dev_engine() -> Option<(PathBuf, PathBuf)> {
    // Release builds always use their own engine (exactly what customers get); the source tree's engine is for
    // `tauri dev`, or a release build started with PULSEFRAME_DEV_ENGINE=1.
    if !cfg!(debug_assertions) && std::env::var_os("PULSEFRAME_DEV_ENGINE").is_none() {
        return None;
    }
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("analysis");
    let py = if cfg!(windows) { dir.join(".venv").join("Scripts").join("python.exe") } else { dir.join(".venv").join("bin").join("python") };
    (py.exists() && dir.join("pulseframe_analysis").exists()).then_some((dir, py))
}

fn installed_env(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|d| d.join("engine-env"))
}

fn init_engine(app: &AppHandle) {
    let _ = ENGINE.get_or_init(|| {
        if let Some(dev) = dev_engine() {
            return dev;
        }
        let code = app.path().resource_dir().map(|r| r.join("engine")).unwrap_or_default();
        let env = installed_env(app).unwrap_or_default();
        let py = env_python(&env);
        link_engine_code(&env, &code);
        (code, py)
    });
}

/// The embedded interpreter ignores PYTHONPATH, so register the engine code with it via a .pth file.
/// Refreshed on every launch in case the app was moved or updated.
fn env_python(env: &Path) -> PathBuf {
    if cfg!(windows) { env.join("python.exe") } else { env.join("python").join("bin").join("python3") }
}

fn site_packages(env: &Path) -> PathBuf {
    if cfg!(windows) { env.join("Lib").join("site-packages") } else { env.join("python").join("lib").join("python3.11").join("site-packages") }
}

fn link_engine_code(env: &Path, code: &Path) {
    let sp = site_packages(env);
    if sp.exists() {
        let want = code.to_string_lossy().to_string();
        let pth = sp.join("pulseframe_engine.pth");
        if fs::read_to_string(&pth).map(|c| c.trim() != want).unwrap_or(true) {
            let _ = fs::write(&pth, want);
        }
    }
}

fn engine_dir() -> PathBuf {
    ENGINE.get().map(|e| e.0.clone()).unwrap_or_default()
}

fn engine_python() -> PathBuf {
    ENGINE.get().map(|e| e.1.clone()).unwrap_or_default()
}

fn read_json(path: &Path) -> Option<Value> {
    fs::read_to_string(path).ok().and_then(|s| serde_json::from_str(&s).ok())
}

const STATE_FILES: [&str; 7] = ["project.json", "shots.json", "keyframes.json", "jobs.json", "directed.json", "production.json", "overlays.json"];

/// A project file that cannot be read may still hold work that can be recovered, so it is never written over.
fn keep_damaged(path: &Path) -> Result<(), String> {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if !STATE_FILES.contains(&name) {
        return Ok(());
    }
    let Ok(raw) = fs::read(path) else { return Ok(()) };
    let body = raw.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&raw);
    if !raw.is_empty() && serde_json::from_slice::<Value>(body).is_err() {
        return Err(format!("This project's file {name} is damaged, so nothing was changed. Restore the project from a backup (or from a copy of it) and try again."));
    }
    Ok(())
}

fn write_json(path: &Path, v: &Value) -> Result<(), String> {
    keep_damaged(path)?;
    // Write-then-rename so a crash never leaves a half-written project file.
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, serde_json::to_string_pretty(v).map_err(err)?).map_err(err)?;
    fs::rename(&tmp, path).map_err(err)
}

fn update_project(dir: &Path, patch: Value) -> Result<(), String> {
    let path = dir.join("project.json");
    let mut p = read_json(&path).unwrap_or_else(|| json!({}));
    if let (Some(obj), Some(add)) = (p.as_object_mut(), patch.as_object()) {
        for (k, v) in add {
            obj.insert(k.clone(), v.clone());
        }
    }
    write_json(&path, &p)
}

/// Run one engine job, forwarding progress lines to the UI. Returns stderr tail on failure.
fn run_engine(app: &AppHandle, job: &str, args: &[String], envs: &[(&str, String)]) -> Result<(), String> {
    run_engine_result(app, job, args, envs).map(|_| ())
}

/// Like run_engine, but returns the `data` of the engine's final `{"event":"result"}` line.
fn run_engine_result(app: &AppHandle, job: &str, args: &[String], envs: &[(&str, String)]) -> Result<Value, String> {
    init_engine(app);
    let mut cmd = Command::new(engine_python());
    cmd.args(args)
        .current_dir(engine_dir())
        .env("PYTHONPATH", engine_dir())
        .env("PYTHONIOENCODING", "utf-8")
        .env("PF_LIGHT", if LIGHT.load(std::sync::atomic::Ordering::Relaxed) { "1" } else { "0" })
        .env("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    for (k, v) in envs {
        cmd.env(k, v);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: never flash a console at the user
    }
    let mut child = cmd.spawn().map_err(|e| format!("Could not start the engine: {e}"))?;
    let mut stderr = child.stderr.take().unwrap();
    let err_thread = std::thread::spawn(move || {
        let mut s = String::new();
        let _ = stderr.read_to_string(&mut s);
        s
    });
    let mut engine_error: Option<String> = None;
    let mut result = Value::Null;
    for line in BufReader::new(child.stdout.take().unwrap()).lines().map_while(Result::ok) {
        if let Ok(mut v) = serde_json::from_str::<Value>(&line) {
            if v["event"] == "error" {
                engine_error = v["message"].as_str().map(String::from);
            }
            if v["event"] == "result" {
                result = v["data"].take();
                continue;
            }
            v["task"] = json!(job);
            let _ = app.emit("engine-progress", v);
        }
    }
    let status = child.wait().map_err(err)?;
    let stderr_text = err_thread.join().unwrap_or_default();
    if status.success() && engine_error.is_none() {
        return Ok(result);
    }
    let tail: String = stderr_text.lines().rev().take(6).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");
    Err(engine_error.unwrap_or(tail))
}

fn slug(title: &str) -> String {
    let s: String = title
        .chars()
        .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' { c } else { ' ' })
        .collect();
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if s.is_empty() { "Untitled".into() } else { s }
}

// ---------- splash ----------

static LAUNCHED: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
/// How long the splash stays: long enough to read (it used to be 1.2 s, which was gone before anyone saw it). The person can close it sooner with the X, or open the guide from it.
const SPLASH_MIN: std::time::Duration = std::time::Duration::from_millis(4500);
static SPLASH_SKIP: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static OPEN_GUIDE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// How far opening has got, for the splash's progress bar: the main window reports each step as it really finishes. 0 = not yet.
const BOOT_STEPS: [&str; 3] = ["ui", "engine", "projects"];
const BOOT_STATES: [&str; 3] = ["ok", "setup", "failed"];
static BOOT: [std::sync::atomic::AtomicU8; 3] = [std::sync::atomic::AtomicU8::new(0), std::sync::atomic::AtomicU8::new(0), std::sync::atomic::AtomicU8::new(0)];

/// Only the known step and state names are accepted; anything else is ignored.
#[tauri::command]
fn boot_step(step: String, state: String) {
    if let (Some(i), Some(s)) = (BOOT_STEPS.iter().position(|x| *x == step), BOOT_STATES.iter().position(|x| *x == state)) {
        BOOT[i].store(s as u8 + 1, std::sync::atomic::Ordering::Relaxed);
    }
}

#[tauri::command]
fn splash_state() -> Value {
    let mut out = serde_json::Map::new();
    for (i, name) in BOOT_STEPS.iter().enumerate() {
        let n = BOOT[i].load(std::sync::atomic::Ordering::Relaxed) as usize;
        if n > 0 {
            out.insert((*name).into(), json!(BOOT_STATES[n - 1]));
        }
    }
    Value::Object(out)
}

/// The window is dark (tauri.conf.json says so) but on Windows the menu bar under the title bar was drawn white. Ask for the dark theme explicitly.
/// The menu is no longer taken off and put back to repaint it: done while the window was still hidden, that could leave the window with no menu bar at all.
fn dark_chrome(w: &tauri::WebviewWindow) {
    let _ = w.set_theme(Some(tauri::Theme::Dark));
}

/// Called by the UI after its first paint: keep the splash for its minimum (or until the person closes it), then close it and reveal the fully drawn main window.
#[tauri::command]
async fn app_ready(app: AppHandle) {
    use std::sync::atomic::Ordering;
    let started = *LAUNCHED.get_or_init(std::time::Instant::now);
    while started.elapsed() < SPLASH_MIN && !SPLASH_SKIP.load(Ordering::Relaxed) {
        tokio_sleep(std::time::Duration::from_millis(80)).await;
    }
    if let Some(main) = app.get_webview_window("main") {
        dark_chrome(&main);
        let _ = main.show();
        let _ = main.set_focus();
        #[cfg(windows)]
        let _ = main.show_menu();      // once the window is up: the File, View and Help bar must be there
    }
    if let Some(splash) = app.get_webview_window("splashscreen") {
        let _ = splash.close();
    }
    if OPEN_GUIDE.swap(false, Ordering::Relaxed) {
        tokio_sleep(std::time::Duration::from_millis(500)).await;     // the window listens for the menu a moment after it appears
        let _ = app.emit("menu", "help");
    }
}

/// The splash's own buttons: close it now (the X), or close it and open the documentation. If the main window is not drawn yet, `app_ready` finishes the job the moment it is.
#[tauri::command]
fn splash_close(app: AppHandle, guide: Option<bool>) {
    use std::sync::atomic::Ordering;
    SPLASH_SKIP.store(true, Ordering::Relaxed);
    if guide.unwrap_or(false) {
        OPEN_GUIDE.store(true, Ordering::Relaxed);
    }
    let main_shown = app.get_webview_window("main").and_then(|m| m.is_visible().ok()).unwrap_or(false);
    if main_shown {
        if let Some(splash) = app.get_webview_window("splashscreen") {
            let _ = splash.close();
        }
        if OPEN_GUIDE.swap(false, Ordering::Relaxed) {
            let _ = app.emit("menu", "help");
        }
    }
}

async fn tokio_sleep(d: std::time::Duration) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(d)).await;
}

// ---------- engine setup (installed app, first launch) ----------

#[tauri::command]
fn engine_status(app: AppHandle) -> Value {
    init_engine(&app);
    let py = engine_python();
    let ready = py.exists() && engine_dir().join("pulseframe_analysis").exists()
        && (dev_engine().is_some() || installed_env(&app).map(|e| e.join(".ready")).is_some_and(|m| m.exists()));
    json!({"ready": ready, "dev": dev_engine().is_some(), "gpu": has_nvidia_gpu(), "python": py.to_string_lossy()})
}

fn has_nvidia_gpu() -> bool {
    let mut cmd = Command::new("nvidia-smi");
    cmd.arg("-L").stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    cmd.output().map(|o| o.status.success() && String::from_utf8_lossy(&o.stdout).contains("GPU")).unwrap_or(false)
}

fn setup_step(app: &AppHandle, step: u32, total: u32, label: &str) {
    let _ = app.emit("engine-setup", json!({"step": step, "total": total, "label": label}));
}

fn run_quiet(program: &str, args: &[&str], cwd: Option<&Path>) -> Result<(), String> {
    let mut cmd = Command::new(program);
    cmd.args(args).stdout(Stdio::null()).stderr(Stdio::piped());
    if let Some(c) = cwd {
        cmd.current_dir(c);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let out = cmd.output().map_err(|e| format!("Couldn't run {program}: {e}"))?;
    if out.status.success() {
        Ok(())
    } else {
        let e = String::from_utf8_lossy(&out.stderr);
        Err(e.lines().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n"))
    }
}

/// Standalone CPython for macOS (python-build-standalone). Newest 3.11 build, or a known-good fallback.
fn mac_python_url() -> String {
    let arch = if cfg!(target_arch = "aarch64") { "aarch64" } else { "x86_64" };
    let fallback = format!("https://github.com/astral-sh/python-build-standalone/releases/download/20260924/\
cpython-3.11.16+20260924-{arch}-apple-darwin-install_only.tar.gz");
    let out = Command::new(system_tool("curl")).args(["-sL", "--fail", "-H", "User-Agent: PULSEFRAME",
        "https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest"]).output();
    let Ok(o) = out else { return fallback };
    let Ok(v) = serde_json::from_slice::<Value>(&o.stdout) else { return fallback };
    let want = format!("{arch}-apple-darwin-install_only.tar.gz");
    v["assets"].as_array().into_iter().flatten()
        .filter_map(|a| Some((a["name"].as_str()?, a["browser_download_url"].as_str()?)))
        .find(|(n, _)| n.starts_with("cpython-3.11.") && n.ends_with(&want))
        .map(|(_, u)| u.to_string()).unwrap_or(fallback)
}

const PY_EMBED: &str = "https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip";
/// SHA-256 of that file. python.org publishes an MD5 for it (6d9aa08531d48fcc261ba667e2df17c4); the file was downloaded over HTTPS on 2026-10-16, its MD5 matched the published one, and
/// this is its SHA-256. A download that does not match is thrown away and fetched again. Update both lines together when PY_EMBED changes.
const PY_EMBED_SHA256: &str = "009d6bf7e3b2ddca3d784fa09f90fe54336d5b60f0e0f305c37f400bf83cfd3b";
/// pip's installer script, pinned to one commit of pypa/get-pip and checked against its SHA-256 before it is run (it used to be fetched from bootstrap.pypa.io unchecked, and a script
/// that is downloaded and run is only as safe as the address it came from). To update: take a newer commit of https://github.com/pypa/get-pip, download public/get-pip.py from it,
/// and change the commit in the address and the digest together.
const GET_PIP: &str = "https://raw.githubusercontent.com/pypa/get-pip/f6f644156f23dfe9acc06e7b9ca75eee311f2e37/public/get-pip.py";
const GET_PIP_SHA256: &str = "fb24e693bab954209a063d90953621412ccad4a500905a726286e038f508ddf6";

/// A tool that comes with the operating system, by its full path on Windows (`System32`), so that a folder earlier on the search path cannot stand in for it.
fn system_tool(name: &str) -> PathBuf {
    if cfg!(windows) {
        if let Some(root) = std::env::var_os("SystemRoot") {
            let p = PathBuf::from(root).join("System32").join(name);
            if p.exists() {
                return p;
            }
        }
    }
    PathBuf::from(name)
}

/// The hex digest on the line certutil (Windows) or shasum (macOS, Linux) prints for a file.
fn parse_digest(out: &str) -> Option<String> {
    out.lines().map(|l| l.split_whitespace().collect::<String>().to_lowercase())
        .find(|l| l.len() == 64 && l.chars().all(|c| c.is_ascii_hexdigit()))
        .or_else(|| out.split_whitespace().map(str::to_lowercase).find(|w| w.len() == 64 && w.chars().all(|c| c.is_ascii_hexdigit())))
}

/// SHA-256 of a file, from the operating system's own tool (so no extra component is needed).
fn file_sha256(p: &Path) -> Result<String, String> {
    let path = p.to_string_lossy().to_string();
    let mut cmd = if cfg!(windows) { let mut c = Command::new(system_tool("certutil.exe")); c.args(["-hashfile", &path, "SHA256"]); c } else { let mut c = Command::new("shasum"); c.args(["-a", "256", &path]); c };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let out = cmd.output().map_err(|e| format!("Couldn't check the download: {e}"))?;
    parse_digest(&String::from_utf8_lossy(&out.stdout)).ok_or_else(|| "Couldn't check the download.".to_string())
}

/// Download a file so that a poor connection does not start it over: it is kept as `<name>.part` while it arrives, picks up where it stopped if the connection drops (curl -C -),
/// is tried again a few times, and is checked against its SHA-256 when one is known. A file that fails the check is discarded and fetched fresh.
fn download(url: &str, dest: &Path, sha256: Option<&str>) -> Result<(), String> {
    let part = PathBuf::from(format!("{}.part", dest.to_string_lossy()));
    let p = part.to_string_lossy().to_string();
    let mut last = String::new();
    let curl = system_tool(if cfg!(windows) { "curl.exe" } else { "curl" }).to_string_lossy().to_string();
    for attempt in 1..=4u64 {
        let res = run_quiet(&curl,
                            &["-L", "--fail", "-sS", "--connect-timeout", "30", "--retry", "3", "--retry-delay", "3", "-C", "-", "-o", &p, url], None);
        let complete = match &res {
            Ok(()) => true,
            // everything may already be on disk (the server answers "nothing more to send"): the check below decides
            Err(_) => part.exists() && sha256.is_some(),
        };
        if complete && part.exists() {
            match sha256 {
                Some(want) => match file_sha256(&part) {
                    Ok(got) if got == want => { fs::rename(&part, dest).map_err(err)?; return Ok(()); }
                    Ok(_) => { last = "the file that arrived was damaged".into(); let _ = fs::remove_file(&part); }
                    Err(e) => last = e,
                },
                None => { fs::rename(&part, dest).map_err(err)?; return Ok(()); }
            }
        } else if let Err(e) = res {
            last = e;
        }
        std::thread::sleep(std::time::Duration::from_secs(if cfg!(test) { 0 } else { attempt * 3 }));
    }
    Err(format!("Couldn't download {}: {}. Check your internet connection (and that a firewall or antivirus is not blocking PULSEFRAME), then try again: what already arrived is kept, so it will not start over.",
                url.rsplit('/').next().unwrap_or(url), last.lines().last().unwrap_or("no answer")))
}

/// A command that fetches things (pip), tried again if the network drops partway: packages already fetched are kept by pip's own cache, so each try goes further.
fn run_retry(program: &str, args: &[&str], cwd: Option<&Path>, tries: u32) -> Result<(), String> {
    let mut last = String::new();
    for n in 1..=tries {
        match run_quiet(program, args, cwd) {
            Ok(()) => return Ok(()),
            Err(e) => { last = e; if n < tries { std::thread::sleep(std::time::Duration::from_secs(5 * n as u64)); } }
        }
    }
    Err(last)
}

/// A Python that can start: the unpacked files may be half there if a download or the unpacking was cut off.
fn python_works(py: &Path) -> bool {
    py.exists() && run_quiet(&py.to_string_lossy(), &["-c", "import sys"], None).is_ok()
}

/// How much of the engine is on disk so far, for the first-launch progress line.
#[tauri::command]
async fn engine_setup_size(app: AppHandle) -> u64 {
    fn walk(p: &Path) -> u64 {
        fs::read_dir(p).map(|rd| rd.flatten().map(|e| match e.file_type() {
            Ok(t) if t.is_dir() => walk(&e.path()),
            _ => e.metadata().map(|m| m.len()).unwrap_or(0),
        }).sum()).unwrap_or(0)
    }
    let Some(env) = installed_env(&app) else { return 0 };
    tauri::async_runtime::spawn_blocking(move || walk(&env)).await.unwrap_or(0)
}

/// One-time engine install for the packaged app (Windows): private Python 3.11 + pinned engine packages
/// in local app data. GPU builds of PyTorch are used when an NVIDIA card is present. Resumable: each
/// step is skipped if already done.
#[tauri::command]
async fn setup_engine(app: AppHandle) -> Result<Value, String> {
    init_engine(&app);
    if dev_engine().is_some() {
        return Ok(json!({"ready": true, "dev": true}));
    }
    let env = installed_env(&app).ok_or("No app-data folder.")?;
    let reqs = engine_dir().join("requirements-engine.txt");
    tauri::async_runtime::spawn_blocking(move || {
        let total = 5;
        fs::create_dir_all(&env).map_err(err)?;
        let py = env_python(&env);
        let s = |p: &Path| p.to_string_lossy().to_string();
        if !cfg!(windows) && !py.exists() {
            setup_step(&app, 1, total, "Downloading Python for your Mac (about 20 MB)");
            let url = mac_python_url();
            let tgz = env.join("python.tar.gz");
            download(&url, &tgz, None)?;
            run_quiet("tar", &["-xzf", &s(&tgz)], Some(&env))?; // creates env/python/...
            let _ = fs::remove_file(&tgz);
        }
        if cfg!(windows) && py.exists() && !python_works(&py) {      // a cut-off earlier try: unpack again from a fresh copy
            for e in fs::read_dir(&env).map_err(err)?.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if name.starts_with("python") || name.ends_with("._pth") || name.ends_with("_pth") || name.ends_with(".pyd") || name.ends_with(".dll") || name == "LICENSE.txt" {
                    let _ = fs::remove_file(e.path());
                }
            }
        }
        if cfg!(windows) && !py.exists() {
            setup_step(&app, 1, total, "Downloading Python (about 11 MB)");
            let zip = env.join("python.zip");
            download(PY_EMBED, &zip, Some(PY_EMBED_SHA256))?;
            run_quiet("tar.exe", &["-xf", &s(&zip)], Some(&env))?;
            let _ = fs::remove_file(&zip);
            // Embedded Python ignores site-packages until `import site` is enabled.
            if let Some(pth) = fs::read_dir(&env).map_err(err)?.flatten().map(|e| e.path())
                .find(|p| p.extension().and_then(|x| x.to_str()) == Some("_pth")) {
                let body = fs::read_to_string(&pth).map_err(err)?.replace("#import site", "import site");
                fs::write(&pth, format!("{body}\nLib\\site-packages\n")).map_err(err)?;
            }
        }
        if cfg!(windows) && !env.join("Scripts").join("pip.exe").exists() {
            setup_step(&app, 2, total, "Installing the package manager");
            let gp = env.join("get-pip.py");
            download(GET_PIP, &gp, Some(GET_PIP_SHA256))?;
            run_quiet(&s(&py), &[&s(&gp), "--no-warn-script-location"], Some(&env))?;
            let _ = fs::remove_file(&gp);
        }
        let gpu = cfg!(windows) && has_nvidia_gpu();
        setup_step(&app, 3, total, if gpu { "Installing the audio engine for your NVIDIA GPU (about 3 GB)" } else { "Installing the audio engine (about 1 GB)" });
        let mut torch = vec!["-m", "pip", "install", "--no-warn-script-location", "torch==2.6.0", "torchaudio==2.6.0"];
        if gpu {
            torch.extend(["--index-url", "https://download.pytorch.org/whl/cu124"]);
        } else if cfg!(windows) {
            torch.extend(["--index-url", "https://download.pytorch.org/whl/cpu"]);
        } // macOS: the default PyPI wheels already include Apple GPU (MPS) support
        torch.extend(["--retries", "8", "--timeout", "60"]);
        run_retry(&s(&py), &torch, Some(&env), 3)?;
        setup_step(&app, 4, total, "Installing song analysis, lyrics and rendering components");
        run_retry(&s(&py), &["-m", "pip", "install", "--no-warn-script-location", "--retries", "8", "--timeout", "60", "-r", &s(&reqs)], Some(&env), 3)?;
        if gpu {
            run_retry(&s(&py), &["-m", "pip", "install", "--no-warn-script-location", "--retries", "8", "--timeout", "60", "nvidia-cublas-cu12", "nvidia-cudnn-cu12==9.*"], Some(&env), 3)?;
        }
        link_engine_code(&env, &engine_dir());
        setup_step(&app, 5, total, "Checking everything works");
        run_quiet(&s(&py), &["-c", "import librosa, demucs, faster_whisper, openai, anthropic, fal_client, pypdf, imageio_ffmpeg, PIL, yaml, keyring, pulseframe_analysis.render"], Some(&env))?;
        fs::write(env.join(".ready"), "ok").map_err(err)?;
        Ok(json!({"ready": true, "gpu": gpu}))
    }).await.map_err(err)?
}

// ---------- keys ----------

#[tauri::command]
fn key_status() -> Value {
    let mut out = serde_json::Map::new();
    for p in PROVIDERS {
        let ok = keyring::Entry::new(KEY_SERVICE, p)
            .and_then(|e| e.get_password())
            .map(|k| !k.is_empty())
            .unwrap_or(false);
        out.insert(p.into(), json!(ok));
    }
    Value::Object(out)
}

#[tauri::command]
fn set_key(provider: String, key: String) -> Result<(), String> {
    if !PROVIDERS.contains(&provider.as_str()) {
        return Err("Unknown provider".into());
    }
    let key = key.trim();
    if key.is_empty() {
        return Err("Key is empty".into());
    }
    keyring::Entry::new(KEY_SERVICE, &provider).and_then(|e| e.set_password(key)).map_err(err)
}

#[tauri::command]
fn delete_key(provider: String) -> Result<(), String> {
    match keyring::Entry::new(KEY_SERVICE, &provider).and_then(|e| e.delete_credential()) {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(err(e)),
    }
}

// ---------- projects ----------
//
// A project is a folder holding project.json and its media, plus a small `<Title>.pulseframe`
// document file. Double-clicking that file (or choosing it in Open) opens the folder.

const DOC_EXT: &str = "pulseframe";

/// Accept either a project folder or its .pulseframe document and return the folder.
fn project_dir(path: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(path);
    let dir = if p.is_file() { p.parent().map(Path::to_path_buf).unwrap_or(p) } else { p };
    if dir.join("project.json").exists() {
        Ok(dir)
    } else {
        Err("That isn't a PULSEFRAME project.".into())
    }
}

/// Make sure the project has its double-clickable document file (older projects didn't).
fn ensure_doc(dir: &Path) -> Option<PathBuf> {
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            if e.path().extension().and_then(|x| x.to_str()) == Some(DOC_EXT) && e.path().is_file() {
                return Some(e.path());
            }
        }
    }
    let title = read_json(&dir.join("project.json"))
        .and_then(|p| p["title"].as_str().map(String::from))
        .unwrap_or_else(|| "Untitled".into());
    let doc = dir.join(format!("{}.{DOC_EXT}", slug(&title)));
    let body = json!({"format": "pulseframe-project", "version": 1, "data": "project.json",
                      "note": "Open this file with PULSEFRAME. The project's media lives in this folder."});
    fs::write(&doc, serde_json::to_string_pretty(&body).ok()?).ok()?;
    Some(doc)
}

fn recent_path(app: &AppHandle) -> Option<PathBuf> {
    let d = app.path().app_data_dir().ok()?;
    fs::create_dir_all(&d).ok()?;
    Some(d.join("recent.json"))
}

fn remember(app: &AppHandle, dir: &Path) {
    let Some(p) = recent_path(app) else { return };
    let mut list: Vec<String> = read_json(&p).and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default();
    let s = dir.to_string_lossy().to_string();
    list.retain(|x| x != &s);
    list.insert(0, s.clone());
    list.truncate(20);
    let _ = write_json(&p, &json!(list));
    // opening a project brings it back to the Recent list if it was hidden
    if let Some(hp) = hidden_path(app) {
        let mut h = hidden(app);
        if h.iter().any(|x| x == &s) { h.retain(|x| x != &s); let _ = write_json(&hp, &json!(h)); }
    }
}

/// Take a project folder off the Recent list (used when a project that was only just made is thrown away again).
fn forget(app: &AppHandle, dir: &Path) {
    let Some(p) = recent_path(app) else { return };
    let mut list: Vec<String> = read_json(&p).and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default();
    let s = dir.to_string_lossy().to_string();
    list.retain(|x| x != &s);
    let _ = write_json(&p, &json!(list));
}

/// Read a user-chosen text file (lyrics). Only reachable via the native file picker in the UI.
#[tauri::command]
fn read_text(path: String) -> Result<String, String> {
    let meta = fs::metadata(&path).map_err(err)?;
    if meta.len() > 2_000_000 {
        return Err("That file is too large to be lyrics.".into());
    }
    fs::read_to_string(&path).map_err(|_| "Could not read that file as text.".into())
}

/// Projects taken off the Recent list (never deleted: the folders stay where they are).
fn hidden_path(app: &AppHandle) -> Option<PathBuf> {
    recent_path(app).map(|p| p.with_file_name("hidden.json"))
}

fn hidden(app: &AppHandle) -> Vec<String> {
    hidden_path(app).and_then(|p| read_json(&p)).and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default()
}

/// Recent list housekeeping: "remove" one project from the list, "clear" them all, or "restore" everything hidden.
/// Only the list changes; project files are never touched.
#[tauri::command]
fn recents(app: AppHandle, action: String, dir: Option<String>) -> Result<Value, String> {
    let hp = hidden_path(&app).ok_or("No app data folder.")?;
    let rp = recent_path(&app).ok_or("No app data folder.")?;
    let mut h = hidden(&app);
    match action.as_str() {
        "remove" => {
            let d = dir.ok_or("Which project?")?;
            if !h.contains(&d) { h.push(d.clone()); }
            let mut r: Vec<String> = read_json(&rp).and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default();
            r.retain(|x| x != &d);
            write_json(&rp, &json!(r))?;
        }
        "clear" => {
            for p in list_projects(app.clone())? {
                if let Some(d) = p["dir"].as_str() { if !h.iter().any(|x| x == d) { h.push(d.to_string()); } }
            }
            write_json(&rp, &json!([]))?;
        }
        "restore" => h.clear(),
        _ => return Err("Unknown action.".into()),
    }
    write_json(&hp, &json!(h))?;
    Ok(json!({"hidden": h.len()}))
}

#[tauri::command]
fn hidden_count(app: AppHandle) -> usize {
    hidden(&app).len()
}

/// The picture a project is shown with on Home: its first approved keyframe. Only a picture that really is inside the project is handed out.
fn cover(dir: &Path) -> Option<String> {
    let kf = read_json(&dir.join("keyframes.json"))?;
    let root = fs::canonicalize(dir).ok()?;
    for plan in ["directed", "production"].iter().filter_map(|p| kf.get(p)) {
        let mut shots: Vec<(&String, &Value)> = plan.as_object().into_iter().flatten().collect();
        shots.sort_by(|a, b| a.0.cmp(b.0));
        for (_, v) in shots {
            let Some(rel) = v.as_str().and_then(|s| s.strip_prefix("project:")) else { continue };
            let picture = Path::new(rel).extension().and_then(|e| e.to_str()).map(|e| matches!(e.to_ascii_lowercase().as_str(), "png" | "jpg" | "jpeg" | "webp"));
            if picture == Some(true) && fs::canonicalize(dir.join(rel)).map(|f| f.starts_with(&root)).unwrap_or(false) {
                return Some(rel.to_string());
            }
        }
    }
    None
}

#[tauri::command]
fn list_projects(app: AppHandle) -> Result<Vec<Value>, String> {
    let mut out = vec![];
    let mut dirs: Vec<PathBuf> = fs::read_dir(projects_root(&app)?).map_err(err)?.flatten().map(|e| e.path()).collect();
    if let Some(r) = recent_path(&app).and_then(|p| read_json(&p)) {
        for d in r.as_array().into_iter().flatten().filter_map(|v| v.as_str()) {
            let d = PathBuf::from(d);
            if !dirs.contains(&d) {
                dirs.push(d);
            }
        }
    }
    let hide = hidden(&app);
    for dir in dirs {
        if hide.iter().any(|h| Path::new(h) == dir.as_path()) { continue; }
        if let (Ok(meta), Some(s)) = (fs::metadata(dir.join("show.json")), read_json(&dir.join("show.json"))) {   // a show
            let modified = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
            let n = s["items"].as_object().map(|o| o.len()).unwrap_or(0);
            out.push(json!({"title": s["title"], "dir": dir.to_string_lossy(), "modified": modified, "kind": "show", "state": format!("Show · {n} items")}));
            continue;
        }
        let Ok(meta) = fs::metadata(dir.join("project.json")) else { continue };
        if let Some(mut p) = read_json(&dir.join("project.json")) {
            let modified = meta.modified().ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs()).unwrap_or(0);
            p["dir"] = json!(dir.to_string_lossy());
            p["modified"] = json!(modified);
            p["art"] = json!(cover(&dir));                       // never what the project file itself says
            out.push(p);
        }
    }
    out.sort_by(|a, b| b["modified"].as_u64().cmp(&a["modified"].as_u64()));
    Ok(out)
}

#[tauri::command]
fn create_project(app: AppHandle, song_path: String, title: String, lyrics: Option<String>,
                  script_path: Option<String>, look: Option<Value>) -> Result<String, String> {
    let root = projects_root(&app)?;
    let base = slug(&title);
    let mut dir = root.join(&base);
    let mut n = 2;
    while dir.exists() {
        dir = root.join(format!("{base} {n}"));
        n += 1;
    }
    for sub in ["assets", "generations", "thumbnails", "cache", "exports"] {
        fs::create_dir_all(dir.join(sub)).map_err(err)?;
    }
    let src = Path::new(&song_path);
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("wav").to_lowercase();
    let song = format!("song.{ext}");
    fs::copy(src, dir.join(&song)).map_err(|e| format!("Could not copy the song: {e}"))?;
    let mut project = json!({
        "schema_version": 1, "title": title, "song": song, "source_song": song_path,
        "created": std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0),
        "state": "new",
        "look": look.unwrap_or_else(|| json!({"style": "auto"})),
        // the Natural acting style from the start: blinks, breathing and weight shifts are asked for in every prompt (change it under Acting)
        "performance": {"default": "natural", "scenes": {}, "characters": {}, "shots": {}},
        "lip_sync_mode": "auto",
    });
    if let Some(l) = lyrics.filter(|l| !l.trim().is_empty()) {
        fs::write(dir.join("lyrics.txt"), l).map_err(err)?;
        project["lyrics"] = json!("lyrics.txt");
    }
    if let Some(sp) = script_path.filter(|s| !s.is_empty()) {
        let sp = Path::new(&sp);
        let sext = sp.extension().and_then(|e| e.to_str()).unwrap_or("txt").to_lowercase();
        let name = format!("script.{sext}");
        fs::copy(sp, dir.join(&name)).map_err(|e| format!("Could not copy the script: {e}"))?;
        project["script"] = json!(name);
    }
    write_json(&dir.join("project.json"), &project)?;
    ensure_doc(&dir);
    remember(&app, &dir);
    Ok(dir.to_string_lossy().into())
}

#[tauri::command]
fn load_project(app: AppHandle, dir: String) -> Result<Value, String> {
    let resolved = project_dir(&dir)?;
    let doc = ensure_doc(&resolved);
    remember(&app, &resolved);
    let dir = resolved.to_string_lossy().to_string();
    let d = resolved.as_path();
    let project = read_json(&d.join("project.json")).ok_or("This project could not be opened.")?;
    let song = project["song"].as_str().map(|s| d.join(s).to_string_lossy().to_string());
    Ok(json!({
        "dir": dir,
        "project": project,
        "song_path": song,
        "song_map": read_json(&d.join("songmap.json")),
        "production": read_json(&d.join("production.json")),
        "directed": read_json(&d.join("directed.json")),
        "jobs": read_json(&d.join("jobs.json")).map(|j| j["jobs"].clone()).unwrap_or(json!([])),
        "doc": doc.map(|p| p.to_string_lossy().to_string()),
        "keyframes": read_json(&d.join("keyframes.json")).unwrap_or(json!({})),
        "concepts": read_json(&d.join("concepts.json")),
        "treatment": read_json(&d.join("treatment.json")),
    }))
}

#[tauri::command]
async fn analyze_project(app: AppHandle, dir: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = project_dir(&dir)?;
        let project = read_json(&d.join("project.json")).ok_or("Missing project file")?;
        let p = |k: &str| d.join(k).to_string_lossy().to_string();
        update_project(&d, json!({"state": "analyzing"}))?;
        let mut args = vec!["-m".into(), "pulseframe_analysis".into(),
                            p(project["song"].as_str().unwrap_or("song.wav")),
                            "--out".into(), p("songmap.json"), "--work-dir".into(), p("cache/stems")];
        if let Some(l) = project["lyrics"].as_str() {
            args.push("--lyrics".into());
            args.push(p(l));
        }
        run_engine(&app, "analysis", &args, &[])?;
        if let Some(s) = project["script"].as_str() {
            let _ = app.emit("engine-progress", json!({"task": "analysis", "stage": "script", "progress": 1.0}));
            // A free-form story has no scenes to place: keep the analysis and let creative directions use it instead.
            if let Err(e) = run_engine(&app, "script", &["-m".into(), "pulseframe_analysis.script_import".into(),
                                                        p(s), p("songmap.json"), p("production.json")], &[]) {
                update_project(&d, json!({"script_note": e}))?;
            }
        }
        // an imported Producer package waits for the song map to place its shots
        if read_json(&d.join("project.json")).map(|p| p["producer_pending"] == json!(true)).unwrap_or(false) {
            let _ = run_engine(&app, "producer", &["-m".into(), "pulseframe_analysis.producer_import".into(), "plan".into(),
                                                   d.to_string_lossy().to_string()], &[]);
        }
        update_project(&d, json!({"state": "analyzed"}))
    })
    .await
    .map_err(err)?
}

#[tauri::command]
async fn direct_project(app: AppHandle, dir: String) -> Result<(), String> {
    let env = openai_env()?;
    tauri::async_runtime::spawn_blocking(move || {
        let d = project_dir(&dir)?;
        if !d.join("production.json").exists() {
            return Err("This project has no script plan to direct yet.".into());
        }
        let p = |k: &str| d.join(k).to_string_lossy().to_string();
        run_engine(&app, "director", &["-m".into(), "pulseframe_analysis.director".into(),
                                       p("production.json"), p("songmap.json"), "--out".into(), p("directed.json")],
                   &env)?;
        update_project(&d, json!({"state": "directed"}))
    })
    .await
    .map_err(err)?
}

// ---------- rendering ----------

fn provider_env() -> Vec<(&'static str, String)> {
    let mut env = vec![];
    // OpenAI powers the visual review of finished takes.
    for (provider, var) in [("fal", "FAL_KEY"), ("kie", "KIE_KEY"), ("openai", "PULSEFRAME_OPENAI_KEY"), ("google", "GEMINI_API_KEY"), ("elevenlabs", "ELEVENLABS_KEY"), ("topaz", "TOPAZ_KEY"), ("anthropic", "PULSEFRAME_ANTHROPIC_KEY")] {
        if let Ok(k) = keyring::Entry::new(KEY_SERVICE, provider).and_then(|e| e.get_password()) {
            env.push((var, k));
        }
    }
    env
}

/// Only the key for one provider, for a call that talks to that provider alone (a price check): the process never holds the others.
fn provider_env_only(provider: &str) -> Vec<(&'static str, String)> {
    provider_env().into_iter().filter(|(var, _)| env_var_provider(var) == provider).collect()
}

/// The keys for just these providers (a call that only talks to them, such as voicing a line).
fn provider_env_some(providers: &[&str]) -> Vec<(&'static str, String)> {
    provider_env().into_iter().filter(|(var, _)| providers.contains(&env_var_provider(var))).collect()
}

fn env_var_provider(var: &str) -> &'static str {
    match var { "FAL_KEY" => "fal", "KIE_KEY" => "kie", "PULSEFRAME_OPENAI_KEY" => "openai", "GEMINI_API_KEY" => "google", "ELEVENLABS_KEY" => "elevenlabs", "TOPAZ_KEY" => "topaz", "PULSEFRAME_ANTHROPIC_KEY" => "anthropic", _ => "" }
}

fn render_args(sub: &str, rest: &[String]) -> Vec<String> {
    let mut a = vec!["-m".to_string(), "pulseframe_analysis.render".into(), sub.into()];
    a.extend_from_slice(rest);
    a
}

/// Project folders with a live background renderer, so we never start two for one project.
static RUNNERS: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

/// Start (or keep) the background renderer for a project. It drives every queued/in-flight job,
/// including ones left running when the app was closed, then exits.
#[tauri::command]
fn ensure_renderer(app: AppHandle, dir: String) {
    let Ok(dir) = project_dir(&dir).map(|d| d.to_string_lossy().to_string()) else { return };     // only ever a real project
    {
        let mut r = RUNNERS.lock().unwrap();
        if r.contains(&dir) {
            // A renderer that is running writes cache/render.lock every few seconds. One that has not for two minutes is stuck (a hung network call, say): it would leave
            // everything waiting for ever, so start a fresh one beside it (a job a renderer has taken is not sent by the other; the engine sees to that).
            let age = fs::metadata(Path::new(&dir).join("cache").join("render.lock")).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).map(|e| e.as_secs());
            if age.map(|a| a < 120).unwrap_or(true) {
                // a renderer is running (maybe just finishing): make it look again before it stops,
                // so work queued in that moment is never left waiting
                let mut again = RERUN.lock().unwrap();
                if !again.contains(&dir) { again.push(dir); }
                return;
            }
        } else {
            r.push(dir.clone());
        }
    }
    std::thread::spawn(move || {
        loop {
            let res = run_engine(&app, "render", &render_args("run", std::slice::from_ref(&dir)), &provider_env());
            let mut runners = RUNNERS.lock().unwrap();
            let mut again = RERUN.lock().unwrap();
            if again.contains(&dir) {
                again.retain(|d| d != &dir);
                continue;   // new work arrived while it was running: go round once more
            }
            runners.retain(|d| d != &dir);
            let _ = app.emit("render-idle", json!({"dir": dir, "error": res.err()}));
            break;
        }
    });
}

/// Projects whose renderer should look for work once more before it stops.
static RERUN: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

#[tauri::command]
async fn render_catalog(app: AppHandle, provider: String, kind: Option<String>, refresh: Option<bool>) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let env = provider_env_only(&provider);   // only that service's key, so it can say which models your account has
        let mut args: Vec<String> = vec!["--provider".into(), provider, "--kind".into(), kind.unwrap_or_else(|| "video".into())];
        if refresh.unwrap_or(false) {
            args.push("--refresh".into());   // ask the provider again instead of using today's saved list (to see a model added today)
        }
        run_engine_result(&app, "catalog", &render_args("catalog", &args), &env)
    }).await.map_err(err)?
}

#[tauri::command]
async fn model_manifest(app: AppHandle, provider: String, model: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "manifest", &render_args("manifest", &["--provider".into(), provider, "--model".into(), model]), &[])
    }).await.map_err(err)?
}

fn shot_args(dir: String, shots: Vec<String>, provider: String, model: Option<String>, overrides: Value) -> Vec<String> {
    let mut a = vec![dir, "--shots".into(), shots.join(","), "--provider".into(), provider,
                     "--overrides".into(), overrides.to_string()];
    if let Some(m) = model.filter(|m| !m.is_empty()) {
        a.push("--model".into());
        a.push(m);
    }
    a
}

/// Exactly what would be sent for one shot. Uploads nothing and costs nothing.
#[tauri::command]
async fn render_preview(app: AppHandle, dir: String, shot: String, provider: String, model: Option<String>,
                        overrides: Value, kind: Option<String>) -> Result<Value, String> {
    let dir = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let mut a = shot_args(dir, vec![shot], provider, model, overrides);
        a.extend(["--kind".into(), kind.unwrap_or_else(|| "video".into())]);
        run_engine_result(&app, "preview", &render_args("preview", &a), &[])
    }).await.map_err(err)?
}

/// Queue shots for rendering (billable once the renderer sends them) and start the renderer.
#[tauri::command]
#[allow(clippy::too_many_arguments)]   // the command's arguments are the frontend's call signature
async fn queue_render(app: AppHandle, dir: String, shots: Vec<String>, provider: String, model: Option<String>,
                      overrides: Value, fix_notes: Option<Vec<String>>, kind: Option<String>,
                      source_job: Option<String>, spend_token: Option<String>) -> Result<Value, String> {
    // ComfyUI runs locally with no key; the engine checks that it's reachable.
    let key_ok = provider == "comfyui" || keyring::Entry::new(KEY_SERVICE, &provider).and_then(|e| e.get_password()).is_ok();
    if !key_ok {
        let name = match provider.as_str() { "fal" => "fal.ai", "kie" => "Kie.ai", "google" => "Google Gemini", _ => "provider" };
        return Err(format!("Add your {name} key in Settings first."));
    }
    let dir = project_dir(&dir)?.to_string_lossy().to_string();
    redeem_spend(spend_token.as_deref(), &dir, &provider, kind.as_deref().unwrap_or("video"), &shots)?;
    let app2 = app.clone();
    let d2 = dir.clone();
    let made = tauri::async_runtime::spawn_blocking(move || {
        let mut args = shot_args(d2, shots, provider, model, overrides);
        args.push("--fix-notes".into());
        args.push(json!(fix_notes.unwrap_or_default()).to_string());
        args.extend(["--kind".into(), kind.unwrap_or_else(|| "video".into())]);
        if let Some(s) = source_job {
            args.extend(["--source-job".into(), s]);
        }
        run_engine_result(&app2, "enqueue", &render_args("enqueue", &args), &[])
    }).await.map_err(err)??;
    ensure_renderer(app, dir);
    Ok(made)
}

/// Cost estimate from live provider prices (free; fetches prices only).
#[tauri::command]
async fn render_estimate(app: AppHandle, dir: String, shots: Vec<String>, provider: String, model: Option<String>,
                         kind: Option<String>, overrides: Option<Value>) -> Result<Value, String> {
    let dir = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let provider_for_env = provider.clone();
        let mut args = vec![dir, "--shots".into(), shots.join(","), "--provider".into(), provider,
                            "--kind".into(), kind.unwrap_or_else(|| "video".into())];
        if let Some(m) = model.filter(|m| !m.is_empty()) {
            args.push("--model".into());
            args.push(m);
        }
        if let Some(o) = overrides.filter(|o| o.is_object()) {
            args.push("--overrides".into());
            args.push(o.to_string());
        }
        run_engine_result(&app, "estimate", &render_args("estimate", &args), &provider_env_only(&provider_for_env))
    }).await.map_err(err)?
}

#[tauri::command]
async fn resolve_job(app: AppHandle, dir: String, job: String, action: String, spend_token: Option<String>) -> Result<Value, String> {
    let dir = project_dir(&dir)?.to_string_lossy().to_string();
    if action == "retry" {   // a resend is a new paid request: it needs the same one-use confirmation as any render
        let record = fs::read_to_string(Path::new(&dir).join("jobs.json")).map_err(|_| "The render record could not be read, so nothing was sent.".to_string())?;
        let (provider, kind, shot) = retry_batch(&record, &job)?;
        redeem_spend(spend_token.as_deref(), &dir, &provider, &kind, std::slice::from_ref(&shot))?;
    }
    let app2 = app.clone();
    let d2 = dir.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app2, "resolve", &render_args("resolve", &[d2, "--job".into(), job, "--action".into(), action]), &[])
    }).await.map_err(err)??;
    ensure_renderer(app, dir);
    Ok(res)
}

/// Reference library, storyboard, versions and thumbnails (pulseframe_analysis.library). Nothing billable.
#[tauri::command]
async fn library(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    const ACTIONS: [&str; 30] = ["describe_shot", "storyboard", "thumbs", "library", "upsert", "delete", "replace", "restore", "assign", "reset", "approve", "approve_latest", "lock",
                                 "shot_refs", "pending_keyframes", "approve_keyframes", "bible", "keyframe_options", "choose_keyframe", "reject_keyframe",
                                 "affected", "adopt", "follow_latest", "set_role", "merge", "crop", "set_proportions", "pose_attach", "pose_remove", "pose_status"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown library action.".into());
    }
    project_dir(&dir)?;
    tauri::async_runtime::spawn_blocking(move || {
        let args = vec!["-m".to_string(), "pulseframe_analysis.library".into(), action, dir,
                        "--data".into(), data.unwrap_or_else(|| json!({})).to_string()];
        run_engine_result(&app, "library", &args, &[])
    }).await.map_err(err)?
}

/// 3D sets (pulseframe_analysis.worldlock): rooms with positions and cameras. Free and local, except `ask`: that sends one typed sentence and the set in words to the AI brain and gets back changes to look at. Only actions that take no file path are offered.
#[tauri::command]
async fn real_sets(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 18] = ["list", "get", "box_room", "camera_set", "camera_remove", "character_set", "character_remove", "model_set", "model_remove", "event_set", "event_remove", "render", "undo", "redo", "set_remove", "arrange", "preview", "ask"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = if action == "ask" { openai_env()? } else { vec![] };      // only a sentence goes to the AI brain; everything else is free and local
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.worldlock".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "real_sets", &args, &env)).await.map_err(err)?
}

/// Look at one finished keyframe again with the AI brain (pulseframe_analysis.stills): what is wrong with it, and whether it matches the shot's 3D set. Sends that picture to the brain; makes no new picture.
#[tauri::command]
async fn check_still(app: AppHandle, dir: String, job: String) -> Result<Value, String> {
    if job.is_empty() || job.len() > 64 || !job.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Unknown picture.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = openai_env()?;
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.stills".into(), d, job];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "check_still", &args, &env)).await.map_err(err)?
}

/// What a 3D set gives one shot (pulseframe_analysis.setview): status | use | camera | picture. Free and local: it draws the set into the project's cache.
#[tauri::command]
async fn set_view(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    if !["status", "use", "camera", "picture"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.setview".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "set_view", &args, &[])).await.map_err(err)?
}

/// "Regenerate shot 12 using Kling" -> a proposed action (nothing is sent; the app confirms and prices it first).
#[tauri::command]
async fn parse_action(app: AppHandle, dir: String, note: String, selected: Option<String>, playhead: Option<f64>) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let mut a = vec!["-m".into(), "pulseframe_analysis.actions".into(), d, "--note".into(), note];
        if let Some(s) = selected { a.extend(["--selected".into(), s]); }
        if let Some(p) = playhead { a.extend(["--playhead".into(), format!("{p:.2}")]); }
        run_engine_result(&app, "actions", &a, &provider_env())
    }).await.map_err(err)?
}

/// Providers overview and ComfyUI setup (address, workflows), and the Seedream 5.0 Pro routes. action: status | comfy_config | comfy_add | comfy_remove | seedream | seedream_auto
#[tauri::command]
async fn providers(app: AppHandle, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["status", "comfy_config", "comfy_add", "comfy_remove", "seedream", "seedream_auto"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "providers", &["-m".into(), "pulseframe_analysis.router".into(), action,
                                               data.unwrap_or_else(|| json!({})).to_string()], &provider_env())
    }).await.map_err(err)?
}

// ---------- setup wizard ----------

/// Engine helpers for the setup wizard: probe | extract | transcribe | choreo_get | choreo_set | styles.
#[tauri::command]
async fn onboarding(app: AppHandle, action: String, target: Option<String>, data: Option<Value>) -> Result<Value, String> {
    if !["probe", "extract", "transcribe", "choreo_get", "choreo_set", "styles", "doc_text"].contains(&action.as_str()) {
        return Err("Unknown setup action.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut a = vec!["-m".to_string(), "pulseframe_analysis.onboarding".into(), action.clone()];
        if let Some(t) = target.clone() {
            // project actions take a project folder; probe/extract take a file the user chose
            if action.starts_with("choreo") || action == "transcribe" { project_dir(&t)?; }
            a.push(t);
        }
        if action == "extract" {
            let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
            let out = std::env::temp_dir().join(format!("pulseframe-soundtrack-{stamp}.wav"));
            a.extend(["--out".into(), out.to_string_lossy().to_string()]);
        }
        if let Some(d) = data { a.extend(["--data".into(), d.to_string()]); }
        run_engine_result(&app, "onboarding", &a, &[])
    }).await.map_err(err)?
}

/// Replace a project's master audio (Upload Music step: the user picked a different song).
#[tauri::command]
fn replace_song(dir: String, path: String) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    let src = Path::new(&path);
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("wav").to_lowercase();
    let p = read_json(&d.join("project.json")).ok_or("Missing project file")?;
    if let Some(old) = p["song"].as_str() {
        let _ = fs::remove_file(d.join(old));
    }
    let song = format!("song.{ext}");
    fs::copy(src, d.join(&song)).map_err(|e| format!("Could not copy the song: {e}"))?;
    let _ = fs::remove_file(d.join("songmap.json")); // the old song's map no longer applies
    update_project(&d, json!({"song": song, "source_song": path, "state": "new"}))?;
    Ok(json!({"song": song}))
}

/// Lyrics or a pasted script as text in the project ("" removes it). The song itself is never touched.
#[tauri::command]
fn write_project_text(dir: String, kind: String, text: String) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    let (file, key) = match kind.as_str() { "lyrics" => ("lyrics.txt", "lyrics"), "script" => ("script.txt", "script"),
                                           _ => return Err("Unknown text.".into()) };
    let mut p = read_json(&d.join("project.json")).ok_or("Missing project file")?;
    if text.trim().is_empty() {
        if let Some(o) = p.as_object_mut() { o.remove(key); }
        write_json(&d.join("project.json"), &p)?;
        return Ok(json!({key: null}));
    }
    if kind == "script" {
        // a pasted script replaces an uploaded one only because the user chose to (the UI confirms); keep the file
        if let Some(old) = p["script"].as_str().filter(|o| *o != "script.txt") {
            let _ = fs::rename(d.join(old), d.join(format!("replaced {old}")));
        }
    }
    fs::write(d.join(file), text).map_err(err)?;
    p[key] = json!(file);
    write_json(&d.join("project.json"), &p)?;
    Ok(json!({key: file}))
}

/// Attach a screenplay file (PDF, TXT, MD) as the project's script.
#[tauri::command]
fn attach_script(dir: String, path: String) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    let src = Path::new(&path);
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    if !["pdf", "txt", "md", "fountain"].contains(&ext.as_str()) {
        return Err("Use a PDF, TXT or MD script.".into());
    }
    let name = format!("script.{ext}");
    fs::copy(src, d.join(&name)).map_err(|e| format!("Could not copy the script: {e}"))?;
    update_project(&d, json!({"script": name, "script_source": path}))?;
    Ok(json!({"script": name}))
}

/// Where a project is in the setup wizard: {stage, done: [..], skipped: [..], concept, source_video, ...}.
#[tauri::command]
fn set_onboarding(dir: String, value: Value) -> Result<(), String> {
    let d = project_dir(&dir)?;
    if !value.is_object() {
        return Err("Invalid setup state.".into());
    }
    update_project(&d, json!({"onboarding": value}))
}

/// What a script contains and how it would sit on the song, before anything is changed (pulseframe_analysis.script_import preview): scenes, shots, numbered shots, and the exact reason and an
/// example when nothing could be read. Reads the script from a file or pasted text; writes nothing to the project.
#[tauri::command]
async fn preview_script(app: AppHandle, dir: String, path: Option<String>, text: Option<String>) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    tauri::async_runtime::spawn_blocking(move || {
        let (candidate, temp) = if let Some(t) = text.filter(|t| !t.trim().is_empty()) {
            let c = std::env::temp_dir().join(format!("pulseframe-script-preview-{}.txt", std::process::id()));
            fs::write(&c, t).map_err(err)?;
            (c, true)
        } else if let Some(p) = path {
            let src = PathBuf::from(&p);
            let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
            if !["pdf", "txt", "md", "fountain"].contains(&ext.as_str()) {
                return Err("Use a PDF, TXT, MD or Fountain script.".to_string());
            }
            (src, false)
        } else {
            return Err("Paste a script or choose a file.".into());
        };
        let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.script_import".into(), "preview".into(), candidate.to_string_lossy().to_string()];
        let sm = d.join("songmap.json");
        if sm.exists() { args.push(sm.to_string_lossy().to_string()); }
        let res = run_engine_result(&app, "script", &args, &[]);
        if temp { let _ = fs::remove_file(&candidate); }
        res
    }).await.map_err(err)?
}

/// Studio: use a screenplay (a file, or pasted text) as the project's plan. The script only becomes the project's
/// script if its scenes import; the previous plan, takes and keyframes are archived by the engine, never deleted.
#[tauri::command]
async fn adopt_script(app: AppHandle, dir: String, path: Option<String>, text: Option<String>) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    tauri::async_runtime::spawn_blocking(move || {
        let staging = d.join("cache");
        fs::create_dir_all(&staging).map_err(err)?;
        let (candidate, ext, source) = if let Some(t) = text.filter(|t| !t.trim().is_empty()) {
            let c = staging.join("script-candidate.txt");
            fs::write(&c, t).map_err(err)?;
            (c, "txt".to_string(), None)
        } else if let Some(pth) = path {
            let src = PathBuf::from(&pth);
            let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
            if !["pdf", "txt", "md", "fountain"].contains(&ext.as_str()) {
                return Err("Use a PDF, TXT or MD script.".into());
            }
            let c = staging.join(format!("script-candidate.{ext}"));
            fs::copy(&src, &c).map_err(|e| format!("Could not read the script: {e}"))?;
            (c, ext, Some(pth))
        } else {
            return Err("Paste a script or choose a file.".into());
        };
        let res = run_engine_result(&app, "script", &["-m".into(), "pulseframe_analysis.script_import".into(), "adopt".into(),
                                                     d.to_string_lossy().to_string(), candidate.to_string_lossy().to_string()], &[]);
        let res = match res { Ok(v) => v, Err(e) => { let _ = fs::remove_file(&candidate); return Err(e); } };
        let mut p = read_json(&d.join("project.json")).ok_or("Missing project file")?;
        let name = format!("script.{ext}");
        if let Some(old) = p["script"].as_str() {
            if d.join(old).exists() {
                let _ = fs::rename(d.join(old), d.join(format!("replaced {old}")));
            }
        }
        fs::rename(&candidate, d.join(&name)).map_err(err)?;
        p["script"] = json!(name);
        if let Some(src) = source { p["script_source"] = json!(src); }
        if let Some(o) = p.as_object_mut() { o.remove("script_note"); }
        write_json(&d.join("project.json"), &p)?;
        Ok(res)
    }).await.map_err(err)?
}

/// Choreography Engine: design (OpenAI) or clear the per-shot movement plan.
#[tauri::command]
async fn choreography(app: AppHandle, dir: String, action: String, notes: Option<String>) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = if action == "design" { openai_env()? } else if action == "clear" { vec![] } else { return Err("Unknown action.".into()) };
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "choreo", &["-m".into(), "pulseframe_analysis.choreo".into(), action, d,
                                            "--notes".into(), notes.unwrap_or_default()], &env)
    }).await.map_err(err)?
}

/// Budget guard: balances, project spend and whether a batch fits (status), or move unsent jobs (reroute).
#[tauri::command]
async fn budget(app: AppHandle, action: String, dir: Option<String>, need: Option<Value>, provider: Option<String>, spend_token: Option<String>) -> Result<Value, String> {
    if !["status", "reroute"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    if action == "reroute" {   // moving unsent renders to another service can change the price (S-01)
        let d = project_dir(dir.as_deref().ok_or("Which project?")?)?.to_string_lossy().to_string();
        gate_spend_async(&app, "budget", &d, &action, &json!({ "provider": provider }), spend_token).await?;
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut a = vec!["-m".to_string(), "pulseframe_analysis.budget".into(), action];
        if let Some(d) = dir { a.push(project_dir(&d)?.to_string_lossy().to_string()); }
        if let Some(n) = need { a.extend(["--need".into(), n.to_string()]); }
        if let Some(p) = provider { a.extend(["--provider".into(), p]); }
        run_engine_result(&app, "budget", &a, &provider_env())
    }).await.map_err(err)?
}

/// Bring Your Own Media (pulseframe_analysis.media): own images/clips as takes, moving stills, transitions,
/// a plan cut from the song. Free: nothing is sent to any provider.
#[tauri::command]
async fn media(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["import", "fill", "stills", "motion", "transition", "plan"].contains(&action.as_str()) {
        return Err("Unknown media action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "media", &["-m".into(), "pulseframe_analysis.media".into(), action, d,
                                           "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &[])
    }).await.map_err(err)?
}

/// Continuity Director (pulseframe_analysis.continuity). Only ai_check uses the AI brain (one look per scene).
#[tauri::command]
async fn continuity(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["get", "set", "shot", "chain", "check", "ai_check"].contains(&action.as_str()) {
        return Err("Unknown continuity action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = if action == "ai_check" { openai_env()? } else { vec![] };
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "continuity", &["-m".into(), "pulseframe_analysis.continuity".into(), action, d,
                                                "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &env)
    }).await.map_err(err)?
}

/// Performance profiles (pulseframe_analysis.performance). Free.
#[tauri::command]
async fn performance(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["get", "set"].contains(&action.as_str()) {
        return Err("Unknown performance action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "performance", &["-m".into(), "pulseframe_analysis.performance".into(), action, d,
                                                 "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &[])
    }).await.map_err(err)?
}

/// How each model has done in this project (pulseframe_analysis.track): takes, failures, cost, review verdicts and the free sound check on sung takes. Reads what the project recorded; sends nothing.
#[tauri::command]
async fn track(app: AppHandle, dir: String, action: String) -> Result<Value, String> {
    if action != "stats" {
        return Err("Unknown track action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "track", &["-m".into(), "pulseframe_analysis.track".into(), action, d], &[])
    }).await.map_err(err)?
}

/// Enhancement advice (pulseframe_analysis.enhanceadvice): `advise` measures each shot's take or keyframe and says which are small, soft or grainy compared with the film, with the tool and its
/// published price. Free, local, reads files only: it is given no provider keys and never sends or changes anything.
#[tauri::command]
async fn enhance_advice(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    if action != "advise" {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.enhanceadvice".into(), action, d, "--data".into(), data.unwrap_or_else(|| json!({})).to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "enhanceadvice", &args, &[])).await.map_err(err)?
}

/// AI governance (pulseframe_analysis.governance): `registry` (what every AI part may do), `standing` (this project now) and `activity` (what they did). Free and read-only: it is given no provider
/// keys and never sends, spends or changes anything.
#[tauri::command]
async fn ai_governance(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["registry", "standing", "activity"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.governance".into(), action, d, "--data".into(), data.unwrap_or_else(|| json!({})).to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "governance", &args, &[])).await.map_err(err)?
}

/// Upscale a keyframe or a take (pulseframe_analysis.upscale): Topaz, Recraft and others through Kie.ai or fal.ai. "run" sends one picture or video to the provider, who bills it; the other
/// actions only read or undo. A run is written to the project the moment the provider accepts it, so closing the app does not lose it ("resume").
#[tauri::command]
async fn upscale(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    const ACTIONS: [&str; 6] = ["tools", "status", "resume", "revert", "run", "quote"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown upscale action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "upscale", &["-m".into(), "pulseframe_analysis.upscale".into(), action, d, "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &provider_env())
    }).await.map_err(err)?
}

/// Dance-ready check (pulseframe_analysis.dance): which dance shots can really be danced in (whole body in frame, long enough, cut on the beat). Free, reads files only.
#[tauri::command]
async fn dance(app: AppHandle, dir: String, action: String) -> Result<Value, String> {
    if action != "check" {
        return Err("Unknown dance action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "dance", &["-m".into(), "pulseframe_analysis.dance".into(), action, d], &[])
    }).await.map_err(err)?
}

/// Routing modes and the project budget (pulseframe_analysis.routing).
#[tauri::command]
async fn routing(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["status", "set", "pick", "models", "history"].contains(&action.as_str()) {
        return Err("Unknown routing action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "routing", &["-m".into(), "pulseframe_analysis.routing".into(), action, d,
                                             "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &provider_env())
    }).await.map_err(err)?
}

/// Local Model Manager (pulseframe_analysis.localmodels): Ollama / LM Studio / ComfyUI on this computer.
#[tauri::command]
async fn local_models(app: AppHandle, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["status", "pull", "delete", "use", "start", "lms_get", "unload", "test"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "localmodels", &["-m".into(), "pulseframe_analysis.localmodels".into(), action,
                                                 "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &[])
    }).await.map_err(err)?
}

/// Production Supervisor (pulseframe_analysis.supervisor): list findings, record decisions; Fix / Regenerate queue renders
/// (mode and budget apply in the engine) and start the renderer.
#[tauri::command]
async fn supervisor(app: AppHandle, dir: String, action: String, data: Option<Value>, spend_token: Option<String>) -> Result<Value, String> {
    if !["list", "decide", "decide_many"].contains(&action.as_str()) {
        return Err("Unknown supervisor action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let data = data.unwrap_or_else(|| json!({}));
    gate_spend_async(&app, "supervisor", &d, &action, &data, spend_token).await?;
    let renders = matches!(data["action"].as_str(), Some("fix") | Some("regenerate") | Some("recheck"));
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app2, "supervisor", &["-m".into(), "pulseframe_analysis.supervisor".into(), action, d,
                                                 "--data".into(), data.to_string()], &provider_env())
    }).await.map_err(err)??;
    if renders {
        ensure_renderer(app, dir);
    }
    Ok(res)
}

/// Worldwide creative-direction library (pulseframe_analysis.directions_library). Free.
#[tauri::command]
async fn direction_library(app: AppHandle, action: String, dir: Option<String>, data: Option<Value>) -> Result<Value, String> {
    if !["list", "match", "apply", "save", "delete"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.directions_library".into(), action];
    if let Some(d) = dir { args.push(project_dir(&d)?.to_string_lossy().to_string()); }
    args.extend(["--data".into(), data.unwrap_or_else(|| json!({})).to_string()]);
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "directions", &args, &[])).await.map_err(err)?
}

/// Golden-path helpers (pulseframe_analysis.golden): take status per shot, free preview, Kie/fal split.
#[tauri::command]
async fn golden(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["status", "preview", "split", "changes"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let task = if action == "preview" { "export" } else { "golden" };
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, task, &["-m".into(), "pulseframe_analysis.golden".into(), action, d,
                                         "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &provider_env())
    }).await.map_err(err)?
}

/// Lip-sync check (pulseframe_analysis.lipsync_check): "count" is free; "run" uses the AI brain's vision model.
#[tauri::command]
async fn lipsync_check(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["count", "run", "timing"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = if action == "run" { openai_env()? } else { vec![] };
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "lipsync_check", &["-m".into(), "pulseframe_analysis.lipsync_check".into(), action, d,
                                                   "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &env)
    }).await.map_err(err)?
}

/// Takes never visually checked: count them (free), or check them now (run: one AI look each).
#[tauri::command]
async fn review_backlog(app: AppHandle, dir: String, run: bool) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = if run { provider_env() } else { vec![] };
    tauri::async_runtime::spawn_blocking(move || {
        let mut a = render_args("backlog", &[d]);
        if run { a.push("--run".into()); }
        run_engine_result(&app, "review", &a, &env)
    }).await.map_err(err)?
}

/// ComfyUI without the nodes (pulseframe_analysis.comfy_setup): detect | start | setup. Local only, free.
#[tauri::command]
async fn comfy_setup(app: AppHandle, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["detect", "start", "setup", "downloads", "download", "health", "test"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "comfy", &["-m".into(), "pulseframe_analysis.comfy_setup".into(), action,
                                           "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &[])
    }).await.map_err(err)?
}

/// Compose a shot (pulseframe_analysis.compose): state | set_motion | clear_motion | models | queue_motion. Everything except queue_motion is free and local; queue_motion adds a billable
/// take through the same path as every other render (key check, budget, price shown first by the screen) and starts the renderer.
#[tauri::command]
async fn compose(app: AppHandle, dir: String, action: String, data: Value, spend_token: Option<String>) -> Result<Value, String> {
    const ACTIONS: [&str; 21] = ["state", "set_motion", "clear_motion", "models", "queue_motion", "library_list", "library_add", "library_rename", "library_remove", "library_restore", "library_use", "library_tag", "library_export", "library_import","prompt_set", "prompt_write", "prompt_lint", "prompt_recipes", "prompt_preview", "final_get", "final_set"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    if action == "queue_motion" {
        let provider = data["provider"].as_str().unwrap_or("").to_string();
        if provider != "comfyui" && keyring::Entry::new(KEY_SERVICE, &provider).and_then(|e| e.get_password()).is_err() {
            let name = match provider.as_str() { "fal" => "fal.ai", "kie" => "Kie.ai", "google" => "Google Gemini", _ => "provider" };
            return Err(format!("Add your {name} key in Settings first."));
        }
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    gate_spend_async(&app, "compose", &d, &action, &data, spend_token).await?;
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.compose".into(), action.clone(), d.clone(), "--data".into(), data.to_string()];
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "compose", &args, &[])).await.map_err(err)??;
    if action == "queue_motion" {
        ensure_renderer(app, d);
    }
    Ok(res)
}

/// Fix only the bad hand (pulseframe_analysis.handfix): plan | queue | locate. `plan` is free; `locate` sends the keyframe to the AI brain's vision model (a few cents, shown first by the screen);
/// `queue` makes 1 to 3 versions of a crop of the marked part through the same path as every other render (key check, mode, budget) and starts the renderer. The result waits as a new keyframe: nothing
/// replaces the approved one until it is used (keyframe_set swap_apply, one undoable step).
#[tauri::command]
async fn hand_fix(app: AppHandle, dir: String, action: String, data: Value, spend_token: Option<String>) -> Result<Value, String> {
    if !["plan", "queue", "locate"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    gate_spend_async(&app, "hand_fix", &d, &action, &data, spend_token).await?;
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.handfix".into(), action.clone(), d.clone(), "--data".into(), data.to_string()];
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "hand_fix", &args, &provider_env())).await.map_err(err)??;
    if action == "queue" {
        ensure_renderer(app, d);
    }
    Ok(res)
}

/// Rendering & Shading (pulseframe_analysis.rendering): how light and surfaces look in generated pictures. Free and local: it reads and writes the project's own settings (and its undo history),
/// gets no provider keys and sends nothing. The words it makes reach a request only when a picture is queued, which has its own price confirmation.
#[tauri::command]
async fn rendering(app: AppHandle, dir: String, action: String, data: Option<Value>) -> Result<Value, String> {
    const ACTIONS: [&str; 15] = ["registry", "get", "set", "set_level", "lock", "unlock", "undo", "redo", "reset", "save_custom", "delete_custom", "export_custom", "import_custom", "preview", "conflicts"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.rendering".into(), action, d, "--data".into(), data.unwrap_or_else(|| json!({})).to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "rendering", &args, &[])).await.map_err(err)?
}

/// Re-render Image for a shot's keyframe (pulseframe_analysis.rerender): plan | queue. `plan` is free and shows the price, the words and what is only approximate; `queue` is billable and needs a spend
/// token. The new keyframes wait beside the approved one (keyframe_set swap_apply uses them, one undoable step).
#[tauri::command]
async fn rerender(app: AppHandle, dir: String, action: String, data: Value, spend_token: Option<String>) -> Result<Value, String> {
    if !["plan", "queue"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    gate_spend_async(&app, "rerender", &d, &action, &data, spend_token).await?;
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.rerender".into(), action.clone(), d.clone(), "--data".into(), data.to_string()];
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "rerender", &args, &provider_env())).await.map_err(err)??;
    if action == "queue" {
        ensure_renderer(app, d);
    }
    Ok(res)
}

/// Nano Banana 3's picture tools (pulseframe_analysis.nb3tools): status | run | use | undo. "run" is paid and needs a spend token; the rest only read or swap files in the project.
#[tauri::command]
async fn nb3_tools(app: AppHandle, dir: String, action: String, data: Value, spend_token: Option<String>) -> Result<Value, String> {
    if !["status", "run", "use", "undo"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    gate_spend_async(&app, "nb3_tools", &d, &action, &data, spend_token).await?;
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.nb3tools".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "nb3", &args, &provider_env())).await.map_err(err)?
}

/// Work on the whole set of keyframes (pulseframe_analysis.keyframeset): check_plan | check_run | remake_plan | remake_run | remodel_plan | remodel_run | swap_status | swap_apply. The plans are free.
/// check_run sends each picture to the AI brain's vision model (a few cents each, shown first by the screen); remake_run and remodel_run queue new pictures through the same path as every other
/// render (key check, mode, budget) and start the renderer; nothing replaces an approved keyframe until swap_apply, which is one undoable step.
#[tauri::command]
async fn keyframe_set(app: AppHandle, dir: String, action: String, data: Value, spend_token: Option<String>) -> Result<Value, String> {
    const ACTIONS: [&str; 12] = ["check_plan", "check_run", "remake_plan", "remake_run", "remodel_plan", "remodel_run", "swap_status", "swap_apply", "style_remake_run", "style_status", "style_check_run", "style_anchors"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    gate_spend_async(&app, "keyframe_set", &d, &action, &data, spend_token).await?;
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.keyframeset".into(), action.clone(), d.clone(), "--data".into(), data.to_string()];
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "keyframe_set", &args, &provider_env())).await.map_err(err)??;
    if action == "remake_run" || action == "remodel_run" || action == "style_remake_run" {
        ensure_renderer(app, d);
    }
    Ok(res)
}

/// Retry a failed render on a cheaper, proven model (pulseframe_analysis.retrycheap): options | retry. `options` is free and sends nothing; `retry` queues the shot again through the same path as
/// every other render (key check, mode, budget) and starts the renderer. The screen shows the price and asks first.
#[tauri::command]
async fn retry_cheaper(app: AppHandle, dir: String, action: String, data: Value, spend_token: Option<String>) -> Result<Value, String> {
    if !["options", "retry"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    if action == "retry" {
        let provider = data["provider"].as_str().unwrap_or("").to_string();
        if provider != "comfyui" && keyring::Entry::new(KEY_SERVICE, &provider).and_then(|e| e.get_password()).is_err() {
            let name = match provider.as_str() { "fal" => "fal.ai", "kie" => "Kie.ai", "google" => "Google Gemini", "openai" => "OpenAI", _ => "provider" };
            return Err(format!("Add your {name} key in Settings first."));
        }
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    gate_spend_async(&app, "retry_cheaper", &d, &action, &data, spend_token).await?;
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.retrycheap".into(), action.clone(), d.clone(), "--data".into(), data.to_string()];
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "retry_cheaper", &args, &provider_env())).await.map_err(err)??;
    if action == "retry" {
        ensure_renderer(app, d);
    }
    Ok(res)
}

/// Restyle a finished take with a video-to-video model (pulseframe_analysis.restyle): options | queue. `options` is free and sends nothing; `queue` makes a new take beside the original, through the
/// same path as every other paid follow-up (key check, mode, budget, one-use spend token), and starts the renderer. The screen shows the price and asks first.
#[tauri::command]
async fn restyle(app: AppHandle, dir: String, action: String, data: Value, spend_token: Option<String>) -> Result<Value, String> {
    if !["options", "queue"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    if action == "queue" && keyring::Entry::new(KEY_SERVICE, "kie").and_then(|e| e.get_password()).is_err() {
        return Err("Add your Kie.ai key in Settings first.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    gate_spend_async(&app, "restyle", &d, &action, &data, spend_token).await?;
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.restyle".into(), action.clone(), d.clone(), "--data".into(), data.to_string()];
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "restyle", &args, &provider_env_only("kie"))).await.map_err(err)??;
    if action == "queue" {
        ensure_renderer(app, d);
    }
    Ok(res)
}

/// Undo and redo for the changes made to a shot (pulseframe_analysis.shothistory): list | undo | redo. Free and local; only small settings are put back, no picture or video is deleted.
#[tauri::command]
async fn shot_history(app: AppHandle, dir: String, action: String) -> Result<Value, String> {
    if !["list", "undo", "redo"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.shothistory".into(), action, d];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "shot_history", &args, &[])).await.map_err(err)?
}

/// Prove a video model with a take you already have (pulseframe_analysis.proof): check | record | forget | report. All free and local; `record` measures the take again before it remembers anything.
#[tauri::command]
async fn proof(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    if !["check", "record", "forget", "report"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.proof".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "proof", &args, &[])).await.map_err(err)?
}

/// One-click ComfyUI (pulseframe_analysis.comfy_install): plan | install. `plan` reads one web page and downloads nothing; `install` downloads ComfyUI's own official portable build from
/// its GitHub releases (checked against GitHub's checksum), unpacks it into a folder of its own and registers it so Find ComfyUI can start it. The user presses the button after reading
/// what, from where and how big.
#[tauri::command]
async fn comfy_install(app: AppHandle, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["plan", "install"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "comfy", &["-m".into(), "pulseframe_analysis.comfy_install".into(), action,
                                           "--data".into(), data.unwrap_or_else(|| json!({})).to_string()], &[])
    }).await.map_err(err)?
}

/// Start and end frames per shot (pulseframe_analysis.frames): get | set | start | chain | support | options | choose | use_image.
#[tauri::command]
async fn frames(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 11] = ["get", "set", "start", "chain", "support", "options", "choose", "use_image", "use_start", "extend_info", "ideas"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown frames action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.frames".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "frames", &args, &provider_env())).await.map_err(err)?
}

fn show_dir(path: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(path);
    if p.join("show.json").exists() { Ok(p) } else { Err("That isn't a PULSEFRAME show.".into()) }
}

/// Shows: numbers and spoken scenes with one cast (pulseframe_analysis.show). `create` makes a new show in the
/// projects folder; every other action works on an existing show folder.
#[tauri::command]
async fn show(app: AppHandle, action: String, target: Option<String>, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 23] = ["create", "status", "add_number", "add_existing", "add_scene", "move", "set_act", "add_act",
                                 "remove_act", "rename", "transition", "remove", "settings", "sync", "export",
                                 "attach_song", "set_costume", "preview_script", "import_script", "add_intermission", "set_card", "set_ambience", "set_budget"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown show action.".into());
    }
    let dir = if action == "create" { projects_root(&app)? } else { show_dir(target.as_deref().unwrap_or(""))? };
    if action != "create" { remember(&app, &dir); }
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.show".into(), action.clone(), dir.to_string_lossy().into(),
                                 "--data".into(), data.to_string()];
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "show", &args, &provider_env())).await.map_err(err)??;
    if action == "create" {
        if let Some(d) = res["dir"].as_str() { remember(&app, Path::new(d)); }
    }
    Ok(res)
}

/// Voices for spoken scenes (pulseframe_analysis.voices). `voices`, `set_voice` and `preview` take the show folder;
/// the dialogue actions take the scene's folder.
#[tauri::command]
async fn voices(app: AppHandle, action: String, target: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 10] = ["voices", "set_voice", "dialogue", "set_dialogue", "estimate", "preview", "generate", "set_recording", "clear_recording", "eleven_voices"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown voices action.".into());
    }
    let dir = if ["voices", "set_voice", "preview", "eleven_voices"].contains(&action.as_str()) { show_dir(&target)? } else { project_dir(&target)? };
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.voices".into(), action, dir.to_string_lossy().into(),
                                 "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "voices", &args, &provider_env())).await.map_err(err)?
}

/// Is this path a show (a folder with show.json, or the show.json itself)?
#[tauri::command]
fn is_show(path: String) -> bool {
    let p = PathBuf::from(&path);
    p.join("show.json").exists() || (p.file_name().and_then(|n| n.to_str()) == Some("show.json"))
}

/// Overnight (pulseframe_analysis.overnight): start | stop | status. On ComfyUI it is free. With `cloud` it is Make my film: keyframes and videos on the cloud inside a spend cap (`cap_usd`) that the
/// engine checks against real spending before every batch. Without a token the engine only prices the plan (needs_confirm); the token covers the keyframes, the one batch confirmed up front.
#[tauri::command]
async fn overnight(app: AppHandle, dir: String, action: String, spend_token: Option<String>, cloud: Option<bool>, cap_usd: Option<f64>) -> Result<Value, String> {
    if !["start", "stop", "status"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    // Without a token the engine only reports what the cloud keyframes would cost (needs_confirm) and queues nothing paid. With one, the token must be for exactly those keyframes.
    let confirmed = spend_token.is_some();
    if confirmed {
        gate_spend_async(&app, "overnight", &d, &action, &json!({ "cloud": cloud.unwrap_or(false) }), spend_token).await?;
    }
    let starts = action == "start";
    let app2 = app.clone();
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.overnight".into(), action, d];
    if confirmed { args.push("--confirmed".into()); }
    if cloud.unwrap_or(false) {
        args.push("--cloud".into());
        if let Some(c) = cap_usd.filter(|c| c.is_finite()) { args.extend(["--cap".into(), format!("{c:.2}")]); }
    }
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "overnight", &args, &provider_env())).await.map_err(err)??;
    if starts {
        ensure_renderer(app, dir);
    }
    Ok(res)
}

/// PULSEFRAME Producer packages (pulseframe_analysis.producer_import): inspect a package (free, read-only) or apply it
/// to a project. Shots are placed on the song by apply when it has been analysed, otherwise right after analysis.
#[tauri::command]
async fn producer(app: AppHandle, action: String, path: String, dir: Option<String>, only: Option<Vec<String>>, skip: Option<Vec<String>>) -> Result<Value, String> {
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.producer_import".into()];
    match action.as_str() {
        "inspect" => { args.extend(["inspect".into(), path]); }
        "apply" => {
            let d = project_dir(&dir.ok_or("Which project?")?)?.to_string_lossy().to_string();
            args.extend(["apply".into(), d, path]);
            for (flag, ids) in [("--only", only), ("--skip", skip)] {
                let Some(ids) = ids else { continue };
                if ids.is_empty() || ids.len() > 1000 || !ids.iter().all(|i| i.len() <= 30 && i.starts_with("p1_") && i.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')) {
                    return Err("That selection could not be read.".into());
                }
                args.extend([flag.into(), ids.join(",")]);
            }
        }
        _ => return Err("Unknown action.".into()),
    }
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "producer", &args, &[])).await.map_err(err)?
}

/// A shot's rough animation (pulseframe_analysis.previs): status | inspect | attach | choose | map | rehearse | route | compare. Free and local; nothing is rendered, priced or sent.
#[tauri::command]
async fn previs(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 8] = ["status", "inspect", "attach", "choose", "map", "rehearse", "route", "compare"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown rough animation action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.previs".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "previs", &args, &[])).await.map_err(err)?
}

/// What the Director changed from the plan (pulseframe_analysis.director_audit): audit | split. Free and local; nothing is rendered.
#[tauri::command]
async fn director_audit(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 2] = ["audit", "split"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.director_audit".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "director_audit", &args, &[])).await.map_err(err)?
}

/// Lyric captions on the exported film (pulseframe_analysis.captions): get | set | edit | preview. Free and local.
#[tauri::command]
async fn captions(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 5] = ["get", "set", "edit", "preview", "section"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.captions".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "captions", &args, &[])).await.map_err(err)?
}

/// On-screen text over the exported film (pulseframe_analysis.overlays): list | add | update | remove | preview | sync | reorder | duplicate | history | undo | redo. Free and local.
#[tauri::command]
async fn overlays(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 11] = ["list", "add", "update", "remove", "preview", "sync", "reorder", "duplicate", "history", "undo", "redo"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.overlays".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "overlays", &args, &[])).await.map_err(err)?
}

/// The Producer inside the app (pulseframe_analysis.producer_plan): get | assets | revise | edit | remove | shots | build | reset.
/// `assets`, `revise` and `shots` are the only calls that use the AI brain (a few cents on OpenAI, free on a local model); `build`
/// writes a Producer package and imports it with the same importer as a package from the plugin. Nothing here makes a picture or a video.
#[tauri::command]
async fn producer_plan(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 11] = ["get", "assets", "revise", "edit", "remove", "shots", "build", "reset", "export", "edit_shot", "approve"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let env = if matches!(action.as_str(), "assets" | "revise" | "shots") { openai_env()? } else { Vec::new() };
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.producer_plan".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "producer_plan", &args, &env)).await.map_err(err)?
}

/// The intro title card (pulseframe_analysis.titlecard): state | preview | make | remove | intro_shot. Free and local: it only writes on-screen text
/// settings (drawn at export) or adds an ordinary shot; a picture the user chose is copied into the project.
#[tauri::command]
async fn title_card(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 5] = ["state", "preview", "make", "remove", "intro_shot"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.titlecard".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "titlecard", &args, &[])).await.map_err(err)?
}

/// Colour match between shots (pulseframe_analysis.colormatch): state | analyze | set | clear. Free and local: it only reads the takes and writes a small
/// correction per shot that the export applies; the takes themselves are never changed.
#[tauri::command]
async fn colour_match(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["state", "analyze", "set", "clear"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.colormatch".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "colormatch", &args, &[])).await.map_err(err)?
}

/// Colour Studio (pulseframe_analysis.grading): a creative grade for a shot, a scene or the whole film, and .cube LUTs. Free and local: it reads the takes to make a preview frame and writes a
/// small record that the export applies; the takes themselves are never changed. `lut_import` reads one .cube file the user chose (the engine checks its name, size and every line).
#[tauri::command]
async fn grading(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 13] = ["state", "set_grade", "clear_grade", "lut_import", "lut_remove", "lut_favorite", "preset_save", "preset_apply", "preset_delete", "undo", "redo", "preview", "preview_clip"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.grading".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "grading", &args, &[])).await.map_err(err)?
}

/// Editing on the song's grid (pulseframe_analysis.editing): move the cut between two neighbouring shots (a rolling edit, so the film and the song keep their length), snap it to the song's marks, play a
/// shot backwards or hold its picture still, and undo. Free and local; it changes the shot plan's cut times and a small record, never a take and never the song.
#[tauri::command]
async fn editing(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 8] = ["state", "move_cut", "step_cut", "set_recipe", "clear_recipe", "switch_takes", "undo", "redo"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.editing".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "editing", &args, &[])).await.map_err(err)?
}

/// Motion presets (pulseframe_analysis.motion): animated lyrics, titles and section labels made from the song as ordinary layers. `plan` only shows what would be made. Free and local: nothing is sent
/// anywhere or charged, and the layers are the same ones the Layers panel edits.
#[tauri::command]
async fn motion(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["catalog", "plan", "apply", "remove"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.motion".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "motion", &args, &[])).await.map_err(err)?
}

/// Look check over the keyframes (pulseframe_analysis.keyframecheck): check | fix | faces_plan | faces. `check`, `fix` and `faces_plan` are free and local: they read the pictures, and `fix` only
/// switches on colour match's export options (neutralise the colour cast, light denoise). `faces` sends the keyframes of each person to the AI brain's vision model (a few cents, shown first by
/// the screen) and so gets the OpenAI key and no other. Nothing here queues a render; making stills again goes through the normal confirmation.
#[tauri::command]
async fn keyframe_check(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["check", "fix", "faces_plan", "faces"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = if action == "faces" { provider_env_only("openai") } else { vec![] };
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.keyframecheck".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "keyframecheck", &args, &env)).await.map_err(err)?
}

/// Acting depth (pulseframe_analysis.acting): timed performance beats per shot, an emotional arc per character, signature gestures. Reading and editing are free and local;
/// `beats_write` and `arc_write` ask the Director (an AI call), and the screen shows their estimated price and asks first.
#[tauri::command]
async fn acting(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 11] = ["get", "beats_get", "beats_set", "beats_clear", "beats_estimate", "beats_write", "arc_set", "arc_clear", "arc_estimate", "arc_write", "business_set"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.acting".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "acting", &args, &[])).await.map_err(err)?
}

/// Creative presets (pulseframe_analysis.presets): stack, preview, apply and undo recipes for the look, acting, performance controls and delivery. Free and local: nothing here renders, regenerates or
/// spends, and the engine keeps what you already chose. `export` and `import_file` read and write one small .json file you chose.
#[tauri::command]
async fn presets(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 10] = ["catalog", "plan", "apply", "undo", "save_mine", "delete_mine", "favorite", "export", "import_file", "stack_get"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    // browsing the built-in presets before any project exists (from Home): the catalog alone, with no project folder; every other action needs a real project
    let args: Vec<String> = if dir.is_empty() && action == "catalog" {
        vec!["-m".into(), "pulseframe_analysis.presets".into(), action, "--data".into(), data.to_string()]
    } else {
        let d = project_dir(&dir)?.to_string_lossy().to_string();
        vec!["-m".into(), "pulseframe_analysis.presets".into(), action, d, "--data".into(), data.to_string()]
    };
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "presets", &args, &[])).await.map_err(err)?
}

/// Performance Director (pulseframe_analysis.performance_director): the song's emotion map, character profiles, beats on the song's clock, each shot's kind of moment and the creative controls.
/// Reading and editing are free and local; `emotion_write`, `profile_write` and `beats_write` ask the Director (an AI call) and the screen shows their estimated price and asks first.
#[tauri::command]
async fn performance_director(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 23] = ["get", "emotion_set", "emotion_guess", "emotion_estimate", "emotion_write", "profile_set", "profile_clear", "profile_estimate", "profile_write",
                                 "beats_set", "beats_add", "beats_remove", "beats_estimate", "beats_write", "shot_text", "overview", "preset", "reset", "mode_set", "rehearsal", "drafts", "video_fit", "review"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    // only the three AI writes get a key (the AI brain's, and no other); everything else is free, local and holds none
    let env = if ["emotion_write", "profile_write", "beats_write"].contains(&action.as_str()) { provider_env_only("openai") } else { vec![] };
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.performance_director".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "performance_director", &args, &env)).await.map_err(err)?
}

/// Sound layers for each shot (pulseframe_analysis.shotsound): get | set | delete | restore | reset | split | overview | levels. Free and local: a take's own sound is kept
/// apart from its picture and mixed at export; `split` separates voices from effects and music on this computer. The takes themselves are never changed.
#[tauri::command]
async fn shot_sound(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 8] = ["get", "set", "delete", "restore", "reset", "split", "overview", "levels"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.shotsound".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "shotsound", &args, &[])).await.map_err(err)?
}

/// Layer styles and lyric layers (pulseframe_analysis.layerkit): styles | save | apply | delete_style | lyrics | lyrics_remove. Free and local: styles are kept in
/// the user's own app folder, lyric layers are on-screen text settings drawn at export.
#[tauri::command]
async fn layer_kit(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 11] = ["styles", "save", "apply", "delete_style", "lyrics", "lyrics_remove", "templates", "template_save", "template_apply", "template_delete", "template_remove"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.layerkit".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "layerkit", &args, &[])).await.map_err(err)?
}

/// Insert or remove a custom frame (pulseframe_analysis.customframe): state | insert | remove (only a frame you added). Adds an ordinary shot next to a shot you choose, using time the song already has;
/// a generated frame is priced and confirmed when you render it like any other shot, and a colour, picture or clip is free.
#[tauri::command]
async fn custom_frame(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["state", "insert", "remove", "cast"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.customframe".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "customframe", &args, &[])).await.map_err(err)?
}

/// Clean up unused videos and pictures (pulseframe_analysis.cleanup): scan | discard | restore | empty. Files only ever move to the project's own trash
/// folder (restorable); `empty` is the one step that deletes, and only touches that trash. The engine re-checks every path itself; the screen's list is not trusted.
#[tauri::command]
async fn cleanup(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["scan", "discard", "restore", "empty"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.cleanup".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "cleanup", &args, &[])).await.map_err(err)?
}

/// Camera and lighting choices for a shot (pulseframe_analysis.camera): vocab | get | set | reset. Free and local: it only changes the words
/// written into that shot's prompt; nothing is rendered or billed until you render the shot.
#[tauri::command]
async fn camera(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 6] = ["vocab", "get", "set", "reset", "suggest", "suggest_apply"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.camera".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "camera", &args, &[])).await.map_err(err)?
}

/// Take window (pulseframe_analysis.fit): which part of a take each shot shows. list | set | clear | suggest. Free and local; setting one is a single undoable step and never touches the take.
#[tauri::command]
async fn fit(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 6] = ["list", "set", "clear", "suggest", "nudge", "measure"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.fit".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "fit", &args, &[])).await.map_err(err)?
}

/// Preview copies of big clips (pulseframe_analysis.proxies): status | build | clear. Free and local: the player uses them; the export never reads them and takes are never changed.
#[tauri::command]
async fn proxies(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    if !["status", "build", "clear"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.proxies".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "proxies", &args, &[])).await.map_err(err)?
}

/// The Export Guardian (pulseframe_analysis.guardian): check what the film would lose or hold before it is made. Free and local; nothing is written.
#[tauri::command]
async fn guardian(app: AppHandle, dir: String, action: String) -> Result<Value, String> {
    if action != "check" {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.guardian".into(), action, d];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "guardian", &args, &[])).await.map_err(err)?
}

/// Ask the director (pulseframe_analysis.directorchat): `send` runs one turn of chat. The assistant uses the agent layer's typed tools: a change is a proposal by default (mode "propose") and a render
/// is only ever a proposal with a price, so nothing here queues paid work; the answer to a proposal goes through `agent` (apply | reject) and its spend token. Uses the AI brain.
#[tauri::command]
async fn director_chat(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 6] = ["send", "tools", "history", "clear", "who", "attach"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    // Only a message needs a key, and only an AI brain's: the chat never holds the render or voice providers' keys.
    let env = if action == "send" { provider_env_some(&["openai", "google"]) } else { vec![] };
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.directorchat".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "director_chat", &args, &env)).await.map_err(err)?
}

/// Agent suggestions (pulseframe_analysis.agentapi): what an AI agent has proposed for this project, and the filmmaker's answer. proposals | apply | reject. Nothing an agent
/// proposes changes the project until it is applied here; applying is one undoable step.
#[tauri::command]
async fn agent(app: AppHandle, dir: String, action: String, id: Option<String>, spend_token: Option<String>) -> Result<Value, String> {
    const ACTIONS: [&str; 3] = ["proposals", "apply", "reject"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.agentapi".into(), action.clone(), d.clone()];
    let mut wanted = String::new();
    if action != "proposals" {
        let id = id.unwrap_or_default();
        if id.is_empty() || id.len() > 24 || !id.chars().all(|c| c.is_ascii_alphanumeric()) {
            return Err("That is not a suggestion.".into());
        }
        wanted = id.clone();
        args.push(id);
    }
    tauri::async_runtime::spawn_blocking(move || {
        if action == "apply" {
            // A request to render spends money, so before it is applied the provider's key must be there (the same check as pressing Render yourself).
            let listed = run_engine_result(&app, "agent", &["-m".into(), "pulseframe_analysis.agentapi".into(), "proposals".into(), d.clone()], &[])?;
            let p = listed["proposals"].as_array().and_then(|l| l.iter().find(|p| p["id"] == wanted.as_str())).cloned();
            if let Some(p) = p.filter(|p| p["tool"] == "render_shots") {
                let provider = p["args"]["provider"].as_str().unwrap_or("").to_string();
                let key_ok = provider == "comfyui" || keyring::Entry::new(KEY_SERVICE, &provider).and_then(|e| e.get_password()).is_ok();
                if !key_ok {
                    return Err(format!("Add your {provider} key in Settings first; nothing was queued."));
                }
                let shots: Vec<String> = p["args"]["shots"].as_array().map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect()).unwrap_or_default();
                redeem_spend(spend_token.as_deref(), &d, &provider, p["args"]["kind"].as_str().unwrap_or("video"), &shots)?;
            }
        }
        let res = run_engine_result(&app, "agent", &args, &[])?;
        if res["result"]["queued"].as_u64().unwrap_or(0) > 0 {
            ensure_renderer(app.clone(), d);       // the filmmaker said yes to the price: start the renderer, as Render does
        }
        Ok(res)
    }).await.map_err(err)?
}

/// What a person needs to connect an AI program to this project: the engine's Python, the project's folder, and ready-made settings. Nothing is changed.
#[tauri::command]
fn agent_connect(dir: String) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let py = engine_python().to_string_lossy().to_string();
    let code = engine_dir().to_string_lossy().to_string();
    let server = json!({ "command": py, "args": ["-m", "pulseframe_analysis.agentapi", "serve", d, "--actor", "agent:claude"], "env": { "PYTHONPATH": code } });
    Ok(json!({
        "python": py, "engine": code, "project": d, "ready": !py.is_empty() && Path::new(&py).exists(),
        "desktop_config": serde_json::to_string_pretty(&json!({ "mcpServers": { "pulseframe": server.clone() } })).map_err(err)?,
        "http_command": format!("\"{}\" -m pulseframe_analysis.agentapi serve-http \"{}\" --port 8765", py, d),
    }))
}

/// Check my video (pulseframe_analysis.checkup): every free check in one list. Reads only; costs nothing.
#[tauri::command]
async fn checkup(app: AppHandle, dir: String) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.checkup".into(), "run".into(), d];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "checkup", &args, &[])).await.map_err(err)?
}

/// The Move Library and the beat-aware dance planner (pulseframe_analysis.moves / dance_plan): traditions | search | add | remove | plan. Free and local; `plan` writes the choreography plan
/// the prompts already carry (and, with pose_to_pose, end pictures for shots that have none) and renders nothing.
#[tauri::command]
async fn moves(app: AppHandle, dir: Option<String>, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 9] = ["traditions", "search", "add", "remove", "plan", "sheet", "add_ref", "remove_ref", "clear_unfit"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = match dir { Some(x) => Some(project_dir(&x)?.to_string_lossy().to_string()), None => None };
    let text = |k: &str| data.get(k).and_then(|v| v.as_str()).unwrap_or("").to_string();
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.moves".into(), action.clone()];
    if action != "traditions" { args.push(d.ok_or("Open a project first.")?); }
    if action == "plan" {
        let trads: Vec<String> = data.get("traditions").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_str()).map(String::from).collect()).unwrap_or_default();
        args.push(format!("--traditions={}", trads.join(",")));
        args.extend(["--seed".into(), data.get("seed").and_then(|v| v.as_i64()).unwrap_or(1).to_string()]);
        args.push(format!("--signature={}", text("signature")));
        args.push(format!("--scope={}", if text("scope") == "all" { "all" } else { "story" }));
        if data.get("pose_to_pose").and_then(|v| v.as_bool()).unwrap_or(false) { args.push("--pose-to-pose".into()); }
    } else {
        match action.as_str() {
            "search" => {
                args.push(format!("--query={}", text("query")));
                args.push(format!("--tradition={}", text("tradition")));
                args.extend(["--bpm".into(), data.get("bpm").and_then(|v| v.as_f64()).unwrap_or(0.0).to_string()]);
                args.extend(["--energy".into(), data.get("energy").and_then(|v| v.as_f64()).unwrap_or(0.0).to_string()]);
                if data.get("restricted").and_then(|v| v.as_bool()).unwrap_or(false) { args.push("--restricted".into()); }
            }
            "add" => args.push(format!("--json={}", data)),
            "remove" => { args.push("--".into()); args.push(text("id")); }
            "add_ref" => { args.push(format!("--file={}", text("file"))); args.push(format!("--note={}", text("note"))); args.push("--".into()); args.push(text("id")); }
            "remove_ref" => { args.push(format!("--file={}", text("file"))); args.push("--".into()); args.push(text("id")); }
            _ => {}
        }
    }
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "moves", &args, &[])).await.map_err(err)?
}

/// Voices (pulseframe_analysis.singers): who sings, speaks or raps each lyric line. list | set | guess | review | peaks (the loudness shape of each line, to draw and play). Free and local; `set` changes only the lines' singers and mode (never the words or
/// the timing) and `guess` only writes a suggestion beside each line.
#[tauri::command]
async fn singers(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 5] = ["list", "set", "guess", "review", "peaks"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.singers".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "singers", &args, &[])).await.map_err(err)?
}

/// New, cheap and free video models (pulseframe_analysis.discover): scan. Reads the providers' public model lists (and this computer's ComfyUI); sends nothing to be made and costs nothing.
#[tauri::command]
async fn discover(app: AppHandle, refresh: Option<bool>) -> Result<Value, String> {
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.discover".into(), "scan".into()];
    if refresh.unwrap_or(false) { args.push("--refresh".into()); }
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "discover", &args, &provider_env())).await.map_err(err)?
}

/// The golden path's helpers (pulseframe_analysis.guide): tip | finish | prepare. Free and local; `prepare` listens to the voices (suggestions only), designs a dance only if none exists and runs the
/// free checks. Nothing is sent and nothing is charged.
#[tauri::command]
async fn guide(app: AppHandle, dir: String, action: String) -> Result<Value, String> {
    const ACTIONS: [&str; 3] = ["tip", "finish", "prepare"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.guide".into(), action.clone(), d];
    // pricing what is left needs to know which providers are connected, as Plan & budget does; the other actions get no keys
    let env = if action == "finish" { provider_env_some(&["fal", "kie", "openai", "google"]) } else { vec![] };
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "guide", &args, &env)).await.map_err(err)?
}

/// The free sample project (pulseframe_analysis.sample): a 24-second song made on this computer, listened to for real, with a shot plan, two people and a colour card on every shot. Free: nothing is
/// generated or sent.
#[tauri::command]
async fn make_sample(app: AppHandle) -> Result<String, String> {
    let tmp = std::env::temp_dir().join(format!("pulseframe-sample-{}.wav", std::process::id()));
    let tmp_s = tmp.to_string_lossy().to_string();
    let app2 = app.clone();
    let song = tmp_s.clone();
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "sample", &["-m".into(), "pulseframe_analysis.sample".into(), "song".into(), song], &[])).await.map_err(err)??;
    let dir = create_project(app.clone(), tmp_s, "Try PULSEFRAME (sample)".into(), None, None, None)?;
    let d2 = dir.clone();
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "sample", &["-m".into(), "pulseframe_analysis.sample".into(), "finish".into(), d2], &[])).await.map_err(err)?;
    let _ = fs::remove_file(&tmp);
    res?;
    Ok(dir)
}

/// Render integrity (pulseframe_analysis.integrity): table | coverage | start_end | split | survival. table and coverage are free and read only; start_end and split are one undoable step each and never
/// touch a take; survival asks the AI brain's vision model (free when it is a local model) and the screen shows that first.
#[tauri::command]
async fn integrity(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 5] = ["table", "coverage", "start_end", "split", "survival"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = if action == "survival" { openai_env().unwrap_or_default() } else { vec![] };
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.integrity".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "integrity", &args, &env)).await.map_err(err)?
}

/// Emotional direction (pulseframe_analysis.direction): read | set | apply. Free and local. `set` records how a scene is played (never touching the plan); `apply` uses the scenes' modes as their acting profiles
/// where none was chosen.
#[tauri::command]
async fn direction(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 3] = ["read", "set", "apply"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.direction".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "direction", &args, &[])).await.map_err(err)?
}

/// Watch my film (pulseframe_analysis.watchfilm): `plan` (what would be sent, to whom, the part and a price; sends nothing), `run` (one small preview clip with its sound goes to Google Gemini
/// and comes back as notes; needs the `confirm` code `plan` gave for that exact part), `last` and `clear` (the saved notes). Only `run` holds a key, and only the Google one. Changes nothing in the film.
#[tauri::command]
async fn watch_film(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["plan", "run", "last", "clear"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let env = if action == "run" { provider_env_only("google") } else { vec![] };
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.watchfilm".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "watch_film", &args, &env)).await.map_err(err)?
}

/// Do the reference pictures agree with the look (pulseframe_analysis.lookcheck): status | strength. Free and local; `strength` writes only the look's firmness in project.json.
#[tauri::command]
async fn lookcheck(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 2] = ["status", "strength"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.lookcheck".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "lookcheck", &args, &[])).await.map_err(err)?
}

/// Direct in the manner of a filmmaker (pulseframe_analysis.directorstyle): list | get | set | clear | expand. Free except `expand`, which asks the AI brain for traits (a few cents, or free on a local model)
/// and saves nothing. The style is stored in project.json and only its traits (never a name) reach the Director.
#[tauri::command]
async fn director_style(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 5] = ["list", "get", "set", "clear", "expand"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.directorstyle".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "director_style", &args, &provider_env())).await.map_err(err)?
}

/// Art direction (pulseframe_analysis.stylebible): read | set_bible | set_scene | set_shot | impact. Free and local. Writes only the look's rules in project.json; no picture or take is touched.
#[tauri::command]
async fn stylebible(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 18] = ["read", "set_bible", "set_scene", "set_shot", "impact", "worlds", "save_world", "use_world", "delete_world", "project_characters", "dna", "art_options", "art_get", "art_set", "feel_options", "feel_get", "feel_set", "feel_cycle"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.stylebible".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "stylebible", &args, &[])).await.map_err(err)?
}

/// Instruments (pulseframe_analysis.instruments): read | set | apply | clear. Free and local. Records which instruments the song plays and keeps an accepted "show the instrument" line on a shot;
/// nothing is rendered.
#[tauri::command]
async fn instruments(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 9] = ["read", "set", "apply", "clear", "listen", "insert_add", "insert_reject", "insert_undo", "insert_remove"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.instruments".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "instruments", &args, &[])).await.map_err(err)?
}

/// Model plans (pulseframe_analysis.advisor): advise | apply | shot | recommend, and the Video Director (`direct`, `director_shot`: free, read-only). `advise` is free and local; `apply` writes only the project's two model pins and advisor.json. Nothing is rendered or spent.
#[tauri::command]
async fn advisor(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 6] = ["advise", "apply", "shot", "recommend", "direct", "director_shot"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.advisor".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "advisor", &args, &[])).await.map_err(err)?
}

/// Pacing (pulseframe_analysis.pacing): what each shot's story needs against the time it has. report | focus. Free and local; focusing writes the person's own words for the
/// shot's next take (one undoable step) and renders nothing.
#[tauri::command]
async fn pacing(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 2] = ["report", "focus"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.pacing".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "pacing", &args, &[])).await.map_err(err)?
}

/// Edit my film (pulseframe_analysis.editpass): styles | plan | apply | undo. One reviewed editing pass made by rules from the song and the shots: cuts onto the beat, transitions, footage, colour. `plan` only
/// shows and keeps the plan; `apply` makes the ticked changes as one undo step. Free and local: nothing is sent anywhere or charged, and no take or picture is changed.
#[tauri::command]
async fn edit_pass(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["styles", "plan", "apply", "undo"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.editpass".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "edit_pass", &args, &[])).await.map_err(err)?
}

/// Create Director's Cut (pulseframe_analysis.directorscut): the edit pass in a chosen style, kept beside the original as two versions, with a way back. Free and local: nothing is sent anywhere
/// or charged, and no take, picture or the song is changed.
#[tauri::command]
async fn directors_cut(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["plan", "make", "put_back", "status"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.directorscut".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "directors_cut", &args, &[])).await.map_err(err)?
}

/// B-roll clips (pulseframe_analysis.timeline): state | add_source | place | move | trim | split | remove | duplicate | copy | lock | undo. Free and local: nothing is rendered, charged or
/// sent, and no key is held. A clip is only a place on the song for a shot; editing it never changes the shot, its takes or its approvals.
#[tauri::command]
async fn timeline(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 19] = ["state", "add_source", "place", "move", "trim", "split", "remove", "duplicate", "copy", "lock", "undo", "add_track", "set_track", "reorder", "remove_track", "set_clip", "composition", "seen", "show_whole"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.timeline".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "timeline", &args, &[])).await.map_err(err)?
}

/// The production agreement and the budget ledger (pulseframe_analysis.ledger): status | get | set | sign | release | resolve | reconcile. Free and local: it never queues, sends or charges anything;
/// it holds the terms the filmmaker signs and answers how much of the cap is left. (`reserve` and `commit` are for the supervised controller, not the screen.)
#[tauri::command]
async fn production_ledger(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 7] = ["status", "get", "set", "sign", "release", "resolve", "reconcile"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.ledger".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "ledger", &args, &[])).await.map_err(err)?
}

/// The supervised production run (pulseframe_analysis.controller): status | plan | propose | decline | record_queued | observe | pause | resume | stop. Free and local: it never queues, sends or
/// charges anything. A proposed batch only reserves money in the ledger; it is queued by the app's own confirmed price sheet, and `record_queued` tells the run which jobs that made.
#[tauri::command]
async fn production_run(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 9] = ["status", "plan", "propose", "decline", "record_queued", "observe", "pause", "resume", "stop"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.controller".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "controller", &args, &[])).await.map_err(err)?
}

/// Bounded autonomous batches (pulseframe_analysis.autonomy): status | authorize | halt | step. OFF until the filmmaker authorizes it with the typed phrase; pictures only; the engine refuses anything
/// that is not inside the signed agreement and the authorization's own limits. `step` may queue the next batch WITHOUT a price sheet: that is exactly what the authorization allows, and it is the
/// only path that does. It only makes queued jobs; the app's renderer sends them as for any batch.
const AUTONOMY_PHRASE: &str = "RUN BY ITSELF";

fn missing_service_keys(dir: &str) -> Vec<String> {
    let providers: Vec<String> = fs::read_to_string(Path::new(dir).join("agreement.json")).ok()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| v["providers"].as_array().map(|a| a.iter().filter_map(|p| p.as_str().map(String::from)).collect()))
        .unwrap_or_default();
    providers.into_iter().filter(|p| p != "comfyui" && keyring::Entry::new(KEY_SERVICE, p).and_then(|e| e.get_password()).is_err()).collect()
}

#[tauri::command]
async fn autonomy(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["status", "authorize", "halt", "step"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    if action == "authorize" && data["confirm"].as_str() != Some(AUTONOMY_PHRASE) {
        return Err(format!("Type {AUTONOMY_PHRASE} to allow this."));
    }
    if action == "authorize" || action == "step" {
        let missing = missing_service_keys(&d);
        if !missing.is_empty() {
            return Err(format!("Add your key for {} in Settings first.", missing.join(", ")));
        }
    }
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.autonomy".into(), action.clone(), d.clone(), "--data".into(), data.to_string()];
    let env = if action == "step" { provider_env() } else { vec![] };
    let app2 = app.clone();
    let out = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "autonomy", &args, &env)).await.map_err(err)??;
    if action == "step" && out["did"].as_str() == Some("queued") {
        ensure_renderer(app, d);
    }
    Ok(out)
}

/// Versions (pulseframe_analysis.versions): named snapshots of the film's choices. list | save | restore | diff | compare | remove. Only the settings are kept and put back; no take or
/// picture is ever copied, changed or removed. `compare` makes a preview film of the same stretch of two versions.
#[tauri::command]
async fn versions(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 6] = ["list", "save", "restore", "diff", "compare", "remove"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.versions".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "versions", &args, &[])).await.map_err(err)?
}

/// The Director's Review (pulseframe_analysis.directors_review): a free, offline look at the whole cut. review | propose. `propose` files the fixes as suggestions to apply in Agent
/// suggestions; nothing changes until then.
#[tauri::command]
async fn directors_review(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 2] = ["review", "propose"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.directors_review".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "directors_review", &args, &[])).await.map_err(err)?
}

/// Sound lanes (pulseframe_analysis.soundlanes): the song, its beats and sections, the words, each shot's own sound and the on-screen layers on one clock. Read-only and free.
#[tauri::command]
async fn sound_lanes(app: AppHandle, dir: String) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.soundlanes".into(), d];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "sound_lanes", &args, &[])).await.map_err(err)?
}

/// The cast board (pulseframe_analysis.castboard): who wears what, scene by scene, and where it drifts or changes. Read-only, free, offline.
#[tauri::command]
async fn cast_board(app: AppHandle, dir: String) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.castboard".into(), d];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "cast_board", &args, &[])).await.map_err(err)?
}

/// The Lighting Designer (pulseframe_analysis.lighting): plan | apply | undo | moods. Free and local: it reads the mood of each shot and proposes light; applying writes
/// ordinary camera choices (never over one you made yourself unless asked) and Undo puts them back. Nothing is rendered or billed.
#[tauri::command]
async fn lighting(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["plan", "apply", "undo", "moods"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.lighting".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "lighting", &args, &[])).await.map_err(err)?
}

/// Editor bridge (pulseframe_analysis.editor_bridge): otio | estimate | portable | validate. Writes OpenTimelineIO files or a portable package (media copied, relative paths, a manifest) into the
/// project's exports folder, and reads files back to check them. Free and local; `portable` never overwrites a folder, and `validate` only reads files inside the project's exports folder.
#[tauri::command]
async fn editor_bridge(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 4] = ["otio", "estimate", "portable", "validate"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.editor_bridge".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "editor_bridge", &args, &[])).await.map_err(err)?
}

/// Send the exported film to Premiere Pro or DaVinci Resolve (pulseframe_analysis.editor_export): package. Writes one Final Cut Pro XML
/// import file (a bin with the finished film and the shots as timelines) into the project's exports folder. Free and local; it never
/// touches the editors themselves.
#[tauri::command]
async fn editor_export(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 2] = ["package", "last"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.editor_export".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "editor_export", &args, &[])).await.map_err(err)?
}

/// Spoken lines in a music video (pulseframe_analysis.spoken): read | set_lines | set_voice | set_recording | clear_recording | estimate | generate | preview | eleven_voices.
/// Writing the lines and choosing voices is free; `generate` and `preview` bill a voice service (fal or ElevenLabs) only when the call says the price was confirmed, and the
/// process holds just those two keys.
#[tauri::command]
async fn spoken(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 9] = ["read", "set_lines", "set_voice", "set_recording", "clear_recording", "estimate", "generate", "preview", "eleven_voices"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.spoken".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "spoken", &args, &provider_env_some(&["fal", "elevenlabs"]))).await.map_err(err)?
}

/// Fonts for captions and on-screen text (pulseframe_analysis.fonts): list | add. Free and local; `add` copies a chosen .ttf/.otf into the project.
#[tauri::command]
async fn fonts(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 2] = ["list", "add"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.fonts".into(), action, d, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "fonts", &args, &[])).await.map_err(err)?
}

/// Pictures made from the specs of references that have none (pulseframe_analysis.refgen): candidates | estimate | queue | use | discard |
/// status. `queue` needs the price confirmed on screen first; the render runner then sends the jobs like any other image job.
#[tauri::command]
async fn refgen(app: AppHandle, dir: String, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 16] = ["candidates", "estimate", "queue", "use", "discard", "status", "cards", "own", "sheet", "improve", "pack", "pack_master", "pack_route", "pack_cancel", "pack_use", "pack_unuse"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.refgen".into(), action.clone(), d, "--data".into(), data.to_string()];
    let app2 = app.clone();
    // the prompt helper talks only to the AI brain, so it gets that key and no render keys
    let env = if action == "improve" { openai_env().unwrap_or_default() } else if matches!(action.as_str(), "pack" | "pack_master" | "pack_route" | "pack_cancel" | "pack_use" | "pack_unuse" | "sheet" | "use" | "discard") { vec![] } else { provider_env() };
    let res = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app2, "refgen", &args, &env)).await.map_err(err)??;
    if action == "queue" {
        ensure_renderer(app, dir);
    }
    Ok(res)
}

/// Make a song with ElevenLabs Music (pulseframe_analysis.songgen): plan | make. `plan` is free and local; `make` spends the user's own
/// ElevenLabs credits, so the UI confirms first. The key reaches the engine only through the environment.
#[tauri::command]
async fn songgen(app: AppHandle, action: String, data: Value) -> Result<Value, String> {
    const ACTIONS: [&str; 3] = ["plan", "make", "presets"];
    if !ACTIONS.contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.songgen".into(), action, "--data".into(), data.to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "songgen", &args, &provider_env())).await.map_err(err)?
}

/// Is there a newer PULSEFRAME? (pulseframe_analysis.updates) One read-only request to the project's public release list; sends nothing about the user.
#[tauri::command]
async fn check_update(app: AppHandle) -> Result<Value, String> {
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.updates".into(), "check".into(), "--current".into(), env!("CARGO_PKG_VERSION").into()];
    let own = can_self_update(app.config().plugins.0.get("updater"));
    let mut found = tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "updates", &args, &[])).await.map_err(err)??;
    if let Some(map) = found.as_object_mut() {
        map.insert("self_install".into(), json!(own));
    }
    Ok(found)
}

/// A build can install updates itself only when it carries the public half of the update-signing key (scripts/make-update-key.ps1 puts it there).
fn can_self_update(updater: Option<&Value>) -> bool {
    updater.and_then(|u| u.get("pubkey")).and_then(Value::as_str).is_some_and(|k| !k.trim().is_empty())
}

/// Download the newest published release and install it, then reopen. Only ever called from the button that says so. The download is refused unless it was signed
/// with the key whose public half is built into this copy, so a changed or forged file is never run.
#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    if !can_self_update(app.config().plugins.0.get("updater")) {
        return Err("This copy cannot install updates itself. Use the download page.".into());
    }
    if !RUNNERS.lock().unwrap().is_empty() {
        return Err("Renders are still running. Let them finish, then update.".into());
    }
    let found = app.updater().map_err(err)?.check().await.map_err(|e| format!("Couldn't read the update: {e}"))?;
    let Some(update) = found else { return Err("There is nothing newer to install yet. Try the download page.".into()) };
    update.download_and_install(|_, _| {}, || {}).await.map_err(|e| format!("The update was not installed: {e}"))?;
    app.restart()
}

/// Provider diagnostics: free signed-in checks plus real job history. Never sends a render; never returns keys.
#[tauri::command]
async fn diagnostics(app: AppHandle) -> Result<Value, String> {
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.diagnostics".into(), "run".into(),
                                     projects_root(&app)?.to_string_lossy().to_string()];
    if let Some(r) = recent_path(&app).and_then(|p| read_json(&p)) {
        args.extend(r.as_array().into_iter().flatten().filter_map(|v| v.as_str().map(String::from)));
    }
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "diagnostics", &args, &provider_env())
    }).await.map_err(err)?
}

// ---------- save / save as / launch ----------

/// Everything is written to disk as you work; Save confirms that and stamps the project.
#[tauri::command]
fn save_project(dir: String) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    update_project(&d, json!({"saved": now}))?;
    Ok(json!({"saved": now}))
}

/// True when `inner` is `outer` or a folder somewhere inside it (both are made absolute first, so `..`, short names and links cannot hide it).
fn is_inside(inner: &Path, outer: &Path) -> bool {
    let a = fs::canonicalize(inner).unwrap_or_else(|_| inner.to_path_buf());
    let b = fs::canonicalize(outer).unwrap_or_else(|_| outer.to_path_buf());
    a.starts_with(&b)
}

/// Copy a folder. `avoid` is the folder being written to: it is never copied into itself, so saving a project to a folder inside the project cannot go round and round.
fn copy_tree(from: &Path, to: &Path, skip: &[&str], avoid: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for e in fs::read_dir(from)?.flatten() {
        let name = e.file_name();
        let n = name.to_string_lossy();
        if skip.contains(&n.as_ref()) || n.ends_with(".tmp") {
            continue;
        }
        let (src, dst) = (e.path(), to.join(&name));
        if src.is_dir() {
            if is_inside(&src, avoid) { continue; }
            copy_tree(&src, &dst, &[], avoid)?
        } else {
            fs::copy(&src, &dst).map(|_| ())?
        }
    }
    Ok(())
}

/// Save a copy under a new name/location chosen in the standard Save dialog (`dest` = "…/Name.pulseframe").
/// Media and takes come along; caches and old exports don't. Returns the new project folder.
#[tauri::command]
async fn save_project_as(app: AppHandle, dir: String, dest: String) -> Result<String, String> {
    let src = project_dir(&dir)?;
    let dest = PathBuf::from(dest);
    let title = dest.file_stem().and_then(|s| s.to_str()).map(String::from).ok_or("Choose a file name.")?;
    let parent = dest.parent().ok_or("Choose a folder.")?.to_path_buf();
    let new_dir = parent.join(slug(&title));
    if is_inside(&parent, &src) {
        return Err(format!("Choose a folder outside this project. \"{}\" is inside it, so a copy saved there would contain itself.", parent.display()));
    }
    if is_inside(&src, &new_dir) {
        return Err("Choose a different name: that folder is the project itself or holds it.".into());
    }
    if new_dir.exists() && fs::read_dir(&new_dir).map(|mut r| r.next().is_some()).unwrap_or(false) {
        return Err(format!("A folder named \"{}\" already exists there.", slug(&title)));
    }
    tauri::async_runtime::spawn_blocking(move || {
        copy_tree(&src, &new_dir, &["cache", "exports"], &new_dir).map_err(|e| format!("Couldn't copy the project: {e}"))?;
        fs::create_dir_all(new_dir.join("cache")).map_err(err)?;
        fs::create_dir_all(new_dir.join("exports")).map_err(err)?;
        for e in fs::read_dir(&new_dir).map_err(err)?.flatten() {
            if e.path().extension().and_then(|x| x.to_str()) == Some(DOC_EXT) {
                let _ = fs::remove_file(e.path());
            }
        }
        update_project(&new_dir, json!({"title": title}))?;
        ensure_doc(&new_dir);
        remember(&app, &new_dir);
        Ok(new_dir.to_string_lossy().to_string())
    }).await.map_err(err)?
}

/// A .pulseframe or .pulse file the app was launched with (double-click in Explorer), if any.
#[tauri::command]
fn launch_path() -> Option<String> {
    std::env::args().skip(1).find(|a| is_project_arg(a) || Path::new(a).join("project.json").exists())
}

fn is_project_arg(a: &str) -> bool {
    let l = a.to_lowercase();
    l.ends_with(&format!(".{DOC_EXT}")) || l.ends_with(".pulse") || l.ends_with(".pfproducer")
}

/// Save the whole project as one .pulse file (a zip of the folder, without rebuildable caches).
#[tauri::command]
async fn pack_project(app: AppHandle, dir: String, dest: String, slim: Option<bool>) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.packer".into(), "pack".into(), d, dest];
    if slim == Some(true) {
        args.push("--slim".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "pack", &args, &[])
    }).await.map_err(err)?
}

/// How big the .pulse would be, whole or with only what the film uses.
#[tauri::command]
async fn pack_size(app: AppHandle, dir: String) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "pack_size", &["-m".into(), "pulseframe_analysis.packer".into(), "measure".into(), d], &[])
    }).await.map_err(err)?
}

/// Automatic project snapshots (the decisions, not the media): "backup" (skipped if nothing changed), "backups", "restore".
#[tauri::command]
async fn backups(app: AppHandle, dir: String, action: String, name: Option<String>) -> Result<Value, String> {
    if !["backup", "backups", "restore"].contains(&action.as_str()) {
        return Err("Unknown backup action.".into());
    }
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.packer".into(), action, d];
    if let Some(n) = name { args.push(n); }
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "backup", &args, &[])).await.map_err(err)?
}

/// The folder of a project that has lost its project.json but still has backups. Only a `.pulseframe` document or a folder is accepted.
fn folder_to_recover(path: &str) -> Option<PathBuf> {
    let p = PathBuf::from(path);
    let dir = if p.is_file() {
        if !p.extension().and_then(|x| x.to_str()).is_some_and(|x| x.eq_ignore_ascii_case(DOC_EXT)) { return None; }
        p.parent()?.to_path_buf()
    } else {
        p
    };
    (!dir.join("project.json").exists() && dir.join("backups").is_dir()).then_some(dir)
}

/// Check (`apply` false) or carry out (`apply` true) putting back a project's lost data files from its own backups.
#[tauri::command]
async fn recover_project(app: AppHandle, path: String, apply: bool) -> Result<Value, String> {
    let Some(dir) = folder_to_recover(&path) else { return Ok(json!({"available": false})) };
    let action = if apply { "recover" } else { "missing" };
    let args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.packer".into(), action.into(), dir.to_string_lossy().to_string()];
    tauri::async_runtime::spawn_blocking(move || run_engine_result(&app, "backup", &args, &[])).await.map_err(err)?
}

/// Import a finished video (pulseframe_analysis.videoimport): read it (`inspect`) or find where its shots change (`scan`). Nothing is changed and nothing is sent anywhere.
#[tauri::command]
async fn import_video(app: AppHandle, action: String, path: String) -> Result<Value, String> {
    if !["inspect", "scan"].contains(&action.as_str()) {
        return Err("Unknown import action.".into());
    }
    if !Path::new(&path).is_file() {
        return Err("That video can't be found.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "videoimport", &["-m".into(), "pulseframe_analysis.videoimport".into(), action, path], &[])
    }).await.map_err(err)?
}

/// Make a new project from a finished video and the cuts the person accepted: the soundtrack becomes the song, the song is analysed, and every shot becomes a take that reads its own frames
/// of the one video. The new folder is removed again if any step fails. Free: no generation is queued.
#[tauri::command]
async fn import_video_make(app: AppHandle, path: String, title: String, cuts: Vec<i64>, convert: Option<bool>) -> Result<Value, String> {
    if !Path::new(&path).is_file() {
        return Err("That video can't be found.".into());
    }
    let title = if title.trim().is_empty() { "Imported video".to_string() } else { title.trim().to_string() };
    let wav = std::env::temp_dir().join(format!("pulseframe-import-{}.wav", std::process::id()));
    let (app1, path1, wav1) = (app.clone(), path.clone(), wav.to_string_lossy().to_string());
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app1, "videoimport", &["-m".into(), "pulseframe_analysis.videoimport".into(), "audio".into(), path1, wav1], &[])
    }).await.map_err(err)??;
    let made = create_project(app.clone(), wav.to_string_lossy().to_string(), title, None, None, None);
    let _ = fs::remove_file(&wav);
    let dir = made?;
    let outcome = async {
        update_project(Path::new(&dir), json!({"source_song": path.clone(), "imported_video_source": path.clone()}))?;
        analyze_project(app.clone(), dir.clone()).await?;
        let (app2, dir2, path2) = (app.clone(), dir.clone(), path.clone());
        let data = json!({"cuts": cuts, "convert": convert}).to_string();
        let built = tauri::async_runtime::spawn_blocking(move || {
            run_engine_result(&app2, "videoimport", &["-m".into(), "pulseframe_analysis.videoimport".into(), "build".into(), dir2, path2, "--data".into(), data], &[])
        }).await.map_err(err)??;
        let (app3, dir3) = (app.clone(), dir.clone());
        let proof = tauri::async_runtime::spawn_blocking(move || {
            run_engine_result(&app3, "videoimport", &["-m".into(), "pulseframe_analysis.videoimport".into(), "verify".into(), dir3], &[])
        }).await.map_err(err)??;
        Ok::<Value, String>(json!({"dir": dir.clone(), "built": built, "proof": proof}))
    }.await;
    if outcome.is_err() {
        // the folder this command just made, and nothing else: only ever inside the projects folder
        if projects_root(&app).map(|r| Path::new(&dir).starts_with(&r) && Path::new(&dir) != r).unwrap_or(false) {
            let _ = fs::remove_dir_all(&dir);
        }
        forget(&app, Path::new(&dir));
    }
    outcome
}

/// Open a .pulse file: unpack it into the projects folder under a new name and return that project folder.
#[tauri::command]
async fn open_pulse(app: AppHandle, path: String) -> Result<String, String> {
    let root = projects_root(&app)?.to_string_lossy().to_string();
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app2, "pack", &["-m".into(), "pulseframe_analysis.packer".into(), "unpack".into(), path, root], &[])
    }).await.map_err(err)??;
    let dir = res["dir"].as_str().ok_or("The project could not be unpacked.")?.to_string();
    remember(&app, Path::new(&dir));
    Ok(dir)
}

// ---------- project settings & reference media ----------

const ASPECTS: [&str; 9] = ["2.39:1", "21:9", "16:9", "4:3", "1:1", "4:5", "3:4", "9:16", "9:21"];

/// Project-wide render settings: aspect ratio, quality tier, lip-sync. Applies to every future render.
#[tauri::command]
fn set_project_settings(dir: String, settings: Value) -> Result<(), String> {
    let d = project_dir(&dir)?;
    let mut patch = serde_json::Map::new();
    if let Some(a) = settings["aspect_ratio"].as_str() {
        if !ASPECTS.contains(&a) {
            return Err("Unsupported aspect ratio.".into());
        }
        patch.insert("aspect_ratio".into(), json!(a));
    }
    if let Some(q) = settings["quality"].as_str() {
        if !["draft", "standard", "high", "max"].contains(&q) {
            return Err("Unknown quality.".into());
        }
        patch.insert("quality".into(), json!(q));
    }
    if let Some(t) = settings["title"].as_str() {
        let t = t.trim();
        if t.is_empty() || t.len() > 120 {
            return Err("Give the project a title (up to 120 characters).".into());
        }
        patch.insert("title".into(), json!(t));
    }
    if let Some(l) = settings["lip_sync"].as_str() {
        patch.insert("lip_sync".into(), json!(match l { "off" => "off", "closeups" => "closeups", _ => "auto" }));
    }
    // the size pictures are made at; "auto" leaves it to the model (2K where that costs the same as 1K)
    if let Some(s) = settings["picture_size"].as_str() {
        patch.insert("picture_size".into(), json!(match s { "1K" => "1K", "2K" => "2K", "4K" => "4K", _ => "auto" }));
    }
    if let Some(k) = settings["keyframe_remake"].as_str() {
        patch.insert("keyframe_remake".into(), json!(if k == "off" { "off" } else { "auto" }));
    }
    // how a sung or spoken shot is made on a model that cannot take a first frame and the song's audio together: from the keyframe (the words only, the default) or from the audio
    if let Some(m) = settings["lip_sync_mode"].as_str() {
        patch.insert("lip_sync_mode".into(), json!(match m { "audio_first" => "audio_first", "auto" => "auto", _ => "first_frame" }));
    }
    // who is singing: a project whose vocal is a narrator or voice-over (nobody on screen sings it), and per-shot "this shot sings / does not sing" choices
    if let Some(v) = settings["vocalist"].as_str() {
        patch.insert("vocalist".into(), json!(if v == "offscreen" { "offscreen" } else { "onscreen" }));
    }
    if let Some(o) = settings["sing_shot"].as_object() {
        let id = o.get("id").and_then(|x| x.as_str()).unwrap_or("");
        let v = o.get("value").and_then(|x| x.as_str()).unwrap_or("auto");
        if id.is_empty() || id.len() > 40 || !["auto", "on", "off", "silent"].contains(&v) {
            return Err("Choose a shot and whether it sings.".into());
        }
        let mut map = read_json(&d.join("project.json")).and_then(|p| p.get("sing_shots").cloned()).and_then(|m| m.as_object().cloned()).unwrap_or_default();
        if v == "auto" { map.remove(id); } else { map.insert(id.to_string(), json!(v)); }
        patch.insert("sing_shots".into(), Value::Object(map));
    }
    update_project(&d, Value::Object(patch))
}

/// True when the two files hold exactly the same bytes.
fn same_content(a: &Path, b: &Path) -> std::io::Result<bool> {
    use std::io::Read;
    if fs::metadata(a)?.len() != fs::metadata(b)?.len() {
        return Ok(false);
    }
    let (mut a, mut b) = (std::io::BufReader::new(fs::File::open(a)?), std::io::BufReader::new(fs::File::open(b)?));
    let (mut x, mut y) = ([0u8; 65536], [0u8; 65536]);
    loop {
        let n = a.read(&mut x)?;
        if n == 0 {
            return Ok(true);
        }
        b.read_exact(&mut y[..n])?;
        if x[..n] != y[..n] {
            return Ok(false);
        }
    }
}

/// Copy `src` into `dir` as `stem.ext` and return the file name used. Nothing already there is ever written over: the same content is reused, and a
/// different file of that name gets the next free number.
fn copy_keeping(src: &Path, dir: &Path, stem: &str, ext: &str) -> std::io::Result<String> {
    let mut name = format!("{stem}.{ext}");
    let mut n = 2;
    while dir.join(&name).exists() {
        if same_content(src, &dir.join(&name))? {
            return Ok(name);
        }
        name = format!("{stem} {n}.{ext}");
        n += 1;
    }
    fs::copy(src, dir.join(&name))?;
    Ok(name)
}

/// Copy a user-chosen image, video or audio file into the project so renders can use it.
/// Returns a `project:` reference that the renderer uploads to the provider when it's needed.
#[tauri::command]
fn import_reference(dir: String, path: String) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    let src = PathBuf::from(&path);
    let meta = fs::metadata(&src).map_err(|_| "That file can't be read.".to_string())?;
    if meta.len() > 500 * 1024 * 1024 {
        return Err("That file is larger than 500 MB.".into());
    }
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    let kind = match ext.as_str() {
        "png" | "jpg" | "jpeg" | "jfif" | "webp" | "gif" | "bmp" | "tif" | "tiff" => "image",
        "mp4" | "mov" | "webm" | "mkv" | "m4v" => "video",
        "mp3" | "wav" | "m4a" | "aac" | "flac" | "ogg" => "audio",
        _ => return Err("Use an image, video or audio file.".into()),
    };
    let refs = d.join("assets").join("refs");
    fs::create_dir_all(&refs).map_err(err)?;
    let stem = slug(src.file_stem().and_then(|s| s.to_str()).unwrap_or("reference"));
    let name = copy_keeping(&src, &refs, &stem, &ext).map_err(|e| format!("Couldn't copy the file: {e}"))?;
    Ok(json!({"ref": format!("project:assets/refs/{name}"), "kind": kind, "name": name,
              "path": refs.join(&name).to_string_lossy()}))
}

/// Approve (or clear) a keyframe image for a shot; video renders of that shot then start from it.
#[tauri::command]
fn set_keyframe(dir: String, plan: String, shot: String, image: Option<String>) -> Result<(), String> {
    let d = project_dir(&dir)?;
    let path = d.join("keyframes.json");
    let mut kf = read_json(&path).unwrap_or_else(|| json!({}));
    if !kf[&plan].is_object() {
        kf[&plan] = json!({});
    }
    match image {
        Some(i) if i.starts_with("project:") => { kf[&plan][&shot] = json!(i); }
        Some(_) => return Err("Keyframes must be project images.".into()),
        None => { if let Some(o) = kf[&plan].as_object_mut() { o.remove(&shot); } }
    }
    write_json(&path, &kf)
}

/// Add a reference image to the project's materials.
/// role: "cast" (one clean image per character; needs `name`), "characters" (a combined character sheet),
/// "sets" (locations / props / palette sheet). Renders use them automatically.
#[tauri::command]
fn add_reference(dir: String, path: String, role: String, name: Option<String>) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    let src = PathBuf::from(&path);
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    if !["png", "jpg", "jpeg", "webp"].contains(&ext.as_str()) {
        return Err("Use a PNG, JPG or WebP image.".into());
    }
    let refs = d.join("assets").join("refs");
    fs::create_dir_all(&refs).map_err(err)?;
    let base = match role.as_str() {
        "cast" => format!("character_{}", slug(name.as_deref().unwrap_or("character")).to_lowercase().replace(' ', "_")),
        "characters" => "character_sheet".into(),
        "sets" => "sets_and_props".into(),
        _ => return Err("Unknown material type.".into()),
    };
    let name_used = copy_keeping(&src, &refs, &base, &ext).map_err(|e| format!("Couldn't copy the image: {e}"))?;
    let rel = format!("assets/refs/{name_used}");
    let mut p = read_json(&d.join("project.json")).ok_or("Missing project file")?;
    if !p["references"].is_object() {
        p["references"] = json!({});
    }
    if role == "cast" {
        let n = name.filter(|n| !n.trim().is_empty()).ok_or("Give the character a name.")?;
        if !p["references"]["cast"].is_object() {
            p["references"]["cast"] = json!({});
        }
        p["references"]["cast"][n.trim()] = json!(rel);
    } else {
        p["references"][&role] = json!(rel);
    }
    write_json(&d.join("project.json"), &p)?;
    Ok(p["references"].clone())
}

#[tauri::command]
fn remove_reference(dir: String, role: String, name: Option<String>) -> Result<Value, String> {
    let d = project_dir(&dir)?;
    let mut p = read_json(&d.join("project.json")).ok_or("Missing project file")?;
    if role == "cast" {
        if let (Some(n), Some(c)) = (name, p["references"]["cast"].as_object_mut()) {
            c.remove(&n);
        }
    } else if let Some(r) = p["references"].as_object_mut() {
        r.remove(&role);
    }
    write_json(&d.join("project.json"), &p)?;
    Ok(p["references"].clone())
}

// ---------- looks ----------

#[tauri::command]
fn list_styles() -> Result<Value, String> {
    read_json(&engine_dir().join("pulseframe_analysis").join("styles.json"))
        .map(|v| v["styles"].clone())
        .ok_or_else(|| "The look library is missing.".into())
}

/// look: {"style": id, "notes"?: str, "prompt"?: str, "avoid"?: str}. Applies to every future render.
#[tauri::command]
fn set_look(dir: String, look: Value) -> Result<(), String> {
    if !look["style"].is_string() {
        return Err("Choose a look.".into());
    }
    update_project(&project_dir(&dir)?, json!({ "look": look }))
}

// ---------- song-first creative development ----------

/// The AI brain's environment: the OpenAI key, or nothing when a local model (Ollama / LM Studio) is chosen.
fn openai_env() -> Result<Vec<(&'static str, String)>, String> {
    if brain_provider() == "openrouter" {
        // OpenRouter: one key, hundreds of cheaper models. The OpenAI key (if any) still goes along for the things that use OpenAI directly.
        let key = keyring::Entry::new(KEY_SERVICE, "openrouter").and_then(|e| e.get_password()).ok().filter(|k| !k.is_empty())
            .ok_or_else(|| "Add your OpenRouter key in Settings, or choose another AI brain.".to_string())?;
        let mut env = vec![("PULSEFRAME_OPENROUTER_KEY", key)];
        if let Ok(k) = keyring::Entry::new(KEY_SERVICE, "openai").and_then(|e| e.get_password()) {
            env.push(("PULSEFRAME_OPENAI_KEY", k));
        }
        return Ok(env);
    }
    if brain_provider() == "anthropic" {
        let key = keyring::Entry::new(KEY_SERVICE, "anthropic").and_then(|e| e.get_password()).ok().filter(|k| !k.is_empty())
            .ok_or_else(|| "Add your Claude key in Settings, or choose another AI brain.".to_string())?;
        let mut env = vec![("PULSEFRAME_ANTHROPIC_KEY", key)];
        if let Ok(k) = keyring::Entry::new(KEY_SERVICE, "openai").and_then(|e| e.get_password()) {
            env.push(("PULSEFRAME_OPENAI_KEY", k));
        }
        return Ok(env);
    }
    if brain_provider() == "gemini" {
        let key = keyring::Entry::new(KEY_SERVICE, "google").and_then(|e| e.get_password()).ok().filter(|k| !k.is_empty())
            .ok_or_else(|| "Add your Google Gemini key in Settings, or choose another AI brain.".to_string())?;
        let mut env = vec![("GEMINI_API_KEY", key)];
        if let Ok(k) = keyring::Entry::new(KEY_SERVICE, "openai").and_then(|e| e.get_password()) {
            env.push(("PULSEFRAME_OPENAI_KEY", k));
        }
        return Ok(env);
    }
    let key = keyring::Entry::new(KEY_SERVICE, "openai").and_then(|e| e.get_password()).ok();
    if local_brain() {
        return Ok(key.map(|k| vec![("PULSEFRAME_OPENAI_KEY", k)]).unwrap_or_default());
    }
    key.map(|k| vec![("PULSEFRAME_OPENAI_KEY", k)])
        .ok_or_else(|| "Add your OpenAI key in Settings, or choose a local model (Ollama or LM Studio).".to_string())
}

/// Which AI brain ~/.pulseframe/llm.json chose: "openai" (the default), "openrouter", "ollama" or "lmstudio".
fn brain_provider() -> String {
    dirs_home().map(|h| h.join(".pulseframe").join("llm.json"))
        .and_then(|p| read_json(&p))
        .and_then(|v| v["provider"].as_str().map(String::from))
        .filter(|p| ["openai", "anthropic", "openrouter", "gemini", "ollama", "lmstudio"].contains(&p.as_str()))
        .unwrap_or_else(detect_local_server)
}

/// A model on this computer (Ollama, LM Studio) serves the Director and friends: no key is needed.
/// Nothing was ever chosen: a model server already running on this computer (Ollama, then LM Studio) is the free choice; otherwise OpenAI, as before.
/// This only looks for something listening; the engine (llm.py) picks the model and says so plainly if there is none.
fn detect_local_server() -> String {
    use std::net::{SocketAddr, TcpStream};
    use std::time::Duration;
    for (name, port) in [("ollama", 11434u16), ("lmstudio", 1234u16)] {
        let addr: SocketAddr = SocketAddr::from(([127, 0, 0, 1], port));
        if TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok() {
            return name.to_string();
        }
    }
    "openai".into()
}

fn local_brain() -> bool {
    matches!(brain_provider().as_str(), "ollama" | "lmstudio")
}

fn dirs_home() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(PathBuf::from)
}

/// AI brain settings: get | set | models | test (see pulseframe_analysis.llm).
#[tauri::command]
async fn ai_brain(app: AppHandle, action: String, data: Option<Value>) -> Result<Value, String> {
    if !["get", "set", "models", "test"].contains(&action.as_str()) {
        return Err("Unknown action.".into());
    }
    let env = if action == "test" || action == "models" { openai_env().unwrap_or_default() } else { vec![] };
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "brain", &["-m".into(), "pulseframe_analysis.llm".into(), action,
                                           data.unwrap_or_else(|| json!({})).to_string()], &env)
    }).await.map_err(err)?
}

/// Three distinct visual directions for the song (PRD §10).
#[tauri::command]
async fn creative_directions(app: AppHandle, dir: String, notes: Option<String>) -> Result<Value, String> {
    let env = openai_env()?;
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "concepts", &["-m".into(), "pulseframe_analysis.concepts".into(), "directions".into(), d,
                                              "--notes".into(), notes.unwrap_or_default()], &env)
    }).await.map_err(err)?
}

/// Develop the chosen direction into a treatment and a beat-timed shot plan (PRD §11–13).
#[tauri::command]
async fn write_treatment(app: AppHandle, dir: String, index: u32, notes: Option<String>) -> Result<Value, String> {
    let env = openai_env()?;
    let d = project_dir(&dir)?;
    let ds = d.to_string_lossy().to_string();
    let res = tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "treatment", &["-m".into(), "pulseframe_analysis.concepts".into(), "treatment".into(), ds,
                                               "--index".into(), index.to_string(), "--notes".into(), notes.unwrap_or_default()], &env)
    }).await.map_err(err)??;
    update_project(&d, json!({"state": "analyzed"}))?;
    Ok(res)
}

// ---------- director command ----------

/// A natural-language note re-directs the matching shots (never story, order or timing). Undoable.
#[tauri::command]
async fn director_command(app: AppHandle, dir: String, note: String, selected: Option<String>,
                          playhead: Option<f64>) -> Result<Value, String> {
    let env = openai_env()?;
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let mut a = vec!["-m".into(), "pulseframe_analysis.command".into(), "run".into(), d, "--note".into(), note];
        if let Some(s) = selected { a.extend(["--selected".into(), s]); }
        if let Some(p) = playhead { a.extend(["--playhead".into(), format!("{p:.2}")]); }
        run_engine_result(&app, "command", &a, &env)
    }).await.map_err(err)?
}

#[tauri::command]
async fn undo_command(app: AppHandle, dir: String, id: String) -> Result<Value, String> {
    let d = project_dir(&dir)?.to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        run_engine_result(&app, "command", &["-m".into(), "pulseframe_analysis.command".into(), "undo".into(), d,
                                             "--id".into(), id], &[])
    }).await.map_err(err)?
}

// ---------- export ----------

/// Asks the engine to export with the video chip; it still checks that the chip works.
fn hardware_env(on: Option<bool>) -> Vec<(&'static str, String)> {
    if on == Some(true) { vec![("PF_HW_ENCODE", "1".to_string())] } else { Vec::new() }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]   // the command's arguments are the frontend's call signature
async fn export_project(app: AppHandle, dir: String, preset: String, window: Option<Vec<f64>>, size: Option<String>, force: Option<bool>,
                        folder: Option<String>, name: Option<String>, phone: Option<bool>,
                        quality: Option<String>, audio: Option<String>, fit: Option<String>, focus: Option<f64>, clean: Option<bool>, hardware: Option<bool>) -> Result<Value, String> {
    let dir = project_dir(&dir)?.to_string_lossy().to_string();
    let delivery = delivery_args(quality.as_deref(), audio.as_deref(), fit.as_deref(), focus)?;
    if let Some(sz) = &size {      // width x height, digits only: the engine checks the range
        if sz.len() > 12 || !sz.chars().all(|c| c.is_ascii_digit() || c == 'x' || c == 'X') {
            return Err("Give the size as width x height, for example 1920x1080.".into());
        }
    }
    let target = export_target_args(folder.as_deref(), name.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut args: Vec<String> = vec!["-m".into(), "pulseframe_analysis.export".into(), dir, "--preset".into(), preset];
        args.extend(target);
        args.extend(delivery);
        if let Some(sz) = size {
            args.push("--size".into());
            args.push(sz);
        }
        if force.unwrap_or(false) {
            args.push("--force".into());
        }
        if clean.unwrap_or(false) {
            args.push("--clean".into());
        }
        if phone.unwrap_or(false) {
            args.push("--phone".into());
        }
        if let Some(w) = window.filter(|w| w.len() == 2 && w.iter().all(|x| x.is_finite())) {   // a preview: only that part of the film
            args.push("--window".into());
            args.push(format!("{},{}", w[0], w[1]));
        }
        run_engine_result(&app, "export", &args, &hardware_env(hardware))
    }).await.map_err(err)?
}

/// The delivery choices of an export (quality, sound, how a take is fitted to the frame) as engine arguments. Each is checked against a fixed list here, so nothing but a known word reaches the engine.
fn delivery_args(quality: Option<&str>, audio: Option<&str>, fit: Option<&str>, focus: Option<f64>) -> Result<Vec<String>, String> {
    let mut out: Vec<String> = Vec::new();
    let mut pick = |flag: &str, v: Option<&str>, allowed: &[&str], what: &str| -> Result<(), String> {
        if let Some(v) = v.map(str::trim).filter(|v| !v.is_empty()) {
            if !allowed.contains(&v) {
                return Err(format!("Choose {what} from the list."));
            }
            out.push(flag.into());
            out.push(v.into());
        }
        Ok(())
    };
    pick("--quality", quality, &["small", "medium", "large", "master"], "a quality")?;
    pick("--audio", audio, &["aac128", "aac192", "aac256", "aac320", "pcm24"], "a sound quality")?;
    pick("--fit", fit, &["fill", "blur"], "how to fit the picture")?;
    if let Some(f) = focus {
        if !f.is_finite() || !(0.0..=1.0).contains(&f) {
            return Err("The crop position must be between 0 and 1.".into());
        }
        out.push("--focus".into());
        out.push(format!("{f:.3}"));
    }
    Ok(out)
}

/// The folder and file name the person chose for an export, as engine arguments. Empty or missing values mean "the default". The folder must be a full path with no control
/// characters; the name is a plain file name (the engine strips anything unsafe, but a path or an absurd length is refused here, before a process is started).
fn export_target_args(folder: Option<&str>, name: Option<&str>) -> Result<Vec<String>, String> {
    let mut out: Vec<String> = Vec::new();
    if let Some(f) = folder.map(str::trim).filter(|f| !f.is_empty()) {
        if f.len() > 1024 || f.chars().any(|c| c.is_control()) || !Path::new(f).is_absolute() {
            return Err("Choose the folder from the list, or give its full path.".into());
        }
        out.push("--folder".into());
        out.push(f.into());
    }
    if let Some(n) = name.map(str::trim).filter(|n| !n.is_empty()) {
        if n.len() > 300 || n.chars().any(|c| c.is_control()) {
            return Err("That file name is too long or has odd characters in it.".into());
        }
        out.push("--name".into());
        out.push(n.into());
    }
    Ok(out)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    LAUNCHED.get_or_init(std::time::Instant::now);
    tauri::Builder::default()
        // Double-clicking a project while the app is open focuses it and opens the project there.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.show();
                let _ = main.unminimize();
                let _ = main.set_focus();
            }
            if let Some(p) = args.iter().skip(1).find(|a| is_project_arg(a)) {
                let _ = app.emit("open-path", p.clone());
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .menu(|app| {
            use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
            let item = |id: &str, text: &str, accel: Option<&str>| {
                let mut b = MenuItemBuilder::with_id(id, text);
                if let Some(a) = accel {
                    b = b.accelerator(a);
                }
                b.build(app)
            };
            let file = SubmenuBuilder::new(app, "File")
                .item(&item("new", "New Music Video…", Some("CmdOrCtrl+N"))?)
                .item(&item("open", "Open Project…", Some("CmdOrCtrl+O"))?)
                .separator()
                .item(&item("save", "Save", Some("CmdOrCtrl+S"))?)
                .item(&item("save_as", "Save As…", Some("CmdOrCtrl+Shift+S"))?)
                .item(&item("save_pulse", "Save as One File (.pulse)…", None)?)
                .item(&item("backups", "Restore from Backup…", None)?)
                .item(&item("send_editor", "Send to Premiere, Resolve or After Effects…", None)?)
                .separator()
                .item(&item("export", "Export…", Some("CmdOrCtrl+E"))?)
                .item(&item("reveal", "Show in Explorer", None)?)
                .item(&item("close", "Close Project", Some("CmdOrCtrl+W"))?)
                .separator()
                .item(&item("settings", "Settings…", Some("CmdOrCtrl+,"))?)
                .item(&PredefinedMenuItem::quit(app, Some("Exit"))?)
                .build()?;
            let view = SubmenuBuilder::new(app, "View")
                .item(&item("mode_simple", "Simple Mode", Some("CmdOrCtrl+1"))?)
                .item(&item("mode_director", "Director Mode", Some("CmdOrCtrl+2"))?)
                .item(&item("inspector", "Toggle Inspector", Some("CmdOrCtrl+I"))?)
                .build()?;
            let direct = SubmenuBuilder::new(app, "Direct")
                .item(&item("command", "Director Command…", Some("CmdOrCtrl+K"))?)
                .build()?;
            let help = SubmenuBuilder::new(app, "Help")
                .item(&item("help", "Documentation", Some("F1"))?)
                .build()?;
            let mut bar = MenuBuilder::new(app);
            #[cfg(target_os = "macos")]
            {
                let app_menu = SubmenuBuilder::new(app, "PULSEFRAME")
                    .item(&PredefinedMenuItem::about(app, Some("About PULSEFRAME"), None)?)
                    .separator()
                    .item(&item("settings_mac", "Settings…", Some("CmdOrCtrl+,"))?)
                    .separator()
                    .item(&PredefinedMenuItem::hide(app, None)?)
                    .item(&PredefinedMenuItem::hide_others(app, None)?)
                    .item(&PredefinedMenuItem::show_all(app, None)?)
                    .separator()
                    .item(&PredefinedMenuItem::quit(app, None)?)
                    .build()?;
                let edit = SubmenuBuilder::new(app, "Edit")
                    .item(&PredefinedMenuItem::undo(app, None)?)
                    .item(&PredefinedMenuItem::redo(app, None)?)
                    .separator()
                    .item(&PredefinedMenuItem::cut(app, None)?)
                    .item(&PredefinedMenuItem::copy(app, None)?)
                    .item(&PredefinedMenuItem::paste(app, None)?)
                    .item(&PredefinedMenuItem::select_all(app, None)?)
                    .build()?;
                bar = bar.item(&app_menu).item(&file).item(&edit);
            }
            #[cfg(not(target_os = "macos"))]
            {
                bar = bar.item(&file);
            }
            bar.item(&view).item(&direct).item(&help).build()
        })
        .on_menu_event(|app, event| {
            let id = event.id().0.clone();
            let _ = app.emit("menu", if id == "settings_mac" { "settings".to_string() } else { id });
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            init_engine(app.handle());
            // Safety net: never leave the user staring at the splash if the UI fails to report ready.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(8));
                if let Some(main) = handle.get_webview_window("main") {
                    if !main.is_visible().unwrap_or(true) {
                        dark_chrome(&main);
                        let _ = main.show();
                    }
                }
                if let Some(splash) = handle.get_webview_window("splashscreen") {
                    let _ = splash.close();
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            machine_info, set_light_mode, proxies,
            key_status, set_key, delete_key, splash_close, boot_step, splash_state, read_text, list_projects, create_project, load_project,
            analyze_project, direct_project, ensure_renderer, render_catalog, model_manifest, render_preview,
            queue_render, confirm_spend, spend_plan, resolve_job, export_project, list_styles, set_look, app_ready, render_estimate,
            save_project, save_project_as, backups, frames, show, voices, is_show, launch_path, engine_status, setup_engine, engine_setup_size, set_project_settings, import_reference, set_keyframe, add_reference, remove_reference,
            creative_directions, write_treatment, director_command, undo_command, library, real_sets, set_view, check_still, parse_action, providers,
            watch_film, rendering, restyle, rerender, editor_bridge, enhance_advice, ai_governance, onboarding, replace_song, write_project_text, attach_script, set_onboarding, adopt_script, preview_script, choreography, lighting, ai_brain, budget, diagnostics, media, continuity, performance, routing, local_models, supervisor, direction_library, recents, hidden_count, pack_project, pack_size, open_pulse, recover_project, import_video, import_video_make, directors_cut, golden, lipsync_check, review_backlog, comfy_setup, comfy_install, compose, overnight, producer, refgen, spoken, overlays, captions, director_audit, songgen, fonts, editor_export, camera, producer_plan, check_update, install_update, title_card, cleanup, custom_frame, layer_kit, colour_match, grading, editing, motion, keyframe_check, shot_sound, acting, performance_director, presets, dance, track, upscale, proof, shot_history, retry_cheaper, keyframe_set, hand_fix, nb3_tools, fit, guardian, agent, agent_connect, checkup, moves, singers, discover, guide, make_sample, integrity, direction, stylebible, lookcheck, director_style, director_chat, instruments, advisor, pacing, edit_pass, timeline, production_ledger, production_run, autonomy, versions, directors_review, sound_lanes, cast_board, previs
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
fn load_project_data(d: &Path) -> Option<Value> {
    Some(json!({
        "project": read_json(&d.join("project.json"))?,
        "song_map": read_json(&d.join("songmap.json")),
        "production": read_json(&d.join("production.json")),
        "song_path": d.join("song.wav").to_string_lossy(),
    }))
}

/// Whether the screens are in Light mode; engine jobs are then given lighter settings.
static LIGHT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

#[tauri::command]
fn set_light_mode(on: bool) {
    LIGHT.store(on, std::sync::atomic::Ordering::Relaxed);
}

/// What this computer has, so the screens can suggest Light mode. Nothing leaves the computer.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Machine { memory_gb: f64, cores: usize }

#[tauri::command]
fn machine_info() -> Machine {
    let mut system = sysinfo::System::new();
    system.refresh_memory();
    let memory_gb = (system.total_memory() as f64 / 1_073_741_824.0 * 10.0).round() / 10.0;
    Machine { memory_gb, cores: std::thread::available_parallelism().map(|n| n.get()).unwrap_or(0) }
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_a_build_with_an_update_key_offers_to_install() {
        assert!(!super::can_self_update(None));
        assert!(!super::can_self_update(Some(&serde_json::json!({"pubkey": "  "}))));
        assert!(super::can_self_update(Some(&serde_json::json!({"pubkey": "abc"}))));
    }

    #[test]
    fn a_call_can_ask_for_just_the_keys_it_needs() {
        assert!(provider_env_some(&[]).is_empty());
        assert!(provider_env_some(&["no-such-provider"]).is_empty());
        assert!(provider_env_some(&["fal", "elevenlabs"]).iter().all(|(v, _)| *v == "FAL_KEY" || *v == "ELEVENLABS_KEY"));
    }

    #[test]
    fn each_key_variable_maps_back_to_its_provider_and_unknown_ones_to_none() {
        for (var, p) in [("FAL_KEY", "fal"), ("KIE_KEY", "kie"), ("PULSEFRAME_OPENAI_KEY", "openai"), ("GEMINI_API_KEY", "google"), ("ELEVENLABS_KEY", "elevenlabs"), ("TOPAZ_KEY", "topaz"), ("PULSEFRAME_ANTHROPIC_KEY", "anthropic")] {
            assert_eq!(env_var_provider(var), p);
        }
        assert_eq!(env_var_provider("PATH"), "");
        assert!(provider_env_only("no-such-provider").is_empty());
    }

    use super::*;

    #[test]
    fn a_copied_picture_never_writes_over_or_stands_in_for_another() {
        let root = std::env::temp_dir().join(format!("pf-keep-{}", std::process::id()));
        let dir = root.join("refs");
        fs::create_dir_all(&dir).unwrap();
        let (a, b) = (root.join("a.png"), root.join("b.png"));
        fs::write(&a, b"first picture").unwrap();
        fs::write(&b, b"other picture").unwrap();          // same size, different content
        assert_eq!(copy_keeping(&a, &dir, "ada", "png").unwrap(), "ada.png");
        assert_eq!(copy_keeping(&b, &dir, "ada", "png").unwrap(), "ada 2.png");
        assert_eq!(copy_keeping(&a, &dir, "ada", "png").unwrap(), "ada.png", "the same content is kept once");
        assert_eq!(copy_keeping(&b, &dir, "ada", "png").unwrap(), "ada 2.png");
        assert_eq!(fs::read(dir.join("ada.png")).unwrap(), b"first picture");
        assert_eq!(fs::read(dir.join("ada 2.png")).unwrap(), b"other picture");
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_spend_token_is_single_use_bound_to_its_batch_and_expires() {
        use std::time::{Duration, Instant};
        let t0 = Instant::now();
        let shots = vec!["s2".to_string(), "s1".to_string()];
        let key = spend_key("D:/p", "fal", "video", &shots);
        assert_eq!(key, spend_key("D:/p", "fal", "video", &["s1".to_string(), "s2".to_string()]), "order does not matter");
        for other in [spend_key("D:/q", "fal", "video", &shots), spend_key("D:/p", "kie", "video", &shots), spend_key("D:/p", "fal", "image", &shots),
                      spend_key("D:/p", "fal", "video", &["s1".to_string()]), spend_key("D:/p", "fal", "video", &["s1".to_string(), "s2".to_string(), "s3".to_string()])] {
            let mut l = SpendLedger::default();
            l.mint("tok".into(), key.clone(), t0);
            assert!(!l.redeem("tok", &other, t0), "a token for one batch must not pay for another");
            assert!(!l.redeem("tok", &key, t0), "and a failed try spends it");
        }
        let mut l = SpendLedger::default();
        l.mint("tok".into(), key.clone(), t0);
        assert!(!l.redeem("nope", &key, t0));
        assert!(l.redeem("tok", &key, t0 + Duration::from_secs(5)));
        assert!(!l.redeem("tok", &key, t0 + Duration::from_secs(6)), "single use");
        l.mint("old".into(), key.clone(), t0);
        assert!(!l.redeem("old", &key, t0 + SPEND_TTL), "expired");
    }

    #[test]
    fn the_ledger_stays_small() {
        let t0 = std::time::Instant::now();
        let mut l = SpendLedger::default();
        for i in 0..(SPEND_MAX_OPEN + 20) {
            l.mint(format!("t{i}"), "k".into(), t0);
        }
        assert!(l.open.len() <= SPEND_MAX_OPEN + 1);
        assert!(!l.redeem("t0", "k", t0), "the oldest was dropped");
        assert!(l.redeem(&format!("t{}", SPEND_MAX_OPEN + 19), "k", t0));
    }

    #[test]
    fn tokens_are_random_hex_and_only_comfyui_is_exempt() {
        let (a, b) = (new_spend_token().unwrap(), new_spend_token().unwrap());
        assert_eq!(a.len(), 32);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, b);
        assert!(spend_free("comfyui"));
        for p in ["fal", "kie", "google", "openai", "own", ""] {
            assert!(!spend_free(p), "{p}");
        }
        assert!(redeem_spend(None, "d", "comfyui", "video", &[]).is_ok());
        assert!(redeem_spend(None, "d", "fal", "video", &["s1".into()]).is_err(), "no token, no spending");
        assert!(redeem_spend(Some("bogus"), "d", "kie", "image", &["s1".into()]).is_err());
        let key = spend_key("d", "fal", "video", &["s1".to_string()]);
        SPEND.lock().unwrap().mint("good-token".into(), key, std::time::Instant::now());
        assert!(redeem_spend(Some("good-token"), "d", "fal", "video", &["s1".into()]).is_ok());
        assert!(redeem_spend(Some("good-token"), "d", "fal", "video", &["s1".into()]).is_err(), "single use");
    }

    #[test]
    fn only_the_actions_that_can_queue_a_render_need_a_spend_token() {
        let none = json!({});
        for (c, a) in [("retry_cheaper", "retry"), ("restyle", "queue"), ("hand_fix", "queue"), ("rerender", "queue"), ("nb3_tools", "run"), ("keyframe_set", "remake_run"), ("keyframe_set", "remodel_run"), ("keyframe_set", "style_remake_run"), ("compose", "queue_motion"),
                       ("overnight", "start"), ("budget", "reroute")] {
            assert!(spend_needed(c, a, &none), "{c} {a}");
        }
        for (c, a) in [("retry_cheaper", "options"), ("restyle", "options"), ("hand_fix", "plan"), ("hand_fix", "locate"), ("rerender", "plan"), ("nb3_tools", "use"), ("keyframe_set", "check_run"), ("keyframe_set", "swap_apply"), ("compose", "state"),
                       ("compose", "prompt_set"), ("overnight", "stop"), ("overnight", "status"), ("budget", "status"), ("supervisor", "list"), ("media", "fill"), ("", "")] {
            assert!(!spend_needed(c, a, &none), "{c} {a}");
        }
        for act in ["fix", "regenerate"] {
            assert!(spend_needed("supervisor", "decide", &json!({ "action": act })));
            assert!(spend_needed("supervisor", "decide_many", &json!({ "action": act })));
        }
        for act in ["accept", "recheck", "reopen", "title"] {
            assert!(!spend_needed("supervisor", "decide", &json!({ "action": act })), "{act} is free");
        }
        assert!(!spend_needed("supervisor", "decide", &json!({})));
    }

    #[test]
    fn a_plan_from_the_engine_is_read_strictly_and_binds_the_token() {
        let plan = spend_plan_from(&json!({ "provider": "fal+kie", "kind": "image", "shots": ["S2", "S1", "S1"], "free": false })).unwrap();
        assert_eq!(plan, SpendPlan { provider: "fal+kie".into(), kind: "image".into(), shots: vec!["S2".into(), "S1".into(), "S1".into()] });
        for bad in [json!({}), json!({ "provider": "fal", "kind": "video" }), json!({ "provider": "fal", "kind": "video", "shots": [1] }), json!({ "provider": 3, "kind": "video", "shots": [] }), Value::Null] {
            assert!(spend_plan_from(&bad).is_err(), "{bad}");
        }
        // The token a screen got for the plan's batch pays for that batch only (a mixed-service batch is one batch).
        let key = spend_key("D:/p", &plan.provider, &plan.kind, &plan.shots);
        SPEND.lock().unwrap().mint("plan-tok".into(), key, std::time::Instant::now());
        assert!(redeem_spend(Some("plan-tok"), "D:/p", &plan.provider, &plan.kind, &["S1".to_string(), "S2".to_string()]).is_err(), "a smaller batch is refused, and the failed try spent the token");
        let key = spend_key("D:/p", &plan.provider, &plan.kind, &plan.shots);
        SPEND.lock().unwrap().mint("plan-tok2".into(), key, std::time::Instant::now());
        assert!(redeem_spend(Some("plan-tok2"), "D:/p", &plan.provider, &plan.kind, &plan.shots).is_ok());
        // A plan that is all local work needs nothing.
        let free = spend_plan_from(&json!({ "provider": "comfyui", "kind": "video", "shots": [], "free": true })).unwrap();
        assert!(redeem_spend(None, "D:/p", &free.provider, &free.kind, &free.shots).is_ok());
    }

    /// The commands that can spend must go through the gate before they run the engine. Reading the source keeps a later edit from dropping it.
    #[test]
    fn every_billable_command_calls_the_gate_before_the_engine() {
        let src = include_str!("lib.rs");
        let body = |name: &str| -> String {
            let at = src.find(&format!("async fn {name}(")).unwrap_or_else(|| panic!("no command {name}"));
            let rest = &src[at..];
            let end = rest.find("\n#[tauri::command]").or_else(|| rest.find("\r\n#[tauri::command]")).unwrap_or(rest.len());
            rest[..end].to_string()
        };
        for (name, command) in [("retry_cheaper", "retry_cheaper"), ("restyle", "restyle"), ("hand_fix", "hand_fix"), ("rerender", "rerender"), ("nb3_tools", "nb3_tools"), ("keyframe_set", "keyframe_set"), ("supervisor", "supervisor"), ("compose", "compose"),
                                ("overnight", "overnight"), ("budget", "budget")] {
            let b = body(name);
            assert!(b.contains("spend_token: Option<String>"), "{name} takes a token");
            let gate = b.find(&format!("gate_spend_async(&app, \"{command}\"")).unwrap_or_else(|| panic!("{name} does not call the gate"));
            let engine = b.find("run_engine_result").unwrap_or(b.len());
            assert!(gate < engine, "{name} runs the engine before the gate");
        }
        assert!(body("queue_render").contains("redeem_spend("));
        let retry = body("resolve_job");
        assert!(retry.find("redeem_spend(").expect("a retry is gated") < retry.find("run_engine_result").unwrap(), "resolve_job runs the engine before the gate");
        assert!(body("agent").contains("redeem_spend("));
    }


    #[test]
    fn a_retry_is_confirmed_for_what_the_record_says_it_will_send() {
        let record = r#"{"jobs":[{"id":"a","provider":"fal","shot_id":"S1"},{"id":"b","provider":"kie","kind":"image","shot_id":"S2"}]}"#;
        assert_eq!(super::retry_batch(record, "a").unwrap(), ("fal".into(), "video".into(), "S1".into()));
        assert_eq!(super::retry_batch(record, "b").unwrap(), ("kie".into(), "image".into(), "S2".into()));
        assert!(super::retry_batch(record, "zzz").is_err());
        assert!(super::retry_batch("{ torn", "a").is_err());
    }

    fn scratch(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("pulseframe-test-{}-{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn file_url(p: &Path) -> String {
        format!("file:///{}", p.to_string_lossy().replace('\\', "/"))
    }

    #[test]
    fn digest_is_read_from_certutil_and_shasum_output() {
        let want = "009d6bf7e3b2ddca3d784fa09f90fe54336d5b60f0e0f305c37f400bf83cfd3b";
        assert_eq!(parse_digest(&format!("SHA256 hash of f.zip:
{}
CertUtil: -hashfile command completed successfully.", want)).as_deref(), Some(want));
        let spaced = "00 9d 6b f7 e3 b2 dd ca 3d 78 4f a0 9f d6 c1 d4 f4 6b 1a 33 8b 6c 0c 3e 2d 0a 0a 83 ae 3b 2c 33";
        assert!(parse_digest(spaced).is_none() || parse_digest(spaced).unwrap().len() == 64);
        assert_eq!(parse_digest(&format!("{}  f.zip
", want.to_uppercase())).as_deref(), Some(want));
        assert!(parse_digest("CertUtil: -hashfile command failed").is_none());
        assert!(parse_digest("").is_none());
    }

    #[test]
    fn the_pinned_installer_script_has_a_commit_and_a_full_digest() {
        assert!(GET_PIP.starts_with("https://raw.githubusercontent.com/pypa/get-pip/") && GET_PIP.ends_with("/public/get-pip.py"), "{GET_PIP}");
        let commit = GET_PIP.trim_start_matches("https://raw.githubusercontent.com/pypa/get-pip/").trim_end_matches("/public/get-pip.py");
        assert!(commit.len() == 40 && commit.chars().all(|c| c.is_ascii_hexdigit()), "pinned to one commit, not a branch: {commit}");
        assert!(GET_PIP_SHA256.len() == 64 && GET_PIP_SHA256.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn a_system_tool_is_found_by_its_full_path_on_windows_and_by_name_elsewhere() {
        let t = system_tool(if cfg!(windows) { "certutil.exe" } else { "shasum" });
        if cfg!(windows) {
            assert!(t.is_absolute() && t.to_string_lossy().to_lowercase().contains("system32"), "{}", t.display());
            assert!(t.exists());
        } else {
            assert_eq!(t, PathBuf::from("shasum"));
        }
        assert_eq!(system_tool("no-such-tool-here"), PathBuf::from("no-such-tool-here"), "a tool that is not there falls back to the plain name");
    }

    #[test]
    fn an_export_target_passes_a_full_folder_and_a_plain_name_and_refuses_the_rest() {
        let tmp = std::env::temp_dir().to_string_lossy().to_string();
        assert_eq!(export_target_args(None, None).unwrap(), Vec::<String>::new());
        assert_eq!(export_target_args(Some(""), Some("  ")).unwrap(), Vec::<String>::new(), "empty means the default");
        assert_eq!(export_target_args(Some(&tmp), Some(" My film ")).unwrap(), vec!["--folder".to_string(), tmp.clone(), "--name".to_string(), "My film".to_string()]);
        assert!(export_target_args(Some("relative/place"), None).is_err(), "a folder must be a full path");
        assert!(export_target_args(Some(&format!("{tmp}\u{0}x")), None).is_err());
        assert!(export_target_args(Some(&"x".repeat(2000)), None).is_err());
        assert!(export_target_args(None, Some(&"n".repeat(400))).is_err());
        assert!(export_target_args(None, Some("a\nb")).is_err());
    }

    #[test]
    fn a_download_is_checked_and_a_damaged_one_is_refused() {
        let d = scratch("dl");
        let src = d.join("src.bin");
        fs::write(&src, b"the engine, or enough of it for a test").unwrap();
        let good = file_sha256(&src).unwrap();
        assert_eq!(good.len(), 64);
        let dest = d.join("got.bin");
        download(&file_url(&src), &dest, Some(&good)).unwrap();
        assert_eq!(fs::read(&dest).unwrap(), fs::read(&src).unwrap());
        assert!(!d.join("got.bin.part").exists(), "no half-finished file is left behind");
        let bad = d.join("bad.bin");
        let e = download(&file_url(&src), &bad, Some(&"0".repeat(64))).unwrap_err();
        assert!(e.contains("Couldn't download") && e.contains("internet connection"), "{e}");
        assert!(!bad.exists() && !d.join("bad.bin.part").exists(), "a damaged file is thrown away, never used");
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn a_download_that_was_cut_off_picks_up_where_it_stopped() {
        let d = scratch("resume");
        let src = d.join("src.bin");
        let body: Vec<u8> = (0..200_000u32).map(|i| (i % 251) as u8).collect();
        fs::write(&src, &body).unwrap();
        let want = file_sha256(&src).unwrap();
        fs::write(d.join("got.bin.part"), &body[..60_000]).unwrap();          // what arrived before the connection dropped
        let dest = d.join("got.bin");
        download(&file_url(&src), &dest, Some(&want)).unwrap();
        assert_eq!(fs::read(&dest).unwrap(), body);
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn a_python_that_cannot_start_is_not_trusted() {
        let d = scratch("py");
        let fake = d.join("python.exe");
        fs::write(&fake, b"half an executable").unwrap();
        assert!(!python_works(&fake));
        assert!(!python_works(&d.join("missing.exe")));
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn keychain_round_trip() {
        // Uses a throwaway entry so a real provider key is never touched.
        let e = keyring::Entry::new("pulseframe-selftest", "probe").unwrap();
        e.set_password("s3cret-value").unwrap();
        assert_eq!(e.get_password().unwrap(), "s3cret-value");
        e.delete_credential().unwrap();
        assert!(matches!(e.get_password(), Err(keyring::Error::NoEntry)));
    }

    #[test]
    fn a_folder_is_inside_itself_and_what_it_holds_and_nothing_else() {
        let base = std::env::temp_dir().join(format!("pf-inside-{}", std::process::id()));
        let (a, b) = (base.join("proj"), base.join("proj copy"));
        fs::create_dir_all(a.join("assets")).unwrap();
        fs::create_dir_all(&b).unwrap();
        assert!(is_inside(&a, &a) && is_inside(&a.join("assets"), &a));
        assert!(!is_inside(&b, &a), "a sibling whose name starts the same is not inside");
        assert!(!is_inside(&a, &a.join("assets")));
        assert!(is_inside(&a.join("assets").join("..").join("assets"), &a), "dots do not hide it");
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn copying_a_project_into_a_folder_inside_it_does_not_copy_it_into_itself_again_and_again() {
        let base = std::env::temp_dir().join(format!("pf-selfcopy-{}", std::process::id()));
        let src = base.join("proj");
        fs::create_dir_all(src.join("assets")).unwrap();
        fs::write(src.join("project.json"), "{}").unwrap();
        fs::write(src.join("assets").join("a.png"), "x").unwrap();
        let dst = src.join("copy");
        copy_tree(&src, &dst, &[], &dst).unwrap();
        assert!(dst.join("project.json").exists() && dst.join("assets").join("a.png").exists());
        assert!(!dst.join("copy").exists(), "the copy must not contain a copy of itself");
        let deepest = walk_depth(&base);
        assert!(deepest <= 4, "no runaway nesting, got {deepest}");
        let _ = fs::remove_dir_all(&base);
    }

    fn walk_depth(p: &Path) -> usize {
        fs::read_dir(p).map(|r| r.flatten().filter(|e| e.path().is_dir()).map(|e| 1 + walk_depth(&e.path())).max().unwrap_or(0)).unwrap_or(0)
    }

    #[test]
    fn slug_is_filesystem_safe() {
        assert_eq!(slug("Exit Plan: Remix/2"), "Exit Plan Remix 2");
        assert_eq!(slug("???"), "Untitled");
    }

    #[test]
    fn loads_a_real_project_when_present() {
        let Some(docs) = std::env::var_os("USERPROFILE").map(|h| PathBuf::from(h).join("Documents/PULSEFRAME/Exit Plan.pulseframe")) else { return };
        if !docs.exists() { return; }
        let v = load_project_data(&docs).unwrap();
        assert_eq!(v["project"]["title"], "Exit Plan");
        assert!(v["song_map"]["peaks"].as_array().unwrap().len() == 2000);
        let shots: usize = v["production"]["scenes"].as_array().unwrap().iter()
            .map(|s| s["shots"].as_array().unwrap().len()).sum();
        assert_eq!(shots, 70);
        assert!(Path::new(v["song_path"].as_str().unwrap()).exists());
    }

    #[test]
    fn only_a_real_project_folder_is_accepted() {
        let base = std::env::temp_dir().join(format!("pf-projdir-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();
        assert!(project_dir(base.to_str().unwrap()).is_err(), "a folder without project.json is not a project");
        assert!(project_dir(base.join("nowhere").to_str().unwrap()).is_err(), "a folder that does not exist is not a project");
        assert!(project_dir("C:/Windows").is_err() && project_dir("/etc").is_err(), "system folders are not projects");
        fs::write(base.join("project.json"), "{}").unwrap();
        assert_eq!(project_dir(base.to_str().unwrap()).unwrap(), base);
        assert_eq!(project_dir(base.join("project.json").to_str().unwrap()).unwrap(), base, "a file inside a project names the project");
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn engine_python_exists() {
        let Some((_, py)) = dev_engine() else { return }; // CI / installed layouts have no dev venv
        assert!(py.exists(), "engine venv missing at {:?}", py);
    }
}

#[cfg(test)]
mod cover_tests {
    use super::*;

    #[test]
    fn a_cover_is_the_first_approved_keyframe_and_never_a_file_outside_the_project() {
        let base = std::env::temp_dir().join(format!("pf-cover-{}", std::process::id()));
        let dir = base.join("project");
        fs::create_dir_all(dir.join("generations")).unwrap();
        fs::write(base.join("secret.png"), b"x").unwrap();
        fs::write(dir.join("generations/b.png"), b"x").unwrap();
        assert_eq!(cover(&dir), None);
        fs::write(dir.join("keyframes.json"), r#"{"directed": {"S2": "project:generations/b.png", "S1": "project:../secret.png", "S0": "project:generations/missing.png"}}"#).unwrap();
        assert_eq!(cover(&dir), Some("generations/b.png".to_string()));
        fs::remove_dir_all(&base).unwrap();
    }
}

#[cfg(test)]
mod damaged_files {
    use super::*;

    #[test]
    fn a_damaged_project_file_is_not_written_over() {
        let d = std::env::temp_dir().join(format!("pf-damaged-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let p = d.join("project.json");
        fs::write(&p, "{\"name\": \"half").unwrap();
        assert!(write_json(&p, &serde_json::json!({})).unwrap_err().contains("damaged"));
        assert_eq!(fs::read_to_string(&p).unwrap(), "{\"name\": \"half");
        fs::write(&p, "{}").unwrap();
        assert!(write_json(&p, &serde_json::json!({"name": "ok"})).is_ok());
        fs::remove_dir_all(&d).unwrap();
    }
}

#[cfg(test)]
mod delivery_args_tests {
    use super::delivery_args;

    #[test]
    fn known_words_pass_and_nothing_else() {
        let a = delivery_args(Some("master"), Some("pcm24"), Some("blur"), Some(0.25)).unwrap();
        assert_eq!(a, ["--quality", "master", "--audio", "pcm24", "--fit", "blur", "--focus", "0.250"]);
        assert!(delivery_args(None, None, None, None).unwrap().is_empty());
        assert!(delivery_args(Some(""), Some(" "), None, None).unwrap().is_empty());
        for bad in [Some("huge"), Some("--force"), Some("small; calc")] {
            assert!(delivery_args(bad, None, None, None).is_err());
        }
        assert!(delivery_args(None, Some("mp3"), None, None).is_err());
        assert!(delivery_args(None, None, Some("stretch"), None).is_err());
        assert!(delivery_args(None, None, None, Some(1.5)).is_err());
        assert!(delivery_args(None, None, None, Some(f64::NAN)).is_err());
    }
}
