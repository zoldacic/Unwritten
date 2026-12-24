import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Game, Place } from '../story/game';
import type { PlaceKind } from '../story/schema';

const CW = 132, CH = 112, PAD = 78;
/** Small ink drawings, one for each kind of place, on a 40 by 32 field. */
const ART: Record<PlaceKind, ReactNode> = {
  settlement: <><path d="M4 28V18l7-6 7 6v10ZM18 28V14l8-8 8 8v14ZM24 28v-7h4v7" /><path d="M34 28V20h4v8" /></>, building: <path d="M8 28V14L20 5l12 9v14ZM17 28v-8h6v8M12 18h3M25 18h3" />, road: <path d="M12 30C14 22 26 20 22 13 20 9 24 6 28 4M22 30c2-7 13-9 9-17-2-3 0-6 4-8M20 24l2-3" />,
  forest: <path d="M10 28v-5M4 23l6-15 6 15ZM22 29v-5M16 24l6-18 6 18ZM33 28v-5M28 23l5-13 5 13Z" />, hills: <path d="M2 27c5-13 13-13 18 0M15 21c5-13 15-11 23 6M9 23l2-3M27 21l2-3" />, mountain: <path d="M2 28 14 7l8 13 5-7 11 15M11 13l3 3 3-4M14 7v0M25 17l2 2 2-2" />,
  water: <path d="M3 12c4-4 7 4 11 0s7 4 11 0 7 4 12 0M3 19c4-4 7 4 11 0s7 4 11 0 7 4 12 0M8 26c4-4 7 4 11 0s7 4 11 0" />, swamp: <path d="M4 26h32M9 26V13M9 18l-4-5M9 20l5-6M22 26V10M22 16l-5-5M22 18l5-6M32 26v-9M32 21l4-4M12 30h8M25 30h8" />, ruin: <path d="M5 28h30M9 28V10h5v18M20 28V16l5-3v15M31 28v-8l3 2v6M7 10h9M24 9l3 1" />,
  cave: <path d="M3 28C5 10 14 5 21 5s15 7 16 23ZM12 28c0-9 4-13 8-13s8 4 8 13" />, dungeon: <path d="M7 28V9h5v4h4V9h8v4h4V9h5v19ZM16 28v-7c0-5 8-5 8 0v7M20 18v10" />, room: <path d="M7 7h26v20H7ZM17 27v-3h6v3M7 13h4M29 13h4" />, shrine: <path d="M20 3v8M16 6h8M10 28V16l10-6 10 6v12ZM17 28v-7h6v7" />, camp: <path d="M4 28 16 9l12 19ZM16 9l-2-3M16 9l2-3M13 28l3-7 3 7M34 28c-4-3 0-5 0-9 3 4 4 6 0 9Z" />, wasteland: <path d="M3 26c7-3 13 2 20-1 5-2 9 0 14 1M8 20c5-2 8 1 13-1M28 19v-8M28 14l4-3M28 16l-4-3M14 11h2" />,
};
const wrap = (name: string) => { const out = ['']; for (const w of name.split(' ')) { if (out.at(-1) && (out.at(-1) + w).length > 17 && out.length < 3) out.push(w); else out[out.length - 1] = `${out.at(-1)} ${w}`.trim(); } return out; };
/** A little unevenness, the same every time, so the grid doesn't show. */
const jitter = (id: string, k: number) => { let n = k * 7; for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 997; return (n % 21) - 10; };

export function MapView({ game }: { game: Game }) {
  const here = game.places.find((p) => p.id === game.here), areas = [...new Set(game.places.map((p) => p.area))];
  const [area, setArea] = useState(here?.area), [picked, setPicked] = useState<string>(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { setArea(here?.area); setPicked(undefined); }, [here?.id, here?.area]);
  const sheet = area && areas.includes(area) ? area : areas[0], places = game.places.filter((p) => p.area === sheet), x0 = Math.min(...places.map((p) => p.x)), y0 = Math.min(...places.map((p) => p.y));
  const at = (p: Place) => [PAD + (p.x - x0) * CW + jitter(p.id, 1), PAD + (p.y - y0) * CH + jitter(p.id, 2)] as const;
  const w = places.length ? PAD * 2 + (Math.max(...places.map((p) => p.x)) - x0) * CW : 0, hgt = places.length ? PAD * 2 + (Math.max(...places.map((p) => p.y)) - y0) * CH + 14 : 0;
  const focus = places.find((p) => p.id === picked) ?? places.find((p) => p.id === game.here) ?? places[0], focusId = focus?.id;
  useEffect(() => { const b = box.current; if (!b || !focus) return; const [x, y] = at(focus); b.scrollTo({ left: x - b.clientWidth / 2, top: y - b.clientHeight / 2, behavior: 'smooth' }); /* eslint-disable-line */ }, [focusId, sheet, places.length]);
  if (!places.length) return <div className="sheet"><h1>Map</h1><p className="empty">The map fills in as you travel.</p></div>;
  const lines = places.flatMap((p) => p.links.map((id) => places.find((q) => q.id === id)).filter((q): q is Place => !!q && q.id > p.id).map((q) => [p, q] as const));
  return (
    <div className="sheet map">
      <header><h1>{sheet}</h1></header>
      {areas.length > 1 && <div className="chips">{areas.map((a) => <button key={a} className={a === sheet ? 'chip on' : 'chip'} onClick={() => { setArea(a); setPicked(undefined); }}>{a}</button>)}</div>}
      <div className="parchment" ref={box}>
        <svg width={w} height={hgt} viewBox={`0 0 ${w} ${hgt}`} role="group" aria-label={`Map of ${sheet}`}>
          {lines.map(([a, b]) => { const [ax, ay] = at(a), [bx, by] = at(b), bend = jitter(a.id + b.id, 3) * 1.4; return <path key={a.id + b.id} className={a.visited && b.visited ? 'way' : 'way rumour'} d={`M${ax} ${ay}Q${(ax + bx) / 2 + bend} ${(ay + by) / 2 - bend} ${bx} ${by}`} />; })}
          {places.map((p) => { const [x, y] = at(p), out = p.links.map((id) => game.places.find((q) => q.id === id)).find((q) => q && q.area !== sheet); return (
            <g key={p.id} className={`place${p.visited ? '' : ' unseen'}${p.id === game.here ? ' here' : ''}${p.id === focusId ? ' focus' : ''}`} transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={`${p.name}${p.id === game.here ? ', you are here' : p.visited ? '' : ', not visited'}`} onClick={() => setPicked(p.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(p.id); } }}>
              <ellipse className="ground" rx="33" ry="24" cy="-8" /><g className="art" transform="translate(-20 -25)">{ART[p.kind]}</g>
              {p.id === game.here && <path className="pin" d="M0 -31c-5-7-7-9-7-13a7 7 0 0 1 14 0c0 4-2 6-7 13Z" />}
              <text y="32">{wrap(p.name).map((t, i) => <tspan key={i} x="0" dy={i ? 14 : 0}>{t}</tspan>)}</text>{out && <path className="stairs" d="M24 -20h5v5h5v5h5" />}
            </g>); })}
        </svg>
      </div>
      {focus && <div className="legend"><h2>{focus.name}</h2><p>{focus.about}</p><p className="quiet">{focus.id === game.here ? 'You are here.' : focus.visited ? 'You’ve been here.' : 'You’ve only heard of it.'}{focus.links.map((id) => game.places.find((q) => q.id === id)).filter((q) => q && q.area !== sheet).map((q) => <button key={q!.id} className="plain" onClick={() => { setArea(q!.area); setPicked(q!.id); }}>Leads to {q!.name}</button>)}</p></div>}
    </div>
  );
}
