// Saves, kept in this browser (IndexedDB). The API key lives apart, so no save or backup ever carries it.
import type { Game } from './story/game';
import { MODELS } from './story/models';

export interface Mark { id: string; game: string; label: string; at: string; auto?: boolean; snapshot: Game }
let opening: Promise<IDBDatabase> | undefined;
const db = () => (opening ??= new Promise((ok, no) => {
  const r = indexedDB.open('unwritten', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('games', { keyPath: 'id' }); r.result.createObjectStore('marks', { keyPath: 'id' }).createIndex('game', 'game'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
}));
async function run<T>(store: 'games' | 'marks', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const t = (await db()).transaction(store, mode), r = fn(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
}
export const loadGames = async () => (await run<Game[]>('games', 'readonly', (s) => s.getAll())).sort((a, b) => b.played.localeCompare(a.played));
export const loadGame = (id: string) => run<Game | undefined>('games', 'readonly', (s) => s.get(id));
export const saveGame = (g: Game) => run('games', 'readwrite', (s) => s.put(g));
export const loadMarks = async (game: string) => (await run<Mark[]>('marks', 'readonly', (s) => s.index('game').getAll(game))).sort((a, b) => b.at.localeCompare(a.at));
export const saveMark = (m: Mark) => run('marks', 'readwrite', (s) => s.put(m));
export const dropMark = (id: string) => run('marks', 'readwrite', (s) => s.delete(id));
export async function dropGame(id: string) { for (const m of await loadMarks(id)) await dropMark(m.id); await run('games', 'readwrite', (s) => s.delete(id)); }
/** `auto` marks have one slot per kind, so the newest replaces the last. */
export const markOf = (g: Game, label: string, auto?: string): Mark => ({ id: auto ? `${g.id}:${auto}` : crypto.randomUUID(), game: g.id, label, at: new Date().toISOString(), auto: !!auto || undefined, snapshot: structuredClone(g) });

export interface Backup { app: 'unwritten'; game: Game; marks: Mark[] }
export async function backup(g: Game) {
  const blob = new Blob([JSON.stringify({ app: 'unwritten', game: g, marks: await loadMarks(g.id) } satisfies Backup)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `${g.title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.unwritten.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function restore(file: File) {
  const b = JSON.parse(await file.text()) as Backup;
  if (b.app !== 'unwritten' || !b.game?.hero || !Array.isArray(b.game.sections)) throw new Error('That file isn’t an Unwritten save.');
  await saveGame(b.game);
  for (const m of b.marks ?? []) await saveMark(m);
}

const KEY = 'unwritten.anthropicKey', MODEL = 'unwritten.model';
export const getKey = () => localStorage.getItem(KEY) ?? '';
export const setKey = (k: string) => (k.trim() ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY));
export const getModel = () => MODELS.find((m) => m.id === localStorage.getItem(MODEL))?.id ?? MODELS[0].id;
export const setModel = (m: string) => localStorage.setItem(MODEL, m);
