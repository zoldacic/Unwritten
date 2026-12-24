import { settleCombat, addPlace, applySection, hasNeed, musterFoes, newGame, type Game } from '../src/story/game';
import { startsAfresh, SYSTEM, turnMessage } from '../src/story/prompt';
import { peek, readSection, SECTION_SCHEMA } from '../src/story/schema';
import { budgetFor, maxHp } from '../src/rules/hero';
import { startCombat } from '../src/rules/combat';
import { faces, fight, foes, hero, seeded } from './util';
import { page } from './pages';

const game = (over = {}) => newGame(hero('rogue'), { premise: '', tone: 'Grim', sparks: ['a drowned bell'], length: 'short', language: 'English', ...over });
const play = (g: Game, over = {}, rng = seeded(1)) => applySection(g, readSection(page(over)), page(over), 'sent', rng);

test('a section is read, checked and cut to size', () => {
  const s = readSection(page({ choices: [{ text: 'Climb', check: 'athletics', dc: 90, needs: '' }, { text: 'Fly', check: 'flying', dc: 5, needs: 'Rope' }], changes: { gold: 9e9, gained: 'x', heal: 'lots' } }));
  expect(s.choices).toEqual([{ text: 'Climb', check: { kind: 'athletics', dc: 25 }, needs: undefined }, { text: 'Fly', check: undefined, needs: 'Rope' }]);
  expect(s.changes).toMatchObject({ gold: 2000, gained: [], heal: '', xp: 'none' });
  expect(s.hazard).toBeUndefined(); expect(s.encounter).toBeUndefined();
  expect(() => readSection(page({ prose: '' }))).toThrow(/blank/); expect(() => readSection('{"title": "cut')).toThrow();
  expect(readSection(page({ choices: [{ text: 'Only with a key', check: 'none', dc: 0, needs: 'Iron Key' }] })).choices.at(-1)!.text).toBe('Press on.');
});
test('every object in the schema is closed and fully required', () => {
  const walk = (x: any) => { if (x.type === 'object') { expect(x.additionalProperties).toBe(false); expect(x.required).toEqual(Object.keys(x.properties)); Object.values(x.properties).forEach(walk); } if (x.items) walk(x.items); };
  walk(SECTION_SCHEMA); expect(Object.keys(JSON.parse(page())).sort()).toEqual([...(SECTION_SCHEMA.required as string[])].sort());
});
test('prose can be read while it’s still arriving', () => {
  const raw = JSON.stringify({ title: 'The "Bell"', prose: 'One.\n\nTwo – åäö "x".' });
  for (let i = 0; i <= raw.length; i++) expect('One.\n\nTwo – åäö "x".'.startsWith(peek(raw.slice(0, i), 'prose'))).toBe(true);
  expect(peek(raw, 'title')).toBe('The "Bell"'); expect(peek('{"prose":"a\\u00e', 'prose')).toBe('a');
});
test('a section’s changes land on the sheet, the map and the journal', () => {
  let g = play(game(), { changes: { gold: 12, gained: [{ name: 'Moonlit Shortsword +3', qty: 1, about: 'cold' }], lost: [{ name: 'rope', qty: 1 }], xp: 'moderate', inspiration: true }, quests: [{ id: 'bell', title: 'The Bell', status: 'active', note: 'Find it' }] });
  const h = g.hero;
  expect(g.title).toBe('The Drowned Bell'); expect(h.gold).toBe(8 + 16 + 12); expect(h.xp).toBe(75); expect(h.inspiration).toBe(true);
  expect(h.items.find((i) => i.name.startsWith('Moonlit'))).toMatchObject({ weapon: 'shortsword', plus: 1 }); // +3 is too much at level 1
  expect(h.items.some((i) => i.name === 'Rope')).toBe(false); expect(g.places.map((p) => p.visited)).toEqual([true, false]);
  g.pending = { did: 'Took the stairs', tell: '' };
  g = play(g, { quests: [{ id: 'bell', title: 'The Bell', status: 'done', note: '' }], changes: { gold: -500 }, chapter: 'The Deep' });
  expect(g.sections[0].did).toBe('Took the stairs'); expect(g.quests).toEqual([{ id: 'bell', title: 'The Bell', status: 'done', note: 'Find it' }]);
  expect(g.hero.gold).toBe(0); expect(g.hero.xp).toBe(150); expect(g.sections[1].notes.map((n) => n.text)).toContain('Chapter complete: 75 XP');
});
test('hazards are rolled by the game and capped', () => {
  const pit = { name: 'A spiked pit', damage: '10d10', damage_type: 'piercing', save: 'dex', dc: 15, half_on_save: true, poisons: true };
  const g = play(game(), { hazard: pit }, faces(2, [6, 6]));
  expect(g.hero.hp).toBe(maxHp(g.hero) - 6); expect(g.hero.conditions).toEqual(['poisoned']); expect(g.sections[0].notes.at(-1)!.text).toMatch(/Dexterity save 7 against 15: failure, 6 piercing damage, Poisoned/);
});
test('the map lays places out by direction without overlaps', () => {
  const g = game(), p = (id: string, from: string, direction: any, area = 'Marsh') => addPlace(g, { id, name: id, kind: 'road', area, from, direction, about: '' }, true);
  p('a', '', 'east'); g.here = 'a'; p('b', 'a', 'north'); p('c', 'a', 'north'); p('d', 'a', 'west'); p('crypt', 'a', 'south', 'Crypt');
  expect(g.places.find((x) => x.id === 'b')).toMatchObject({ x: 0, y: -1 }); expect(g.places.find((x) => x.id === 'd')).toMatchObject({ x: -1, y: 0 });
  expect(new Set(g.places.filter((x) => x.area === 'Marsh').map((x) => `${x.x},${x.y}`)).size).toBe(4);
  expect(g.places.find((x) => x.id === 'crypt')).toMatchObject({ x: 0, y: 0, links: ['a'] });
  p('a', 'b', 'south'); expect(g.places).toHaveLength(5);
});
test('fights are cut to the budget and unknown creatures get a stat block', () => {
  const e = (foes: any[]) => ({ name: '', foes, distance: 'near', surprise: 'none', can_flee: true, cover: true }) as const, h = hero('fighter');
  const xp = (x: any[]) => musterFoes(e(x), h).reduce((a, f) => a + f.monster.xp * f.count, 0);
  expect(xp([{ monster: 'goblin-warrior', name: 'Imp-thing', count: 6 }])).toBeLessThanOrEqual(budgetFor(h)[2]);
  expect(xp([{ monster: 'red-dragon-wyrmling', name: 'Cinder', count: 1 }])).toBeLessThanOrEqual(budgetFor(h)[2]);
  expect(musterFoes(e([{ monster: 'goblin', name: 'Sneak', count: 1 }]), h)[0].monster.id).toBe('goblin-warrior');
  expect(musterFoes(e([{ monster: 'moon-thing', name: 'Moon Thing', count: 1 }]), h)[0].name).toBe('Moon Thing');
});
test('a fight’s end becomes the next message', () => {
  const g = game(); play(g);
  g.combat = fight(hero('fighter', 5), foes(['goblin-warrior', 1]), seeded(3));
  const after = settleCombat(g);
  expect(after.combat).toBeUndefined(); expect(after.hero.xp).toBe(6500 + 50); expect(after.pending!.tell).toMatch(/won after \d+ rounds?\. Defeated: Goblin Warrior\./);
  g.combat = { ...startCombat(g.hero, foes(['ogre', 1]), { name: 'x', dist: 0, surprise: 'none', canFlee: true, cover: false }, seeded(1)), outcome: 'dead' };
  expect(settleCombat(g)).toMatchObject({ over: 'dead', pending: undefined });
});
test('locked choices', () => {
  const h = hero('rogue');
  expect([hasNeed(h, 'Rope'), hasNeed(h, "Thieves' Tools"), hasNeed(h, 'rogue'), hasNeed(h, 'Fireball'), hasNeed(h, 'Iron Key')]).toEqual([true, true, true, false, false]);
});
test('messages: setup once, then turns, then a recap when the talk starts afresh', () => {
  let g = game();
  const m1 = turnMessage(g, true);
  expect(m1).toMatch(/a drowned bell/); expect(m1).toMatch(/Section 1 of about 30/); expect(SYSTEM).not.toMatch(/undefined|NaN/); expect(m1).not.toMatch(/undefined|NaN/);
  for (let i = 0; i < 40; i++) { g = play(g, { gm_notes: `secret ${i}` }); g.pending = { did: `did ${i}`, tell: `tell ${i}` }; }
  expect(startsAfresh(g)).toBe(true);
  const m2 = turnMessage(g, true);
  expect(m2).toMatch(/secret 0/); expect(m2).toMatch(/§40/); expect(m2).toMatch(/tell 39/); expect(m2).not.toMatch(/undefined|NaN/);
  expect(turnMessage(g, false)).not.toMatch(/secret/);
});
