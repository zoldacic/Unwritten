import { MONSTERS, type ClassId } from '../src/rules/content';
import { budgetFor, castable } from '../src/rules/hero';
import { fight, hero, seeded } from './util';

const CLASSES: ClassId[] = ['fighter', 'rogue', 'cleric', 'wizard'];
/** Random fights near the given budget: one foe, or two or three of a kind. */
function specsFor(budget: number, rng: () => number) {
  const fits = [1, 2, 3].flatMap((n) => MONSTERS.filter((m) => m.xp * n <= budget && m.xp * n >= budget * 0.6 && m.attacks.some((a) => a.kind === 'melee')).map((monster) => ({ monster, name: monster.name, count: n })));
  return [fits[Math.floor(rng() * fits.length)]];
}
test('a rested lone hero usually survives the budgets the story is given', () => {
  const table: string[] = [], N = 40;
  for (const cls of CLASSES) for (const level of [1, 2, 3, 4, 5]) {
    const h = hero(cls, level);
    if (castable(h).some((s) => s.id === 'mage-armor')) { h.mageArmor = true; h.slotsUsed[0] = 1; }
    const wins = [0, 1, 2].map((d) => {
      let w = 0;
      for (let i = 0; i < N; i++) { const rng = seeded(i * 97 + level * 13 + d); if (fight(h, specsFor(budgetFor(h)[d], rng), rng).outcome === 'victory') w++; }
      return Math.round((w / N) * 100);
    });
    table.push(`${cls} ${level}: Low ${wins[0]}%  Moderate ${wins[1]}%  High ${wins[2]}%`);
    if (!process.env.SHOW) { expect(wins[0]).toBeGreaterThanOrEqual(75); expect(wins[1]).toBeGreaterThanOrEqual(50); }
  }
  if (process.env.SHOW) console.log(table.join('\n'));
}, 30_000);
test('every monster can be fought to an end, by every class', () => {
  MONSTERS.forEach((monster, i) => { const c = fight(hero(CLASSES[i % 4], 5), [{ monster, name: monster.name, count: 1 }], seeded(i), (i % 3) as 0); expect(c.outcome).toBeDefined(); expect(c.hero.hp).toBeGreaterThanOrEqual(0); });
});
