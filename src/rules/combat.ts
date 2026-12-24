// Combat, played round by round on the page. There's no grid: a foe is in reach (0), a short move away (1) or far off (2).
// Everything here is dice and rules; Claude only hears how the fight ended.
import { armorById, spellById, title, weaponById, type Ability, type FoeCondition, type Monster, type MonsterAttack, type MonsterPower, type Spell, type Weapon } from './content';
import { d20, die, isDice, maxOf, modeOf, roll, type Mode, type Rng } from './dice';
import {
  amod, armorClass, armorOn, castable, castAbility, deathSaves, heal, hurt, maxHp, mod, pay, payments, prof, proficientWith, relentless, removeItem, resistances, rollCheck, rollSave, SECOND_WIND,
  shieldOn, signed, skillBonus, speed, spellDc, spellHit, type Hero, type Item,
} from './hero';

export type Dist = 0 | 1 | 2;
type When = 'hero-start' | 'hero-end' | 'foe-end';
export interface Cond { ends?: When; count?: number; save?: [Ability, number]; conc?: boolean; wakes?: boolean; by?: string; deep?: boolean }
type HeroCond = 'poisoned' | 'restrained' | 'grappled' | 'prone' | 'paralyzed' | 'frightened' | 'blinded';
export type FoeCond = FoeCondition | 'sapped' | 'vexed' | 'guided' | 'slowed' | 'rattled' | 'turned';
export interface Foe { id: string; monster: Monster; name: string; hp: number; dist: Dist; init: number; cond: Partial<Record<FoeCond, Cond>>; spent: Record<string, number>; reacted?: boolean; acid?: string }
export interface LogLine { by: 'hero' | 'foe' | 'info'; text: string; tone?: 'hit' | 'crit' | 'miss' | 'heal' | 'hurt' | 'round'; /** Follows from a blow whose own line comes after it in the code: shown after that line. */ late?: boolean }
export type Outcome = 'victory' | 'fled' | 'downed' | 'dead';
export interface Combat {
  hero: Hero; foes: Foe[]; name: string; round: number; order: string[]; canFlee: boolean; cover: boolean; log: LogLine[]; outcome?: Outcome; deathRolls?: number[];
  /** This turn's economy. */
  turn: { action: boolean; bonus: boolean; attacks: number; moved: boolean; slotSpell: boolean; sneak: boolean; savage: boolean; cleave: boolean; light?: string; nicked: boolean; aim: boolean; struck: boolean };
  reaction: boolean;
  cond: Partial<Record<HeroCond, Cond>>;
  buff: { bless?: 'conc' | 'potion'; faith?: boolean; blur?: boolean; images?: number; hidden?: 'hide' | 'spell'; warding?: boolean; sanctuary?: number; guardians?: number; weapon?: number; dodge?: boolean; shield?: boolean };
  conc?: string;
  /** Reactions the hero takes when they'd help, and the trip option of Cunning Strike. */
  auto: Record<string, boolean>;
  spentAmmo: Record<string, number>; thrown: Record<string, number>;
  stats: { dealt: number; taken: number; crits: number };
}
export interface FoeSpec { monster: Monster; name: string; count: number }

const clone = <T,>(x: T): T => structuredClone(x);
const say = (c: Combat, by: LogLine['by'], text: string, tone?: LogLine['tone'], late?: boolean) => {
  let at = c.log.length;
  if (!late) while (at > 0 && c.log[at - 1].late) at--;
  if (at < c.log.length) { c.log.splice(at, 0, { by, text, tone }); c.log.forEach((l) => { delete l.late; }); } else c.log.push({ by, text, tone, late });
};
export const living = (c: Combat) => c.foes.filter((f) => f.hp > 0);
export const foeById = (c: Combat, id?: string) => c.foes.find((f) => f.id === id);
const helpless = (f: Foe) => !!(f.cond.paralyzed || f.cond.incapacitated || f.cond.asleep || f.cond.turned);
const reach = (c: Combat) => living(c).filter((f) => f.dist === 0);
const pressing = (c: Combat) => reach(c).filter((f) => !helpless(f));
const freshTurn = (): Combat['turn'] => ({ action: true, bonus: true, attacks: 0, moved: false, slotSpell: false, sneak: true, savage: true, cleave: true, nicked: false, aim: false, struck: false });
const poss = (name: string) => `${name}’${/s$/.test(name) ? '' : 's'}`;

// ---- Starting ----
export function startCombat(h: Hero, specs: FoeSpec[], opts: { name: string; dist: Dist; surprise: 'none' | 'hero' | 'foes'; canFlee: boolean; cover: boolean }, rng: Rng): Combat {
  const hero = clone(h);
  const foes: Foe[] = specs.flatMap((s, i) => Array.from({ length: s.count }, (_, n) => ({
    id: `f${i}-${n}`, monster: s.monster, name: s.count > 1 ? `${s.name} ${n + 1}` : s.name, hp: s.monster.hp, dist: opts.dist, cond: {}, spent: {},
    init: d20(rng, modeOf(false, opts.surprise === 'foes')).natural + s.monster.init,
  })));
  const adv = hero.cls === 'fighter' && hero.level >= 3;
  const mine = d20(rng, modeOf(adv, opts.surprise === 'hero'), hero.species === 'halfling').natural + amod(hero, 'dex') + (hero.feats.includes('alert') ? prof(hero) : 0);
  const c: Combat = {
    hero, foes, name: opts.name, round: 1, order: [...foes.map((f) => ({ id: f.id, n: f.init })), { id: 'hero', n: mine + 0.5 }].sort((a, b) => b.n - a.n).map((x) => x.id),
    canFlee: opts.canFlee, cover: opts.cover, log: [], turn: freshTurn(), reaction: true, cond: {}, buff: {}, auto: { shield: true, 'uncanny-dodge': true, 'stones-endurance': true, 'hellish-rebuke': true }, spentAmmo: {}, thrown: {}, stats: { dealt: 0, taken: 0, crits: 0 },
  };
  if (hero.conditions.includes('poisoned')) c.cond.poisoned = {};
  if (opts.surprise !== 'none') say(c, 'info', opts.surprise === 'hero' ? 'You’re caught off guard: Disadvantage on Initiative.' : 'They don’t see you coming: Disadvantage on their Initiative.');
  say(c, 'info', `Round 1. Initiative: ${c.order.map((id) => (id === 'hero' ? `you (${mine})` : `${foeById(c, id)!.name} (${foeById(c, id)!.init})`)).join(', ')}.`, 'round');
  for (const id of c.order) { if (id === 'hero' || c.outcome) break; foeTurn(c, foeById(c, id)!, rng); }
  if (!c.outcome) heroStart(c, rng);
  return c;
}

// ---- Conditions ----
const lasts = (ends: When, count: number): Cond => ({ ends, count });
function tick<K extends string>(map: Partial<Record<K, Cond>>, when: When): K[] {
  const gone: K[] = [];
  for (const k of Object.keys(map) as K[]) { const x = map[k]!; if (x.ends === when && x.count !== undefined && --x.count <= 0) { delete map[k]; gone.push(k); } }
  return gone;
}
const IMMUNE: Partial<Record<FoeCond, string[]>> = { asleep: ['unconscious'], incapacitated: ['incapacitated', 'unconscious', 'charmed'], prone: ['prone'], poisoned: ['poisoned'], restrained: ['restrained'], paralyzed: ['paralyzed'], turned: ['frightened'], commanded: ['charmed'] };
function afflict(f: Foe, k: FoeCond, x: Cond = {}): boolean {
  if (f.hp <= 0 || IMMUNE[k]?.some((i) => f.monster.condImmune?.includes(i))) return false;
  f.cond[k] = x;
  return true;
}
const SAVE_INDEX: Record<Ability, number> = { str: 0, dex: 1, con: 2, int: 3, wis: 4, cha: 5 };
function foeSave(f: Foe, a: Ability, dc: number, rng: Rng, o: { magic?: boolean; adv?: boolean } = {}): boolean {
  if ((a === 'str' || a === 'dex') && (f.cond.paralyzed || f.cond.asleep)) return false;
  const mode = modeOf(!!o.adv || !!(o.magic && f.monster.traits?.includes('magic-resistance')), a === 'dex' && !!f.cond.restrained);
  return d20(rng, mode).natural + f.monster.saves[SAVE_INDEX[a]] - (f.cond.baned ? die(4, rng) : 0) >= dc;
}
function endConc(c: Combat, why?: string) {
  if (!c.conc) return;
  if (why) say(c, 'info', `${why} ${spellById(c.conc).name} ends.`);
  for (const f of c.foes) for (const k of Object.keys(f.cond) as FoeCond[]) if (f.cond[k]?.conc) delete f.cond[k];
  if (c.buff.bless === 'conc') delete c.buff.bless;
  if (c.buff.hidden === 'spell') delete c.buff.hidden;
  delete c.buff.faith; delete c.buff.blur; delete c.buff.warding; delete c.buff.guardians; delete c.buff.weapon;
  c.conc = undefined;
}
const reveal = (c: Combat) => { if (c.buff.hidden === 'spell') endConc(c); delete c.buff.hidden; delete c.buff.sanctuary; };

// ---- Hurting foes ----
const CHROMATIC = ['fire', 'cold', 'lightning', 'acid', 'thunder', 'poison'];
/** Damage to a foe after resistances; handles waking, undead fortitude and falling. */
function harm(c: Combat, f: Foe, amount: number, type: string, rng: Rng, crit = false): number {
  if (f.hp <= 0) return 0;
  const m = f.monster;
  if (type === 'chromatic') type = CHROMATIC.find((t) => m.vuln?.includes(t)) ?? CHROMATIC.find((t) => !m.resist?.includes(t) && !m.immune?.includes(t)) ?? 'fire';
  if (m.immune?.includes(type)) { say(c, 'info', `${f.name} is immune to ${type} damage.`, undefined, true); return 0; }
  let n = Math.max(0, Math.floor(amount));
  if (m.resist?.includes(type)) n = Math.floor(n / 2);
  if (m.vuln?.includes(type)) n *= 2;
  f.hp -= n; c.stats.dealt += Math.min(n, n + f.hp);
  if (n > 0) for (const k of ['asleep', 'incapacitated', 'turned'] as const) {
    const x = f.cond[k];
    if (x?.wakes && (k !== 'incapacitated' || !x.save || foeSave(f, x.save[0], x.save[1], rng, { magic: true, adv: true }))) delete f.cond[k];
  }
  if (f.hp <= 0 && m.traits?.includes('undead-fortitude') && type !== 'radiant' && !crit && foeSave(f, 'con', 5 + n, rng)) { f.hp = 1; say(c, 'foe', `${f.name} should have dropped, and doesn’t.`, undefined, true); }
  if (f.hp <= 0) {
    f.hp = 0; f.cond = {};
    for (const k of ['grappled', 'restrained'] as const) if (c.cond[k]?.by === f.id) delete c.cond[k];
    say(c, 'info', `${f.name} falls.`, 'crit', true);
    if (!living(c).length) finish(c, 'victory');
  }
  return n;
}
function finish(c: Combat, outcome: Outcome) {
  if (c.outcome) return;
  c.outcome = outcome;
  const h = c.hero;
  for (const [name, n] of Object.entries(c.thrown)) { const it = h.items.find((i) => i.name === name); if (it) it.qty += n; else h.items.push({ id: `${name}-${n}-${c.round}`, name, qty: n, weapon: weaponFrom(name) }); }
  if (outcome === 'victory') for (const [name, n] of Object.entries(c.spentAmmo)) if (n > 1) { const it = h.items.find((i) => i.name === name); if (it) it.qty += Math.floor(n / 2); else h.items.push({ id: `${name}-${c.round}`, name, qty: Math.floor(n / 2) }); }
  if (outcome === 'victory' && Object.keys(c.spentAmmo).length) say(c, 'info', 'You recover half the ammunition you spent.', undefined, true);
  endConc(c);
  h.temp = 0;
}
const weaponFrom = (name: string) => ['handaxe', 'light-hammer', 'dagger', 'javelin', 'spear', 'trident'].find((w) => name.toLowerCase().includes(w.replace('-', ' ')));

// ---- The hero attacks ----
interface Shot { mode: Mode; near: boolean }
function against(c: Combat, f: Foe, ranged: boolean, more: { adv?: boolean; dis?: boolean } = {}): Shot {
  const near = f.dist === 0;
  const adv = !!(more.adv || c.buff.hidden || c.turn.aim || f.cond.vexed || f.cond.guided || f.cond.restrained || f.cond.paralyzed || f.cond.asleep || f.cond.blinded || f.cond.outlined || (f.cond.prone && near));
  const dis = !!(more.dis || c.cond.poisoned || c.cond.restrained || c.cond.prone || c.cond.blinded || c.cond.frightened || (f.cond.prone && !near) || (ranged && pressing(c).length > 0));
  return { mode: modeOf(adv, dis), near };
}
function hitRoll(c: Combat, f: Foe, bonus: number, shot: Shot, rng: Rng, melee: boolean, critOn = 20) {
  const r = d20(rng, shot.mode, c.hero.species === 'halfling');
  delete f.cond.vexed; delete f.cond.guided; c.turn.aim = false;
  const bless = c.buff.bless ? die(4, rng) : 0;
  const total = r.natural + bonus + bless;
  let hit = r.natural === 20 || r.natural >= critOn || (r.natural !== 1 && total >= f.monster.ac);
  if (hit && melee && r.natural < critOn && f.monster.traits?.includes('parry') && !f.reacted && !helpless(f) && total < f.monster.ac + 2) { hit = false; f.reacted = true; say(c, 'foe', `${f.name} parries.`); }
  const crit = hit && (r.natural >= critOn || (shot.near && !!(f.cond.paralyzed || f.cond.asleep)));
  if (crit) c.stats.crits++;
  c.turn.struck = true;
  return { hit, crit, total, text: `${r.dice.length > 1 ? `${r.dice.join('/')} ` : ''}${r.natural}${signed(bonus)}${bless ? `+${bless}` : ''} = ${total} vs AC ${f.monster.ac}` };
}

export const attackStats = (h: Hero, item: Item, throwing = false) => {
  const w = weaponById(item.weapon!)!, ranged = w.kind === 'ranged';
  const str = amod(h, 'str'), dex = amod(h, 'dex');
  const a = ranged ? dex : w.finesse ? Math.max(str, dex) : str;
  const two = !!w.twoHanded || (!!w.versatile && !shieldOn(h) && !throwing);
  return { w, ability: a, two, dmg: w.versatile && two ? w.versatile : w.dmg, bonus: a + (proficientWith(h, w.id) ? prof(h) : 0) + (item.plus ?? 0) + (ranged && h.style === 'archery' ? 2 : 0), mastered: h.masteries.includes(w.id) };
};
function weaponAttack(c: Combat, item: Item, f: Foe, rng: Rng, o: { throwing?: boolean; offhand?: boolean; cleave?: boolean } = {}) {
  const h = c.hero, s = attackStats(h, item, o.throwing), w = s.w, ranged = w.kind === 'ranged' || !!o.throwing;
  if (!ranged && f.dist > 0) { f.dist = 0; c.turn.moved = true; }
  if (w.ammo) { const ammo = title(w.ammo); removeItem(h, ammo, 1); c.spentAmmo[ammo] = (c.spentAmmo[ammo] ?? 0) + 1; }
  if (o.throwing) { removeItem(h, item.name, 1); c.thrown[item.name] = (c.thrown[item.name] ?? 0) + 1; }
  const clumsy = !!w.heavy && (w.kind === 'ranged' ? h.abilities.dex : h.abilities.str) < 13;
  const shot = against(c, f, ranged, { dis: clumsy });
  const r = hitRoll(c, f, s.bonus, shot, rng, !ranged, h.cls === 'fighter' && h.level >= 3 ? 19 : 20);
  const verb = o.throwing ? 'throw' : w.kind === 'ranged' ? 'loose' : 'strike with';
  reveal(c);
  if (!r.hit) {
    say(c, 'hero', `You ${verb} your ${item.name} at ${f.name}: ${r.text}. Miss.`, 'miss');
    if (s.mastered && w.mastery === 'graze' && s.ability > 0) { const n = harm(c, f, s.ability, w.type, rng); if (n) say(c, 'hero', `Graze: ${n} ${w.type} anyway.`); }
    return;
  }
  const gwf = h.style === 'great-weapon-fighting' && s.two && w.kind === 'melee' ? (n: number) => Math.max(n, n < 3 ? 3 : n) : undefined;
  let dmg = roll(s.dmg, rng, r.crit ? 2 : 1, gwf);
  if (h.feats.includes('savage-attacker') && c.turn.savage) { c.turn.savage = false; const again = roll(s.dmg, rng, r.crit ? 2 : 1, gwf); if (again.total > dmg.total) dmg = again; }
  const flat = (o.cleave || (o.offhand && h.style !== 'two-weapon-fighting') ? Math.min(0, s.ability) : s.ability) + (item.plus ?? 0);
  let total = Math.max(0, dmg.total + flat);
  const notes: string[] = [];
  let tripped = false;
  if (h.cls === 'rogue' && c.turn.sneak && (w.finesse || w.kind === 'ranged') && shot.mode === 'advantage') {
    c.turn.sneak = false;
    let dice = Math.ceil(h.level / 2);
    if (h.level >= 5 && c.auto.trip) { dice--; tripped = true; }
    const sneak = roll(`${dice}d6`, rng, r.crit ? 2 : 1).total;
    total += sneak; notes.push(`Sneak Attack ${sneak}`);
  }
  const n = harm(c, f, total, w.type, rng, r.crit);
  say(c, 'hero', `You ${verb} your ${item.name} at ${f.name}: ${r.text}. ${r.crit ? 'Critical Hit' : 'Hit'} for ${n} ${w.type}${notes.length ? ` (${notes.join(', ')})` : ''}.`, r.crit ? 'crit' : 'hit');
  giantGift(c, f, rng, r.crit);
  if (f.hp > 0 && tripped && f.monster.size !== 'huge' && !foeSave(f, 'dex', 8 + amod(h, 'dex') + prof(h), rng) && afflict(f, 'prone')) say(c, 'hero', `You sweep ${poss(f.name)} legs away: Prone.`);
  if (s.mastered && !c.outcome) mastery(c, w, item, f, s.ability, rng, o);
}
function giantGift(c: Combat, f: Foe, rng: Rng, crit: boolean) {
  const h = c.hero;
  if (h.species !== 'goliath' || f.hp <= 0 || (h.used.giant ?? 0) >= prof(h) || !['fire', 'frost', 'hill'].includes(h.option!)) return;
  if (h.option === 'hill' && (f.cond.prone || ['huge', 'gargantuan'].includes(f.monster.size) || !afflict(f, 'prone'))) return;
  h.used.giant = (h.used.giant ?? 0) + 1;
  if (h.option === 'hill') { say(c, 'hero', `Hill’s Tumble: ${f.name} is knocked Prone.`); return; }
  const fire = h.option === 'fire', n = harm(c, f, roll(fire ? '1d10' : '1d6', rng, crit ? 2 : 1).total, fire ? 'fire' : 'cold', rng);
  if (!fire) afflict(f, 'slowed', lasts('hero-start', 1));
  say(c, 'hero', `${fire ? 'Fire’s Burn' : 'Frost’s Chill'}: ${n} more ${fire ? 'Fire' : 'Cold'}.`);
}
function mastery(c: Combat, w: Weapon, item: Item, f: Foe, ability: number, rng: Rng, o: { cleave?: boolean }) {
  if (w.mastery === 'cleave' && c.turn.cleave && !o.cleave) {
    const next = reach(c).find((x) => x.id !== f.id);
    if (next) { c.turn.cleave = false; say(c, 'hero', 'Cleave carries the blow on.'); weaponAttack(c, item, next, rng, { cleave: true }); }
    return;
  }
  if (f.hp <= 0) return;
  if (w.mastery === 'vex') afflict(f, 'vexed', lasts('hero-end', 2));
  if (w.mastery === 'sap') afflict(f, 'sapped', lasts('hero-start', 1));
  if (w.mastery === 'slow') afflict(f, 'slowed', lasts('hero-start', 1));
  if (w.mastery === 'push' && f.dist === 0 && !['huge', 'gargantuan'].includes(f.monster.size)) { f.dist = 1; say(c, 'hero', `${f.name} is shoved out of reach.`); }
  if (w.mastery === 'topple' && !f.cond.prone && !foeSave(f, 'con', 8 + ability + prof(c.hero), rng) && afflict(f, 'prone')) say(c, 'hero', `${f.name} topples: Prone.`);
}

// ---- The hero casts ----
const scale = (dice: string, up: string | undefined, over: number) => { let s = dice; for (let i = 0; i < over && up; i++) s += `+${up}`; return s; };
/** A spell's numbers, then what it does. */
function spellNote(h: Hero, s: Spell): string {
  const e = s.effect;
  if (e.do !== 'attack' && e.do !== 'save') return s.text;
  const dmg = e.dmg && (s.level ? e.dmg : cantripDice(h, e.dmg));
  return [e.do === 'attack' ? `${signed(spellHit(h, s.id))} to hit` : `DC ${spellDc(h, s.id)} ${e.save.toUpperCase()}`, dmg && `${dmg} ${e.type}${e.do === 'attack' && e.rays ? ` ×${e.rays} rays` : ''}`].filter(Boolean).join(', ') + `. ${s.text}`;
}
const cantripDice = (h: Hero, d: string) => (h.level >= 5 ? d.replace(/^1d/, '2d') : d);
function cast(c: Combat, id: string, how: 'free' | number, target: Foe | undefined, rng: Rng) {
  const h = c.hero, s = spellById(id), e = s.effect, slot = how === 'free' ? s.level : how, over = slot - s.level, dc = spellDc(h, id), hitBonus = spellHit(h, id), m = amod(h, castAbility(h, id));
  pay(h, id, how);
  if (how !== 'free') c.turn.slotSpell = true;
  if (s.conc) { endConc(c); c.conc = id; }
  const potent = !s.level && h.cls === 'wizard' && h.level >= 3;
  if (e.do === 'attack' || e.do === 'missiles' || e.do === 'save') { if (c.buff.hidden === 'spell' && !s.conc) endConc(c); delete c.buff.sanctuary; }
  const next = (f: Foe) => (f.hp > 0 ? f : living(c)[0]);
  if (e.do === 'missiles') {
    let f = target!, dealt = 0;
    for (let i = 0; i < e.count + over && living(c).length; i++) { f = next(f); dealt += harm(c, f, roll('1d4+1', rng).total, 'force', rng); }
    say(c, 'hero', `${e.count + over} darts of Magic Missile strike for ${dealt} Force in all.`, 'hit');
  } else if (e.do === 'attack') {
    let f = target!;
    const dice = s.level ? scale(e.dmg, e.rays ? undefined : e.up, over) : cantripDice(h, e.dmg);
    if (e.melee && f.dist > 0) { f.dist = 0; c.turn.moved = true; }
    for (let i = 0; i < (e.rays ? e.rays + over : 1) && living(c).length; i++) {
      f = next(f);
      const r = hitRoll(c, f, hitBonus, against(c, f, !e.melee), rng, false);
      if (i === 0 && c.buff.hidden) reveal(c);
      const type = e.type === 'chromatic' ? 'magical' : e.type;
      if (r.hit) {
        const n = harm(c, f, roll(dice, rng, r.crit ? 2 : 1).total, e.type, rng, r.crit);
        say(c, 'hero', `${s.name} at ${f.name}: ${r.text}. ${r.crit ? 'Critical Hit' : 'Hit'} for ${n} ${type}.`, r.crit ? 'crit' : 'hit');
        giantGift(c, f, rng, r.crit);
        if (e.rider === 'slow') afflict(f, 'slowed', lasts('hero-start', 1));
        if (e.rider === 'no-reaction') afflict(f, 'rattled', lasts('foe-end', 1));
        if (e.rider === 'poisoned') afflict(f, 'poisoned', lasts('hero-end', 2));
        if (e.rider === 'guided') afflict(f, 'guided', lasts('hero-end', 2));
        if (e.after && f.hp > 0) f.acid = scale(e.after, '1d4', over);
      } else {
        const half = potent || id === 'acid-arrow' ? harm(c, f, roll(dice, rng).total / 2, e.type, rng) : 0;
        say(c, 'hero', `${s.name} at ${f.name}: ${r.text}. ${half ? `A near miss that still deals ${half}` : 'Miss'}.`, 'miss');
      }
      if (e.splash && !c.outcome) {
        for (const x of [f, ...living(c).filter((y) => y.id !== f.id && y.dist === f.dist).slice(0, 1)]) if (x.hp > 0 && !foeSave(x, 'dex', dc, rng, { magic: true })) say(c, 'hero', `The shard bursts: ${harm(c, x, roll(scale(e.splash, '1d6', over), rng).total, 'cold', rng)} Cold to ${x.name}.`, 'hit');
      }
    }
  } else if (e.do === 'save') {
    const pool = living(c).filter((f) => (!e.near || f.dist === 0 || f.id === target?.id) && (!e.only || f.monster.type === e.only));
    const hits = [target!, ...pool.filter((f) => f.id !== target?.id)].slice(0, e.area + (id === 'hold-person' || id === 'bane' || id === 'command' ? over : 0));
    if (e.near && target && target.dist > 0) { target.dist = 0; c.turn.moved = true; }
    const dmg = e.dmg ? roll(s.level ? scale(e.dmg, e.up, over) : cantripDice(h, e.dmg), rng).total : 0;
    for (const f of hits) {
      if (f.hp <= 0) continue;
      const saved = foeSave(f, e.save, dc, rng, { magic: true });
      const n = dmg && (!saved || e.half || potent) ? harm(c, f, saved ? dmg / 2 : dmg, e.type!, rng) : 0;
      let after = '';
      if (!saved && e.cond) {
        const save: [Ability, number] = [e.save, dc];
        const x: Cond = { bane: { conc: true }, 'faerie-fire': { conc: true }, command: lasts('foe-end', 1), sleep: { conc: true, save, wakes: true, deep: true }, 'hideous-laughter': { conc: true, save, wakes: true }, 'hold-person': { conc: true, save } }[id] ?? {};
        const took = afflict(f, e.cond, x);
        if (took && (id === 'hideous-laughter' || id === 'command')) afflict(f, 'prone');
        after = took ? ` ${{ baned: 'It falters', outlined: 'Light clings to it', commanded: 'It grovels', incapacitated: id === 'sleep' ? 'Its eyes glaze' : 'It collapses, laughing', paralyzed: 'It’s Paralyzed' }[e.cond as string] ?? title(e.cond)}.` : ' It’s immune.';
      }
      if (!saved && e.push && f.hp > 0) f.dist = 1;
      say(c, 'hero', `${s.name}: ${f.name} ${saved ? 'saves' : 'fails its save'}${dmg ? ` and takes ${n} ${e.type}` : ''}.${after}`, saved ? 'miss' : 'hit');
    }
  } else if (e.do === 'heal') {
    const life = h.cls === 'cleric' && h.level >= 3 && how !== 'free' ? 2 + slot : 0;
    say(c, 'hero', `${s.name} restores ${heal(h, roll(scale(e.dmg, e.up, over), rng).total + m + life)} Hit Points.`, 'heal');
  } else if (e.do === 'self') {
    const b = c.buff;
    let text = `You cast ${s.name}.`;
    if (e.what === 'mage-armor') h.mageArmor = true;
    if (e.what === 'false-life') { const n = roll('2d4+4', rng).total + 5 * over; h.temp = Math.max(h.temp, n); text = `False Life: ${n} Temporary Hit Points.`; }
    if (e.what === 'aid') { const n = 5 * (slot - 1); if (n > h.aid) { h.hp += n - h.aid; h.aid = n; } }
    if (e.what === 'bless') b.bless = 'conc';
    if (e.what === 'shield-of-faith') b.faith = true;
    if (e.what === 'blur') b.blur = true;
    if (e.what === 'mirror-image') b.images = 3;
    if (e.what === 'invisibility') b.hidden = 'spell';
    if (e.what === 'warding') b.warding = true;
    if (e.what === 'sanctuary') b.sanctuary = dc;
    if (e.what === 'spirit-guardians') b.guardians = slot;
    if (e.what === 'misty-step') { reach(c).forEach((f) => { f.dist = 1; }); for (const k of ['grappled', 'restrained'] as const) delete c.cond[k]; text = 'Silver mist, and you’re thirty feet away.'; }
    say(c, 'hero', text);
    if (e.what === 'spiritual-weapon') { b.weapon = slot; spectral(c, target!, rng); }
  }
}
function spectral(c: Combat, f: Foe, rng: Rng) {
  const h = c.hero, r = hitRoll(c, f, spellHit(h, 'spiritual-weapon'), against(c, f, false), rng, false);
  if (!r.hit) { say(c, 'hero', `The spectral weapon swings at ${f.name}: ${r.text}. Miss.`, 'miss'); return; }
  const n = harm(c, f, roll(scale('1d8', '1d8', c.buff.weapon! - 2), rng, r.crit ? 2 : 1).total + amod(h, castAbility(h, 'spiritual-weapon')), 'force', rng);
  say(c, 'hero', `The spectral weapon strikes ${f.name}: ${r.text}. ${n} Force.`, r.crit ? 'crit' : 'hit');
}

// ---- What the hero can do ----
export interface Option { id: string; label: string; detail: string; group: 'Action' | 'Bonus Action' | 'Free'; target?: 'foe'; targets?: string[]; blocked?: string; pay?: ('free' | number)[]; kind: 'weapon' | 'spell' | 'other' }
export function options(c: Combat): Option[] {
  if (c.outcome) return [];
  const h = c.hero, t = c.turn, out: Option[] = [], foes = living(c), stuck = !!(c.cond.grappled || c.cond.restrained);
  const canMove = !t.moved && !stuck;
  const add = (o: Omit<Option, 'kind'> & { kind?: Option['kind'] }) => out.push({ kind: 'other', ...o });
  const attacking = t.action || t.attacks > 0;
  const reachable = foes.filter((f) => f.dist === 0 || (f.dist === 1 && canMove)).map((f) => f.id), all = foes.map((f) => f.id);
  const noAction = 'You’ve used your action', noBonus = 'You’ve used your Bonus Action';
  for (const item of h.items.filter((i) => i.weapon)) {
    const s = attackStats(h, item), w = s.w;
    const ammo = w.ammo && !h.items.some((i) => i.name === title(w.ammo!) && i.qty > 0) ? `No ${w.ammo} left` : undefined;
    const hands = w.twoHanded && shieldOn(h) ? 'Needs both hands: take off your shield before a fight' : undefined;
    const detail = `${signed(s.bonus)} to hit, ${s.dmg}${s.ability + (item.plus ?? 0) ? signed(s.ability + (item.plus ?? 0)) : ''} ${w.type}${s.mastered ? `, ${title(w.mastery)}` : ''}`;
    const melee = w.kind === 'melee';
    const light = !!w.light && !!t.light && (t.light !== item.id || item.qty > 1) && !t.nicked;
    const nick = light && h.masteries.includes(w.id) && w.mastery === 'nick';
    if (attacking || !light) add({ id: `attack:${item.id}`, label: item.name, detail, group: 'Action', kind: 'weapon', target: 'foe', targets: melee ? reachable : all, blocked: !attacking ? noAction : ammo ?? hands ?? (melee && !reachable.length ? 'No one in reach' : undefined) });
    if (w.thrown && melee && attacking) add({ id: `throw:${item.id}`, label: `Throw ${item.name}`, detail: `${detail}, ×${item.qty}`, group: 'Action', kind: 'weapon', target: 'foe', targets: all });
    if (light) add({ id: `off:${item.id}`, label: `Second weapon: ${item.name}`, detail: nick ? `${detail}. Nick: part of your attack` : detail, group: nick ? 'Free' : 'Bonus Action', kind: 'weapon', target: 'foe', targets: melee ? reachable : all, blocked: !nick && !t.bonus ? noBonus : ammo ?? (melee && !reachable.length ? 'No one in reach' : undefined) });
  }
  for (const s of castable(h)) {
    const e = s.effect;
    if (e.do === 'story' || e.do === 'react' || s.time === 'long') continue;
    const bonus = s.time === 'bonus', needs = e.do === 'attack' || e.do === 'missiles' || e.do === 'save' || (e.do === 'self' && e.what === 'spiritual-weapon');
    const near = (e.do === 'attack' && e.melee) || (e.do === 'save' && e.near);
    const targets = (near ? reachable : all).filter((id) => !(e.do === 'save' && e.only) || foeById(c, id)!.monster.type === e.only);
    const ways = payments(h, s.id).filter((p) => p === 'free' || !t.slotSpell);
    const active = e.do === 'self' && ((e.what === 'mage-armor' && (h.mageArmor || armorOn(h))) || c.conc === s.id);
    add({
      id: `cast:${s.id}`, label: s.name, detail: spellNote(h, s), group: bonus ? 'Bonus Action' : 'Action', kind: 'spell', target: needs ? 'foe' : undefined, targets, pay: ways,
      blocked: (bonus ? !t.bonus && noBonus : !t.action && noAction) || (active && (armorOn(h) && s.id === 'mage-armor' ? 'You’re wearing armor' : 'Already active')) || (!ways.length && (t.slotSpell ? 'One spell slot a turn' : 'No slots left')) || (needs && !targets.length && (near ? 'No one in reach' : 'No fitting target')) || undefined,
    });
  }
  const act = (id: string, label: string, detail: string, blocked?: string | false, more: Partial<Option> = {}) => add({ id, label, detail, group: 'Action', blocked: (!t.action && noAction) || blocked || undefined, ...more });
  const bonus = (id: string, label: string, detail: string, blocked?: string | false, more: Partial<Option> = {}) => add({ id, label, detail, group: 'Bonus Action', blocked: (!t.bonus && noBonus) || blocked || undefined, ...more });
  const channel = h.cls === 'cleric' && h.level >= 2, spent = (h.used.channel ?? 0) >= 2 && 'Channel Divinity is spent';
  if (channel) {
    act('spark', 'Divine Spark', `1d8${signed(amod(h, 'wis'))} Radiant, half on a Constitution save (DC ${spellDc(h, 'bless')})`, spent, { target: 'foe', targets: all });
    if (foes.some((f) => f.monster.type === 'undead')) act('turn', 'Turn Undead', 'Undead that fail a Wisdom save can do nothing until harmed', spent);
    if (h.level >= 3) act('preserve', 'Preserve Life', `Regain up to ${5 * h.level}, to at most half your maximum`, spent || (h.hp > maxHp(h) / 2 && 'Only while Bloodied') || (h.hp >= Math.floor(maxHp(h) / 2) && 'Nothing to restore'));
  }
  if (h.species === 'dragonborn') { const left = prof(h) - (h.used.breath ?? 0); add({ id: 'breath', label: 'Breath Weapon', detail: `${h.level >= 5 ? '2d10' : '1d10'} to two foes, Dexterity save for half. ${left} left`, group: 'Action', target: 'foe', targets: foes.filter((f) => f.dist < 2).map((f) => f.id), blocked: !attacking ? noAction : left < 1 ? 'Spent until a Long Rest' : undefined }); }
  const far = foes.filter((f) => f.dist === 2).map((f) => f.id);
  if (far.length) act('dash', 'Dash in', 'Run at a distant foe and get in reach', stuck && 'You can’t move', { target: 'foe', targets: far });
  act('dodge', 'Dodge', 'Attacks against you have Disadvantage until your next turn');
  const noCover = !c.cover ? 'Nowhere to hide here' : pressing(c).length && h.species !== 'halfling' ? 'They’re right on top of you' : c.buff.hidden ? 'You’re already hidden' : false;
  act('hide', 'Hide', `Stealth ${signed(skillBonus(h, 'stealth'))} against DC 15: Advantage on your next attack`, noCover);
  if (reach(c).length) act('disengage', 'Disengage', 'Step out of reach without giving them an opening', !canMove && 'You can’t move');
  if (c.canFlee) act('flee', 'Run for it', `They strike as you turn, then outrun them: DC ${fleeDc(c)}`, stuck && 'You’re held fast');
  if (stuck) act('break', 'Break free', 'Athletics or Acrobatics to end Grappled or Restrained');
  if (h.cls === 'rogue' && h.level >= 2) {
    bonus('b-hide', 'Cunning Hide', `Stealth ${signed(skillBonus(h, 'stealth'))} against DC 15`, noCover);
    if (reach(c).length) bonus('b-disengage', 'Cunning Disengage', 'Slip out of reach', !canMove && 'You can’t move');
    if (far.length) bonus('b-dash', 'Cunning Dash', 'Reach a distant foe', stuck && 'You can’t move', { target: 'foe', targets: far });
  }
  if (h.cls === 'rogue' && h.level >= 3) bonus('aim', 'Steady Aim', 'Advantage on your next attack; you can’t move this turn', (t.moved && 'You’ve moved this turn') || (t.aim && 'Already aiming'));
  if (h.cls === 'fighter') { const left = SECOND_WIND(h) - (h.used['second-wind'] ?? 0); bonus('second-wind', 'Second Wind', `Regain 1d10+${h.level}. ${left} left`, (left < 1 && 'Spent until you rest') || (h.hp >= maxHp(h) && 'You’re unhurt')); }
  if (h.cls === 'fighter' && h.level >= 2 && !h.used['action-surge'] && !t.action) add({ id: 'surge', label: 'Action Surge', detail: 'Take one more action this turn', group: 'Free' });
  if (h.species === 'orc' && (h.used.adrenaline ?? 0) < prof(h)) bonus('adrenaline', 'Adrenaline Rush', `${prof(h)} Temporary Hit Points, and reach a distant foe`);
  if (c.buff.weapon && c.conc === 'spiritual-weapon') bonus('spectral', 'Spiritual Weapon', 'Strike again with the spectral weapon', false, { target: 'foe', targets: all });
  for (const i of h.items.filter((x) => x.heals)) bonus(`drink:${i.id}`, i.name, `Regain ${i.heals}. ${i.qty} left`, h.hp >= maxHp(h) && 'You’re unhurt');
  for (const i of h.items.filter((x) => /potion of heroism/i.test(x.name))) bonus(`drink:${i.id}`, i.name, '10 Temporary Hit Points and Bless');
  if (reach(c).length && canMove) add({ id: 'step', label: 'Step back', detail: 'Move out of reach; they get a free strike', group: 'Free' });
  return out;
}
const fleeDc = (c: Combat) => 10 + Math.max(0, Math.floor((Math.max(0, ...living(c).filter((f) => !helpless(f)).map((f) => f.monster.speed)) - speed(c.hero)) / 10) * 2);

/** Does one thing on the hero's turn and returns the new state. */
export function act(prev: Combat, id: string, rng: Rng, targetId?: string, how: 'free' | number = 'free'): Combat {
  const opt = options(prev).find((o) => o.id === id);
  if (!opt || opt.blocked || (opt.target && !opt.targets?.includes(targetId ?? '')) || (opt.pay && !opt.pay.includes(how))) return prev;
  const c = clone(prev), h = c.hero, t = c.turn, target = foeById(c, targetId);
  const [verb, arg] = [id.split(':')[0], id.slice(id.indexOf(':') + 1)];
  const item = h.items.find((i) => i.id === arg);
  const swing = () => { if (t.attacks > 0) t.attacks--; else { t.action = false; t.attacks = h.cls === 'fighter' && h.level >= 5 ? 1 : 0; } };
  if (opt.group === 'Bonus Action') t.bonus = false;
  else if (opt.group === 'Action' && !['attack', 'throw', 'breath'].includes(verb)) { t.action = false; t.attacks = 0; }
  switch (verb) {
    case 'attack': case 'throw': swing(); if (weaponById(item!.weapon!)!.light && !t.nicked) t.light = item!.id; weaponAttack(c, item!, target!, rng, { throwing: verb === 'throw' }); break;
    case 'off': t.nicked = true; weaponAttack(c, item!, target!, rng, { offhand: true }); break;
    case 'cast': cast(c, arg, how, target, rng); break;
    case 'spark': case 'turn': case 'preserve': channel(c, verb, target, rng); break;
    case 'breath': {
      swing(); h.used.breath = (h.used.breath ?? 0) + 1;
      const type = resistances(h)[0], dmg = roll(h.level >= 5 ? '2d10' : '1d10', rng).total, dc = 8 + amod(h, 'con') + prof(h);
      for (const f of [target!, ...living(c).filter((x) => x.id !== target!.id && x.dist === target!.dist).slice(0, 1)]) { const saved = foeSave(f, 'dex', dc, rng); say(c, 'hero', `Your breath washes over ${f.name}: ${harm(c, f, saved ? dmg / 2 : dmg, type, rng)} ${type}${saved ? ' (saved)' : ''}.`, 'hit'); }
      reveal(c); break;
    }
    case 'dash': case 'b-dash': target!.dist = 0; t.moved = true; say(c, 'hero', `You sprint across to ${target!.name}.`); break;
    case 'dodge': c.buff.dodge = true; say(c, 'hero', 'You give ground and watch every blade: Dodge.'); break;
    case 'hide': case 'b-hide': { const r = rollCheck(h, 'stealth', 15, rng, true); if (r.success) c.buff.hidden = 'hide'; say(c, 'hero', `Stealth ${r.total} against 15: ${r.success ? 'you vanish from sight' : 'they still see you'}.`, r.success ? 'hit' : 'miss'); break; }
    case 'disengage': case 'b-disengage': reach(c).forEach((f) => { f.dist = 1; }); t.moved = true; say(c, 'hero', 'You disengage and slip out of reach.'); break;
    case 'step': t.moved = true; provoke(c, rng); if (!c.outcome) { reach(c).forEach((f) => { f.dist = 1; }); say(c, 'hero', 'You back out of reach.'); } break;
    case 'flee': {
      provoke(c, rng);
      if (c.outcome) break;
      const r = rollCheck(h, skillBonus(h, 'athletics') > skillBonus(h, 'acrobatics') ? 'athletics' : 'acrobatics', fleeDc(c), rng, true);
      if (r.success) { say(c, 'hero', `${title(r.kind)} ${r.total} against ${r.dc}: you’re away.`, 'hit'); finish(c, 'fled'); } else say(c, 'hero', `${title(r.kind)} ${r.total} against ${r.dc}: they cut you off.`, 'miss');
      break;
    }
    case 'break': {
      const x = c.cond.restrained ?? c.cond.grappled!, r = rollCheck(h, skillBonus(h, 'athletics') > skillBonus(h, 'acrobatics') ? 'athletics' : 'acrobatics', x.save?.[1] ?? 12, rng, true);
      if (r.success) { delete c.cond.grappled; delete c.cond.restrained; }
      say(c, 'hero', `${title(r.kind)} ${r.total} against ${r.dc}: ${r.success ? 'you tear loose' : 'still held'}.`, r.success ? 'hit' : 'miss'); break;
    }
    case 'aim': t.aim = true; t.moved = true; say(c, 'hero', 'You hold your breath and take aim.'); break;
    case 'second-wind': {
      h.used['second-wind'] = (h.used['second-wind'] ?? 0) + 1;
      say(c, 'hero', `Second Wind restores ${heal(h, roll('1d10', rng).total + h.level)} Hit Points.`, 'heal');
      if (h.level >= 5 && reach(c).length && !c.cond.grappled && !c.cond.restrained) { reach(c).forEach((f) => { f.dist = 1; }); say(c, 'hero', 'Tactical Shift: you slip out of reach.'); }
      break;
    }
    case 'surge': h.used['action-surge'] = 1; t.action = true; say(c, 'hero', 'Action Surge: you push past your limits.'); break;
    case 'adrenaline': h.used.adrenaline = (h.used.adrenaline ?? 0) + 1; h.temp = Math.max(h.temp, prof(h)); { const f = living(c).find((x) => x.dist === 2); if (f && !reach(c).length) { f.dist = 1; } } say(c, 'hero', `Adrenaline Rush: ${prof(h)} Temporary Hit Points.`); break;
    case 'spectral': spectral(c, target!, rng); break;
    case 'drink': {
      const potion = item!;
      if (potion.heals) say(c, 'hero', `You drink the ${potion.name}: ${heal(h, roll(potion.heals, rng).total)} Hit Points.`, 'heal');
      else { h.temp = Math.max(h.temp, 10); c.buff.bless = 'potion'; say(c, 'hero', 'Courage burns in your throat: 10 Temporary Hit Points and Bless.', 'heal'); }
      removeItem(h, potion.name, 1); break;
    }
  }
  return c;
}
function channel(c: Combat, what: string, target: Foe | undefined, rng: Rng) {
  const h = c.hero, dc = spellDc(h, 'bless');
  h.used.channel = (h.used.channel ?? 0) + 1;
  if (what === 'preserve') { say(c, 'hero', `Preserve Life restores ${heal(h, Math.min(5 * h.level, Math.floor(maxHp(h) / 2) - h.hp))} Hit Points.`, 'heal'); return; }
  if (what === 'spark') { const f = target!, saved = foeSave(f, 'con', dc, rng), dmg = roll('1d8', rng).total + amod(h, 'wis'); say(c, 'hero', `Divine Spark sears ${f.name} for ${harm(c, f, saved ? dmg / 2 : dmg, 'radiant', rng)} Radiant${saved ? ' (saved)' : ''}.`, 'hit'); return; }
  const sear = h.level >= 5 ? roll(`${Math.max(1, amod(h, 'wis'))}d8`, rng).total : 0;
  for (const f of living(c).filter((x) => x.monster.type === 'undead')) {
    if (foeSave(f, 'wis', dc, rng, { magic: true })) { say(c, 'hero', `${f.name} stands against your censure.`, 'miss'); continue; }
    const n = sear ? harm(c, f, sear, 'radiant', rng) : 0;
    if (afflict(f, 'turned', { wakes: true, ends: 'foe-end', count: 10 })) f.dist = f.dist === 0 ? 1 : f.dist;
    say(c, 'hero', `${f.name} recoils from your holy symbol${n ? ` and burns for ${n} Radiant` : ''}.`, 'hit');
  }
}

// ---- Turns ----
function heroStart(c: Combat, rng: Rng) {
  c.turn = freshTurn(); c.reaction = true;
  delete c.buff.dodge; delete c.buff.shield;
  c.foes.forEach((f) => tick(f.cond, 'hero-start')); tick(c.cond, 'hero-start');
  if (c.cond.prone && !c.cond.paralyzed && !c.cond.grappled && !c.cond.restrained) { delete c.cond.prone; say(c, 'info', 'You get back to your feet.'); }
  if (c.cond.paralyzed) { say(c, 'info', 'You can’t move a muscle. Your turn slips by.', 'hurt'); passTurn(c, rng); }
}
export function endTurn(prev: Combat, rng: Rng): Combat {
  if (prev.outcome) return prev;
  const c = clone(prev);
  passTurn(c, rng);
  return c;
}
function passTurn(c: Combat, rng: Rng) {
  c.foes.forEach((f) => tick(f.cond, 'hero-end'));
  for (const k of tick(c.cond, 'hero-end')) say(c, 'info', `You’re no longer ${title(k)}.`);
  for (const k of Object.keys(c.cond) as HeroCond[]) {
    const s = c.cond[k]?.save;
    if (s && k !== 'grappled' && k !== 'restrained' && rollSave(c.hero, s[0], s[1], rng, k, blessDie(c, rng)).success) { delete c.cond[k]; say(c, 'info', `You shake off ${title(k)}.`); }
  }
  const at = c.order.indexOf('hero');
  for (const id of c.order.slice(at + 1)) { if (c.outcome) return; foeTurn(c, foeById(c, id)!, rng); }
  if (c.outcome) return;
  c.round++;
  if (c.round > 60) { finish(c, 'fled'); return; }
  say(c, 'info', `Round ${c.round}.`, 'round');
  for (const id of c.order.slice(0, at)) { if (c.outcome) return; foeTurn(c, foeById(c, id)!, rng); }
  if (!c.outcome) heroStart(c, rng);
}
const blessDie = (c: Combat, rng: Rng) => (c.buff.bless ? [{ label: 'Bless', n: die(4, rng) }] : []);

// ---- Foes ----
const avg = (dice?: string) => (dice && isDice(dice) ? (maxOf(dice) + roll(dice, () => 0).total) / 2 : 0);
const worth = (a: MonsterAttack) => avg(a.dmg) + avg(a.dmg2) + (a.cond ? 2 : 0);
const shoots = (a: MonsterAttack) => a.kind !== 'melee' || !!a.range;

function foeTurn(c: Combat, f: Foe, rng: Rng) {
  if (f.hp <= 0 || c.outcome) return;
  f.reacted = false;
  if (f.cond.commanded) say(c, 'foe', `${f.name} grovels and loses its turn.`);
  else if (helpless(f)) say(c, 'foe', `${f.name} ${f.cond.turned ? 'cowers from your holy symbol' : f.cond.asleep ? 'sleeps' : f.cond.paralyzed ? 'is frozen in place' : 'can’t act'}.`);
  else { delete f.cond.prone; foeActs(c, f, rng); }
  if (c.outcome || f.hp <= 0) return;
  // The end of its turn: spirits, acid, then saves against what holds it.
  if (c.buff.guardians && f.dist === 0) { const dmg = roll(scale('3d8', '1d8', c.buff.guardians - 3), rng).total, saved = foeSave(f, 'wis', spellDc(c.hero, 'spirit-guardians'), rng, { magic: true }); say(c, 'hero', `Your spirits tear at ${f.name} for ${harm(c, f, saved ? dmg / 2 : dmg, 'radiant', rng)} Radiant.`, 'hit'); }
  if (f.acid && f.hp > 0) { const n = harm(c, f, roll(f.acid, rng).total, 'acid', rng); f.acid = undefined; say(c, 'hero', `The acid eats at ${f.name}: ${n} more.`, 'hit'); }
  if (c.outcome || f.hp <= 0) return;
  for (const k of Object.keys(f.cond) as FoeCond[]) {
    const x = f.cond[k]!;
    if (!x.save) continue;
    if (foeSave(f, x.save[0], x.save[1], rng, { magic: true })) { delete f.cond[k]; delete f.cond.prone; say(c, 'foe', `${f.name} shakes it off.`); } else if (x.deep) { delete f.cond[k]; if (afflict(f, 'asleep', { conc: true, wakes: true })) { f.cond.prone = {}; say(c, 'foe', `${f.name} slumps, fast asleep.`); } }
  }
  tick(f.cond, 'foe-end');
}
function foeActs(c: Combat, f: Foe, rng: Rng) {
  const m = f.monster, held = !!f.cond.restrained;
  for (const p of m.powers ?? []) if (f.spent[p.id] && p.recharge && die(6, rng) >= p.recharge) f.spent[p.id] = 0;
  const power = m.powers?.find((p) => !(f.spent[p.id] >= (p.perDay ?? 1)) && f.dist < 2 && (avg(p.dmg) > 0 || p.cond?.some((k) => HERO_CONDS[k] && !c.cond[HERO_CONDS[k]])));
  if (power) { usePower(c, f, power, rng); return; }
  const ranged = m.attacks.filter(shoots);
  if (f.dist > 0 && !ranged.length) {
    if (held) { say(c, 'foe', `${f.name} strains but can’t reach you.`); return; }
    if (f.dist === 2 || (f.cond.slowed && m.speed <= 30)) { f.dist = f.dist === 2 && m.speed < 40 ? 1 : 0; say(c, 'foe', `${f.name} ${f.dist ? 'closes in' : 'rushes up to you'}.`); return; }
    f.dist = 0;
  }
  const usable = m.attacks.filter((a) => (f.dist === 0 ? true : shoots(a)) && !(a.recharge && f.spent[a.id]));
  const best = (ids: string[]) => usable.filter((a) => ids.includes(a.id)).sort((a, b) => (f.dist === 0 ? Number(a.kind === 'ranged') - Number(b.kind === 'ranged') : 0) || worth(b) - worth(a))[0];
  const plan = m.multi ? m.multi.map(best).filter(Boolean) : [];
  const single = best(m.attacks.map((a) => a.id));
  for (const a of plan.length ? plan : single ? [single] : []) { if (c.outcome) return; foeAttack(c, f, a, rng); }
}
const HERO_CONDS: Record<string, HeroCond> = { poisoned: 'poisoned', restrained: 'restrained', grappled: 'grappled', prone: 'prone', paralyzed: 'paralyzed', stunned: 'paralyzed', incapacitated: 'paralyzed', frightened: 'frightened', blinded: 'blinded' };
function afflictHero(c: Combat, f: Foe, conds: string[], save?: [Ability, number]) {
  for (const raw of conds) {
    const k = HERO_CONDS[raw];
    if (!k || c.cond[k] || c.hero.hp <= 0) continue;
    const held = k === 'grappled' || k === 'restrained';
    c.cond[k] = { by: f.id, save, ...(held || k === 'prone' ? {} : k === 'paralyzed' ? lasts('hero-end', 1) : save ? {} : lasts('hero-end', 1)) };
    say(c, 'info', `You’re ${title(k)}.`, 'hurt');
  }
}
function usePower(c: Combat, f: Foe, p: MonsterPower, rng: Rng) {
  f.spent[p.id] = (f.spent[p.id] ?? 0) + 1;
  if (!p.recharge && !p.perDay) f.spent[p.id] = 1;
  const r = heroSave(c, p.save, p.dc, rng, p.cond?.[0]);
  const dmg = p.dmg && avg(p.dmg) ? roll(p.dmg, rng).total : 0;
  say(c, 'foe', `${f.name} uses ${p.name}. Your ${p.save.toUpperCase()} save: ${r.total} against ${p.dc}, ${r.success ? 'success' : 'failure'}.`, r.success ? 'miss' : 'hit');
  if (dmg && (!r.success || p.half)) wound(c, Math.floor(r.success ? dmg / 2 : dmg), p.type ?? '', f, rng);
  if (!r.success && p.cond && !c.outcome) afflictHero(c, f, p.cond, [p.save, p.dc]);
}
function heroSave(c: Combat, a: Ability, dc: number, rng: Rng, why?: string) {
  const r = rollSave(c.hero, a, dc, rng, why, blessDie(c, rng));
  if ((a === 'str' || a === 'dex') && c.cond.paralyzed) r.success = false;
  return r;
}
export const heroAc = (c: Combat) => armorClass(c.hero) + (c.buff.faith ? 2 : 0) + (c.buff.shield ? 5 : 0);
function foeAttack(c: Combat, f: Foe, a: MonsterAttack, rng: Rng) {
  const h = c.hero, b = c.buff, near = f.dist === 0;
  if (a.recharge) f.spent[a.id] = 1;
  if (b.sanctuary && !foeSave(f, 'wis', b.sanctuary, rng, { magic: true })) { say(c, 'foe', `${f.name} can’t bring itself to strike you.`, 'miss'); return; }
  const spirit = ['aberration', 'celestial', 'elemental', 'fey', 'fiend', 'undead'].includes(f.monster.type);
  const pack = f.monster.traits?.includes('pack-tactics') && reach(c).some((x) => x.id !== f.id && !helpless(x));
  const adv = !!(pack || c.cond.restrained || c.cond.paralyzed || c.cond.blinded || (c.cond.prone && near));
  const dis = !!(b.dodge && !c.cond.grappled && !c.cond.restrained && !c.cond.paralyzed) || !!b.blur || !!b.hidden || !!(b.warding && spirit) || !!f.cond.sapped || !!f.cond.poisoned || !!f.cond.restrained || !!f.cond.prone || !!f.cond.blinded || (!!c.cond.prone && !near) || (near && a.kind === 'ranged');
  delete f.cond.sapped;
  const r = d20(rng, modeOf(adv, dis)), total = r.natural + a.hit - (f.cond.baned ? die(4, rng) : 0);
  let ac = heroAc(c), hit = r.natural === 20 || (r.natural !== 1 && total >= ac);
  if (hit && r.natural !== 20 && total < ac + 5 && !b.shield && c.reaction && c.auto.shield && !c.cond.paralyzed && castable(h).some((s) => s.id === 'shield') && payments(h, 'shield').length) {
    pay(h, 'shield', payments(h, 'shield')[0]); b.shield = true; c.reaction = false; ac += 5; hit = false;
    say(c, 'hero', 'You throw up a Shield: +5 AC.');
  }
  if (hit && b.images) {
    if (Array.from({ length: b.images }, () => die(6, rng)).some((n) => n >= 3)) { b.images--; say(c, 'foe', `${f.name} strikes a mirror image, which bursts. ${b.images || 'None'} left.`, 'miss'); return; }
  }
  const text = `${f.name}, ${a.name}: ${total} vs AC ${ac}`;
  if (!hit) { say(c, 'foe', `${text}. Miss.`, 'miss'); return; }
  const crit = r.natural === 20 || (near && !!c.cond.paralyzed), times = crit ? 2 : 1;
  const parts: [number, string][] = [[isDice(a.dmg) ? roll(a.dmg, rng, times).total : 0, a.type]];
  if (a.dmg2) parts.push([roll(a.dmg2, rng, times).total, a.type2!]);
  say(c, 'foe', `${text}. ${crit ? 'Critical Hit' : 'Hit'}.`, crit ? 'crit' : 'hit');
  let dodge = false;
  if (h.cls === 'rogue' && h.level >= 5 && c.reaction && c.auto['uncanny-dodge'] && !c.cond.paralyzed) { c.reaction = false; dodge = true; say(c, 'hero', 'Uncanny Dodge halves the blow.'); }
  let sum = 0;
  const resist = resistances(h);
  for (const [n, type] of parts) sum += Math.floor((dodge ? Math.floor(n / 2) : n) / (resist.includes(type) ? 2 : 1));
  wound(c, sum, parts[0][1], f, rng, true);
  if (c.outcome) return;
  if (a.cond && (!a.save || !heroSave(c, a.save, a.dc!, rng, a.cond[0]).success)) afflictHero(c, f, a.cond, a.save ? [a.save, a.dc!] : undefined);
}
/** Damage to the hero, resistances already counted unless `counted` is false; everything that answers it follows. */
function wound(c: Combat, amount: number, type: string, f: Foe, rng: Rng, counted = false) {
  const h = c.hero;
  let n = !counted && resistances(h).includes(type) ? Math.floor(amount / 2) : amount;
  if (n > 0 && h.species === 'goliath' && h.option === 'stone' && c.reaction && c.auto['stones-endurance'] && (h.used.giant ?? 0) < prof(h)) {
    const less = die(12, rng) + amod(h, 'con');
    h.used.giant = (h.used.giant ?? 0) + 1; c.reaction = false; n = Math.max(0, n - less);
    say(c, 'hero', `Stone’s Endurance turns aside ${less}.`);
  }
  const over = n - h.temp - h.hp;
  hurt(h, n); c.stats.taken += n;
  say(c, 'foe', `You take ${n} ${type} damage (${h.hp} left).`, 'hurt');
  if (h.hp <= 0 && over < maxHp(h) && relentless(h)) say(c, 'hero', 'Relentless Endurance: you refuse to fall.', 'heal');
  if (h.hp <= 0) { fall(c, over, rng); return; }
  if (c.conc && n > 0) {
    const r = rollSave(h, 'con', Math.max(10, Math.floor(n / 2)), rng, undefined, blessDie(c, rng));
    if (!r.success) endConc(c, `Your concentration breaks (${r.total} against ${r.dc}).`);
  }
  if (n > 0 && c.reaction && c.auto['hellish-rebuke'] && f.hp > 0 && castable(h).some((s) => s.id === 'hellish-rebuke') && payments(h, 'hellish-rebuke').length) {
    const how = payments(h, 'hellish-rebuke')[0], dmg = roll(`${how === 'free' ? 2 : how + 1}d10`, rng).total, saved = foeSave(f, 'dex', spellDc(h, 'hellish-rebuke'), rng, { magic: true });
    pay(h, 'hellish-rebuke', how); c.reaction = false;
    say(c, 'hero', `Hellish Rebuke wreathes ${f.name} in flame: ${harm(c, f, saved ? dmg / 2 : dmg, 'fire', rng)} Fire.`, 'hit');
  }
}
/** At 0 Hit Points there's no one to help: the foes leave you for dead and the death saves decide. */
function fall(c: Combat, over: number, rng: Rng) {
  const h = c.hero;
  if (over >= maxHp(h)) { say(c, 'info', 'The blow kills you outright.', 'crit'); finish(c, 'dead'); return; }
  const d = deathSaves(rng, h.species === 'halfling');
  c.deathRolls = d.rolls;
  say(c, 'info', `You fall. Death saving throws: ${d.rolls.join(', ')}.`, 'crit');
  if (d.survived) { h.hp = 1; say(c, 'info', 'Against the odds, you keep breathing.', 'heal'); } else say(c, 'info', 'The dark closes in.', 'crit');
  finish(c, d.survived ? 'downed' : 'dead');
}
/** Foes in reach strike as the hero leaves. */
function provoke(c: Combat, rng: Rng) {
  for (const f of pressing(c)) {
    if (c.outcome) return;
    const a = f.monster.attacks.filter((x) => x.kind !== 'ranged').sort((x, y) => worth(y) - worth(x))[0];
    if (!a || f.reacted || f.cond.rattled) continue;
    f.reacted = true;
    say(c, 'foe', `${f.name} strikes as you turn away.`);
    foeAttack(c, f, a, rng);
  }
}
export const xpWon = (c: Combat) => c.foes.filter((f) => f.hp <= 0).reduce((a, f) => a + f.monster.xp, 0);
export const wieldNote = (h: Hero, item: Item) => {
  if (item.armor) { const a = armorById(item.armor)!; return `AC ${a.ac + (item.plus ?? 0)}${a.kind === 'light' ? ' + Dex' : a.kind === 'medium' ? ' + Dex (max 2)' : ''}${a.noisy ? ', noisy' : ''}`; }
  if (item.shield) return `+${2 + (item.plus ?? 0)} AC`;
  if (item.weapon) { const s = attackStats(h, item); return `${signed(s.bonus)} to hit, ${s.dmg}${signed(s.ability + (item.plus ?? 0))} ${s.w.type}${s.mastered ? `, ${title(s.w.mastery)}` : ''}`; }
  if (item.heals) return `Heals ${item.heals}`;
  return '';
};
export const abilityMod = mod;
