// The hero's sheet: building it, reading it, and the checks, rests and level-ups that change it.
import {
  ABILITIES, armorById, ARMOR, backgroundById, BUDGET, CANTRIPS, classById, DRAGONS, LEVEL_XP, MAX_LEVEL, PREPARED, SKILLS, SLOTS, speciesById, spellById, spellList, title, weaponById, WEAPONS,
  type Ability, type ClassId, type Feat, type Skill,
} from './content';
import { d20, die, modeOf, type D20, type Rng } from './dice';

export interface Item {
  id: string; name: string; qty: number; note?: string; equipped?: boolean;
  weapon?: string; armor?: string; shield?: boolean; plus?: number;
  /** Dice a potion heals. */
  heals?: string;
  /** Works while worn (needs attunement, at most three). */
  worn?: 'protection' | 'elvenkind' | 'ogre-power' | 'bracers';
}
export interface Innate { spell: string; ability: Ability; used?: boolean }
export interface Hero {
  name: string; look: string; species: string; option?: string; cls: ClassId; background: string; level: number; xp: number;
  abilities: Record<Ability, number>; skills: Skill[]; expertise: Skill[]; feats: Feat[]; style?: string; order?: 'protector' | 'thaumaturge'; masteries: string[];
  hp: number; temp: number; aid: number; mageArmor?: boolean; hitDiceUsed: number; slotsUsed: [number, number, number];
  cantrips: string[]; book: string[]; prepared: string[]; innate: Innate[];
  /** Uses spent, by feature. */
  used: Record<string, number>;
  inspiration: boolean; conditions: string[]; items: Item[]; gold: number;
  /** After a Long Rest: prepared spells and weapon masteries may be changed until the story moves on. */
  prep: boolean;
  /** House rule for playing without a party: more Hit Points. */
  lone?: boolean;
}
export const loneBonus = (level: number) => 6 + 3 * level;

export const mod = (score: number) => Math.floor((score - 10) / 2);
export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
export const prof = (h: Hero) => (h.level >= 5 ? 3 : 2);
export const score = (h: Hero, a: Ability) => (a === 'str' && worn(h, 'ogre-power') ? Math.max(19, h.abilities.str) : h.abilities[a]);
export const amod = (h: Hero, a: Ability) => mod(score(h, a));
const worn = (h: Hero, w: Item['worn']) => h.items.some((i) => i.equipped && i.worn === w);
export const maxHp = (h: Hero) => {
  const { hitDie } = classById(h.cls), con = mod(h.abilities.con);
  return Math.max(h.level, hitDie + con + (h.level - 1) * (hitDie / 2 + 1 + con)) + (h.species === 'dwarf' ? h.level : 0) + (h.lone ? loneBonus(h.level) : 0) + h.aid;
};
export const speed = (h: Hero) => (h.species === 'elf' && h.option === 'wood' ? 35 : speciesById(h.species).speed);
export const trained = (h: Hero) => [...classById(h.cls).armor, ...(h.order === 'protector' ? ['heavy'] : [])];
export const proficientWith = (h: Hero, weapon: string) => {
  const w = weaponById(weapon)!;
  return !w.martial || h.cls === 'fighter' || h.order === 'protector' || (h.cls === 'rogue' && !!(w.finesse || w.light));
};
export const shieldOn = (h: Hero) => h.items.some((i) => i.shield && i.equipped);
export const armorOn = (h: Hero) => h.items.find((i) => i.armor && i.equipped);

export function armorClass(h: Hero): number {
  const dex = amod(h, 'dex'), item = armorOn(h), a = item && armorById(item.armor!), shield = h.items.find((i) => i.shield && i.equipped);
  let ac = a ? a.ac + (item.plus ?? 0) + (a.kind === 'light' ? dex : a.kind === 'medium' ? Math.min(2, dex) : 0) : (h.mageArmor ? 13 : 10) + dex;
  if (shield) ac += 2 + (shield.plus ?? 0);
  if (a && h.style === 'defense') ac += 1;
  ac += h.items.filter((i) => i.equipped && i.worn === 'protection').length;
  if (!a && !shield && worn(h, 'bracers')) ac += 2;
  return ac;
}
export const saveBonus = (h: Hero, a: Ability) => amod(h, a) + (classById(h.cls).saves.includes(a) ? prof(h) : 0) + h.items.filter((i) => i.equipped && i.worn === 'protection').length;
export const skillBonus = (h: Hero, s: Skill) =>
  amod(h, SKILLS[s]) + (h.skills.includes(s) ? prof(h) * (h.expertise.includes(s) ? 2 : 1) : 0) + (h.order === 'thaumaturge' && (s === 'arcana' || s === 'religion') ? Math.max(1, amod(h, 'wis')) : 0);
export const resistances = (h: Hero): string[] => [
  ...(h.species === 'dwarf' ? ['poison'] : []), ...(h.species === 'dragonborn' ? [DRAGONS[h.option!]] : []),
  ...(h.species === 'tiefling' ? [{ infernal: 'fire', abyssal: 'poison', chthonic: 'necrotic' }[h.option!]!] : []),
];

// ---- Spellcasting ----
export const castAbility = (h: Hero, spell: string): Ability => h.innate.find((i) => i.spell === spell && !h.prepared.includes(spell))?.ability ?? classById(h.cls).cast ?? h.innate[0]?.ability ?? 'int';
export const spellDc = (h: Hero, spell: string) => 8 + prof(h) + amod(h, castAbility(h, spell));
export const spellHit = (h: Hero, spell: string) => prof(h) + amod(h, castAbility(h, spell));
export const slotsMax = (h: Hero) => (classById(h.cls).list ? SLOTS[h.level] : [0, 0, 0]);
export const slotsLeft = (h: Hero) => slotsMax(h).map((n, i) => n - h.slotsUsed[i]);
export const isCaster = (h: Hero) => !!classById(h.cls).list;
const DOMAIN = ['aid', 'bless', 'cure-wounds', 'lesser-restoration'], DOMAIN5 = ['mass-healing-word', 'revivify'];
export const alwaysPrepared = (h: Hero) => (h.cls === 'cleric' && h.level >= 3 ? [...DOMAIN, ...(h.level >= 5 ? DOMAIN5 : [])] : []);
/** Every spell the hero can cast today, cantrips first. */
export const castable = (h: Hero) => [...new Set([...h.cantrips, ...h.innate.map((i) => i.spell), ...alwaysPrepared(h), ...h.prepared])].map(spellById).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
/** The ways to pay for a spell: 'free' (an unused innate casting) and slot levels. */
export function payments(h: Hero, spell: string): ('free' | number)[] {
  const s = spellById(spell), left = slotsLeft(h);
  if (!s.level) return ['free'];
  const innate = h.innate.find((i) => i.spell === spell);
  return [...(innate && !innate.used ? ['free' as const] : []), ...[1, 2, 3].filter((l) => l >= s.level && left[l - 1] > 0)];
}
export function pay(h: Hero, spell: string, how: 'free' | number) {
  if (how === 'free') { const i = h.innate.find((x) => x.spell === spell); if (i && spellById(spell).level) i.used = true; } else h.slotsUsed[how - 1]++;
}
/** What the hero may prepare from: the spellbook, or the whole Cleric list. */
export const preparable = (h: Hero) => {
  const top = slotsMax(h).filter(Boolean).length;
  const from = h.cls === 'wizard' ? h.book.map(spellById) : h.cls === 'cleric' ? [1, 2, 3].flatMap((l) => spellList('c', l)) : [];
  return from.filter((s) => s.level <= top && !alwaysPrepared(h).includes(s.id));
};

// ---- Items ----
let serial = 0;
const newId = () => `${Date.now().toString(36)}${(serial++).toString(36)}`;
const POTIONS: [RegExp, string][] = [[/supreme healing/i, '10d4+20'], [/superior healing/i, '8d4+8'], [/greater healing/i, '4d4+4'], [/(potion|draught|elixir|vial) of healing|healing (potion|draught|elixir)/i, '2d4+2']];
const WORN: [RegExp, NonNullable<Item['worn']>][] = [[/(cloak|ring) of protection/i, 'protection'], [/(boots|cloak) of elvenkind/i, 'elvenkind'], [/gauntlets of ogre power/i, 'ogre-power'], [/bracers of defense/i, 'bracers']];
/** Works out what an item is from its name: "Dusk Longsword +1", "Chain Mail", "Potion of Healing". Anything else is gear with a note. */
export function makeItem(name: string, qty = 1, note = ''): Item {
  const item: Item = { id: newId(), name: name.trim().replace(/'/g, '’').slice(0, 60), qty: Math.max(1, Math.min(99, Math.round(qty) || 1)), note: note.slice(0, 240) || undefined };
  const plus = Number(/\+([1-3])/.exec(name)?.[1] ?? 0);
  // The base item is the end of the name, before any "of …": "Longsword of the Drowned King".
  const base = name.toLowerCase().replace(/\+\d/g, '').replace(/\bof (the )?\w.*$/, '').replace(/s$/, '').replace(/[-\s]+/g, ' ').trim();
  const ends = (id: string) => { const t = id.replace(/-/g, ' '); return base === t || base.endsWith(` ${t}`); };
  const weapon = WEAPONS.filter((w) => ends(w.id)).sort((a, b) => b.id.length - a.id.length)[0];
  const armor = ARMOR.filter((a) => ends(a.id) || ends(`${a.id} armor`)).sort((a, b) => b.id.length - a.id.length)[0];
  if (weapon) item.weapon = weapon.id;
  else if (armor) item.armor = armor.id;
  else if (ends('shield')) item.shield = true;
  if (plus && (weapon || armor || item.shield)) item.plus = plus;
  item.heals = POTIONS.find(([re]) => re.test(name))?.[1];
  item.worn = WORN.find(([re]) => re.test(name))?.[1];
  return item;
}
/** What a starting pack holds, unpacked so the story can ask for the rope. */
const PACKS: Record<string, [string, number][]> = {
  'Dungeoneer’s Pack': [['Crowbar', 1], ['Rope', 1], ['Torches', 10], ['Rations', 10], ['Flask of Oil', 2], ['Tinderbox', 1], ['Caltrops', 1], ['Waterskin', 1]],
  'Burglar’s Pack': [['Ball Bearings', 1], ['Bell', 1], ['Candles', 10], ['Crowbar', 1], ['Hooded Lantern', 1], ['Flask of Oil', 7], ['Rations', 5], ['Rope', 1], ['Tinderbox', 1], ['Waterskin', 1]],
  'Priest’s Pack': [['Blanket', 1], ['Holy Water', 1], ['Lamp', 1], ['Rations', 7], ['Robe', 1], ['Tinderbox', 1]],
  'Scholar’s Pack': [['Book', 1], ['Ink and Pen', 1], ['Lamp', 1], ['Flask of Oil', 10], ['Parchment', 10], ['Tinderbox', 1]],
};
const same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9+]/g, '') === b.toLowerCase().replace(/[^a-z0-9+]/g, '');
export const findItem = (h: Hero, name: string) => h.items.find((i) => same(i.name, name)) ?? h.items.find((i) => same(i.name.replace(/s$/, ''), name.replace(/s$/, '')));
export function addItem(h: Hero, item: Item) {
  const have = h.items.find((i) => same(i.name, item.name) && !i.armor);
  if (have) have.qty += item.qty; else h.items.push(item);
}
/** Removes up to `qty`; returns how many went. */
export function removeItem(h: Hero, name: string, qty: number): number {
  const it = findItem(h, name);
  if (!it) return 0;
  const n = Math.min(it.qty, Math.max(1, qty));
  it.qty -= n;
  if (it.qty <= 0) h.items = h.items.filter((x) => x !== it);
  return n;
}
/** Why an item can't be put on; undefined if it can. */
export function equipProblem(h: Hero, item: Item): string | undefined {
  if (item.armor && !trained(h).includes(armorById(item.armor)!.kind)) return `Needs ${armorById(item.armor)!.kind} armor training`;
  if (item.shield && !trained(h).includes('shield')) return 'Needs Shield training';
  if (item.worn && h.items.filter((i) => i.worn && i.equipped).length >= 3) return 'You’re attuned to three items already';
}
export function toggleEquip(h: Hero, id: string) {
  const item = h.items.find((i) => i.id === id);
  if (!item || (!item.equipped && equipProblem(h, item))) return;
  const on = !item.equipped;
  if (on && item.armor) { h.items.forEach((i) => { if (i.armor) i.equipped = false; }); h.mageArmor = false; }
  if (on && item.shield) h.items.forEach((i) => { if (i.shield) i.equipped = false; });
  item.equipped = on;
}

// ---- Creation ----
export interface HeroSpec {
  name: string; look: string; species: string; option?: string; cls: ClassId; background: string; scores: Record<Ability, number>; boosts: Ability[];
  skills: Skill[]; expertise: Skill[]; kit: number; style?: string; order?: 'protector' | 'thaumaturge'; humanSkill?: Skill; humanFeat?: Feat; extraSkills?: Skill[];
  cantrips: string[]; book: string[]; prepared: string[]; masteries: string[]; lone: boolean;
}
/** Good picks for a class, so a hero can be made with a name and one tap. */
export const SUGGEST = {
  wizard: { cantrips: ['fire-bolt', 'minor-illusion', 'mage-hand'], book: ['magic-missile', 'shield', 'mage-armor', 'sleep', 'burning-hands', 'detect-magic'], prepared: ['magic-missile', 'shield', 'mage-armor', 'sleep'] },
  cleric: { cantrips: ['sacred-flame', 'guidance', 'light'], book: [], prepared: ['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'] },
};
const INITIATE: Record<string, [string[], string]> = { 'magic-initiate-cleric': [['guidance', 'sacred-flame', 'thaumaturgy', 'light'], 'cure-wounds'], 'magic-initiate-wizard': [['mage-hand', 'fire-bolt', 'light', 'prestidigitation'], 'mage-armor'] };

export function defaultSpec(cls: ClassId): HeroSpec {
  const c = classById(cls), s = c.list ? SUGGEST[cls as 'wizard' | 'cleric'] : { cantrips: [], book: [], prepared: [] };
  const background = { fighter: 'soldier', rogue: 'criminal', cleric: 'acolyte', wizard: 'sage' }[cls];
  const spec: HeroSpec = {
    name: '', look: '', species: 'human', cls, background, scores: Object.fromEntries(ABILITIES.map((a, i) => [a, c.scores[i]])) as Record<Ability, number>,
    boosts: { fighter: ['str', 'str', 'con'], rogue: ['dex', 'dex', 'con'], cleric: ['wis', 'wis', 'cha'], wizard: ['int', 'int', 'con'] }[cls] as Ability[],
    skills: [], expertise: cls === 'rogue' ? ['stealth', 'sleight-of-hand'] : [], kit: 0, style: cls === 'fighter' ? 'defense' : undefined, order: cls === 'cleric' ? 'protector' : undefined,
    humanFeat: 'alert', humanSkill: 'perception', cantrips: [...s.cantrips], book: [...s.book], prepared: [...s.prepared],
    lone: true, masteries: cls === 'fighter' ? ['greatsword', 'flail', 'javelin'] : cls === 'rogue' ? ['shortsword', 'shortbow'] : [],
  };
  return fixSpec(spec);
}
/** Fills in or drops picks so the spec stays legal after any one choice changes. */
export function fixSpec(spec: HeroSpec): HeroSpec {
  const s = { ...spec }, c = classById(s.cls), bg = backgroundById(s.background), sp = speciesById(s.species);
  if (sp.options) { if (!sp.options.picks.some((p) => p.id === s.option)) s.option = sp.options.picks[0].id; } else s.option = undefined;
  if (s.boosts.length !== 3 || s.boosts.some((a) => !bg.abilities.includes(a))) {
    const best = [...bg.abilities].sort((a, b) => c.scores[ABILITIES.indexOf(b)] - c.scores[ABILITIES.indexOf(a)]);
    s.boosts = [best[0], best[0], best[1]];
  }
  const given: Skill[] = [...bg.skills, ...(s.species === 'elf' ? ['perception' as const] : [])];
  const free = c.skills.filter((k) => !given.includes(k));
  s.skills = [...s.skills.filter((k) => free.includes(k)), ...free.filter((k) => !s.skills.includes(k)).sort((a, b) => s.scores[SKILLS[b]] - s.scores[SKILLS[a]])].slice(0, c.pickSkills);
  const owned = [...given, ...s.skills];
  if (s.species === 'human') {
    if (!s.humanSkill || owned.includes(s.humanSkill)) s.humanSkill = (Object.keys(SKILLS) as Skill[]).find((k) => !owned.includes(k));
    if (!s.humanFeat || s.humanFeat === bg.feat) s.humanFeat = (['alert', 'savage-attacker'] as Feat[]).find((f) => f !== bg.feat);
    owned.push(s.humanSkill!);
    const rest = (['perception', 'insight', 'investigation', 'survival', 'persuasion', 'stealth', 'athletics'] as Skill[]).filter((k) => !owned.includes(k));
    s.extraSkills = s.humanFeat === 'skilled' ? [...(s.extraSkills ?? []).filter((k) => !owned.includes(k)), ...rest.filter((k) => !s.extraSkills?.includes(k))].slice(0, 3) : undefined;
  }
  if (s.cls === 'rogue') s.expertise = [...s.expertise.filter((k) => owned.includes(k)), ...owned.filter((k) => !s.expertise.includes(k))].slice(0, 2);
  if (s.cls === 'fighter' && s.kit === 1 && s.masteries.includes('greatsword')) s.masteries = ['scimitar', 'shortsword', 'longbow'];
  if (s.cls === 'fighter' && s.kit === 0 && s.masteries.includes('longbow')) s.masteries = ['greatsword', 'flail', 'javelin'];
  s.prepared = s.cls === 'wizard' ? s.prepared.filter((p) => s.book.includes(p)) : s.prepared;
  return s;
}
/** What still has to be picked before the hero is ready. */
export function specProblems(s: HeroSpec): string[] {
  const c = classById(s.cls), out: string[] = [];
  if (!s.name.trim()) out.push('Give your hero a name');
  if (c.list) {
    const n = CANTRIPS[1] + (s.order === 'thaumaturge' ? 1 : 0);
    if (s.cantrips.length !== n) out.push(`Pick ${n} cantrips (${s.cantrips.length} so far)`);
    if (s.cls === 'wizard' && s.book.length !== 6) out.push(`Pick 6 spells for your spellbook (${s.book.length} so far)`);
    if (s.prepared.length !== PREPARED[1]) out.push(`Prepare ${PREPARED[1]} spells (${s.prepared.length} so far)`);
  }
  return out;
}

export function buildHero(input: HeroSpec): Hero {
  const s = fixSpec(input), c = classById(s.cls), bg = backgroundById(s.background);
  const abilities = { ...s.scores };
  for (const a of s.boosts) abilities[a] = Math.min(20, abilities[a] + 1);
  const human = s.species === 'human';
  const h: Hero = {
    name: s.name.trim().slice(0, 40), look: s.look.trim().slice(0, 400), species: s.species, option: s.option, cls: s.cls, background: s.background, level: 1, xp: 0, abilities,
    skills: [...new Set([...bg.skills, ...s.skills, ...(s.species === 'elf' ? ['perception' as const] : []), ...(human ? [s.humanSkill!, ...(s.extraSkills ?? [])] : [])])],
    expertise: s.cls === 'rogue' ? s.expertise : [], feats: [bg.feat, ...(human ? [s.humanFeat!] : [])], style: s.cls === 'fighter' ? s.style : undefined, order: s.cls === 'cleric' ? s.order : undefined,
    masteries: s.masteries.slice(0, c.masteries), hp: 0, temp: 0, aid: 0, hitDiceUsed: 0, slotsUsed: [0, 0, 0],
    cantrips: c.list ? [...s.cantrips] : [], book: s.cls === 'wizard' ? [...s.book] : [], prepared: c.list ? [...s.prepared] : [], innate: [], used: {}, inspiration: human, conditions: [], items: [], gold: 0, prep: true, lone: s.lone,
  };
  const mental = (['int', 'wis', 'cha'] as Ability[]).sort((a, b) => abilities[b] - abilities[a])[0];
  const cantrip = (id: string) => { if (!h.cantrips.includes(id)) { h.cantrips.push(id); } };
  for (const f of h.feats) {
    const m = INITIATE[f];
    if (!m) continue;
    m[0].filter((x) => !h.cantrips.includes(x)).slice(0, 2).forEach(cantrip);
    h.innate.push({ spell: m[1], ability: mental });
  }
  const inborn: Record<string, string[]> = { drow: ['dancing-lights'], high: ['prestidigitation'], wood: ['druidcraft'], forest: ['minor-illusion'], rock: ['mending', 'prestidigitation'], infernal: ['fire-bolt', 'thaumaturgy'], abyssal: ['poison-spray', 'thaumaturgy'], chthonic: ['chill-touch', 'thaumaturgy'] };
  if (['elf', 'gnome', 'tiefling'].includes(h.species)) inborn[h.option!]?.forEach(cantrip);
  if (h.option === 'forest') h.innate.push({ spell: 'speak-with-animals', ability: mental });
  const kit = c.kits[s.kit] ?? c.kits[0];
  for (const i of [...kit.items, ...bg.items]) {
    if (PACKS[i.name]) PACKS[i.name].forEach(([n, q]) => addItem(h, makeItem(n, q)));
    else addItem(h, { ...makeItem(i.name, i.qty), equipped: i.equip });
  }
  if (s.lone) addItem(h, makeItem('Potion of Healing', 2));
  h.gold = kit.gold + bg.gold;
  h.hp = maxHp(h);
  return h;
}

// ---- D20 tests ----
export interface CheckResult { kind: Skill | Ability; save?: boolean; dc: number; d20: D20; bonus: number; extra: { label: string; n: number }[]; total: number; success: boolean; rerolled?: boolean; tactical?: boolean }
const finish = (r: CheckResult): CheckResult => { r.total = r.d20.natural + r.bonus + r.extra.reduce((a, e) => a + e.n, 0); r.success = r.total >= r.dc; return r; };
export const isSkill = (k: string): k is Skill => k in SKILLS;
export function checkMode(h: Hero, kind: Skill | Ability) {
  const adv = (kind === 'athletics' && h.cls === 'fighter' && h.level >= 3) || (kind === 'stealth' && worn(h, 'elvenkind'));
  const dis = h.conditions.includes('poisoned') || h.conditions.includes('frightened') || (kind === 'stealth' && !!armorOn(h) && !!armorById(armorOn(h)!.armor!)!.noisy);
  return modeOf(adv, dis);
}
export const checkBonus = (h: Hero, kind: Skill | Ability) => (isSkill(kind) ? skillBonus(h, kind) : amod(h, kind));
export function rollCheck(h: Hero, kind: Skill | Ability, dc: number, rng: Rng, inCombat = false): CheckResult {
  const extra = !inCombat && h.cantrips.includes('guidance') && isSkill(kind) ? [{ label: 'Guidance', n: die(4, rng) }] : [];
  return finish({ kind, dc, d20: d20(rng, checkMode(h, kind), h.species === 'halfling'), bonus: checkBonus(h, kind), extra, total: 0, success: false });
}
export function rollSave(h: Hero, a: Ability, dc: number, rng: Rng, against?: string, extra: CheckResult['extra'] = []): CheckResult {
  const adv = (h.species === 'gnome' && ['int', 'wis', 'cha'].includes(a)) || (h.species === 'dwarf' && against === 'poisoned') || (h.species === 'halfling' && against === 'frightened') || (h.species === 'elf' && against === 'charmed');
  return finish({ kind: a, save: true, dc, d20: d20(rng, modeOf(adv, false), h.species === 'halfling'), bonus: saveBonus(h, a), extra, total: 0, success: false });
}
/** Heroic Inspiration: reroll one die and keep the new roll (the one that counted). */
export function spendInspiration(h: Hero, r: CheckResult, rng: Rng): CheckResult {
  if (!h.inspiration) return r;
  h.inspiration = false;
  const dice = [...r.d20.dice];
  dice[dice.indexOf(r.d20.natural)] = d20(rng, 'normal', h.species === 'halfling').natural;
  return finish({ ...r, rerolled: true, d20: { ...r.d20, dice, natural: r.d20.mode === 'disadvantage' ? Math.min(...dice) : Math.max(...dice) } });
}
export const SECOND_WIND = (h: Hero) => (h.level >= 4 ? 3 : 2);
export const canTactical = (h: Hero, r: CheckResult) => h.cls === 'fighter' && h.level >= 2 && !r.save && !r.success && !r.tactical && (h.used['second-wind'] ?? 0) < SECOND_WIND(h);
export function tacticalMind(h: Hero, r: CheckResult, rng: Rng): CheckResult {
  const next = finish({ ...r, tactical: true, extra: [...r.extra, { label: 'Tactical Mind', n: die(10, rng) }] });
  if (next.success) h.used['second-wind'] = (h.used['second-wind'] ?? 0) + 1;
  return next;
}

// ---- Harm, healing and rest ----
export const heal = (h: Hero, n: number) => { const before = h.hp; h.hp = Math.min(maxHp(h), h.hp + Math.max(0, n)); return h.hp - before; };
/** Takes damage from Temporary Hit Points first; returns what got through. */
export function hurt(h: Hero, n: number): number {
  const soaked = Math.min(h.temp, n);
  h.temp -= soaked;
  const lost = Math.min(h.hp, n - soaked);
  h.hp -= lost;
  return lost;
}
/** An Orc's refusal to fall. */
export function relentless(h: Hero): boolean {
  if (h.hp > 0 || h.species !== 'orc' || h.used.relentless) return false;
  h.used.relentless = 1; h.hp = 1;
  return true;
}
export interface DeathSaves { rolls: number[]; survived: boolean }
/** Three successes before three failures; a 20 wakes you, a 1 counts twice. */
export function deathSaves(rng: Rng, lucky = false): DeathSaves {
  const rolls: number[] = [];
  let good = 0, bad = 0;
  while (good < 3 && bad < 3) {
    const n = d20(rng, 'normal', lucky).natural;
    rolls.push(n);
    if (n === 20) good = 3; else if (n === 1) bad += 2; else if (n >= 10) good++; else bad++;
  }
  return { rolls, survived: good >= 3 };
}
export const hitDiceLeft = (h: Hero) => h.level - h.hitDiceUsed;
export function spendHitDie(h: Hero, rng: Rng): number {
  if (hitDiceLeft(h) <= 0 || h.hp >= maxHp(h)) return 0;
  h.hitDiceUsed++;
  return heal(h, Math.max(1, die(classById(h.cls).hitDie, rng) + amod(h, 'con')));
}
const recover = (h: Hero, k: string, n: number) => { h.used[k] = Math.max(0, (h.used[k] ?? 0) - n); };
/** The benefits of a Short Rest, after any Hit Dice are spent. */
export function shortRest(h: Hero): string[] {
  const got: string[] = [];
  if (h.used['second-wind']) got.push('a use of Second Wind');
  if (h.used['action-surge']) got.push('Action Surge');
  if (h.used.channel) got.push('a use of Channel Divinity');
  recover(h, 'second-wind', 1); recover(h, 'action-surge', 9); recover(h, 'channel', 1); recover(h, 'adrenaline', 9);
  if (h.cls === 'wizard' && !h.used['arcane-recovery'] && h.slotsUsed.some(Boolean)) {
    let budget = Math.ceil(h.level / 2);
    for (const l of [3, 2, 1]) while (budget >= l && h.slotsUsed[l - 1] > 0) { h.slotsUsed[l - 1]--; budget -= l; got.push(`a level ${l} slot`); }
    h.used['arcane-recovery'] = 1;
  }
  return got;
}
export function longRest(h: Hero) {
  h.aid = 0; h.temp = 0; h.mageArmor = false; h.used = {}; h.hitDiceUsed = 0; h.slotsUsed = [0, 0, 0]; h.conditions = [];
  h.innate.forEach((i) => { i.used = false; });
  h.hp = maxHp(h); h.prep = true;
  if (h.species === 'human') h.inspiration = true;
}

// ---- Levels ----
/** Fight budgets (Low, Moderate, High) for this hero: the 2024 table assumes a party, so classes that lean on one get less. */
export const budgetFor = (h: Hero) => BUDGET[h.level].map((xp) => Math.max(25, Math.round((xp * { fighter: 1, rogue: 0.8, cleric: 0.65, wizard: 0.7 }[h.cls]) / 5) * 5));
export const canLevel = (h: Hero) => h.level < MAX_LEVEL && h.xp >= LEVEL_XP[h.level + 1];
export interface LevelPicks { asi?: Ability[]; cantrip?: string; spells?: string[]; expertise?: Skill }
/** What the next level asks the player to choose. */
export function levelNeeds(h: Hero) {
  const l = h.level + 1;
  return {
    level: l, asi: l === 4, cantrip: !!classById(h.cls).list && CANTRIPS[l] > CANTRIPS[l - 1], scholar: h.cls === 'wizard' && l === 2,
    spells: h.cls === 'wizard' ? 2 + (l === 3 ? 2 : 0) + (l === 5 ? 1 : 0) : 0, evocations: h.cls === 'wizard' ? (l === 3 ? 2 : l === 5 ? 1 : 0) : 0,
  };
}
const SCHOLAR: Skill[] = ['arcana', 'history', 'investigation', 'medicine', 'nature', 'religion'];
export const scholarSkills = (h: Hero) => SCHOLAR.filter((s) => h.skills.includes(s));
export function levelProblem(h: Hero, p: LevelPicks): string | undefined {
  const n = levelNeeds(h);
  if (n.asi && (p.asi?.length !== 2 || p.asi.some((a) => h.abilities[a] + p.asi!.filter((x) => x === a).length > 20))) return 'Choose two ability increases (no score above 20)';
  if (n.cantrip && !p.cantrip) return 'Choose a cantrip';
  if (n.scholar && !p.expertise) return 'Choose your field of study';
  if (n.spells && p.spells?.length !== n.spells) return `Choose ${n.spells} spells for your spellbook`;
  if (n.evocations && p.spells!.filter((s) => spellById(s).evocation).length < n.evocations) return `At least ${n.evocations} must be Evocation spells`;
}
export function levelUp(h: Hero, p: LevelPicks) {
  if (!canLevel(h) || levelProblem(h, p)) return;
  const n = levelNeeds(h), before = maxHp(h);
  h.level++;
  if (n.asi) p.asi!.forEach((a) => { h.abilities[a]++; });
  if (n.cantrip) h.cantrips.push(p.cantrip!);
  if (n.scholar) h.expertise.push(p.expertise!);
  if (n.spells) h.book.push(...p.spells!);
  if (h.cls === 'fighter' && h.level === 4) h.masteries.push(WEAPONS.find((w) => h.items.some((i) => i.weapon === w.id) && !h.masteries.includes(w.id))?.id ?? 'longsword');
  h.hp += maxHp(h) - before;
  const mental = (['int', 'wis', 'cha'] as Ability[]).sort((a, b) => h.abilities[b] - h.abilities[a])[0];
  const lineage: Record<string, [string, string?]> = { drow: ['faerie-fire', 'darkness'], high: ['detect-magic', 'misty-step'], wood: ['longstrider', 'pass-without-trace'], infernal: ['hellish-rebuke', 'darkness'], abyssal: ['ray-of-sickness', 'hold-person'], chthonic: ['false-life'] };
  if (h.species === 'elf' || h.species === 'tiefling') {
    const s = lineage[h.option!][h.level === 3 ? 0 : 1];
    if ((h.level === 3 || h.level === 5) && s) h.innate.push({ spell: s, ability: mental });
  }
  // A new level opens room to prepare more, so let the player do it now.
  h.prep = true;
}
export const describe = (h: Hero) => {
  const sp = speciesById(h.species), opt = sp.options?.picks.find((p) => p.id === h.option)?.name;
  return `${opt && ['elf', 'gnome'].includes(h.species) ? opt : sp.name} ${classById(h.cls).name}${h.level >= 3 ? ` (${classById(h.cls).subclass})` : ''}`;
};
export const kindName = (k: string) => (isSkill(k) ? title(k) : { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }[k] ?? title(k));
