import { isDice, maxOf, modeOf, roll, type Rng } from '../src/rules/dice';
import { MONSTERS, monsterById, SPELLS } from '../src/rules/content';
import { act, endTurn, foeById, options, startCombat, type Combat } from '../src/rules/combat';
import {
  addItem, armorClass, canTactical, castable, deathSaves, defaultSpec, equipProblem, fixSpec, longRest, makeItem, maxHp, payments, rollCheck, saveBonus, shortRest, skillBonus, slotsLeft, specProblems, spendInspiration, tacticalMind, toggleEquip, type Hero,
} from '../src/rules/hero';
import { faces, foes, hero, seeded } from './util';

const begin = (h: Hero, f = foes(['ogre', 1]), dist: 0 | 1 | 2 = 0, rng: Rng = faces(20, 20, 1)) => startCombat(h, f, { name: 'T', dist, surprise: 'none', canFlee: true, cover: true }, rng);
/** A fight where the hero goes first: the foe's d20 is a 1, the hero's a 20. */
const first = (h: Hero, f = foes(['ogre', 1]), dist: 0 | 1 | 2 = 0) => begin(h, f, dist, faces(...Array.from({ length: f.reduce((a, x) => a + x.count, 0) }, () => 1), 20, 20));
const attackId = (c: Combat, name: string) => options(c).find((o) => o.label === name)!.id;

test('dice', () => {
  expect(roll('2d6+3', faces([6, 6], [1, 6]))).toMatchObject({ total: 10, bonus: 3 });
  expect(roll('1d8', faces([8, 8]), 2).dice).toHaveLength(2);
  expect(maxOf('2d6+1d4+2')).toBe(18);
  expect([isDice('2d6+3'), isDice('5'), isDice('99d99'), isDice(''), isDice('none')]).toEqual([true, true, false, false, false]);
  expect([modeOf(true, true), modeOf(true, false), modeOf(false, true)]).toEqual(['normal', 'advantage', 'disadvantage']);
});

test('starting heroes match the 2024 rules', () => {
  const f = hero('fighter', 1, { lone: false });
  expect([maxHp(f), armorClass(f), saveBonus(f, 'con')]).toEqual([12, 17, 4]); // 10 + Con 2; chain mail 16 + Defense
  const w = hero('wizard', 1, { lone: false });
  expect([maxHp(w), armorClass(w)]).toEqual([8, 11]);
  w.mageArmor = true; expect(armorClass(w)).toBe(14);
  const c = hero('cleric', 1, { lone: false });
  expect([maxHp(c), armorClass(c)]).toEqual([9, 14]); // chain shirt 13 − 1, shield +2
  const r = hero('rogue');
  expect(skillBonus(r, 'stealth')).toBe(3 + 4); // Dexterity 17, Expertise
  expect(r.items.find((i) => i.name === 'Dagger')!.qty).toBe(4);
  expect(hero('fighter', 5, { lone: false }).hp).toBe(12 + 4 * 8);
});
test('a first hero needs only a name', () => {
  for (const cls of ['fighter', 'rogue', 'cleric', 'wizard'] as const) expect(specProblems({ ...defaultSpec(cls), name: 'Isa' })).toEqual([]);
  expect(specProblems(defaultSpec('rogue'))).toEqual(['Give your hero a name']);
  const s = fixSpec({ ...defaultSpec('rogue'), background: 'sage', species: 'elf' });
  expect(s.option).toBe('drow');
  expect(s.boosts.every((a) => ['con', 'int', 'wis'].includes(a))).toBe(true);
  expect(s.skills).toHaveLength(4); expect(s.skills).not.toContain('perception');
});

test('items are recognised by name', () => {
  expect(makeItem('Tidewarden’s Shortsword +1')).toMatchObject({ weapon: 'shortsword', plus: 1 });
  expect(makeItem('Longsword of the Drowned King')).toMatchObject({ weapon: 'longsword' });
  expect(makeItem('Leather Armor')).toMatchObject({ armor: 'leather' });
  expect(makeItem('Studded Leather')).toMatchObject({ armor: 'studded-leather' });
  expect(makeItem('Potion of Greater Healing').heals).toBe('4d4+4');
  expect(makeItem('Cloak of Protection').worn).toBe('protection');
  expect(makeItem('Dagger-shaped key').weapon).toBeUndefined();
  const h = hero('wizard');
  const mail = makeItem('Chain Mail'); addItem(h, mail);
  expect(equipProblem(h, mail)).toMatch(/training/);
  toggleEquip(h, mail.id); expect(mail.equipped).toBeFalsy();
});

test('checks: Guidance, Inspiration and Tactical Mind', () => {
  const c = hero('cleric');
  expect(rollCheck(c, 'insight', 10, seeded(1)).extra[0].label).toBe('Guidance');
  const f = hero('fighter', 2);
  const failed = rollCheck(f, 'athletics', 15, faces(2));
  expect(failed.success).toBe(false); expect(canTactical(f, failed)).toBe(true);
  const saved = tacticalMind(f, failed, faces([10, 10]));
  expect(saved.success).toBe(true); expect(f.used['second-wind']).toBe(1);
  const g = hero('fighter', 2);
  tacticalMind(g, rollCheck(g, 'athletics', 25, faces(2)), faces([1, 10])); expect(g.used['second-wind'] ?? 0).toBe(0); // not spent if it still fails
  const re = spendInspiration(f, failed, faces(19));
  expect(re.d20.natural).toBe(19); expect(f.inspiration).toBe(false);
});

test('death saves', () => {
  expect(deathSaves(faces(10, 11, 12)).survived).toBe(true);
  expect(deathSaves(faces(1, 9))).toEqual({ rolls: [1, 9], survived: false });
  expect(deathSaves(faces(5, 20))).toEqual({ rolls: [5, 20], survived: true });
});

test('slots, rests and Arcane Recovery', () => {
  const w = hero('wizard', 3);
  w.slotsUsed = [4, 2, 0];
  expect(payments(w, 'magic-missile')).toEqual([]);
  shortRest(w); expect(slotsLeft(w)).toEqual([0, 1, 0]); // half of level 3, rounded up: one level 2 slot
  shortRest(w); expect(slotsLeft(w)).toEqual([0, 1, 0]); // once a day
  w.hp = 1; w.conditions = ['poisoned']; longRest(w);
  expect(w).toMatchObject({ hp: maxHp(w), conditions: [], slotsUsed: [0, 0, 0], prep: true });
});
test('levelling grants what the class table says', () => {
  const w = hero('wizard', 5);
  expect([slotsLeft(w), w.cantrips.filter((c) => !['light', 'prestidigitation'].includes(c)).length, w.book.length]).toEqual([[4, 3, 2], 4, 6 + 2 + 4 + 2 + 3]);
  const c = hero('cleric', 5);
  expect(castable(c).map((s) => s.id)).toEqual(expect.arrayContaining(['aid', 'revivify', 'spirit-guardians']));
  expect(hero('rogue', 4).abilities.dex).toBe(19);
});

test('a hit, a critical, and resistances', () => {
  const h = hero('fighter', 1, { background: 'criminal', boosts: ['dex', 'dex', 'con'], style: 'archery' });
  let c = first(h, foes(['skeleton', 1]));
  c = act(c, attackId(c, 'Flail'), faces(15, [4, 8]), 'f0-0'); // 4 + Str 2, doubled: skeletons are vulnerable to bludgeoning
  expect(foeById(c, 'f0-0')!.hp).toBe(13 - 12);
  let d = first(h);
  d = act(d, attackId(d, 'Greatsword'), faces(20, [3, 6]), 'f0-0');
  expect(foeById(d, 'f0-0')!.hp).toBe(68 - (4 * 3 + 2)); expect(d.stats.crits).toBe(1);
  expect(options(d).find((o) => o.label === 'Greatsword')!.blocked).toBe('You’ve used your action');
});
test('Sneak Attack needs Advantage, and Vex grants it', () => {
  let c = first(hero('rogue'));
  const sword = attackId(c, 'Shortsword');
  c = act(c, sword, faces(15, [1, 6]), 'f0-0');
  expect(c.log.at(-1)!.text).not.toMatch(/Sneak/); expect(foeById(c, 'f0-0')!.cond.vexed).toBeDefined();
  c.turn = { ...c.turn, action: true };
  c = act(c, sword, faces(5, 15, [6, 6]), 'f0-0');
  expect(c.log.some((l) => /Sneak Attack 6/.test(l.text))).toBe(true);
});
test('two-weapon fighting costs a Bonus Action, unless Nick', () => {
  const r = hero('rogue', 1, { masteries: ['dagger', 'shortsword'] });
  let c = first(r);
  c = act(c, attackId(c, 'Shortsword'), faces(10, [2, 6]), 'f0-0');
  const off = options(c).find((o) => o.label === 'Second weapon: Dagger')!;
  expect(off.group).toBe('Free');
  c = act(c, off.id, faces(10, [2, 4]), 'f0-0');
  expect(c.turn.bonus).toBe(true); expect(options(c).some((o) => o.id.startsWith('off:'))).toBe(false);
});
test('Extra Attack and Action Surge', () => {
  let c = first(hero('fighter', 5));
  const id = attackId(c, 'Greatsword'), miss = faces(2);
  c = act(c, id, miss, 'f0-0'); c = act(c, id, miss, 'f0-0');
  expect(options(c).find((o) => o.id === id)!.blocked).toBeDefined();
  c = act(c, 'surge', miss); c = act(c, id, miss, 'f0-0');
  expect(options(c).find((o) => o.id === id)!.blocked).toBeUndefined();
});
test('one spell slot a turn, and concentration', () => {
  const h = hero('cleric', 3); h.prepared = ['healing-word', 'shield-of-faith'];
  let c = first(h);
  c = act(c, 'cast:bless', faces(10), undefined, 1);
  expect(options(c).find((o) => o.id === 'cast:healing-word')!.blocked).toBe('One spell slot a turn');
  expect(c.conc).toBe('bless');
  c.turn.slotSpell = false;
  c = act(c, 'cast:shield-of-faith', faces(10), undefined, 1);
  expect(c.conc).toBe('shield-of-faith'); expect(c.buff.faith).toBe(true); expect(c.buff.bless).toBeUndefined();
});
test('the Shield spell turns a hit aside', () => {
  const w = hero('wizard'); w.mageArmor = true;
  const c = endTurn(first(w), faces(12)); // 12 + 6 = 18: beats 14, not 19
  expect(c.log.some((l) => /throw up a Shield/.test(l.text))).toBe(true); expect(c.hero.hp).toBe(maxHp(w)); expect(slotsLeft(c.hero)[0]).toBe(1);
});
test('Hold Person only takes humanoids, and Paralyzed foes are hit critically up close', () => {
  const w = hero('cleric', 3); w.prepared = ['hold-person'];
  expect(options(first(w)).find((o) => o.id === 'cast:hold-person')!.blocked).toBe('No fitting target');
  let c = first(w, foes(['bandit', 1]));
  c = act(c, 'cast:hold-person', faces(1), 'f0-0', 2);
  expect(foeById(c, 'f0-0')!.cond.paralyzed).toBeDefined();
  c.turn.action = true;
  c = act(c, attackId(c, 'Mace'), faces(12, 12, [3, 6]), 'f0-0'); expect(c.stats.crits).toBe(1);
});
test('thrown weapons and half the arrows come back', () => {
  const r = hero('rogue'); let c = first(r, foes(['goblin-minion', 1]), 2);
  const arrows = r.items.find((i) => i.name === 'Arrows')!.qty;
  c = act(c, attackId(c, 'Shortbow'), faces(2), 'f0-0'); c.turn.action = true; c = act(c, attackId(c, 'Shortbow'), faces(2), 'f0-0'); c.turn.action = true;
  c = act(c, options(c).find((o) => o.label === 'Throw Dagger')!.id, faces(20, [4, 4]), 'f0-0');
  expect(c.outcome).toBe('victory');
  expect(c.hero.items.find((i) => i.name === 'Arrows')!.qty).toBe(arrows - 1); expect(c.hero.items.find((i) => i.name === 'Dagger')!.qty).toBe(4);
});
test('running provokes, and a faster foe is harder to lose', () => {
  const c = first(hero('fighter'));
  expect(options(c).find((o) => o.id === 'flee')!.detail).toMatch(/DC 12/); // ogres move 40 feet
  const away = act(c, 'flee', faces(2, 19)); // the ogre misses, then a 19
  expect(away.outcome).toBe('fled');
});
test('Undead Fortitude, Pack Tactics and Parry are known', () => {
  expect(monsterById('zombie')!.traits).toContain('undead-fortitude'); expect(monsterById('wolf')!.traits).toContain('pack-tactics'); expect(monsterById('bandit-captain')).toMatchObject({ hp: 52, ac: 15, traits: ['parry'] });
});
test('data sanity', () => {
  expect(new Set(SPELLS.map((s) => s.id)).size).toBe(SPELLS.length); expect(new Set(MONSTERS.map((m) => m.id)).size).toBe(MONSTERS.length);
  for (const m of MONSTERS) { expect(m.saves).toHaveLength(6); for (const group of m.multi ?? []) for (const id of group) expect(m.attacks.some((a) => a.id === id)).toBe(true); for (const a of m.attacks) if (a.dmg !== '0') expect(isDice(a.dmg)).toBe(true); }
});
