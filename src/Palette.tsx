import { t } from "./i18n";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import * as I from "./icons";
import "./palette.css";
import { arrange, groupOf, readRecent, remember, writeRecent } from "./paletteGroups";

export type Command = { id: string; label: string; hint?: string; keys?: string; run: () => void };
export type ShotRef = { id: string; start: number };

const MAX_SHOTS = 8;

/** The commands whose words contain every word typed, then the shots whose id contains it ("01-04", "s01", "shot 12"). Pure, so it can be tested. */
export function filterPalette(query: string, commands: Command[], shots: ShotRef[]): { commands: Command[]; shots: ShotRef[] } {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return { commands, shots: [] };
  const hay = (c: Command) => `${c.label} ${c.hint ?? ""} ${c.keys ?? ""}`.toLowerCase();
  // best first: a word that starts the label, then a word inside the label, then a word only in the hint or the key (the list keeps its own order among equals)
  const score = (c: Command) => words.reduce((n, w) => { const l = c.label.toLowerCase(); return n + (l.startsWith(w) || l.includes(` ${w}`) ? 0 : l.includes(w) ? 1 : 2); }, 0);
  const cmds = commands.map((c, i) => ({ c, i, s: score(c) })).filter(({ c }) => words.every((w) => hay(c).includes(w)))
    .sort((a, b) => a.s - b.s || a.i - b.i).map(({ c }) => c);
  const id = words.filter((w) => w !== "shot" && w !== "go" && w !== "to").join("");
  const found = id ? shots.filter((s) => s.id.toLowerCase().replace(/^s/, "").includes(id.replace(/^s/, ""))).slice(0, MAX_SHOTS) : [];
  return { commands: cmds, shots: found };
}

/** One search box for every action in the Studio and every shot (Ctrl+Shift+P). Up and down choose, Enter does it, Esc closes. */
export function Palette({ commands, shots, onShot, onClose }: { commands: Command[]; shots: ShotRef[]; onShot: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const box = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [recent] = useState(readRecent);
  const hit = useMemo(() => filterPalette(q, commands, shots), [q, commands, shots]);
  type Row = { key: string; label: string; hint?: string; keys?: string; run: () => void; group?: string; head?: string };
  const searching = q.trim().length > 0;
  const rows = useMemo<Row[]>(() => {
    const cmdRow = (c: Command, head?: string): Row => ({ key: c.id, label: c.label, hint: c.hint, keys: c.keys, run: c.run, group: searching ? groupOf(c.id) : undefined, head });
    const shotRows: Row[] = hit.shots.map((s) => ({ key: `shot-${s.id}`, label: t("Go to shot {id}", { id: s.id }), run: () => onShot(s.id) }));
    if (searching) return [...hit.commands.map((c) => cmdRow(c)), ...shotRows];
    return [...arrange(commands, recent).flatMap((sec) => sec.commands.map((c, i) => cmdRow(c, i === 0 ? sec.title : undefined))), ...shotRows];
  }, [hit, onShot, commands, recent, searching]);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => { setAt(0); }, [q]);
  useEffect(() => { list.current?.querySelector(`[id="pl-${rows[at]?.key}"]`)?.scrollIntoView({ block: "nearest" }); }, [at]);   // eslint-disable-line react-hooks/exhaustive-deps
  const go = (i: number) => { const r = rows[i]; if (!r) return; if (!r.key.startsWith("shot-")) writeRecent(remember(recent, r.key)); onClose(); window.setTimeout(r.run, 0); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(rows.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); go(at); }
  };
  return (
    <div className="overlay palette-wrap" onClick={onClose}>
      <div className="palette glass" role="dialog" aria-label={t("Command palette")} onClick={(e) => e.stopPropagation()} onKeyDown={key}>
        <div className="pl-search"><I.Search size={16} />
          <input ref={box} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Type what you want to do, or a shot number")} aria-label={t("Search commands and shots")}
                 role="combobox" aria-expanded="true" aria-controls="pl-list" aria-activedescendant={rows[at] ? `pl-${rows[at].key}` : undefined} /></div>
        <ul id="pl-list" className="pl-list" role="listbox" ref={list}>
          {rows.map((r, i) => (
            <Fragment key={r.key}>
              {r.head && <li role="presentation" className="pl-head">{r.head}</li>}
              <li id={`pl-${r.key}`} role="option" aria-selected={i === at} className={i === at ? "on" : ""} onMouseMove={() => setAt(i)} onClick={() => go(i)}>
                <span className="pl-label">{r.label}</span>
                {r.hint && <span className="pl-hint">{r.hint}</span>}
                {r.group && <span className="pl-group">{r.group}</span>}
                {r.keys && <kbd>{r.keys}</kbd>}
              </li>
            </Fragment>))}
          {!rows.length && <li className="pl-none" role="option" aria-selected="false">{t("Nothing matches “{q}”.", { q: q })}</li>}
        </ul>
        <div className="pl-foot"><kbd>↑</kbd><kbd>↓</kbd>{" "}{t("choose")}{" "}<kbd>Enter</kbd>{" "}{t("do it")}{" "}<kbd>Esc</kbd>{" "}{t("close")}</div>
      </div>
    </div>
  );
}
