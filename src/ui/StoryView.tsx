import { useState } from 'react';
import { fairRng } from '../rules/dice';
import { canTactical, castable, checkBonus, checkMode, hitDiceLeft, kindName, longRest, maxHp, pay, payments, rollCheck, shortRest, signed, spendHitDie, spendInspiration, tacticalMind, type Hero } from '../rules/hero';
import { checkText, current, hasNeed, type Game } from '../story/game';
import type { Choice } from '../story/schema';
import type { Mark } from '../store';
import { Dialog, Roll } from './bits';
import type { Update, Writing } from './Play';

/** The chance, in percent, of meeting a DC. */
function odds(h: Hero, c: NonNullable<Choice['check']>) {
  const need = c.dc - checkBonus(h, c.kind), p = Math.max(0, Math.min(1, (21 - need) / 20)), mode = checkMode(h, c.kind);
  return Math.round((mode === 'advantage' ? 1 - (1 - p) ** 2 : mode === 'disadvantage' ? p ** 2 : p) * 100);
}
/** Brings the dice into view when they land below the fold. */
const showRoll = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
const Prose = ({ text }: { text: string }) => <div className="prose">{text.split(/\n+/).filter((p) => p.trim()).map((p, i) => <p key={i}>{p}</p>)}</div>;

export function StoryView(p: {
  game: Game; writing?: Writing; error?: { text: string; key: boolean }; marks: Mark[]; update: Update; onTurn: (did: string, tell: string, change?: (g: Game) => void) => void; onFight: () => void; onWrite: () => void;
  onSettings: () => void; onBack: (m: Mark) => void; onLeave: () => void; canLevelUp: boolean; onLevel: () => void;
}) {
  const { game: g, writing, error } = p, s = current(g), h = g.hero, [resting, setResting] = useState(false);
  if (writing) return (
    <article className="page" aria-busy="true"><p className="number">{g.sections.length + 1}</p><h1>{writing.title}</h1>{writing.prose ? <Prose text={writing.prose} /> : <p className="waiting">{g.sections.length ? 'The page turns' : 'The first page is being written'}</p>}</article>
  );
  const pick = (i: number, c: Choice) => {
    if (c.check) p.update((d) => { d.check = { choice: i, result: rollCheck(d.hero, c.check!.kind, c.check!.dc, fairRng) }; });
    else p.onTurn(c.text, `${h.name} chose: "${c.text}"${c.needs ? ` (using: ${c.needs})` : ''}`);
  };
  const ck = g.check, chosen = ck && s?.choices[ck.choice];
  return (
    <article className="page">
      {s && <><p className="number">{s.n}</p><h1>{s.title}</h1><Prose text={s.prose} />
        {!!s.notes.length && <ul className="notes">{s.notes.map((n, i) => <li key={i} className={n.tone}>{n.text}</li>)}</ul>}</>}
      {g.over ? <Ending game={g} marks={p.marks} onBack={p.onBack} onLeave={p.onLeave} /> : g.pending ? (
        <div className="stopped">{!s && <h1>The first page is blank</h1>}{g.pending.did && <p>{g.pending.did}</p>}
          {error && <p className="warn" role="alert">{error.text}</p>}
          <div className="row">{error?.key ? <button className="primary" onClick={p.onSettings}>Open settings</button> : null}<button className={error?.key ? '' : 'primary'} onClick={p.onWrite}>{error ? 'Try again' : s ? 'Read on' : 'Write the first page'}</button></div>
        </div>
      ) : s?.encounter ? (
        <div className="stopped"><h2>{s.encounter.name}</h2><button className="primary" onClick={p.onFight}>Fight</button></div>
      ) : chosen && ck ? (
        <div className="stopped" ref={showRoll}><p>{chosen.text}</p><Roll r={ck.result} />
          <div className="row">
            <button className="primary" onClick={() => p.onTurn(`${chosen.text} (${kindName(ck.result.kind)}: ${ck.result.success ? 'success' : 'failure'})`, `${h.name} chose: "${chosen.text}"${chosen.needs ? ` (using: ${chosen.needs})` : ''}\n${checkText(ck.result)}`)}>Turn the page</button>
            {!ck.result.success && h.inspiration && !ck.result.rerolled && <button onClick={() => p.update((d) => { d.check!.result = spendInspiration(d.hero, d.check!.result, fairRng); })}>Spend Heroic Inspiration to reroll</button>}
            {canTactical(h, ck.result) && <button onClick={() => p.update((d) => { d.check!.result = tacticalMind(d.hero, d.check!.result, fairRng); })}>Tactical Mind: add 1d10</button>}
          </div>
        </div>
      ) : s && (
        <>
          {p.canLevelUp && <button className="notice" onClick={p.onLevel}>You’ve reached level {h.level + 1}. Choose what you’ve learned</button>}
          <ol className="choices">{s.choices.map((c, i) => {
            const open = !c.needs || hasNeed(h, c.needs);
            return <li key={i}><button disabled={!open} onClick={() => pick(i, c)}><span>{c.text}</span>
              {(c.check || c.needs) && <small>{c.needs && <em className={open ? 'has' : 'lacks'}>{open ? `You have: ${c.needs}` : `Needs: ${c.needs}`}</em>}{c.check && <em>{kindName(c.check.kind)} {signed(checkBonus(h, c.check.kind))} against {c.check.dc}, {odds(h, c.check)}%</em>}</small>}
            </button></li>;
          })}</ol>
          <OwnIdea hero={h} onDo={p.onTurn} />
          {s.rest !== 'none' && !s.rested && <button className="notice" onClick={() => setResting(true)}>It’s safe to rest here</button>}
          {resting && <Rest hero={h} long={s.rest === 'long'} update={p.update} onClose={() => setResting(false)} />}
        </>
      )}
    </article>
  );
}

function OwnIdea({ hero, onDo }: { hero: Hero; onDo: (did: string, tell: string, change?: (g: Game) => void) => void }) {
  const [text, setText] = useState(''), [spell, setSpell] = useState('');
  const spells = castable(hero).map((s) => ({ s, ways: payments(hero, s.id) })).filter((x) => x.ways.length && x.s.time !== 'reaction');
  const cast = spells.find((x) => x.s.id === spell);
  const go = () => {
    const act = text.trim(), how = cast?.ways[0], name = cast?.s.name;
    onDo(`${act}${name ? ` (casting ${name})` : ''}`, `${hero.name} tries something else, in the reader's words: "${act.replace(/"/g, "'")}"${name ? `\nThey cast ${name}${how === 'free' ? '' : ` with a level ${how} slot`}, already paid for.` : ''}`, (g) => { if (cast && how) pay(g.hero, cast.s.id, how); });
  };
  return (
    <form className="own" onSubmit={(e) => { e.preventDefault(); if (text.trim()) go(); }}>
      <label htmlFor="own">Or do something else</label>
      <textarea id="own" rows={2} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder="What do you do?" />
      <div className="row">
        {!!spells.length && <select value={spell} onChange={(e) => setSpell(e.target.value)} aria-label="Cast a spell with it"><option value="">No spell</option>{spells.map(({ s, ways }) => <option key={s.id} value={s.id}>{s.name}{s.level ? (ways[0] === 'free' ? ' (free)' : ` (level ${ways[0]} slot)`) : ''}</option>)}</select>}
        <button disabled={!text.trim()}>Do it</button>
      </div>
    </form>
  );
}

function Rest({ hero: h, long, update, onClose }: { hero: Hero; long: boolean; update: Update; onClose: () => void }) {
  const done = (tell: string, change: (g: Game) => void) => { update((g) => { change(g); g.since.push(tell); current(g)!.rested = true; }); onClose(); };
  const [healed, setHealed] = useState(0);
  return (
    <Dialog title="Rest" onClose={() => { if (healed) done(`${h.name} took a Short Rest.`, (g) => { shortRest(g.hero); }); else onClose(); }}>
      <p>{h.hp} of {maxHp(h)} Hit Points. {hitDiceLeft(h)} of {h.level} Hit Dice left.{healed ? ` Regained ${healed} so far.` : ''}</p>
      <h3>Short Rest, an hour</h3>
      <p className="quiet">Spend Hit Dice to heal. Second Wind, Action Surge and Channel Divinity recover, and a Wizard regains some spell slots.</p>
      <div className="row"><button disabled={!hitDiceLeft(h) || h.hp >= maxHp(h)} onClick={() => update((g) => { const n = spendHitDie(g.hero, fairRng); setHealed((x) => x + n); })}>Spend a Hit Die</button><button className={long ? '' : 'primary'} onClick={() => done(`${h.name} took a Short Rest.`, (g) => { shortRest(g.hero); })}>Finish the Short Rest</button></div>
      {long && !healed && <><h3>Long Rest, a night</h3><p className="quiet">All Hit Points, Hit Dice, spell slots and features return. You can prepare other spells afterwards on the Hero page.</p><button className="primary" onClick={() => done(`${h.name} took a Long Rest and woke the next morning.`, (g) => longRest(g.hero))}>Sleep until morning</button></>}
    </Dialog>
  );
}

function Ending({ game: g, marks, onBack, onLeave }: { game: Game; marks: Mark[]; onBack: (m: Mark) => void; onLeave: () => void }) {
  const dead = g.over === 'dead', seen = g.places.filter((p) => p.visited).length;
  return (
    <div className="stopped ending">
      <h2>{dead ? `Here ${g.hero.name}’s story ends` : 'The End'}</h2>
      <p>{g.sections.length} section{g.sections.length === 1 ? '' : 's'}, {seen} place{seen === 1 ? '' : 's'}, level {g.hero.level}.</p>
      {!!marks.length && <><p>{dead ? 'Unless it went another way:' : 'Go back and see where another choice leads:'}</p><ul className="marks">{marks.map((m) => <li key={m.id}><button onClick={() => onBack(m)}>{m.label}</button></li>)}</ul></>}
      <button className="primary" onClick={onLeave}>Close the book</button>
    </div>
  );
}
