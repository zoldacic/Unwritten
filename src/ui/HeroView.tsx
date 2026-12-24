import { useState } from 'react';
import { ABILITIES, ABILITY_NAME, classById, FEATS, LEVEL_XP, MASTERY, MAX_LEVEL, PREPARED, SKILL_IDS, SKILLS, speciesById, spellById, spellList, STYLES, title, WEAPONS, backgroundById, type Ability } from '../rules/content';
import { fairRng } from '../rules/dice';
import { alwaysPrepared, amod, armorClass, canLevel, castable, hitDiceLeft, isCaster, levelNeeds, levelProblem, levelUp, maxHp, payments, preparable, prof, saveBonus, scholarSkills, score, signed, skillBonus, slotsLeft, slotsMax, speed, spellDc, spellHit, describe, type Hero, type LevelPicks } from '../rules/hero';
import { castOutside, SHEET_SPELLS, type Game } from '../story/game';
import { Bar, Chips, Dialog, Many } from './bits';
import type { Update } from './Play';

export function HeroView({ game, update, busy, onLevel }: { game: Game; update: Update; busy: boolean; onLevel: () => void }) {
  const h = game.combat?.hero ?? game.hero, c = classById(h.cls), next = LEVEL_XP[h.level + 1], spells = castable(h), caster = isCaster(h);
  const features = Object.entries(c.features).filter(([l]) => Number(l) <= h.level).flatMap(([, f]) => f);
  const more = PREPARED[h.level], open = h.prep && !busy;
  return (
    <div className="sheet">
      <header><h1>{h.name}</h1><p>Level {h.level} {describe(h)}, {backgroundById(h.background).name}</p></header>
      {canLevel(h) && !busy && <button className="notice" onClick={onLevel}>Rise to level {h.level + 1}</button>}
      <div className="stats">
        <div className="wide"><b>{h.hp}<small> of {maxHp(h)}{h.temp ? `, +${h.temp} temporary` : ''}</small></b><Bar value={h.hp} max={maxHp(h)} /><span>Hit Points</span></div>
        <div><b>{armorClass(h)}</b><span>Armor Class</span></div><div><b>{signed(amod(h, 'dex') + (h.feats.includes('alert') ? prof(h) : 0))}</b><span>Initiative</span></div><div><b>{speed(h)}</b><span>Speed</span></div><div><b>{hitDiceLeft(h)}d{c.hitDie}</b><span>Hit Dice</span></div>
      </div>
      <p className="quiet">{h.xp} XP{h.level < MAX_LEVEL ? `, level ${h.level + 1} at ${next}` : ', the highest level this book goes to'}. Proficiency {signed(prof(h))}.{h.inspiration && ' You have Heroic Inspiration.'}{h.conditions.map((x) => ` ${title(x)}.`)}</p>
      <div className="scores">{ABILITIES.map((a) => <div key={a}><span title={ABILITY_NAME[a]}>{a.toUpperCase()}</span><b>{signed(amod(h, a))}</b><small>{score(h, a)}</small><small>save {signed(saveBonus(h, a))}</small></div>)}</div>
      <h2>Skills</h2>
      <ul className="skills">{SKILL_IDS.map((s) => <li key={s} className={h.expertise.includes(s) ? 'expert' : h.skills.includes(s) ? 'trained' : ''}><span>{title(s)} <small>{SKILLS[s].toUpperCase()}</small></span><b>{signed(skillBonus(h, s))}</b></li>)}</ul>
      {!!spells.length && <><h2>Spells</h2>
        {caster && <p className="slots">{slotsMax(h).map((n, i) => n > 0 && <span key={i} aria-label={`Level ${i + 1}: ${slotsLeft(h)[i]} of ${n} slots`}>Level {i + 1} {Array.from({ length: n }, (_, k) => <i key={k} className={k < slotsLeft(h)[i] ? 'full' : ''} />)}</span>)}</p>}
        {caster && <p className="quiet">Spell attack {signed(spellHit(h, spells.find((s) => h.prepared.includes(s.id))?.id ?? h.cantrips[0]))}, save DC {spellDc(h, spells.find((s) => h.prepared.includes(s.id))?.id ?? h.cantrips[0])}</p>}
        <ul className="spells">{spells.map((s) => {
          const ways = payments(h, s.id), here = SHEET_SPELLS.includes(s.id) && !busy && !game.pending && !game.over;
          const useless = (s.effect.do === 'heal' && h.hp >= maxHp(h)) || (s.id === 'mage-armor' && (h.mageArmor || h.items.some((i) => i.armor && i.equipped))) || (s.id === 'lesser-restoration' && !h.conditions.includes('poisoned'));
          return <li key={s.id}><div><strong>{s.name}</strong> <small>{s.level ? `level ${s.level}` : 'cantrip'}{s.conc ? ', concentration' : ''}{s.time === 'bonus' ? ', Bonus Action' : s.time === 'reaction' ? ', Reaction' : ''}{h.innate.some((i) => i.spell === s.id && !i.used) && s.level ? ', one free casting' : ''}</small><p>{s.text}</p></div>
            {here && <button disabled={!ways.length || useless} onClick={() => update((g) => { g.since.push(castOutside(g.hero, s.id, ways[0], fairRng)); })}>Cast</button>}</li>;
        })}</ul>
        {caster && open && <details><summary>Prepare other spells ({h.prepared.length} of {more})</summary><p className="quiet">You can change these until the story moves on.{alwaysPrepared(h).length ? ' Your domain’s spells are always ready and don’t count.' : ''}</p>
          <Many max={more} value={h.prepared} of={preparable(h).map((s) => ({ id: s.id, label: `${s.name} (${s.level})`, hint: s.text }))} onChange={(v) => update((g) => { g.hero.prepared = v; })} /></details>}
      </>}
      <h2>Features</h2>
      <dl className="features">
        {features.map(([n, t]) => <div key={n}><dt>{n}</dt><dd>{n === 'Fighting Style' ? `${title(h.style!)}: ${STYLES[h.style!]}` : n === 'Divine Order' ? title(h.order!) : t}</dd></div>)}
        {speciesById(h.species).traits.map(([n, t]) => <div key={n}><dt>{n}</dt><dd>{t}</dd></div>)}
        {speciesById(h.species).options?.picks.filter((p) => p.id === h.option).map((p) => <div key={p.id}><dt>{p.name}</dt><dd>{p.text}</dd></div>)}
        {h.feats.map((f) => <div key={f}><dt>{FEATS[f][0]}</dt><dd>{FEATS[f][1]}</dd></div>)}
        {h.masteries.map((m) => { const w = WEAPONS.find((x) => x.id === m)!; return <div key={m}><dt>{title(m)}: {title(w.mastery)}</dt><dd>{MASTERY[w.mastery]}</dd></div>; })}
        {h.lone && <div><dt>Lone hero</dt><dd>House rule: more Hit Points, for playing without a party.</dd></div>}
      </dl>
      {!!h.masteries.length && open && <details><summary>Practise with other weapons</summary><Many max={h.masteries.length} value={h.masteries} of={WEAPONS.filter((w) => h.cls === 'fighter' || !w.martial || w.finesse || w.light).map((w) => ({ id: w.id, label: `${title(w.id)} (${title(w.mastery)})` }))} onChange={(v) => update((g) => { g.hero.masteries = v; })} /></details>}
    </div>
  );
}

export function LevelUp({ hero: h, onClose, onDone }: { hero: Hero; onClose: () => void; onDone: (change: (h: Hero) => void) => void }) {
  const n = levelNeeds(h), c = classById(h.cls), [p, setP] = useState<LevelPicks>({ spells: [], asi: [] }), problem = levelProblem(h, p);
  const top = n.level >= 5 ? 3 : n.level >= 3 ? 2 : 1, asi = p.asi ?? [];
  const bump = (a: Ability) => setP({ ...p, asi: asi.length >= 2 ? [a] : [...asi, a] });
  return (
    <Dialog title={`Level ${n.level}`} onClose={onClose} actions={<><span className="quiet">{problem}</span><button className="primary" disabled={!!problem} onClick={() => onDone((x) => levelUp(x, p))}>Rise to level {n.level}</button></>}>
      <p>{c.hitDie / 2 + 1 + amod(h, 'con') + (h.species === 'dwarf' ? 1 : 0) + (h.lone ? 3 : 0)} more Hit Points.{n.level === 3 && ` You become ${c.name === 'Cleric' ? 'a cleric of the Life Domain' : c.name === 'Wizard' ? 'an Evoker' : `a ${c.subclass}`}.`}{n.level === 5 && ' Your Proficiency Bonus rises to +3.'}</p>
      <dl className="features">{c.features[n.level].map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
      {n.asi && <><h3>Two ability increases</h3><div className="chips">{ABILITIES.map((a) => { const k = asi.filter((x) => x === a).length; return <button key={a} className={k ? 'chip on' : 'chip'} onClick={() => bump(a)}>{a.toUpperCase()} {h.abilities[a]}{k ? ` +${k}` : ''}</button>; })}</div></>}
      {n.scholar && <><h3>Field of study</h3><Chips name="Field of study" of={scholarSkills(h).map((s) => ({ id: s, label: title(s) }))} value={p.expertise} onPick={(v) => setP({ ...p, expertise: v })} /></>}
      {n.cantrip && <><h3>A new cantrip</h3><Chips name="Cantrip" of={spellList(c.list!, 0).filter((s) => !h.cantrips.includes(s.id)).map((s) => ({ id: s.id, label: s.name, hint: s.text }))} value={p.cantrip} onPick={(v) => setP({ ...p, cantrip: v })} /></>}
      {!!n.spells && <><h3>{n.spells} spells for your spellbook{n.evocations ? `, at least ${n.evocations} of them Evocation` : ''}</h3><Many max={n.spells} value={p.spells!} onChange={(v) => setP({ ...p, spells: v })} of={Array.from({ length: top }, (_, i) => top - i).flatMap((l) => spellList('w', l)).filter((s) => !h.book.includes(s.id)).map((s) => ({ id: s.id, label: `${s.name} (${s.level}${s.evocation ? ', Evocation' : ''})`, hint: s.text }))} />{p.spells!.length > 0 && <p className="quiet">{spellById(p.spells!.at(-1)!).name}: {spellById(p.spells!.at(-1)!).text}</p>}</>}
      {isCaster(h) && <p className="quiet">You can prepare {PREPARED[n.level] - h.prepared.length} more spell{PREPARED[n.level] - h.prepared.length === 1 ? '' : 's'} on the Hero page before you move on.</p>}
    </Dialog>
  );
}
