import { useState } from 'react';
import { ABILITIES, ABILITY_NAME, backgroundById, BACKGROUNDS, CANTRIPS, classById, CLASSES, FEATS, PREPARED, SKILL_IDS, SPECIES, speciesById, spellById, spellList, STYLES, title, WEAPONS, type Ability, type ClassId, type Feat } from '../rules/content';
import { fairRng, roll } from '../rules/dice';
import { armorClass, buildHero, defaultSpec, fixSpec, maxHp, mod, signed, specProblems, type HeroSpec } from '../rules/hero';
import { LENGTHS, newGame, type Game, type Length } from '../story/game';
import { drawSparks } from '../story/sparks';
import { Chips, Many } from './bits';

const TONES = ['Grim and folkloric', 'High adventure', 'Dark horror', 'Sly and funny', 'Mystery and intrigue', 'Mythic and strange'];
const LANGUAGES = ['English', 'Svenska', 'Deutsch', 'Français', 'Español', 'Norsk', 'Dansk', 'Suomi'];

export function NewGame({ onStart, onCancel }: { onStart: (g: Game) => void; onCancel: () => void }) {
  const [step, setStep] = useState<'hero' | 'story'>('hero'), [spec, setSpec] = useState<HeroSpec>(() => defaultSpec('fighter'));
  const [premise, setPremise] = useState(''), [tone, setTone] = useState(TONES[0]), [length, setLength] = useState<Length>('short'), [language, setLanguage] = useState('English'), [sparks, setSparks] = useState(() => drawSparks(fairRng)), [useSparks, setUseSparks] = useState(true);
  const set = (p: Partial<HeroSpec>) => setSpec((s) => fixSpec({ ...s, ...p }));
  const c = classById(spec.cls), sp = speciesById(spec.species), bg = backgroundById(spec.background), hero = buildHero(spec), problems = specProblems(spec);
  const plus2 = spec.boosts.find((a) => spec.boosts.filter((x) => x === a).length === 2);
  const swap = (a: Ability, to: number) => { const other = ABILITIES.find((x) => spec.scores[x] === to && x !== a)!; set({ scores: { ...spec.scores, [a]: to, [other]: spec.scores[a] } }); };
  const rollScores = () => { const six = ABILITIES.map(() => { const d = roll('4d6', fairRng).dice.sort((a, b) => b - a); return d[0] + d[1] + d[2]; }).sort((a, b) => b - a), order = [...ABILITIES].sort((a, b) => c.scores[ABILITIES.indexOf(b)] - c.scores[ABILITIES.indexOf(a)]); set({ scores: Object.fromEntries(order.map((a, i) => [a, six[i]])) as HeroSpec['scores'] }); };
  const cantripMax = CANTRIPS[1] + (spec.order === 'thaumaturge' ? 1 : 0), spells = (l: number) => spellList(c.list!, l).map((s) => ({ id: s.id, label: s.name, hint: s.text }));
  const given = [...bg.skills, ...(spec.species === 'elf' ? ['perception' as const] : [])];

  if (step === 'story') {
    return (
      <main className="maker">
        <header><button className="plain" onClick={() => setStep('hero')}>← {spec.name}</button><h1>What kind of story?</h1></header>
        <label className="field">What should it be about?
          <textarea rows={3} maxLength={600} value={premise} onChange={(e) => setPremise(e.target.value)} placeholder="Leave it empty to be surprised, or: a heist in a flooded city" />
        </label>
        <section><h2>Tone</h2><Chips name="Tone" of={TONES.map((t) => ({ id: t, label: t }))} value={tone} onPick={setTone} /></section>
        <section><h2>Length</h2><Chips name="Length" of={(Object.keys(LENGTHS) as Length[]).map((l) => ({ id: l, label: `${LENGTHS[l].name}, about ${LENGTHS[l].sections} sections` }))} value={length} onPick={setLength} /></section>
        <label className="field">Language of the story
          <input list="languages" value={language} maxLength={40} onChange={(e) => setLanguage(e.target.value)} /><datalist id="languages">{LANGUAGES.map((l) => <option key={l} value={l} />)}</datalist>
        </label>
        <section><h2>Sparks</h2>
          <label className="pick"><input type="checkbox" checked={useSparks} onChange={(e) => setUseSparks(e.target.checked)} /><span>Give the storyteller three random ideas, so no two games begin alike</span></label>
          {useSparks && <details><summary>Peek at them (spoilers)</summary><ul>{sparks.map((s) => <li key={s}>{s}</li>)}</ul><button onClick={() => setSparks(drawSparks(fairRng))}>Draw others</button></details>}
        </section>
        <div className="row"><button className="primary" onClick={() => onStart(newGame(hero, { premise: premise.trim(), tone, sparks: useSparks ? sparks : [], length, language: language.trim() || 'English' }))}>Turn the first page</button></div>
      </main>
    );
  }
  return (
    <main className="maker">
      <header><button className="plain" onClick={onCancel}>← Your shelf</button><h1>Who are you?</h1><p>Everything is filled in with good choices. Pick a class, give a name, and change only what you care about.</p></header>
      <section><h2>Class</h2>
        <div className="cards">{CLASSES.map((x) => <button key={x.id} aria-pressed={spec.cls === x.id} className={spec.cls === x.id ? 'card on' : 'card'} onClick={() => setSpec((s) => fixSpec({ ...defaultSpec(x.id as ClassId), name: s.name, look: s.look, species: s.species, option: s.option, lone: s.lone }))}><b>{x.name}</b><span>{x.blurb}</span></button>)}</div>
      </section>
      <div className="two">
        <label className="field">Name<input value={spec.name} maxLength={40} onChange={(e) => setSpec({ ...spec, name: e.target.value })} /></label>
        <label className="field">In your own words <small>Looks, pronouns, a past, a flaw. The story will use it.</small><textarea rows={2} maxLength={400} value={spec.look} onChange={(e) => setSpec({ ...spec, look: e.target.value })} /></label>
      </div>
      <section><h2>Species</h2>
        <Chips name="Species" of={SPECIES.map((s) => ({ id: s.id, label: s.name, hint: s.blurb }))} value={spec.species} onPick={(v) => set({ species: v })} />
        {sp.options && <Chips name={sp.options.label} of={sp.options.picks.map((p) => ({ id: p.id, label: p.name, hint: p.text }))} value={spec.option} onPick={(v) => set({ option: v })} />}
        <p className="quiet">{sp.options?.picks.find((p) => p.id === spec.option)?.text} {sp.traits.map(([n, t]) => `${n}: ${t}`).join(' ')}</p>
      </section>
      <section><h2>Background</h2>
        <Chips name="Background" of={BACKGROUNDS.map((b) => ({ id: b.id, label: b.name, hint: b.blurb }))} value={spec.background} onPick={(v) => set({ background: v, boosts: [] })} />
        <p className="quiet">{bg.blurb} Skills: {bg.skills.map(title).join(' and ')}. Feat: {FEATS[bg.feat][0]}, {FEATS[bg.feat][1]}</p>
      </section>
      <details><summary><h2>Abilities</h2><span className="quiet">{ABILITIES.map((a) => `${a.toUpperCase()} ${hero.abilities[a]}`).join('  ')}</span></summary>
        <div className="abilities">{ABILITIES.map((a) => <label key={a}>{ABILITY_NAME[a]}<select value={spec.scores[a]} onChange={(e) => swap(a, Number(e.target.value))}>{[...new Set(Object.values(spec.scores))].sort((x, y) => y - x).map((v) => <option key={v}>{v}</option>)}</select><b>{hero.abilities[a]} ({signed(mod(hero.abilities[a]))})</b></label>)}</div>
        <div className="row"><button onClick={rollScores}>Roll 4d6, drop the lowest</button><button onClick={() => set({ scores: defaultSpec(spec.cls).scores })}>Use the standard array</button></div>
        <h3>Your background raises</h3>
        <Chips name="Ability increases" value={plus2 ? `${plus2}-${spec.boosts.find((a) => a !== plus2)}` : 'even'} onPick={(v) => { const [a, b] = v.split('-') as Ability[]; set({ boosts: v === 'even' ? [...bg.abilities] : [a, a, b] }); }}
          of={[...bg.abilities.flatMap((a) => bg.abilities.filter((b) => b !== a).map((b) => ({ id: `${a}-${b}`, label: `+2 ${a.toUpperCase()}, +1 ${b.toUpperCase()}` }))), { id: 'even', label: '+1 to all three' }]} />
      </details>
      <details><summary><h2>Skills and training</h2><span className="quiet">{hero.skills.map(title).join(', ')}</span></summary>
        <h3>Choose {c.pickSkills} from your class</h3>
        <Many of={c.skills.filter((s) => !given.includes(s)).map((s) => ({ id: s, label: title(s) }))} value={spec.skills} max={c.pickSkills} onChange={(v) => setSpec({ ...spec, skills: v })} />
        {spec.cls === 'rogue' && <><h3>Expertise in two</h3><Many of={hero.skills.map((s) => ({ id: s, label: title(s) }))} value={spec.expertise} max={2} onChange={(v) => setSpec({ ...spec, expertise: v })} /></>}
        {spec.species === 'human' && <><h3>Your Human skill</h3><Chips name="Human skill" of={SKILL_IDS.filter((s) => !given.includes(s) && !spec.skills.includes(s)).map((s) => ({ id: s, label: title(s) }))} value={spec.humanSkill} onPick={(v) => set({ humanSkill: v })} />
          <h3>Your Human feat</h3><Chips name="Human feat" of={(Object.keys(FEATS) as Feat[]).filter((f) => f !== bg.feat).map((f) => ({ id: f, label: FEATS[f][0], hint: FEATS[f][1] }))} value={spec.humanFeat} onPick={(v) => set({ humanFeat: v })} /></>}
        {spec.cls === 'fighter' && <><h3>Fighting Style</h3><Chips name="Fighting Style" of={Object.entries(STYLES).map(([id, t]) => ({ id, label: title(id), hint: t }))} value={spec.style} onPick={(v) => set({ style: v })} /><p className="quiet">{STYLES[spec.style!]}</p></>}
        {spec.cls === 'cleric' && <><h3>Divine Order</h3><Chips name="Divine Order" of={[{ id: 'protector' as const, label: 'Protector: martial weapons and heavy armor' }, { id: 'thaumaturge' as const, label: 'Thaumaturge: another cantrip, better Arcana and Religion' }]} value={spec.order} onPick={(v) => set({ order: v, cantrips: spec.cantrips.slice(0, 3) })} /></>}
        {!!c.masteries && <><h3>Weapon Mastery: {c.masteries} weapons</h3><Many of={WEAPONS.filter((w) => c.id === 'fighter' || !w.martial || w.finesse || w.light).map((w) => ({ id: w.id, label: `${title(w.id)} (${title(w.mastery)})` }))} value={spec.masteries} max={c.masteries} onChange={(v) => setSpec({ ...spec, masteries: v })} /></>}
      </details>
      {c.kits.length > 1 && <section><h2>Gear</h2><Chips name="Gear" of={c.kits.map((k, i) => ({ id: String(i), label: k.label }))} value={String(spec.kit)} onPick={(v) => set({ kit: Number(v) })} /></section>}
      {c.list && <details open={problems.some((p) => /Pick|Prepare/.test(p)) || undefined}><summary><h2>Spells</h2><span className="quiet">{[...spec.cantrips, ...spec.prepared].map((s) => spellById(s).name).join(', ')}</span></summary>
        <h3>{cantripMax} cantrips</h3><Many of={spells(0)} value={spec.cantrips} max={cantripMax} onChange={(v) => setSpec({ ...spec, cantrips: v })} />
        {spec.cls === 'wizard' && <><h3>6 spells in your spellbook</h3><Many of={spells(1)} value={spec.book} max={6} onChange={(v) => set({ book: v })} /></>}
        <h3>{PREPARED[1]} prepared today</h3><Many of={spells(1).filter((s) => spec.cls !== 'wizard' || spec.book.includes(s.id))} value={spec.prepared} max={PREPARED[1]} onChange={(v) => setSpec({ ...spec, prepared: v })} />
      </details>}
      <label className="pick"><input type="checkbox" checked={spec.lone} onChange={(e) => set({ lone: e.target.checked })} /><span><b>Lone hero</b> (house rule, recommended)<small>The rules expect a party of four. This gives you 9 more Hit Points, 3 more each level, and two Potions of Healing. Turn it off for rules as written, and a short life.</small></span></label>
      <footer className="sticky">
        <p>{problems[0] ?? `${spec.name}: ${maxHp(hero)} Hit Points, Armor Class ${armorClass(hero)}, ${hero.items.filter((i) => i.weapon).map((i) => i.name).join(', ')}`}</p>
        <button className="primary" disabled={!!problems.length} onClick={() => { setStep('story'); scrollTo(0, 0); }}>Next: the story</button>
      </footer>
    </main>
  );
}
