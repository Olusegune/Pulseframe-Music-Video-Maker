import "./dancers.css";

/**
 * Two figures dancing on the beat above the "Direct music into motion" card: a woman in a wrapped gele and a younger one, in the app's gold. Geometric, flat and quiet: they sway at 120 BPM
 * (one beat every half second), the arms swing a little, and a note drifts up. Under 'reduce motion' they stand in a pose and nothing moves.
 */
export function DancingFamily({ size = 96 }: { size?: number }) {
  return (
    <div className="dancers" style={{ width: size * 1.7, height: size }} role="img" aria-label="Two people dancing to the music">
      <svg viewBox="0 0 170 100" width="100%" height="100%" aria-hidden="true">
        <ellipse className="d-floor" cx="85" cy="95" rx="62" ry="3.2" />
        {/* the older dancer: wrapped gele, a long dress that swings */}
        <g className="d-body d-a">
          <g className="d-arm d-arm-l"><path d="M60 46 40 58" /><circle cx="38" cy="59.5" r="2.4" /></g>
          <g className="d-arm d-arm-r"><path d="M72 46 90 36" /><circle cx="92" cy="34.8" r="2.4" /></g>
          <path className="d-dress" d="M66 40c-7 5-10 20-13 44h27c-3-24-6-39-14-44Z" />
          <circle className="d-head" cx="66" cy="30" r="7.5" />
          <path className="d-gele" d="M57.5 29c-1.5-9 5-14 11-13.5 5 .4 8.5 4.5 7.5 11-2-3-6-5-9-4.5-4 .5-6.5 3-9.5 7Z" />
          <path className="d-leg" d="M60 84v10M72 84v10" />
        </g>
        {/* the younger dancer: smaller, a little ahead of the beat */}
        <g className="d-body d-b">
          <g className="d-arm d-arm-l"><path d="M114 56 98 50" /><circle cx="96" cy="49.2" r="2.1" /></g>
          <g className="d-arm d-arm-r"><path d="M124 56 140 66" /><circle cx="142" cy="67.2" r="2.1" /></g>
          <path className="d-shirt" d="M119 50c-5 3-8 14-9 30h18c-1-16-4-27-9-30Z" />
          <circle className="d-head" cx="119" cy="42" r="6.2" />
          <path className="d-hair" d="M113 40c0-6 4-8.5 7-8.2 4 .3 6.5 3.5 5.8 8.2-2-2.5-5-3.5-7.5-3.2-2 .2-3.8.8-5.3 3.2Z" />
          <path className="d-leg" d="M114 80v14M124 80v14" />
        </g>
        <g className="d-note"><path d="M146 30V16l9-2v12" /><circle cx="143" cy="30.5" r="3" /><circle cx="152" cy="26.5" r="3" /></g>
      </svg>
    </div>
  );
}
