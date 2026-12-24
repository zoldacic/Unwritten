import { fairRng, roll } from '../rules/dice';
import { attackStats, wieldNote } from '../rules/combat';
import { armorClass, equipProblem, heal, maxHp, removeItem, toggleEquip, type Item } from '../rules/hero';
import type { Game } from '../story/game';
import type { Update } from './Play';

export function PackView({ game, update, busy }: { game: Game; update: Update; busy: boolean }) {
  const h = game.combat?.hero ?? game.hero, free = !busy && !game.pending && !game.over;
  const drink = (i: Item) => update((g) => { const n = heal(g.hero, roll(i.heals!, fairRng).total); removeItem(g.hero, i.name, 1); g.since.push(`${g.hero.name} drank a ${i.name} and regained ${n} Hit Points.`); });
  const groups: [string, Item[]][] = [
    ['Worn', h.items.filter((i) => i.armor || i.shield || i.worn)], ['Weapons', h.items.filter((i) => i.weapon).sort((a, b) => attackStats(h, b).bonus - attackStats(h, a).bonus)], ['Potions', h.items.filter((i) => i.heals || /potion/i.test(i.name))],
    ['Everything else', h.items.filter((i) => !i.armor && !i.shield && !i.worn && !i.weapon && !i.heals && !/potion/i.test(i.name))],
  ];
  return (
    <div className="sheet pack">
      <header><h1>Pack</h1><p>{h.gold} gold pieces. Armor Class {armorClass(h)}.</p></header>
      {groups.filter(([, of]) => of.length).map(([name, of]) => <section key={name}><h2>{name}</h2><ul className="items">{of.map((i) => {
        const why = !i.equipped && equipProblem(h, i), wearable = i.armor || i.shield || i.worn;
        return <li key={i.id} className={i.equipped ? 'on' : ''}><div><strong>{i.name}{i.qty > 1 && <span> ×{i.qty}</span>}</strong>{wieldNote(h, i) && <small>{wieldNote(h, i)}</small>}{i.note && <p>{i.note}</p>}{why && <small className="lacks">{why}</small>}</div>
          {wearable && <button disabled={!free || !!why} onClick={() => update((g) => { toggleEquip(g.hero, i.id); })}>{i.equipped ? 'Take off' : 'Put on'}</button>}{i.heals && <button disabled={!free || h.hp >= maxHp(h)} onClick={() => drink(i)}>Drink</button>}</li>;
      })}</ul></section>)}
      {busy && <p className="quiet">You can’t rummage now.</p>}
    </div>
  );
}
