import { t as tr } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, errorText } from "./api";
import { Mark } from "./icons";

/** First launch of the installed app: set up the private audio/AI engine once, with honest progress. */
export function EngineSetup({ gpu, onReady }: { gpu: boolean; onReady: () => void }) {
  const [step, setStep] = useState<{ step: number; total: number; label: string } | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const started = useRef(false);
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const [bytes, setBytes] = useState(0);
  useEffect(() => {   // a long download should never look frozen: elapsed time and what's installed so far
    if (!running) return;
    const t = setInterval(() => { setNow(Date.now()); api.engineSetupSize().then(setBytes).catch(() => {}); }, 3000);
    return () => clearInterval(t);
  }, [running]);
  const mins = Math.floor((now - since) / 60000), secs = Math.floor(((now - since) % 60000) / 1000);

  const start = async () => {
    setError(""); setRunning(true);
    try { await api.setupEngine(); onReady(); }
    catch (e) { setError(errorText(e)); setRunning(false); }
  };

  useEffect(() => {
    const un = listen<{ step: number; total: number; label: string }>("engine-setup", (e) => setStep(e.payload));
    if (!started.current) { started.current = true; start(); }
    return () => { un.then((f) => f()); };
  }, []);

  const pct = step ? Math.round(((step.step - 1) / step.total) * 100) : 0;
  return (
    <div className="reveal">
      <div className="wordmark"><Mark size={28} />{" "}{tr("PULSEFRAME")}</div>
      <div className="reveal-title">{tr("Getting PULSEFRAME ready")}</div>
      <p className="sub" style={{ maxWidth: 560, textAlign: "center", color: "var(--mist)" }}>
        {tr("One-time setup of the engine that listens to songs, times lyrics and talks to the AI renderers.")}
        {gpu ? tr(" Your NVIDIA graphics card will be used to make it fast.") : ""}{" "}{tr("This needs an internet connection and can take several minutes. You won't need to do it again.")}
      </p>
      <div style={{ width: "min(520px, 100%)" }}>
        <div className="dim" style={{ marginBottom: 6 }}>{step ? tr("Step {step} of {total}: {label}", { step: step.step, total: step.total, label: step.label }) : tr("Starting…")}</div>
        <div className={`progress ${running ? "indet" : ""}`}><i style={{ width: `${pct}%` }} /></div>
        {running && <div className="dim num" style={{ marginTop: 6, display: "flex", justifyContent: "space-between" }}>
          <span>{bytes > 0 ? tr("{n} GB installed so far", { n: (bytes / 1e9).toFixed(2) }) : tr("Downloading…")}</span>
          <span>{mins}:{String(secs).padStart(2, "0")}{" "}{tr("elapsed")}</span></div>}
      </div>
      {error && (
        <div style={{ textAlign: "center", maxWidth: 560 }}>
          <div className="error-text">{tr("Setup stopped: {error}", { error: error })}</div>
          <p className="dim">{tr("Check your internet connection and try again. Finished steps are kept.")}</p>
          <button className="btn primary" onClick={start}>{tr("Try again")}</button>
        </div>
      )}
    </div>
  );
}
