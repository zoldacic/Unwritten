// The form every section takes. Claude fills it in; readSection checks it, because the story may be free but the rules aren't.
import { ABILITIES, SKILL_IDS, type Ability, type Skill } from '../rules/content';
import { isDice } from '../rules/dice';

export const PLACE_KINDS = ['settlement', 'building', 'road', 'forest', 'hills', 'mountain', 'water', 'swamp', 'ruin', 'cave', 'dungeon', 'room', 'shrine', 'camp', 'wasteland'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];
export const DIRECTIONS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export interface PlaceIn { id: string; name: string; kind: PlaceKind; area: string; from: string; direction: Direction; about: string }
export interface Choice { text: string; check?: { kind: Skill | Ability; dc: number }; needs?: string }
export interface Encounter { name: string; foes: { monster: string; name: string; count: number }[]; distance: 'near' | 'far'; surprise: 'none' | 'hero' | 'foes'; can_flee: boolean; cover: boolean }
export interface Hazard { name: string; damage: string; damage_type: string; save?: Ability; dc: number; half_on_save: boolean; poisons: boolean }
export interface SectionIn {
  title: string; prose: string; summary: string; gm_notes: string; adventure: string; chapter: string; place: PlaceIn; discovered: PlaceIn[];
  quests: { id: string; title: string; status: 'active' | 'done' | 'failed'; note: string }[]; people: { name: string; attitude: 'friendly' | 'neutral' | 'hostile' | 'unknown' | 'dead'; note: string }[];
  changes: { gold: number; gained: { name: string; qty: number; about: string }[]; lost: { name: string; qty: number }[]; heal: string; xp: 'none' | 'minor' | 'moderate' | 'major'; inspiration: boolean; cures_poison: boolean };
  hazard?: Hazard; encounter?: Encounter; rest: 'none' | 'short' | 'long'; choices: Choice[]; ending: 'none' | 'triumph' | 'bittersweet' | 'defeat';
}

type Json = Record<string, unknown>;
const str = { type: 'string' }, int = { type: 'integer' }, bool = { type: 'boolean' };
const oneOf = (...v: readonly string[]) => ({ type: 'string', enum: [...v] });
const list = (items: Json) => ({ type: 'array', items });
const obj = (properties: Record<string, Json>): Json => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const place = obj({ id: str, name: str, kind: oneOf(...PLACE_KINDS), area: str, from: str, direction: oneOf(...DIRECTIONS), about: str });

/** Every field is required ("none", "" or [] when there's nothing), which keeps the schema simple for the API to enforce. */
export const SECTION_SCHEMA = obj({
  title: str, prose: str, summary: str, gm_notes: str, adventure: str, chapter: str, place, discovered: list(place),
  quests: list(obj({ id: str, title: str, status: oneOf('active', 'done', 'failed'), note: str })),
  people: list(obj({ name: str, attitude: oneOf('friendly', 'neutral', 'hostile', 'unknown', 'dead'), note: str })),
  changes: obj({ gold: int, gained: list(obj({ name: str, qty: int, about: str })), lost: list(obj({ name: str, qty: int })), heal: str, xp: oneOf('none', 'minor', 'moderate', 'major'), inspiration: bool, cures_poison: bool }),
  hazard: obj({ name: str, damage: str, damage_type: str, save: oneOf('none', ...ABILITIES), dc: int, half_on_save: bool, poisons: bool }),
  encounter: obj({ name: str, foes: list(obj({ monster: str, name: str, count: int })), distance: oneOf('near', 'far'), surprise: oneOf('none', 'hero', 'foes'), can_flee: bool, cover: bool }),
  rest: oneOf('none', 'short', 'long'),
  choices: list(obj({ text: str, check: oneOf('none', ...SKILL_IDS, ...ABILITIES), dc: int, needs: str })),
  ending: oneOf('none', 'triumph', 'bittersweet', 'defeat'),
});

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const n = (v: unknown, lo: number, hi: number, or = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : or);
const one = <T extends string>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or);
const arr = (v: unknown, max: number): Json[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, max) : []);
const rec = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
export const slug = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

function readPlace(v: unknown): PlaceIn | undefined {
  const p = rec(v), name = s(p.name, 60);
  if (!name) return undefined;
  return { id: slug(s(p.id, 60)) || slug(name) || 'place', name, kind: one(p.kind, PLACE_KINDS, 'road'), area: s(p.area, 50) || 'The Wilds', from: slug(s(p.from, 60)), direction: one(p.direction, DIRECTIONS, 'east'), about: s(p.about, 300) };
}

/** Turns Claude's JSON into a section the game can use; throws if there's no story in it. */
export function readSection(raw: string): SectionIn {
  const j = rec(JSON.parse(raw)), prose = s(j.prose, 12000), here = readPlace(j.place);
  if (!prose || !here) throw new Error('The page came back blank.');
  const c = rec(j.changes), hz = rec(j.hazard), en = rec(j.encounter), foes = arr(en.foes, 4).map((f) => ({ monster: s(f.monster, 60), name: s(f.name, 50), count: n(f.count, 1, 6) })).filter((f) => f.monster || f.name);
  const damage = isDice(s(hz.damage, 12)) ? s(hz.damage, 12).replace(/\s/g, '') : '', save = one(hz.save, ['none', ...ABILITIES] as const, 'none');
  const ending = one(j.ending, ['none', 'triumph', 'bittersweet', 'defeat'] as const, 'none');
  const choices: Choice[] = arr(j.choices, 5).map((x) => {
    const kind = one(x.check, ['none', ...SKILL_IDS, ...ABILITIES] as const, 'none');
    return { text: s(x.text, 240), check: kind === 'none' ? undefined : { kind, dc: n(x.dc, 5, 25, 12) }, needs: s(x.needs, 60) || undefined };
  }).filter((x) => x.text);
  const encounter: Encounter | undefined = foes.length && ending === 'none' ? { name: s(en.name, 80) || foes[0].name, foes, distance: one(en.distance, ['near', 'far'] as const, 'near'), surprise: one(en.surprise, ['none', 'hero', 'foes'] as const, 'none'), can_flee: en.can_flee !== false, cover: en.cover === true } : undefined;
  if (ending === 'none' && !encounter && !choices.some((x) => !x.needs)) choices.push({ text: 'Press on.' });
  return {
    title: s(j.title, 90) || here.name, prose, summary: s(j.summary, 400), gm_notes: s(j.gm_notes, 1500), adventure: s(j.adventure, 90), chapter: s(j.chapter, 90), place: here,
    discovered: arr(j.discovered, 4).map(readPlace).filter((p): p is PlaceIn => !!p && p.id !== here.id),
    quests: arr(j.quests, 5).map((q) => ({ id: slug(s(q.id, 60)) || slug(s(q.title, 60)), title: s(q.title, 90), status: one(q.status, ['active', 'done', 'failed'] as const, 'active'), note: s(q.note, 300) })).filter((q) => q.title),
    people: arr(j.people, 5).map((p) => ({ name: s(p.name, 60), attitude: one(p.attitude, ['friendly', 'neutral', 'hostile', 'unknown', 'dead'] as const, 'unknown'), note: s(p.note, 300) })).filter((p) => p.name),
    changes: {
      gold: n(c.gold, -100000, 2000, 0), gained: arr(c.gained, 8).map((g) => ({ name: s(g.name, 60), qty: n(g.qty, 1, 99), about: s(g.about, 240) })).filter((g) => g.name),
      lost: arr(c.lost, 8).map((g) => ({ name: s(g.name, 60), qty: n(g.qty, 1, 99) })).filter((g) => g.name), heal: isDice(s(c.heal, 12)) ? s(c.heal, 12) : '', xp: one(c.xp, ['none', 'minor', 'moderate', 'major'] as const, 'none'), inspiration: c.inspiration === true, cures_poison: c.cures_poison === true,
    },
    hazard: damage || hz.poisons === true ? (s(hz.name, 80) ? { name: s(hz.name, 80), damage, damage_type: s(hz.damage_type, 20).toLowerCase(), save: save === 'none' ? undefined : save, dc: n(hz.dc, 5, 20, 12), half_on_save: hz.half_on_save === true, poisons: hz.poisons === true } : undefined) : undefined,
    encounter, rest: one(j.rest, ['none', 'short', 'long'] as const, 'none'), choices: encounter || ending !== 'none' ? [] : choices, ending,
  };
}

/** A string value read out of JSON that's still arriving, so the page can fill in as it's written. */
export function peek(raw: string, key: string): string {
  const m = new RegExp(`"${key}"\\s*:\\s*"`).exec(raw);
  if (!m) return '';
  let out = '';
  for (let i = m.index + m[0].length; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') break;
    if (ch !== '\\') { out += ch; continue; }
    const e = raw[++i];
    if (e === undefined) break;
    if (e === 'u') { const hex = raw.slice(i + 1, i + 5); if (hex.length < 4) break; out += String.fromCharCode(parseInt(hex, 16)); i += 4; } else out += { n: '\n', t: '\t', r: '', b: '', f: '' }[e] ?? e;
  }
  return out;
}
