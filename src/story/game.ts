// One playthrough: the hero, the sections so far, and everything the story has put on the map and in the journal.
import { BUDGET, crText, MONSTERS, spellById, type Monster } from '../rules/content';
import { xpWon, type Combat, type FoeSpec } from '../rules/combat';
import { maxOf, roll, type Rng } from '../rules/dice';
import { addItem, amod, budgetFor, castAbility, castable, deathSaves, describe, findItem, heal, hurt, kindName, makeItem, maxHp, pay, relentless, removeItem, resistances, rollSave, shortRest, slotsLeft, type CheckResult, type Hero } from '../rules/hero';
import { DIRECTIONS, slug, type Choice, type Encounter, type PlaceIn, type PlaceKind, type SectionIn } from './schema';

export type Length = 'short' | 'medium' | 'long';
export const LENGTHS: Record<Length, { name: string; sections: number; chapters: number }> = { short: { name: 'An evening', sections: 30, chapters: 3 }, medium: { name: 'A few evenings', sections: 80, chapters: 5 }, long: { name: 'A long campaign', sections: 200, chapters: 9 } };
export interface Setup { premise: string; tone: string; sparks: string[]; length: Length; language: string }
export interface Place { id: string; name: string; kind: PlaceKind; area: string; about: string; x: number; y: number; visited: boolean; links: string[] }
export interface Note { text: string; tone: 'good' | 'bad' | 'info' }
export interface Section {
  n: number; title: string; prose: string; summary: string; gmNotes: string; chapter: number; place: string; notes: Note[]; choices: Choice[]; encounter?: Encounter; rest: 'none' | 'short' | 'long'; rested?: boolean;
  ending: SectionIn['ending'];
  /** What the hero did here to move on, as shown in the journal. */
  did?: string;
  /** The exchange with Claude that produced it, replayed word for word so the prompt cache holds. */
  sent: string; raw: string;
}
export interface Usage { input: number; output: number; cacheRead: number; cacheWrite: number; cost: number }
export interface Game {
  id: string; title: string; created: string; played: string; setup: Setup; hero: Hero; sections: Section[]; chapters: string[]; places: Place[]; here?: string;
  quests: SectionIn['quests']; people: SectionIn['people'];
  /** The first section of the current conversation with Claude; earlier ones are carried by a recap. */
  talkFrom: number;
  /** What happened off the page since the last section: rests, potions, new levels. */
  since: string[];
  /** The next message to Claude, kept until its section arrives, so nothing is lost to a dropped connection. */
  pending?: { did: string; tell: string };
  check?: { choice: number; result: CheckResult };
  combat?: Combat; over?: 'dead' | 'triumph' | 'bittersweet' | 'defeat'; usage: Usage;
}
export const newGame = (hero: Hero, setup: Setup): Game => ({
  id: crypto.randomUUID(), title: 'Untitled adventure', created: new Date().toISOString(), played: new Date().toISOString(), setup, hero, sections: [], chapters: [], places: [], quests: [], people: [], talkFrom: 0, since: [],
  pending: { did: '', tell: 'Begin the adventure. Write section 1.' }, usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 },
});
export const current = (g: Game): Section | undefined => g.sections[g.sections.length - 1];

// ---- The map ----
const STEP: Record<string, [number, number]> = { north: [0, -1], northeast: [1, -1], east: [1, 0], southeast: [1, 1], south: [0, 1], southwest: [-1, 1], west: [-1, 0], northwest: [-1, -1] };
/** Puts a place on its area's grid, next to where it's reached from; the nearest free spot in that direction if it's taken. */
export function addPlace(g: Game, p: PlaceIn, visited: boolean): Place {
  const known = g.places.find((x) => x.id === p.id) ?? g.places.find((x) => slug(x.name) === slug(p.name) && x.area === p.area);
  const from = g.places.find((x) => x.id === p.from) ?? (visited ? g.places.find((x) => x.id === g.here) : undefined);
  const link = (a: Place, b: Place) => { if (a !== b && !a.links.includes(b.id)) { a.links.push(b.id); b.links.push(a.id); } };
  if (known) {
    known.visited ||= visited;
    if (p.about) known.about = p.about;
    if (visited && from && from.id === g.here && from.area === known.area && !connected(g, from, known)) link(from, known);
    return known;
  }
  const area = g.places.filter((x) => x.area === p.area), anchor = from?.area === p.area ? from : undefined;
  let x = 0, y = 0;
  if (area.length) {
    const start = anchor ?? area[area.length - 1], [dx, dy] = STEP[p.direction], free = (a: number, b: number) => !area.some((q) => q.x === a && q.y === b);
    // Nearest to the wanted spot first, and on the right side of where it's reached from.
    const spots: [number, number, number][] = [];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (free(start.x + i, start.y + j)) spots.push([start.x + i, start.y + j, Math.hypot(i - dx, j - dy) - (i * dx + j * dy > 0 ? 0.5 : 0)]);
    [x, y] = spots.sort((a, b) => a[2] - b[2])[0] ?? [start.x + 5, start.y];
  }
  const place: Place = { id: p.id, name: p.name, kind: p.kind, area: p.area, about: p.about, x, y, visited, links: [] };
  g.places.push(place);
  if (from) link(from, place);
  return place;
}
function connected(g: Game, a: Place, b: Place): boolean {
  const seen = new Set([a.id]), queue = [a];
  while (queue.length) for (const id of queue.shift()!.links) { if (id === b.id) return true; const p = g.places.find((x) => x.id === id); if (p && p.area === a.area && !seen.has(id)) { seen.add(id); queue.push(p); } }
  return false;
}
export const opposite = (d: string) => DIRECTIONS[(DIRECTIONS.indexOf(d as (typeof DIRECTIONS)[number]) + 4) % 8];

// ---- Fights ----
const byName = (q: string): Monster | undefined => {
  const id = slug(q);
  return MONSTERS.find((m) => m.id === id) ?? MONSTERS.find((m) => m.id === `${id}-warrior`) ?? MONSTERS.filter((m) => id && (m.id.includes(id) || id.includes(m.id))).sort((a, b) => b.id.length - a.id.length)[0];
};
/** The foes a fight really has: known stat blocks, cut down to what the rules call a High difficulty fight for one hero. */
export function musterFoes(e: Encounter, h: Hero): FoeSpec[] {
  const level = h.level, limit = budgetFor(h)[2];
  const foes: FoeSpec[] = e.foes.map((f) => { const m = byName(f.monster) ?? byName(f.name) ?? byName(level < 2 ? 'bandit' : 'thug') ?? byName('bandit')!; return { monster: m, name: f.name || m.name, count: f.count }; });
  const total = () => foes.reduce((a, f) => a + f.monster.xp * f.count, 0), heads = () => foes.reduce((a, f) => a + f.count, 0);
  while ((total() > limit || heads() > 4) && heads() > 1) {
    const most = [...foes].sort((a, b) => b.count - a.count || a.monster.xp - b.monster.xp)[0];
    if (--most.count < 1) foes.splice(foes.indexOf(most), 1);
  }
  const only = foes[0];
  if (only.monster.xp > limit) {
    const weaker = (t?: string) => MONSTERS.filter((m) => m.xp <= limit && (!t || m.type === t)).sort((a, b) => b.xp - a.xp || b.hp - a.hp)[0];
    only.monster = weaker(only.monster.type) ?? weaker();
  }
  return foes;
}
export const monsterMenu = () => {
  const by = new Map<number, string[]>();
  for (const m of MONSTERS) by.set(m.cr, [...(by.get(m.cr) ?? []), m.id]);
  return [...by].sort((a, b) => a[0] - b[0]).map(([cr, ids]) => `CR ${crText(cr)} (${MONSTERS.find((m) => m.cr === cr)!.xp} XP): ${ids.join(', ')}`).join('\n');
};

// ---- Choices ----
/** Whether the hero has what a choice asks for: an item, a spell, a class or a people. */
export function hasNeed(h: Hero, need: string): boolean {
  const q = slug(need);
  return !!findItem(h, need) || h.items.some((i) => ` ${slug(i.name).replace(/-/g, ' ')} `.includes(` ${q.replace(/-/g, ' ')} `)) || castable(h).some((s) => s.id === q) || slug(describe(h)).split('-').includes(q) || h.species === q || h.background === q;
}
export const checkText = (r: CheckResult) => `${kindName(r.kind)} check: rolled ${r.total} against DC ${r.dc}, ${r.success ? 'success' : 'failure'}${r.d20.natural === 20 ? ' (natural 20)' : r.d20.natural === 1 ? ' (natural 1)' : ''}${!r.success && r.dc - r.total <= 2 ? ', by a whisker' : ''}.`;

// ---- What a section does ----
/** Adds a section to the game and carries out what it says, by the rules. */
export function applySection(prev: Game, inn: SectionIn, raw: string, sent: string, rng: Rng): Game {
  const g = structuredClone(prev), h = g.hero, notes: Note[] = [];
  const note = (text: string, tone: Note['tone'] = 'info') => notes.push({ text, tone });
  const last = current(g);
  if (last) last.did = g.pending?.did;
  g.pending = undefined; g.check = undefined; g.since = []; h.prep = false; g.played = new Date().toISOString();
  if (inn.adventure && !g.sections.length) g.title = inn.adventure;
  if (inn.chapter && inn.chapter !== g.chapters[g.chapters.length - 1]) { if (g.chapters.length) { const xp = BUDGET[h.level][1]; h.xp += xp; note(`Chapter complete: ${xp} XP`, 'good'); } g.chapters.push(inn.chapter); }
  if (!g.chapters.length) g.chapters.push('The First Page');

  const here = addPlace(g, inn.place, true);
  g.here = here.id;
  inn.discovered.forEach((p) => { const before = g.places.length; const at = addPlace(g, { ...p, from: p.from || here.id }, false); if (g.places.length > before) note(`On your map: ${at.name}`); });
  for (const q of inn.quests) {
    const old = g.quests.find((x) => x.id === q.id);
    if (!old) { g.quests.push(q); note(`New quest: ${q.title}`); } else { if (old.status !== q.status) note(`${q.status === 'done' ? 'Quest complete' : q.status === 'failed' ? 'Quest failed' : 'Quest reopened'}: ${q.title}`, q.status === 'done' ? 'good' : q.status === 'failed' ? 'bad' : 'info'); Object.assign(old, q, { note: q.note || old.note }); }
  }
  for (const p of inn.people) { const old = g.people.find((x) => slug(x.name) === slug(p.name)); if (old) Object.assign(old, p, { note: p.note || old.note }); else g.people.push(p); }

  const c = inn.changes;
  for (const l of c.lost) { const it = findItem(h, l.name), name = it?.name, gone = removeItem(h, l.name, l.qty); if (gone) note(`Lost: ${name}${gone > 1 ? ` ×${gone}` : ''}`, 'bad'); }
  for (const x of c.gained) {
    const item = makeItem(x.name, x.qty, x.about);
    if (item.plus && item.plus > (h.level < 5 ? 1 : 2)) item.plus = h.level < 5 ? 1 : 2;
    addItem(h, item); note(`Gained: ${item.name}${item.qty > 1 ? ` ×${item.qty}` : ''}`, 'good');
  }
  if (c.gold) { const d = Math.max(-h.gold, Math.min(c.gold, 100 * h.level)); h.gold += d; if (d) note(d > 0 ? `Gained ${d} gold` : `Paid ${-d} gold`, d > 0 ? 'good' : 'info'); }
  if (c.cures_poison && h.conditions.includes('poisoned')) { h.conditions = h.conditions.filter((x) => x !== 'poisoned'); note('No longer Poisoned', 'good'); }
  if (c.heal) { const n = heal(h, roll(c.heal, rng).total); if (n) note(`Healed ${n} Hit Points`, 'good'); }
  if (c.xp !== 'none') { const xp = BUDGET[h.level][{ minor: 0, moderate: 1, major: 2 }[c.xp]]; h.xp += xp; note(`${xp} XP`, 'good'); }
  if (c.inspiration && !h.inspiration) { h.inspiration = true; note('Heroic Inspiration', 'good'); }

  const hz = inn.hazard;
  if (hz) {
    const r = hz.save ? rollSave(h, hz.save, hz.dc, rng, hz.poisons ? 'poisoned' : undefined) : undefined;
    const said = r ? `${hz.name}. ${kindName(hz.save!)} save ${r.total} against ${r.dc}: ${r.success ? 'success' : 'failure'}` : hz.name;
    // No single trap may deal more than a dangerous one for a hero this green.
    const dice = hz.damage && maxOf(hz.damage) > 6 + 4 * h.level ? `${h.level}d6` : hz.damage;
    let n = dice && (!r?.success || hz.half_on_save) ? roll(dice, rng).total : 0;
    if (r?.success) n = Math.floor(n / 2);
    if (resistances(h).includes(hz.damage_type)) n = Math.floor(n / 2);
    const over = n - h.temp - h.hp;
    hurt(h, n);
    const poisoned = hz.poisons && !r?.success && !h.conditions.includes('poisoned');
    if (poisoned) h.conditions.push('poisoned');
    note(`${said}${n ? `, ${n} ${hz.damage_type} damage` : ''}${poisoned ? ', Poisoned' : ''}`, r?.success && !n ? 'good' : 'bad');
    if (h.hp <= 0 && over < maxHp(h) && relentless(h)) note('Relentless Endurance: you refuse to fall', 'good');
    if (h.hp <= 0) {
      const d = over >= maxHp(h) ? { rolls: [], survived: false } : deathSaves(rng, h.species === 'halfling');
      if (d.survived) { h.hp = 1; note(`You collapse. Death saves ${d.rolls.join(', ')}: you come round with 1 Hit Point`, 'bad'); g.since.push(`${h.name} dropped to 0 Hit Points from "${hz.name}", survived the death saves and came round at 1 Hit Point.`); } else { note(d.rolls.length ? `You collapse. Death saves ${d.rolls.join(', ')}` : 'It kills you outright', 'bad'); g.over = 'dead'; }
    }
  }
  if (inn.ending !== 'none' && !g.over) g.over = inn.ending;
  g.sections.push({ n: g.sections.length + 1, title: inn.title, prose: inn.prose, summary: inn.summary, gmNotes: inn.gm_notes, chapter: g.chapters.length, place: here.id, notes, choices: inn.choices, encounter: g.over ? undefined : inn.encounter, rest: inn.rest, ending: inn.ending, sent, raw });
  return g;
}

/** Ends a fight: the hero comes back as the fight left them, and the outcome becomes the next message. */
export function settleCombat(prev: Game): Game {
  const g = structuredClone(prev), c = g.combat!, xp = xpWon(c), slain = c.foes.filter((f) => f.hp <= 0).map((f) => f.name), left = c.foes.filter((f) => f.hp > 0).map((f) => `${f.name} (${f.hp}/${f.monster.hp} HP)`);
  g.hero = c.hero; g.hero.xp += xp; g.combat = undefined;
  if (c.outcome === 'dead') { g.over = 'dead'; g.pending = undefined; return g; }
  const how = { victory: 'won', fled: 'got away', downed: 'fell, and was left for dead' }[c.outcome!];
  g.pending = {
    did: `${c.name}: you ${{ won: 'won', 'got away': 'got away', 'fell, and was left for dead': 'fell, and lived' }[how]}${xp ? `, ${xp} XP` : ''}`,
    tell: `The fight "${c.name}" is over. ${g.hero.name} ${how} after ${c.round} round${c.round > 1 ? 's' : ''}. Defeated: ${slain.join(', ') || 'none'}.${left.length ? ` Still standing: ${left.join(', ')}.` : ''} Took ${c.stats.taken} damage${c.stats.crits ? `, landed ${c.stats.crits} critical hit${c.stats.crits > 1 ? 's' : ''}` : ''}.${c.outcome === 'downed' ? ' They dropped to 0 Hit Points, survived the death saves and wake with 1 Hit Point: decide what the enemy did meanwhile, and make it cost something.' : ''}`,
  };
  return g;
}

export const heroLine = (h: Hero) => [
  `Level ${h.level} ${describe(h)}, HP ${h.hp}/${maxHp(h)}${h.hp <= maxHp(h) / 2 ? ' (Bloodied)' : ''}`, h.conditions.length ? h.conditions.join(', ') : '',
  slotsLeft(h).some((_, i) => slotsLeft(h)[i]) ? `spell slots ${slotsLeft(h).map((x, i) => (x ? `L${i + 1}×${x}` : '')).filter(Boolean).join(' ')}` : '', h.inspiration ? 'has Heroic Inspiration' : '',
  `${h.gold} gold`, `carries ${h.items.map((i) => `${i.name}${i.qty > 1 ? ` ×${i.qty}` : ''}${i.equipped ? ' (worn)' : ''}`).join(', ')}`,
].filter(Boolean).join('; ');
export const spellNames = (h: Hero) => castable(h).map((s) => spellById(s.id).name).join(', ');

// ---- Between sections ----
/** Spells whose whole effect is on the hero's sheet, so they can be cast there without a word from Claude. */
export const SHEET_SPELLS = ['cure-wounds', 'healing-word', 'mass-healing-word', 'prayer-of-healing', 'mage-armor', 'false-life', 'aid', 'lesser-restoration'];
export function castOutside(h: Hero, id: string, how: 'free' | number, rng: Rng): string {
  const s = spellById(id), e = s.effect, slot = how === 'free' ? s.level : how, over = slot - s.level;
  pay(h, id, how);
  if (e.do === 'heal') {
    const life = h.cls === 'cleric' && h.level >= 3 && how !== 'free' ? 2 + slot : 0;
    const n = heal(h, roll([e.dmg, ...Array<string>(over).fill(e.up)].join('+'), rng).total + (id === 'prayer-of-healing' ? 0 : amod(h, castAbility(h, id))) + life);
    if (id === 'prayer-of-healing') shortRest(h);
    return `${h.name} cast ${s.name} and regained ${n} Hit Points.`;
  }
  if (id === 'mage-armor') h.mageArmor = true;
  if (id === 'false-life') h.temp = Math.max(h.temp, roll('2d4+4', rng).total + 5 * over);
  if (id === 'aid') { const n = 5 * (slot - 1); if (n > h.aid) { h.hp += n - h.aid; h.aid = n; } }
  if (id === 'lesser-restoration') h.conditions = h.conditions.filter((c) => c !== 'poisoned');
  return `${h.name} cast ${s.name}.`;
}
