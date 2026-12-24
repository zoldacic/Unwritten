import { useEffect, useRef, type ReactNode } from 'react';
import { kindName, signed, type CheckResult } from '../rules/hero';

export function Dialog({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }} aria-label={title}>
      <div className="dialog-body">
        <header><h2>{title}</h2><button className="plain" onClick={() => ref.current?.close()} aria-label="Close">✕</button></header>
        {children}
        {actions && <footer>{actions}</footer>}
      </div>
    </dialog>
  );
}
export const Bar = ({ value, max, temp = 0, label }: { value: number; max: number; temp?: number; label?: string }) => (
  <span className={`bar${value <= max / 2 ? ' bloodied' : ''}`} role="img" aria-label={`${label ?? 'Hit Points'} ${value} of ${max}${temp ? ` and ${temp} temporary` : ''}`}>
    <span style={{ width: `${Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100))}%` }} />
  </span>
);
/** A d20 seen from above, with the number that came up. */
export const Die = ({ n, dim }: { n: number; dim?: boolean }) => (
  <svg className={`die${dim ? ' dim' : ''}${n === 20 ? ' best' : n === 1 ? ' worst' : ''}`} viewBox="0 0 64 64" role="img" aria-label={`d20: ${n}`}>
    <path className="face" d="M32 3 57 17.500V46.500L32 61 7 46.500V17.500Z" />
    <path className="edge" d="M32 3 16 41H48ZM7 17.500 16 41M57 17.500 48 41M7 46.500 16 41 32 61 48 41 57 46.500" />
    <text x="32" y="36">{n}</text>
  </svg>
);
export function Roll({ r }: { r: CheckResult }) {
  const at = r.d20.dice.indexOf(r.d20.natural);
  return (
    <div className={`roll ${r.success ? 'good' : 'bad'}`}>
      <div className="dice">{r.d20.dice.map((n, i) => <Die key={i} n={n} dim={i !== at} />)}</div>
      <div>
        <p className="verdict">{r.success ? 'Success' : 'Failure'}</p>
        <p>{kindName(r.kind)}{r.save ? ' save' : ''}: {r.d20.natural} {signed(r.bonus)}{r.extra.map((e) => ` + ${e.n} (${e.label})`)} = <b>{r.total}</b> against {r.dc}</p>
        {r.d20.mode !== 'normal' && <p className="quiet">{r.d20.mode === 'advantage' ? 'Advantage: the higher die counts' : 'Disadvantage: the lower die counts'}</p>}
      </div>
    </div>
  );
}
export const Chips = <T extends string>({ of, value, onPick, name }: { of: { id: T; label: string; hint?: string }[]; value: T | undefined; onPick: (v: T) => void; name: string }) => (
  <div className="chips" role="radiogroup" aria-label={name}>
    {of.map((o) => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} title={o.hint} className={value === o.id ? 'chip on' : 'chip'} onClick={() => onPick(o.id)}>{o.label}</button>)}
  </div>
);
export const Many = <T extends string>({ of, value, max, onChange }: { of: { id: T; label: string; hint?: string }[]; value: T[]; max: number; onChange: (v: T[]) => void }) => (
  <div className="chips">
    {of.map((o) => {
      const on = value.includes(o.id);
      return <button key={o.id} type="button" aria-pressed={on} title={o.hint} disabled={!on && value.length >= max} className={on ? 'chip on' : 'chip'} onClick={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])}>{o.label}</button>;
    })}
  </div>
);
