// Rules content from the System Reference Document 5.2.1 (CC-BY-4.0), levels 1-5.
import bestiary from './bestiary.json';

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type Ability = (typeof ABILITIES)[number];
export const ABILITY_NAME: Record<Ability, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };

export const SKILLS = {
  acrobatics: 'dex', 'animal-handling': 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int', insight: 'wis',
  intimidation: 'cha', investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha',
  religion: 'int', 'sleight-of-hand': 'dex', stealth: 'dex', survival: 'wis',
} as const satisfies Record<string, Ability>;
export type Skill = keyof typeof SKILLS;
export const SKILL_IDS = Object.keys(SKILLS) as Skill[];
export const title = (id: string) => id.split(/[-_ ]/).map((w) => (w === 'of' ? w : w[0]?.toUpperCase() + w.slice(1))).join(' ');

export type DamageType = string;

// ---- Weapons and armor ----
export interface Weapon {
  id: string; martial?: boolean; dmg: string; type: DamageType; mastery: string; cost: number;
  kind: 'melee' | 'ranged'; thrown?: boolean; finesse?: boolean; light?: boolean; heavy?: boolean; twoHanded?: boolean; versatile?: string; ammo?: string;
}
const W = (id: string, dmg: string, type: string, mastery: string, cost: number, props = ''): Weapon => {
  const has = (p: string) => props.split(' ').includes(p) || undefined;
  return {
    id, dmg, type, mastery, cost, kind: has('ranged') ? 'ranged' : 'melee', martial: has('martial'), thrown: has('thrown'), finesse: has('finesse'),
    light: has('light'), heavy: has('heavy'), twoHanded: has('2h'), versatile: /v(\d*d\d+)/.exec(props)?.[1], ammo: /ammo:(\w+)/.exec(props)?.[1],
  };
};
const B = 'bludgeoning', P = 'piercing', S = 'slashing';
export const WEAPONS: Weapon[] = [
  W('club', '1d4', B, 'slow', 0, 'light'), W('dagger', '1d4', P, 'nick', 2, 'finesse light thrown'), W('greatclub', '1d8', B, 'push', 0, '2h'),
  W('handaxe', '1d6', S, 'vex', 5, 'light thrown'), W('javelin', '1d6', P, 'slow', 1, 'thrown'), W('light-hammer', '1d4', B, 'nick', 2, 'light thrown'),
  W('mace', '1d6', B, 'sap', 5), W('quarterstaff', '1d6', B, 'topple', 0, 'v1d8'), W('sickle', '1d4', S, 'nick', 1, 'light'), W('spear', '1d6', P, 'sap', 1, 'thrown v1d8'),
  W('light-crossbow', '1d8', P, 'slow', 25, 'ranged 2h ammo:bolts'), W('shortbow', '1d6', P, 'vex', 25, 'ranged 2h ammo:arrows'), W('sling', '1d4', B, 'slow', 0, 'ranged ammo:bullets'),
  W('battleaxe', '1d8', S, 'topple', 10, 'martial v1d10'), W('flail', '1d8', B, 'sap', 10, 'martial'), W('glaive', '1d10', S, 'graze', 20, 'martial heavy 2h'),
  W('greataxe', '1d12', S, 'cleave', 30, 'martial heavy 2h'), W('greatsword', '2d6', S, 'graze', 50, 'martial heavy 2h'), W('halberd', '1d10', S, 'cleave', 20, 'martial heavy 2h'),
  W('longsword', '1d8', S, 'sap', 15, 'martial v1d10'), W('maul', '2d6', B, 'topple', 10, 'martial heavy 2h'), W('morningstar', '1d8', P, 'sap', 15, 'martial'),
  W('pike', '1d10', P, 'push', 5, 'martial heavy 2h'), W('rapier', '1d8', P, 'vex', 25, 'martial finesse'), W('scimitar', '1d6', S, 'nick', 25, 'martial finesse light'),
  W('shortsword', '1d6', P, 'vex', 10, 'martial finesse light'), W('trident', '1d8', P, 'topple', 5, 'martial thrown v1d10'), W('warhammer', '1d8', B, 'push', 15, 'martial v1d10'),
  W('war-pick', '1d8', P, 'sap', 5, 'martial v1d10'), W('whip', '1d4', S, 'slow', 2, 'martial finesse'),
  W('hand-crossbow', '1d6', P, 'vex', 75, 'martial ranged light ammo:bolts'), W('heavy-crossbow', '1d10', P, 'push', 50, 'martial ranged heavy 2h ammo:bolts'), W('longbow', '1d8', P, 'slow', 50, 'martial ranged heavy 2h ammo:arrows'),
];
export const weaponById = (id: string) => WEAPONS.find((w) => w.id === id);
export const MASTERY: Record<string, string> = {
  cleave: 'On a melee hit, make a second attack against another foe within reach (no ability modifier to its damage).', graze: 'On a miss, still deal damage equal to your ability modifier.',
  nick: 'The extra attack with a second Light weapon doesn’t cost your Bonus Action.', push: 'On a hit, shove the foe out of reach.', sap: 'On a hit, the foe has Disadvantage on its next attack.',
  slow: 'On a hit, the foe’s Speed drops by 10 feet.', topple: 'On a hit, the foe makes a Constitution save or falls Prone.', vex: 'On a hit, you have Advantage on your next attack against that foe.',
};

export interface Armor { id: string; kind: 'light' | 'medium' | 'heavy'; ac: number; str?: number; noisy?: boolean; cost: number }
export const ARMOR: Armor[] = [
  { id: 'padded', kind: 'light', ac: 11, noisy: true, cost: 5 }, { id: 'leather', kind: 'light', ac: 11, cost: 10 }, { id: 'studded-leather', kind: 'light', ac: 12, cost: 45 },
  { id: 'hide', kind: 'medium', ac: 12, cost: 10 }, { id: 'chain-shirt', kind: 'medium', ac: 13, cost: 50 }, { id: 'scale-mail', kind: 'medium', ac: 14, noisy: true, cost: 50 },
  { id: 'breastplate', kind: 'medium', ac: 14, cost: 400 }, { id: 'half-plate', kind: 'medium', ac: 15, noisy: true, cost: 750 },
  { id: 'ring-mail', kind: 'heavy', ac: 14, noisy: true, cost: 30 }, { id: 'chain-mail', kind: 'heavy', ac: 16, str: 13, noisy: true, cost: 75 },
  { id: 'splint', kind: 'heavy', ac: 17, str: 15, noisy: true, cost: 200 }, { id: 'plate', kind: 'heavy', ac: 18, str: 15, noisy: true, cost: 1500 },
];
export const armorById = (id: string) => ARMOR.find((a) => a.id === id);

// ---- Spells ----
export type SpellEffect =
  | { do: 'attack'; dmg: string; type: string; melee?: boolean; rays?: number; up?: string; rider?: 'slow' | 'no-reaction' | 'poisoned' | 'guided'; splash?: string; after?: string }
  | { do: 'save'; save: Ability; dmg?: string; type?: string; half?: boolean; area: number; near?: boolean; up?: string; cond?: FoeCondition; only?: string; push?: boolean; everyTurn?: boolean }
  | { do: 'missiles'; count: number }
  | { do: 'heal'; dmg: string; up: string }
  | { do: 'self'; what: 'mage-armor' | 'false-life' | 'bless' | 'shield-of-faith' | 'blur' | 'mirror-image' | 'invisibility' | 'aid' | 'warding' | 'spirit-guardians' | 'spiritual-weapon' | 'misty-step' | 'sanctuary' }
  | { do: 'react' }
  | { do: 'story' };
export type FoeCondition = 'prone' | 'poisoned' | 'restrained' | 'paralyzed' | 'incapacitated' | 'asleep' | 'frightened' | 'baned' | 'outlined' | 'commanded' | 'blinded';
export interface Spell { id: string; name: string; level: number; lists: string; time: 'action' | 'bonus' | 'reaction' | 'long'; conc?: boolean; text: string; effect: SpellEffect; evocation?: boolean }
type Opt = { time?: Spell['time']; conc?: boolean; evo?: boolean };
const X = (id: string, level: number, lists: string, text: string, effect: SpellEffect = { do: 'story' }, o: Opt = {}): Spell =>
  ({ id, name: title(id).replace('Melfs ', '').replace(' And ', ' and ').replace(' From ', ' from ').replace(' With ', ' with '), level, lists, text, effect, time: o.time ?? 'action', conc: o.conc, evocation: o.evo });
/** lists: w = Wizard, c = Cleric, - = only from a species. */
export const SPELLS: Spell[] = [
  X('fire-bolt', 0, 'w', 'Ranged spell attack for Fire damage.', { do: 'attack', dmg: '1d10', type: 'fire' }, { evo: true }),
  X('ray-of-frost', 0, 'w', 'Ranged spell attack for Cold damage; slows the target.', { do: 'attack', dmg: '1d8', type: 'cold', rider: 'slow' }, { evo: true }),
  X('shocking-grasp', 0, 'w', 'Melee spell attack for Lightning damage; the target can’t make Opportunity Attacks.', { do: 'attack', dmg: '1d8', type: 'lightning', melee: true, rider: 'no-reaction' }, { evo: true }),
  X('chill-touch', 0, 'w', 'Melee spell attack for Necrotic damage.', { do: 'attack', dmg: '1d10', type: 'necrotic', melee: true }),
  X('poison-spray', 0, 'w', 'Ranged spell attack for Poison damage.', { do: 'attack', dmg: '1d12', type: 'poison' }),
  X('acid-splash', 0, 'w', 'Two foes close together make a Dexterity save or take Acid damage.', { do: 'save', save: 'dex', dmg: '1d6', type: 'acid', area: 2 }, { evo: true }),
  X('light', 0, 'wc', 'An object sheds bright light for an hour.'), X('mage-hand', 0, 'w', 'A spectral hand moves small objects up to 30 feet away.'),
  X('minor-illusion', 0, 'w', 'A sound or a still image that lasts a minute.'), X('prestidigitation', 0, 'w', 'Small magical tricks: sparks, smells, warmth, marks.'),
  X('message', 0, 'w', 'Whisper to someone up to 120 feet away and hear the reply.'), X('mending', 0, 'wc', 'Repairs a single break or tear.'),
  X('dancing-lights', 0, 'w', 'Up to four floating lights.', undefined, { conc: true }), X('druidcraft', 0, '-', 'Tiny effects of nature: a bloom, a breeze, tomorrow’s weather.'),
  X('sacred-flame', 0, 'c', 'The target makes a Dexterity save or takes Radiant damage.', { do: 'save', save: 'dex', dmg: '1d8', type: 'radiant', area: 1 }, { evo: true }),
  X('guidance', 0, 'c', 'Adds 1d4 to your ability checks outside combat (applied automatically).', undefined, { conc: true }),
  X('spare-the-dying', 0, 'c', 'Stabilizes a dying creature.'), X('thaumaturgy', 0, 'c', 'Minor wonders: a booming voice, trembling ground, flickering flames.'),

  X('magic-missile', 1, 'w', 'Three darts hit without a roll for 1d4+1 Force each; one more dart per higher slot level.', { do: 'missiles', count: 3 }, { evo: true }),
  X('burning-hands', 1, 'w', 'Foes in reach make a Dexterity save against 3d6 Fire, half on a success.', { do: 'save', save: 'dex', dmg: '3d6', type: 'fire', half: true, area: 3, near: true, up: '1d6' }, { evo: true }),
  X('thunderwave', 1, 'w', 'Foes in reach make a Constitution save against 2d8 Thunder (half on a success); those who fail are pushed away.', { do: 'save', save: 'con', dmg: '2d8', type: 'thunder', half: true, area: 3, near: true, up: '1d8', push: true }, { evo: true }),
  X('sleep', 1, 'w', 'Foes close together make a Wisdom save or are Incapacitated, then fall asleep on a second failure.', { do: 'save', save: 'wis', area: 2, cond: 'incapacitated' }, { conc: true }),
  X('shield', 1, 'w', 'Reaction when an attack would hit: +5 AC until your next turn.', { do: 'react' }, { time: 'reaction' }),
  X('mage-armor', 1, 'w', 'While you wear no armor your AC becomes 13 + Dexterity until your next Long Rest.', { do: 'self', what: 'mage-armor' }),
  X('chromatic-orb', 1, 'w', 'Ranged spell attack for 3d8 damage of a type the target doesn’t resist.', { do: 'attack', dmg: '3d8', type: 'chromatic', up: '1d8' }, { evo: true }),
  X('ray-of-sickness', 1, 'w', 'Ranged spell attack for 2d8 Poison; the target is Poisoned until the end of your next turn.', { do: 'attack', dmg: '2d8', type: 'poison', up: '1d8', rider: 'poisoned' }),
  X('ice-knife', 1, 'w', 'Ranged spell attack for 1d10 Piercing, then a burst of 2d6 Cold (Dexterity save) on the target and one beside it.', { do: 'attack', dmg: '1d10', type: 'piercing', splash: '2d6' }),
  X('false-life', 1, 'w', 'Gain 2d4+4 Temporary Hit Points, +5 per higher slot level.', { do: 'self', what: 'false-life' }),
  X('hideous-laughter', 1, 'w', 'One foe makes a Wisdom save or falls Prone, Incapacitated with laughter.', { do: 'save', save: 'wis', area: 1, cond: 'incapacitated' }, { conc: true }),
  X('charm-person', 1, 'w', 'A humanoid makes a Wisdom save or regards you as a friend for an hour.'), X('comprehend-languages', 1, 'w', 'Understand any language you hear or read for an hour.'),
  X('detect-magic', 1, 'wc', 'Sense magic within 30 feet and its school.', undefined, { conc: true }), X('disguise-self', 1, 'w', 'Change how you look for an hour.'),
  X('feather-fall', 1, 'w', 'Fall slowly and safely.', undefined, { time: 'reaction' }), X('fog-cloud', 1, 'w', 'A 20-foot sphere of thick fog.', undefined, { conc: true }),
  X('cure-wounds', 1, 'c', 'Heal 2d8 + your spellcasting modifier, 2d8 more per higher slot level.', { do: 'heal', dmg: '2d8', up: '2d8' }),
  X('healing-word', 1, 'c', 'Bonus Action: heal 2d4 + your spellcasting modifier, 2d4 more per higher slot level.', { do: 'heal', dmg: '2d4', up: '2d4' }, { time: 'bonus' }),
  X('guiding-bolt', 1, 'c', 'Ranged spell attack for 4d6 Radiant; the next attack against the target has Advantage.', { do: 'attack', dmg: '4d6', type: 'radiant', up: '1d6', rider: 'guided' }, { evo: true }),
  X('inflict-wounds', 1, 'c', 'A foe in reach makes a Constitution save against 2d10 Necrotic, half on a success.', { do: 'save', save: 'con', dmg: '2d10', type: 'necrotic', half: true, area: 1, near: true, up: '1d10' }),
  X('bless', 1, 'c', 'Add 1d4 to your attack rolls and saving throws.', { do: 'self', what: 'bless' }, { conc: true }),
  X('shield-of-faith', 1, 'c', 'Bonus Action: +2 AC.', { do: 'self', what: 'shield-of-faith' }, { time: 'bonus', conc: true }),
  X('bane', 1, 'c', 'Up to three foes make a Charisma save or subtract 1d4 from attacks and saves.', { do: 'save', save: 'cha', area: 3, cond: 'baned' }, { conc: true }),
  X('command', 1, 'c', 'One foe makes a Wisdom save or grovels: it falls Prone and loses its next turn.', { do: 'save', save: 'wis', area: 1, cond: 'commanded' }),
  X('sanctuary', 1, 'c', 'Bonus Action: foes must pass a Wisdom save to attack you, until you attack or cast at them.', { do: 'self', what: 'sanctuary' }, { time: 'bonus' }),
  X('protection-from-evil-and-good', 1, 'wc', 'Aberrations, Celestials, Elementals, Fey, Fiends and Undead have Disadvantage on attacks against you.', { do: 'self', what: 'warding' }, { conc: true }),
  X('faerie-fire', 1, '-', 'Foes make a Dexterity save or are outlined: attacks against them have Advantage.', { do: 'save', save: 'dex', area: 4, cond: 'outlined' }, { conc: true }),
  X('hellish-rebuke', 1, '-', 'Reaction when damaged: the attacker makes a Dexterity save against 2d10 Fire, half on a success.', { do: 'react' }, { time: 'reaction' }),
  X('speak-with-animals', 1, '-', 'Talk with beasts for 10 minutes.'), X('longstrider', 1, 'w', 'Your Speed increases by 10 feet for an hour.'),

  X('scorching-ray', 2, 'w', 'Three rays, each a ranged spell attack for 2d6 Fire; one more ray per higher slot level.', { do: 'attack', dmg: '2d6', type: 'fire', rays: 3 }, { evo: true }),
  X('shatter', 2, 'w', 'Foes close together make a Constitution save against 3d8 Thunder, half on a success.', { do: 'save', save: 'con', dmg: '3d8', type: 'thunder', half: true, area: 3, up: '1d8' }, { evo: true }),
  X('acid-arrow', 2, 'w', 'Ranged spell attack for 4d4 Acid and 2d4 more at the end of its next turn; half the first damage on a miss.', { do: 'attack', dmg: '4d4', type: 'acid', up: '1d4', after: '2d4' }, { evo: true }),
  X('hold-person', 2, 'wc', 'A humanoid makes a Wisdom save or is Paralyzed: your attacks have Advantage and hits in reach are critical.', { do: 'save', save: 'wis', area: 1, cond: 'paralyzed', only: 'humanoid' }, { conc: true }),
  X('misty-step', 2, 'w', 'Bonus Action: teleport 30 feet, out of every foe’s reach.', { do: 'self', what: 'misty-step' }, { time: 'bonus' }),
  X('mirror-image', 2, 'w', 'Three duplicates soak up hits meant for you.', { do: 'self', what: 'mirror-image' }), X('blur', 2, 'w', 'Attacks against you have Disadvantage.', { do: 'self', what: 'blur' }, { conc: true }),
  X('invisibility', 2, 'w', 'Unseen until you attack or cast a spell.', { do: 'self', what: 'invisibility' }, { conc: true }),
  X('detect-thoughts', 2, 'w', 'Read surface thoughts nearby.', undefined, { conc: true }), X('knock', 2, 'w', 'Opens a lock, loudly.'), X('levitate', 2, 'w', 'A creature or object rises into the air.', undefined, { conc: true }),
  X('suggestion', 2, 'w', 'A creature makes a Wisdom save or follows a reasonable-sounding suggestion.', undefined, { conc: true }), X('darkness', 2, 'w', 'A 15-foot sphere of magical darkness.', undefined, { conc: true }),
  X('spiritual-weapon', 2, 'c', 'Bonus Action: a spectral weapon strikes for 1d8 + modifier Force, now and as a Bonus Action each turn.', { do: 'self', what: 'spiritual-weapon' }, { time: 'bonus', conc: true, evo: true }),
  X('aid', 2, 'c', 'Your Hit Points and maximum rise by 5 (+5 per higher slot level) until your next Long Rest.', { do: 'self', what: 'aid' }), X('lesser-restoration', 2, 'c', 'Ends Blinded, Deafened, Paralyzed or Poisoned.', undefined, { time: 'bonus' }),
  X('prayer-of-healing', 2, 'c', 'Ten minutes of prayer: heal 2d8 (+1d8 per higher slot level) with the benefits of a Short Rest. Not in combat.', { do: 'heal', dmg: '2d8', up: '1d8' }, { time: 'long' }),
  X('augury', 2, 'wc', 'Ask for an omen about a course of action.', undefined, { time: 'long' }), X('silence', 2, 'c', 'No sound in a 20-foot sphere.', undefined, { conc: true }), X('zone-of-truth', 2, 'c', 'No one in the area can tell a deliberate lie.'),
  X('pass-without-trace', 2, '-', '+10 to Stealth for an hour (tell the story when you use it).', undefined, { conc: true }),

  X('fireball', 3, 'w', 'Every foe makes a Dexterity save against 8d6 Fire, half on a success.', { do: 'save', save: 'dex', dmg: '8d6', type: 'fire', half: true, area: 9, up: '1d6' }, { evo: true }),
  X('lightning-bolt', 3, 'w', 'Foes in a line make a Dexterity save against 8d6 Lightning, half on a success.', { do: 'save', save: 'dex', dmg: '8d6', type: 'lightning', half: true, area: 4, up: '1d6' }, { evo: true }),
  X('fly', 3, 'w', 'Fly 60 feet a turn for ten minutes.', undefined, { conc: true }), X('dispel-magic', 3, 'wc', 'Ends spells on a target.'), X('tongues', 3, 'wc', 'Understand and be understood in any language.'),
  X('spirit-guardians', 3, 'c', 'Spirits circle you: foes in reach make a Wisdom save against 3d8 Radiant at the end of their turns, half on a success.', { do: 'self', what: 'spirit-guardians' }, { conc: true }),
  X('mass-healing-word', 3, 'c', 'Bonus Action: heal 2d4 + your spellcasting modifier, 1d4 more per higher slot level.', { do: 'heal', dmg: '2d4', up: '1d4' }, { time: 'bonus' }),
  X('revivify', 3, 'c', 'Returns someone who died within the last minute to life.'), X('speak-with-dead', 3, 'c', 'Ask a corpse five questions.'), X('daylight', 3, 'c', 'Bright sunlight in a 60-foot sphere.'),
];
export const spellById = (id: string) => SPELLS.find((s) => s.id === id)!;
export const spellList = (list: 'w' | 'c', level: number) => SPELLS.filter((s) => s.level === level && s.lists.includes(list));

// ---- Classes ----
export type ClassId = 'fighter' | 'rogue' | 'cleric' | 'wizard';
export interface KitItem { name: string; qty?: number; equip?: boolean }
export interface ClassDef {
  id: ClassId; name: string; blurb: string; hitDie: number; saves: Ability[]; pickSkills: number; skills: Skill[]; scores: number[]; kits: { label: string; gold: number; items: KitItem[] }[];
  armor: string[]; subclass: string; list?: 'w' | 'c'; cast?: Ability; masteries: number; features: Record<number, [string, string][]>;
}
const FIGHTER_PACK: KitItem[] = [{ name: 'Dungeoneer’s Pack' }];
export const CLASSES: ClassDef[] = [
  {
    id: 'fighter', name: 'Fighter', blurb: 'Steel, stamina and more attacks than anyone else.', hitDie: 10, saves: ['str', 'con'], pickSkills: 2, masteries: 3,
    skills: ['acrobatics', 'animal-handling', 'athletics', 'history', 'insight', 'intimidation', 'persuasion', 'perception', 'survival'], scores: [15, 14, 13, 8, 10, 12],
    armor: ['light', 'medium', 'heavy', 'shield'], subclass: 'Champion',
    kits: [
      { label: 'Heavy arms: chain mail, greatsword, flail, javelins', gold: 4, items: [{ name: 'Chain Mail', equip: true }, { name: 'Greatsword' }, { name: 'Flail' }, { name: 'Javelin', qty: 8 }, ...FIGHTER_PACK] },
      { label: 'Light arms: studded leather, scimitar, shortsword, longbow', gold: 11, items: [{ name: 'Studded Leather', equip: true }, { name: 'Scimitar' }, { name: 'Shortsword' }, { name: 'Longbow' }, { name: 'Arrows', qty: 20 }, ...FIGHTER_PACK] },
    ],
    features: {
      1: [['Fighting Style', 'A style of your choice.'], ['Second Wind', 'Bonus Action: regain 1d10 + your level. Two uses; one returns on a Short Rest, all on a Long Rest.'], ['Weapon Mastery', 'Use the mastery property of three kinds of weapon.']],
      2: [['Action Surge', 'Take one more action on your turn, once per Short or Long Rest.'], ['Tactical Mind', 'After failing an ability check, spend a Second Wind to add 1d10. It isn’t spent if you still fail.']],
      3: [['Improved Critical', 'You score a Critical Hit on a 19 or 20.'], ['Remarkable Athlete', 'Advantage on Initiative and Athletics.']],
      4: [['Ability Score Improvement', '+2 to one ability or +1 to two. A third Second Wind and a fourth mastery.']],
      5: [['Extra Attack', 'Attack twice when you take the Attack action.'], ['Tactical Shift', 'Second Wind also lets you slip out of reach without provoking attacks.']],
    },
  },
  {
    id: 'rogue', name: 'Rogue', blurb: 'Skills for every lock and lie, and a knife where it hurts.', hitDie: 8, saves: ['dex', 'int'], pickSkills: 4, masteries: 2,
    skills: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'persuasion', 'sleight-of-hand', 'stealth'], scores: [12, 15, 13, 14, 10, 8],
    armor: ['light'], subclass: 'Thief',
    kits: [{ label: 'Leather, two daggers, shortsword, shortbow, thieves’ tools', gold: 8, items: [{ name: 'Leather Armor', equip: true }, { name: 'Shortsword' }, { name: 'Dagger', qty: 2 }, { name: 'Shortbow' }, { name: 'Arrows', qty: 20 }, { name: 'Thieves’ Tools' }, { name: 'Burglar’s Pack' }] }],
    features: {
      1: [['Expertise', 'Double your Proficiency Bonus in two skills.'], ['Sneak Attack', 'Once per turn, extra damage with a Finesse or Ranged weapon when you have Advantage.'], ['Weapon Mastery', 'Use the mastery property of two kinds of weapon.'], ['Thieves’ Cant', 'The secret speech and signs of rogues.']],
      2: [['Cunning Action', 'Dash, Disengage or Hide as a Bonus Action.']],
      3: [['Fast Hands', 'Pick pockets, locks and traps, or use an object, as a Bonus Action.'], ['Second-Story Work', 'Climb at full Speed and jump with Dexterity.'], ['Steady Aim', 'Bonus Action: Advantage on your next attack this turn.']],
      4: [['Ability Score Improvement', '+2 to one ability or +1 to two.']],
      5: [['Cunning Strike', 'Trade Sneak Attack dice to trip a foe or slip away.'], ['Uncanny Dodge', 'Reaction: halve the damage of an attack that hits you.']],
    },
  },
  {
    id: 'cleric', name: 'Cleric', blurb: 'Armor, faith, and the power to undo a wound.', hitDie: 8, saves: ['wis', 'cha'], pickSkills: 2, masteries: 0,
    skills: ['history', 'insight', 'medicine', 'persuasion', 'religion'], scores: [14, 8, 13, 10, 15, 12], armor: ['light', 'medium', 'shield'], subclass: 'Life Domain', list: 'c', cast: 'wis',
    kits: [{ label: 'Chain shirt, shield, mace, holy symbol', gold: 7, items: [{ name: 'Chain Shirt', equip: true }, { name: 'Shield', equip: true }, { name: 'Mace' }, { name: 'Holy Symbol' }, { name: 'Priest’s Pack' }] }],
    features: {
      1: [['Spellcasting', 'Wisdom is your spellcasting ability. Prepare from the whole Cleric list on a Long Rest.'], ['Divine Order', 'Protector or Thaumaturge.']],
      2: [['Channel Divinity', 'Divine Spark or Turn Undead. Two uses; one returns on a Short Rest, all on a Long Rest.']],
      3: [['Disciple of Life', 'Your healing spells restore 2 + the slot’s level more.'], ['Preserve Life', 'Channel Divinity: while Bloodied, regain up to 5 × your level, to at most half your maximum.'], ['Life Domain Spells', 'Aid, Bless, Cure Wounds and Lesser Restoration are always prepared.']],
      4: [['Ability Score Improvement', '+2 to one ability or +1 to two.']],
      5: [['Sear Undead', 'Turn Undead also deals d8s of Radiant damage equal to your Wisdom modifier.']],
    },
  },
  {
    id: 'wizard', name: 'Wizard', blurb: 'Fragile, clever, and holding a fireball.', hitDie: 6, saves: ['int', 'wis'], pickSkills: 2, masteries: 0,
    skills: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'nature', 'religion'], scores: [8, 12, 13, 15, 14, 10], armor: [], subclass: 'Evoker', list: 'w', cast: 'int',
    kits: [{ label: 'Quarterstaff, two daggers, spellbook', gold: 5, items: [{ name: 'Quarterstaff' }, { name: 'Dagger', qty: 2 }, { name: 'Robe' }, { name: 'Spellbook' }, { name: 'Scholar’s Pack' }] }],
    features: {
      1: [['Spellcasting', 'Intelligence is your spellcasting ability. Prepare from your spellbook on a Long Rest.'], ['Arcane Recovery', 'Once per Long Rest, a Short Rest restores slots with levels totalling half your level, rounded up.']],
      2: [['Scholar', 'Expertise in one field of study.']],
      3: [['Evocation Savant', 'Two extra Evocation spells in your spellbook.'], ['Potent Cantrip', 'Damaging cantrips deal half damage even on a miss or a successful save.']],
      4: [['Ability Score Improvement', '+2 to one ability or +1 to two.']],
      5: [['Memorize Spell', 'After a Short Rest you can change one prepared spell.']],
    },
  },
];
export const classById = (id: ClassId) => CLASSES.find((c) => c.id === id)!;
export const STYLES: Record<string, string> = {
  archery: '+2 to attack rolls with Ranged weapons.', defense: '+1 AC while wearing armor.',
  'great-weapon-fighting': 'Damage dice of 1 or 2 count as 3 with a melee weapon in two hands.', 'two-weapon-fighting': 'Add your ability modifier to the extra attack with a Light weapon.',
};
/** Slots by hero level, then spell level 1-3. */
export const SLOTS = [[0, 0, 0], [2, 0, 0], [3, 0, 0], [4, 2, 0], [4, 3, 0], [4, 3, 2]];
export const PREPARED = [0, 4, 5, 6, 7, 9];
export const CANTRIPS = [0, 3, 3, 3, 4, 4];
export const LEVEL_XP = [0, 0, 300, 900, 2700, 6500];
export const MAX_LEVEL = 5;
/** XP budget per character for a Low, Moderate and High difficulty encounter. */
export const BUDGET = [[0, 0, 0], [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100]];

// ---- Species and backgrounds ----
export interface SpeciesDef { id: string; name: string; blurb: string; speed: number; traits: [string, string][]; options?: { label: string; picks: { id: string; name: string; text: string }[] } }
export const DRAGONS: Record<string, string> = { black: 'acid', blue: 'lightning', brass: 'fire', bronze: 'lightning', copper: 'acid', gold: 'fire', green: 'poison', red: 'fire', silver: 'cold', white: 'cold' };
export const SPECIES: SpeciesDef[] = [
  { id: 'human', name: 'Human', blurb: 'Adaptable and inspired', speed: 30, traits: [['Resourceful', 'Heroic Inspiration after every Long Rest.'], ['Skillful', 'One more skill.'], ['Versatile', 'One more Origin feat.']] },
  { id: 'dwarf', name: 'Dwarf', blurb: 'Hard to poison, harder to kill', speed: 30, traits: [['Darkvision', '120 feet.'], ['Dwarven Resilience', 'Resistance to Poison; Advantage on saves against being Poisoned.'], ['Dwarven Toughness', '+1 Hit Point per level.'], ['Stonecunning', 'Feel movement through stone.']] },
  {
    id: 'elf', name: 'Elf', blurb: 'Old magic and keen senses', speed: 30, traits: [['Darkvision', '60 feet (Drow 120).'], ['Fey Ancestry', 'Advantage on saves against being Charmed.'], ['Keen Senses', 'Proficiency in Perception.'], ['Trance', 'Four hours of meditation instead of sleep.']],
    options: { label: 'Lineage', picks: [{ id: 'drow', name: 'Drow', text: 'Dancing Lights; Faerie Fire at 3, Darkness at 5.' }, { id: 'high', name: 'High Elf', text: 'Prestidigitation; Detect Magic at 3, Misty Step at 5.' }, { id: 'wood', name: 'Wood Elf', text: 'Speed 35, Druidcraft; Longstrider at 3, Pass without Trace at 5.' }] },
  },
  { id: 'halfling', name: 'Halfling', blurb: 'Small, brave and lucky', speed: 30, traits: [['Luck', 'Reroll any 1 on a d20 test.'], ['Brave', 'Advantage on saves against being Frightened.'], ['Halfling Nimbleness', 'Slip through larger creatures’ spaces.'], ['Naturally Stealthy', 'Hide behind larger creatures.']] },
  {
    id: 'dragonborn', name: 'Dragonborn', blurb: 'Scales and a breath weapon', speed: 30, traits: [['Breath Weapon', 'Replaces an attack: 1d10 (2d10 at 5), Dexterity save for half. Uses equal your Proficiency Bonus per Long Rest.'], ['Damage Resistance', 'To your ancestor’s damage type.'], ['Darkvision', '60 feet.']],
    options: { label: 'Ancestor', picks: Object.entries(DRAGONS).map(([id, t]) => ({ id, name: title(id), text: title(t) })) },
  },
  {
    id: 'gnome', name: 'Gnome', blurb: 'A mind that slips every snare', speed: 30, traits: [['Darkvision', '60 feet.'], ['Gnomish Cunning', 'Advantage on Intelligence, Wisdom and Charisma saves.']],
    options: { label: 'Lineage', picks: [{ id: 'forest', name: 'Forest Gnome', text: 'Minor Illusion and Speak with Animals.' }, { id: 'rock', name: 'Rock Gnome', text: 'Mending, Prestidigitation and clockwork devices.' }] },
  },
  {
    id: 'goliath', name: 'Goliath', blurb: 'A giant’s blood and a giant’s gift', speed: 35, traits: [['Giant Ancestry', 'A boon with uses equal to your Proficiency Bonus per Long Rest.'], ['Powerful Build', 'Carry more, and break free of grapples.']],
    options: { label: 'Boon', picks: [{ id: 'fire', name: 'Fire’s Burn', text: '+1d10 Fire on a hit.' }, { id: 'frost', name: 'Frost’s Chill', text: '+1d6 Cold and slowed on a hit.' }, { id: 'hill', name: 'Hill’s Tumble', text: 'Knock a foe Prone on a hit.' }, { id: 'stone', name: 'Stone’s Endurance', text: 'Reaction: reduce damage by 1d12 + Constitution.' }] },
  },
  { id: 'orc', name: 'Orc', blurb: 'Won’t stay down', speed: 30, traits: [['Relentless Endurance', 'Once per Long Rest, drop to 1 Hit Point instead of 0.'], ['Adrenaline Rush', 'Bonus Action: Dash and gain Temporary Hit Points equal to your Proficiency Bonus.'], ['Darkvision', '120 feet.']] },
  {
    id: 'tiefling', name: 'Tiefling', blurb: 'An infernal inheritance', speed: 30, traits: [['Darkvision', '60 feet.'], ['Otherworldly Presence', 'You know Thaumaturgy.']],
    options: { label: 'Legacy', picks: [{ id: 'infernal', name: 'Infernal', text: 'Resist Fire; Fire Bolt; Hellish Rebuke at 3, Darkness at 5.' }, { id: 'abyssal', name: 'Abyssal', text: 'Resist Poison; Poison Spray; Ray of Sickness at 3, Hold Person at 5.' }, { id: 'chthonic', name: 'Chthonic', text: 'Resist Necrotic; Chill Touch; False Life at 3.' }] },
  },
];
export const speciesById = (id: string) => SPECIES.find((s) => s.id === id)!;

export type Feat = 'alert' | 'savage-attacker' | 'magic-initiate-cleric' | 'magic-initiate-wizard' | 'skilled';
export const FEATS: Record<Feat, [string, string]> = {
  alert: ['Alert', 'Add your Proficiency Bonus to Initiative.'], 'savage-attacker': ['Savage Attacker', 'Once per turn, roll a weapon’s damage dice twice and use the better roll.'],
  'magic-initiate-cleric': ['Magic Initiate (Cleric)', 'Two Cleric cantrips and a level 1 spell, castable free once per Long Rest.'],
  'magic-initiate-wizard': ['Magic Initiate (Wizard)', 'Two Wizard cantrips and a level 1 spell, castable free once per Long Rest.'], skilled: ['Skilled', 'Proficiency in three more skills.'],
};
export interface BackgroundDef { id: string; name: string; blurb: string; abilities: [Ability, Ability, Ability]; feat: Feat; skills: Skill[]; gold: number; items: KitItem[] }
export const BACKGROUNDS: BackgroundDef[] = [
  { id: 'soldier', name: 'Soldier', blurb: 'You’ve marched, and you’ve buried friends.', abilities: ['str', 'dex', 'con'], feat: 'savage-attacker', skills: ['athletics', 'intimidation'], gold: 14, items: [{ name: 'Spear' }, { name: 'Shortbow' }, { name: 'Arrows', qty: 20 }, { name: 'Healer’s Kit' }, { name: 'Gaming Set' }, { name: 'Traveler’s Clothes' }] },
  { id: 'criminal', name: 'Criminal', blurb: 'You know which windows don’t latch.', abilities: ['dex', 'con', 'int'], feat: 'alert', skills: ['sleight-of-hand', 'stealth'], gold: 16, items: [{ name: 'Dagger', qty: 2 }, { name: 'Thieves’ Tools' }, { name: 'Crowbar' }, { name: 'Traveler’s Clothes' }] },
  { id: 'acolyte', name: 'Acolyte', blurb: 'You kept the lamps lit in a temple.', abilities: ['int', 'wis', 'cha'], feat: 'magic-initiate-cleric', skills: ['insight', 'religion'], gold: 8, items: [{ name: 'Holy Symbol' }, { name: 'Book of Prayers' }, { name: 'Calligrapher’s Supplies' }, { name: 'Robe' }] },
  { id: 'sage', name: 'Sage', blurb: 'You read the wrong book, or the right one.', abilities: ['con', 'int', 'wis'], feat: 'magic-initiate-wizard', skills: ['arcana', 'history'], gold: 8, items: [{ name: 'Quarterstaff' }, { name: 'Book of History' }, { name: 'Calligrapher’s Supplies' }, { name: 'Robe' }] },
];
export const backgroundById = (id: string) => BACKGROUNDS.find((b) => b.id === id)!;

// ---- Monsters ----
export interface MonsterAttack { id: string; name: string; kind: 'melee' | 'ranged' | 'melee-or-ranged'; hit: number; dmg: string; type: string; range?: number; dmg2?: string; type2?: string; cond?: string[]; save?: Ability; dc?: number; recharge?: number }
export interface MonsterPower { id: string; name: string; save: Ability; dc: number; dmg?: string; type?: string; half?: boolean; cond?: string[]; recharge?: number; perDay?: number }
export interface Monster {
  id: string; name: string; type: string; size: string; cr: number; xp: number; ac: number; hp: number; init: number; speed: number; saves: number[];
  attacks: MonsterAttack[]; powers?: MonsterPower[]; multi?: string[][]; traits?: string[]; resist?: string[]; immune?: string[]; vuln?: string[]; condImmune?: string[];
}
export const MONSTERS = bestiary as Monster[];
export const monsterById = (id: string) => MONSTERS.find((m) => m.id === id);
export const crText = (cr: number) => ({ 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' })[cr] ?? String(cr);
