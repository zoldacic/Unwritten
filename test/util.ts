import { type Rng } from '../src/rules/dice';
import { act, endTurn, foeById, living, options, startCombat, type Combat, type FoeSpec } from '../src/rules/combat';
import { buildHero, canLevel, defaultSpec, levelNeeds, levelUp, maxHp, scholarSkills, preparable, type Hero, type HeroSpec } from '../src/rules/hero';
import { CANTRIPS, LEVEL_XP, monsterById, PREPARED, spellById, spellList, type ClassId } from '../src/rules/content';

export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}
/** An rng that plays back exact d20 faces (or any die: pass [face, sides]). */
export const faces = (...f: (number | [number, number])[]): Rng => { let i = 0; return () => { const x = f[Math.min(i++, f.length - 1)]; const [n, s] = Array.isArray(x) ? x : [x, 20]; return (n - 0.5) / s; }; };

export function hero(cls: ClassId, level = 1, over: Partial<HeroSpec> = {}): Hero {
  const h = buildHero({ ...defaultSpec(cls), name: 'Test', ...over });
  while (h.level < level) {
    h.xp = LEVEL_XP[h.level + 1];
    const n = levelNeeds(h), main = { fighter: 'str', rogue: 'dex', cleric: 'wis', wizard: 'int' }[cls] as 'str';
    if (!canLevel(h)) throw new Error('cannot level');
    const list = spellList(cls === 'wizard' ? 'w' : 'c', 0).map((s) => s.id).filter((s) => !h.cantrips.includes(s));
    const book = [3, 2, 1].flatMap((l) => (l <= (n.level >= 5 ? 3 : n.level >= 3 ? 2 : 1) ? spellList('w', l) : [])).filter((s) => !h.book.includes(s.id)).sort((a, b) => Number(!!b.evocation) - Number(!!a.evocation));
    levelUp(h, { asi: n.asi ? [main, main] : undefined, cantrip: n.cantrip ? list[0] : undefined, expertise: n.scholar ? scholarSkills(h)[0] : undefined, spells: n.spells ? book.slice(0, n.spells).map((s) => s.id) : undefined });
    if (h.level !== n.level) throw new Error(`stuck at ${h.level}`);
    if (CANTRIPS[h.level] && h.cls !== 'fighter' && h.cls !== 'rogue') h.prepared = preparable(h).sort((a, b) => b.level - a.level || Number(['shield', 'mage-armor', 'magic-missile', 'cure-wounds', 'healing-word', 'guiding-bolt'].includes(b.id)) - Number(['shield', 'mage-armor', 'magic-missile', 'cure-wounds', 'healing-word', 'guiding-bolt'].includes(a.id))).slice(0, PREPARED[h.level]).map((s) => s.id);
  }
  h.hp = maxHp(h);
  return h;
}
export const foes = (...f: [string, number][]): FoeSpec[] => f.map(([id, count]) => ({ monster: monsterById(id)!, name: monsterById(id)!.name, count }));

/** A plain but sensible player: heals when low, uses what it has, hits the weakest foe. */
export function autoplay(c: Combat, rng: Rng): Combat {
  for (let guard = 0; !c.outcome && guard < 400; guard++) {
    const h = c.hero, low = h.hp <= maxHp(h) / 2, can = options(c).filter((o) => !o.blocked);
    const rank = (id: string, kind: string) => {
      const [v, a] = id.split(':');
      if (low && (v === 'second-wind' || v === 'drink')) return 100;
      if (low && (a === 'healing-word' || a === 'mass-healing-word') && v === 'cast') return 95;
      if (v === 'preserve') return 94;
      if (v === 'surge') return 90;
      if (v === 'aim') return 89;
      if (v === 'b-hide') return 88;
      if (a === 'mage-armor') return 87;
      if (a === 'spirit-guardians') return c.conc ? 0 : 80;
      if (a === 'spiritual-weapon' && c.conc) return 0;
      if (a === 'bless' && !c.conc && living(c).length > 1) return 60;
      if (a === 'spiritual-weapon' || v === 'spectral') return 86;
      if (v === 'cast') { const s = spellById(a); return s.effect.do === 'attack' || s.effect.do === 'missiles' || (s.effect.do === 'save' && s.effect.dmg) ? 50 + s.level * 5 + (s.effect.do === 'save' ? Math.min(living(c).length, s.effect.area) * 3 - 4 : 0) : 0; }
      if (kind === 'weapon') return 45;
      if (v === 'dash') return 40;
      if (v === 'breath' || v === 'spark') return 30;
      return 0;
    };
    const pick = can.map((o) => ({ o, r: rank(o.id, o.kind) + (o.kind === 'weapon' ? Number(/([+−]\d+) to hit, (\d*d\d+)/.exec(o.detail)?.[1].replace('−', '-') ?? 0) + (/2d6/.test(o.detail) ? 3 : 0) : 0) })).filter((x) => x.r > 0).sort((a, b) => b.r - a.r)[0]?.o;
    if (!pick) { c = endTurn(c, rng); continue; }
    const target = pick.targets?.map((id) => foeById(c, id)!).sort((a, b) => a.hp - b.hp)[0]?.id;
    const ways = pick.pay ?? ['free' as const];
    const next = act(c, pick.id, rng, target, ways[ways.length - 1]);
    if (next === c) throw new Error(`refused ${pick.id}`);
    c = next;
  }
  if (!c.outcome) throw new Error('fight never ended');
  return c;
}
export const fight = (h: Hero, specs: FoeSpec[], rng: Rng, dist: 0 | 1 | 2 = 1) => autoplay(startCombat(h, specs, { name: 'Test', dist, surprise: 'none', canFlee: true, cover: true }, rng), rng);
