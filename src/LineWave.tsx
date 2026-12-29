import { t } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";

/** One lyric line drawn as bars (0 to 100 each), with how far a playing line has got. Decoration with a text alternative: it shows the shape of the sound, nothing is measured from it. Pure. */
export function LineWave({ bars, progress = 0, width = 84, height = 22, label }: { bars: number[]; progress?: number; width?: number; height?: number; label?: string }) {
  const n = bars.length || 1, gap = 1, w = Math.max(1, (width - gap * (n - 1)) / n);
  const done = Math.floor(progress * n);
  return <svg className="lw" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label ?? t("Loudness of this line")} preserveAspectRatio="none">
    {bars.map((b, i) => { const h = Math.max(1.5, (b / 100) * height); return <rect key={i} x={i * (w + gap)} y={(height - h) / 2} width={w} height={h} rx={w / 2} className={i < done ? "lw-done" : ""} />; })}
  </svg>;
}

/** Plays one stretch of an audio file, from a line's start to its end, one at a time: starting another stops the first. Reports which line is playing and how far it has got (0 to 1).
 *  It only plays a file the app already holds; it sends nothing anywhere. */
export function useLinePlayer(url: string | null) {
  const el = useRef<HTMLAudioElement | null>(null);
  const span = useRef<{ index: number; start: number; end: number } | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);

  const stop = useCallback(() => { el.current?.pause(); span.current = null; setPlaying(null); setProgress(0); }, []);
  useEffect(() => () => { el.current?.pause(); el.current = null; }, []);
  useEffect(() => { el.current = null; span.current = null; setPlaying(null); setProgress(0); }, [url]);

  const play = useCallback((index: number, start: number | null, end: number | null) => {
    if (!url || start == null || end == null || end <= start) return;
    if (span.current?.index === index) { stop(); return; }                      // pressing the playing line again stops it
    if (!el.current) {
      const a = new Audio(url);
      a.addEventListener("timeupdate", () => {
        const s = span.current; if (!s) return;
        if (a.currentTime >= s.end) { a.pause(); span.current = null; setPlaying(null); setProgress(0); return; }
        setProgress(Math.max(0, Math.min(1, (a.currentTime - s.start) / (s.end - s.start))));
      });
      a.addEventListener("ended", () => { span.current = null; setPlaying(null); setProgress(0); });
      el.current = a;
    }
    const a = el.current;
    a.pause();
    span.current = { index, start, end: end + 0.15 };                            // a breath after the last word
    a.currentTime = start;
    setPlaying(index); setProgress(0);
    Promise.resolve(a.play()).catch(() => { span.current = null; setPlaying(null); });
  }, [url, stop]);

  return { playing, progress, play, stop };
}
