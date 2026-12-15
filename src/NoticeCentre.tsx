import { Sheet } from "./Sheet";
import * as I from "./icons";
import type { Notice, NoticeGo } from "./notices";

const ICON = { error: I.Alert, warn: I.Alert, info: I.Check } as const;

/** One place for what needs a person: failed renders, shots to look at, keyframes waiting. Each line says what and where; the button goes there. Nothing is changed from here. */
export function NoticeCentre({ notices, onGo, onClose }: { notices: Notice[]; onGo: (go: NoticeGo) => void; onClose: () => void }) {
  return (
    <Sheet onDismiss={onClose} label="Notifications" className="nc-sheet">
      <div className="vs-head"><h2>Notifications</h2><div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close size={18} /></button></div>
      <p className="sub">What needs you, in one place. Nothing here is changed or sent until you open it.</p>
      {notices.length === 0 ? <p className="nc-clear" role="status"><I.Check size={16} /> Nothing needs you.</p> :
        <ul className="nc-list">{notices.map((n) => { const Ic = ICON[n.level]; return (
          <li key={n.id} className={`nc-item ${n.level}`}>
            <span className="nc-ic" aria-hidden="true"><Ic size={16} /></span>
            <span className="nc-body"><b>{n.title}</b><span className="dim">{n.detail}</span></span>
            <button className="btn small" onClick={() => { onGo(n.go); }}>{n.label}</button></li>); })}</ul>}
    </Sheet>
  );
}
