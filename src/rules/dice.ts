// Every die in the game is rolled here, never by Claude.
export type Rng = () => number;
/** 0 ≤ n < 1 from the browser's cryptographic generator. */
export const fairRng: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export const die = (sides: number, rng: Rng) => 1 + Math.floor(rng() * sides);
export const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

export interface Rolled { total: number; dice: number[]; bonus: number; text: string }

/** Rolls "2d6+3", "1d8", "4" or "2d4+1d6+2". `times` doubles the dice on a critical hit; `map` adjusts each die. */
export function roll(expr: string, rng: Rng, times = 1, map: (n: number) => number = (n) => n): Rolled {
  const dice: number[] = [];
  let bonus = 0;
  for (const m of expr.replace(/\s/g, '').matchAll(/([+-]?)(\d*)d(\d+)|([+-]?\d+)/g)) {
    if (m[3]) {
      const count = Math.min(40, Number(m[2] || 1)) * times;
      for (let i = 0; i < count; i++) dice.push((m[1] === '-' ? -1 : 1) * map(die(Number(m[3]), rng)));
    } else bonus += Number(m[4]);
  }
  return { total: Math.max(0, sum(dice) + bonus), dice, bonus, text: expr };
}

export const isDice = (s: string) => /^\s*\d{0,2}(d(4|6|8|10|12|20))?(\s*[+-]\s*\d{1,2})?\s*$/.test(s) && /\d/.test(s);
/** The most `expr` can roll. */
export const maxOf = (expr: string) => roll(expr, () => 0.999999).total;

export interface D20 { natural: number; dice: number[]; mode: Mode }
export type Mode = 'normal' | 'advantage' | 'disadvantage';
/** Any number of sources of either kind cancel out. */
export const modeOf = (adv: boolean, dis: boolean): Mode => (adv === dis ? 'normal' : adv ? 'advantage' : 'disadvantage');

/** A d20 test's die. `lucky` is the Halfling's reroll of a 1. */
export function d20(rng: Rng, mode: Mode = 'normal', lucky = false): D20 {
  const one = () => { const n = die(20, rng); return n === 1 && lucky ? die(20, rng) : n; };
  const dice = mode === 'normal' ? [one()] : [one(), one()];
  return { natural: mode === 'disadvantage' ? Math.min(...dice) : Math.max(...dice), dice, mode };
}
