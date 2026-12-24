import { useEffect, useRef, useState } from 'react';
import { act, endTurn, heroAc, options, type Combat, type Foe, type Option } from '../rules/combat';
import { title } from '../rules/content';
import { fairRng } from '../rules/dice';
import { castable, isCaster, maxHp, slotsLeft, slotsMax } from '../rules/hero';
import { Bar } from './bits';

const REACH = ['In reach', 'A few steps away', 'Far off'];
const NAMES: Record<string, string> = { vexed: 'Off balance', guided: 'Lit up', sapped: 'Sapped', slowed: 'Slowed', rattled: 'Rattled', baned: 'Baned', outlined: 'Outlined', commanded: 'Grovelling', incapacitated: 'Helpless', turned: 'Turned' };
const health = (f: Foe) => { const p = f.hp / f.monster.hp; return f.hp <= 0 ? 'Down' : p === 1 ? 'Unhurt' : p > 0.5 ? 'Wounded' : p > 0.2 ? 'Bloodied' : 'Barely standing'; };

export function Fight({ combat: c, onChange, onEnd }: { combat: Combat; onChange: (c: Combat) => void; onEnd: () => void }) {
  const [picked, setPicked] = useState<{ opt: Option; how: 'free' | number }>(), log = useRef<HTMLOListElement>(null), foes = useRef<HTMLUListElement>(null), h = c.hero;
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' }); }, [c.log.length]);
  // Casters see their spells first, since those are their weapons.
  const all = options(c).sort((a, b) => (isCaster(h) ? Number(b.kind === 'spell') - Number(a.kind === 'spell') : 0)), sel = picked && all.find((o) => o.id === picked.opt.id && !o.blocked);
  const use = (o: Option, how: 'free' | number, target?: string) => { setPicked(undefined); onChange(act(c, o.id, fairRng, target, how)); };
  const tap = (o: Option) => {
    const how = o.pay?.[0] ?? 'free';
    if (sel?.id === o.id) { setPicked(undefined); return; }
    // Nothing to decide: do it at once.
    if ((o.pay?.length ?? 1) < 2 && (!o.target || o.targets!.length === 1)) use(o, how, o.targets?.[0]); else { setPicked({ opt: o, how }); if (o.target) foes.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  };
  const pickable = (f: Foe) => !!sel?.target && sel.targets!.includes(f.id);
  const ways = sel?.pay && sel.pay.length > 1 ? sel.pay : undefined, spells = castable(h);
  const reactions = [
    spells.some((s) => s.id === 'shield') && (['shield', 'Cast Shield when it would block a hit'] as const), h.cls === 'rogue' && h.level >= 5 && (['uncanny-dodge', 'Uncanny Dodge the first hit'] as const),
    h.species === 'goliath' && h.option === 'stone' && (['stones-endurance', 'Stone’s Endurance on the first hit'] as const), spells.some((s) => s.id === 'hellish-rebuke') && (['hellish-rebuke', 'Hellish Rebuke when hurt'] as const),
    h.cls === 'rogue' && h.level >= 5 && (['trip', 'Trip with Sneak Attack (costs one die)'] as const),
  ].filter((x) => !!x);
  const status = [...Object.keys(c.cond).map(title), c.conc && `Concentrating on ${spells.find((s) => s.id === c.conc)?.name ?? title(c.conc)}`, c.buff.bless === 'potion' && 'Blessed', c.buff.dodge && 'Dodging', c.buff.hidden === 'hide' && 'Hidden', c.buff.images && `${c.buff.images} mirror images`, c.buff.sanctuary && 'Sanctuary', c.turn.aim && 'Aiming'].filter(Boolean);
  return (
    <section className="fight" aria-label={c.name}>
      <header><h1>{c.name}</h1><span>Round {c.round}</span></header>
      <ul className="foes" ref={foes}>{c.foes.map((f) => {
        const body = <><strong>{f.name}</strong><Bar value={f.hp} max={f.monster.hp} label={f.name} /><span>{health(f)}{f.hp > 0 && `, ${REACH[f.dist].toLowerCase()}`}</span>{Object.keys(f.cond).length > 0 && <em>{Object.keys(f.cond).map((k) => NAMES[k] ?? title(k)).join(', ')}</em>}</>;
        return <li key={f.id} className={`${f.hp <= 0 ? 'down' : ''}${pickable(f) ? ' target' : ''}`}>{pickable(f) ? <button onClick={() => use(sel!, picked!.how, f.id)}>{body}<b>Choose</b></button> : <div>{body}</div>}</li>;
      })}</ul>
      <ol className="log" ref={log} aria-live="polite">{c.log.map((l, i) => <li key={i} className={`${l.by} ${l.tone ?? ''}`}>{l.text}</li>)}</ol>
      <div className="you"><strong>{h.name}</strong><Bar value={h.hp} max={maxHp(h)} temp={h.temp} /><span>{h.hp}/{maxHp(h)}{h.temp ? ` +${h.temp}` : ''}, AC {heroAc(c)}{slotsMax(h)[0] ? `, slots ${slotsLeft(h).filter((_, i) => slotsMax(h)[i]).join('/')}` : ''}</span>{!!status.length && <em>{status.join(', ')}</em>}</div>
      {c.outcome ? <div className="stopped"><h2>{{ victory: 'You’re the last one standing', fled: 'You got away', downed: 'You fell, but you live', dead: 'You are dead' }[c.outcome]}</h2><button className="primary" onClick={onEnd}>{c.outcome === 'dead' ? 'Face it' : 'Read on'}</button></div> : (
        <>
          {sel && (sel.target || ways) && <div className="prompt" role="status"><span>{sel.label}{sel.target ? ': choose a target above' : ''}</span>{ways && <span className="chips">{ways.map((w) => <button key={w} className={picked!.how === w ? 'chip on' : 'chip'} onClick={() => (sel.target ? setPicked({ opt: sel, how: w }) : use(sel, w))}>{w === 'free' ? 'Free' : `Level ${w} slot`}</button>)}</span>}<button className="plain" onClick={() => setPicked(undefined)}>Cancel</button></div>}
          {(['Action', 'Bonus Action', 'Free'] as const).map((group) => {
            const of = all.filter((o) => o.group === group && !(o.blocked && /Spent|spent/.test(o.blocked) && o.kind === 'other')), open = of.filter((o) => !o.blocked), shut = of.filter((o) => o.blocked);
            if (!of.length) return null;
            const used = group === 'Action' ? !c.turn.action && !c.turn.attacks : group === 'Bonus Action' && !c.turn.bonus;
            return <div key={group} className="group"><h2>{group}{used ? ': used' : group === 'Action' && c.turn.attacks ? ': one more attack' : ''}</h2>
              <div className="options">{open.map((o) => <button key={o.id} className={sel?.id === o.id ? `on ${o.kind}` : o.kind} onClick={() => tap(o)}><strong>{o.label}</strong><small>{o.detail}</small></button>)}</div>
              {!used && !!shut.length && <details><summary>{shut.length} not possible now</summary><ul>{shut.map((o) => <li key={o.id}>{o.label}: {o.blocked}</li>)}</ul></details>}
            </div>;
          })}
          {!!reactions.length && <div className="group"><h2>Reactions{c.reaction ? '' : ': used'}</h2>{reactions.map(([id, label]) => <label key={id} className="pick"><input type="checkbox" checked={!!c.auto[id]} onChange={(e) => onChange({ ...c, auto: { ...c.auto, [id]: e.target.checked } })} /><span>{label}</span></label>)}</div>}
          <button className={`end${!c.turn.action && !c.turn.attacks ? ' primary' : ''}`} onClick={() => { setPicked(undefined); onChange(endTurn(c, fairRng)); }}>End turn</button>
        </>
      )}
    </section>
  );
}
