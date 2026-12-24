import { useCallback, useEffect, useRef, useState } from 'react';
import { startCombat, type Combat } from '../rules/combat';
import { fairRng } from '../rules/dice';
import { armorClass, canLevel, maxHp, slotsLeft, slotsMax } from '../rules/hero';
import { applySection, current, musterFoes, settleCombat, type Game } from '../story/game';
import type { StoryError } from '../story/claude';
import { getKey, getModel, loadMarks, markOf, saveGame, saveMark, type Mark } from '../store';
import { Bar } from './bits';
import { Fight } from './Fight';
import { HeroView, LevelUp } from './HeroView';
import { Journal } from './Journal';
import { MapView } from './MapView';
import { PackView } from './PackView';
import { StoryView } from './StoryView';

export type Update = (change: (g: Game) => Game | void) => void;
export interface Writing { title: string; prose: string }
const TABS = [['story', 'Story'], ['hero', 'Hero'], ['pack', 'Pack'], ['map', 'Map'], ['journal', 'Journal']] as const;
type Tab = (typeof TABS)[number][0];
const ICONS: Record<Tab, string> = {
  story: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1ZM12 6v14', hero: 'M12 3 20 6v6c0 5-4 8-8 9-4-1-8-4-8-9V6ZM12 8v8M9 11h6',
  pack: 'M7 9a5 5 0 0 1 10 0v11H7ZM10 5V4a2 2 0 0 1 4 0v1M7 14h10M11 14v3h2v-3', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14M15 6v14', journal: 'M6 3h12v18H6ZM9 3v18M12 8h4M12 12h4',
};

export function Play({ initial, onLeave, onSettings, settingsOpen }: { initial: Game; onLeave: () => void; onSettings: () => void; settingsOpen: boolean }) {
  const [game, setGame] = useState(initial), [tab, setTab] = useState<Tab>('story'), [side, setSide] = useState<Tab>('hero'), [writing, setWriting] = useState<Writing>(), [error, setError] = useState<{ text: string; key: boolean }>(), [marks, setMarks] = useState<Mark[]>([]), [levelling, setLevelling] = useState(false), [unsaved, setUnsaved] = useState(false);
  const live = useRef(game), request = useRef<AbortController>(undefined);
  const commit = useCallback((g: Game) => { live.current = g; setGame(g); saveGame(g).then(() => setUnsaved(false), () => setUnsaved(true)); }, []);
  const update = useCallback<Update>((change) => { const draft = structuredClone(live.current); commit(change(draft) ?? draft); }, [commit]);
  const refreshMarks = useCallback(() => loadMarks(initial.id).then(setMarks, () => {}), [initial.id]);
  useEffect(() => { void refreshMarks(); return () => request.current?.abort(); }, [refreshMarks]);

  const write = useCallback(async () => {
    const g = live.current, key = getKey();
    if (!g.pending || request.current) return;
    if (!key) { setError({ text: 'The story needs an Anthropic API key before it can go on.', key: true }); return; }
    const ctl = new AbortController();
    request.current = ctl; setError(undefined); setWriting({ title: '', prose: '' });
    try {
      const { writeSection } = await import('../story/claude');
      const p = await writeSection(g, key, getModel(), setWriting, ctl.signal);
      if (ctl.signal.aborted) return;
      const chapters = g.chapters.length, next = applySection(live.current, p.section, p.raw, p.sent, fairRng);
      next.talkFrom = p.talkFrom;
      for (const k of ['input', 'output', 'cacheRead', 'cacheWrite', 'cost'] as const) next.usage[k] += p.usage[k];
      commit(next);
      if (next.chapters.length > chapters && next.over !== 'dead') await saveMark(markOf(next, `Chapter ${next.chapters.length}: ${next.chapters.at(-1)}`, `chapter-${next.chapters.length}`)).then(refreshMarks, () => {});
    } catch (e) {
      if (!ctl.signal.aborted) setError({ text: (e as Error).message, key: !!(e as StoryError).keyProblem });
    } finally { if (request.current === ctl) request.current = undefined; if (!ctl.signal.aborted) setWriting(undefined); }
  }, [commit, refreshMarks]);
  // A new story opens on its own, also once a key has been entered.
  useEffect(() => { if (!settingsOpen && !live.current.sections.length && getKey()) void write(); }, [settingsOpen, write]);

  const turn = useCallback((did: string, tell: string, change?: (g: Game) => void) => { update((g) => { change?.(g); g.pending = { did, tell }; }); scrollTo(0, 0); void write(); }, [update, write]);
  const fight = async () => {
    const g = live.current, e = current(g)?.encounter;
    if (!e || g.combat) return;
    await saveMark(markOf(g, `Before the fight: ${e.name}`, 'fight')).then(refreshMarks, () => {});
    update((d) => { d.combat = startCombat(d.hero, musterFoes(e, d.hero), { name: e.name, dist: e.distance === 'far' ? 2 : 1, surprise: e.surprise, canFlee: e.can_flee, cover: e.cover }, fairRng); });
    setTab('story');
  };
  const settle = () => { const g = settleCombat(live.current); const s = current(g)!; s.encounter = undefined; commit(g); if (g.pending) void write(); };
  const goBack = (m: Mark) => { request.current?.abort(); request.current = undefined; setWriting(undefined); setError(undefined); const spent = live.current.usage; commit({ ...structuredClone(m.snapshot), usage: spent, played: new Date().toISOString() }); setTab('story'); scrollTo(0, 0); };

  const h = game.combat?.hero ?? game.hero, busy = !!writing || !!game.combat, shown = tab === 'story' ? side : tab;
  const pane = (t: Tab) => t === 'hero' ? <HeroView game={game} update={update} busy={busy} onLevel={() => setLevelling(true)} /> : t === 'pack' ? <PackView game={game} update={update} busy={busy} /> : t === 'map' ? <MapView game={game} /> : <Journal game={game} marks={marks} busy={busy} onMark={async (label) => { await saveMark(markOf(live.current, label)); await refreshMarks(); }} onBack={goBack} onChange={refreshMarks} />;
  return (
    <div className="play" data-tab={tab}>
      <header className="top">
        <button className="plain" onClick={onLeave} aria-label="Back to your shelf">←</button>
        <div className="top-title"><strong>{game.title}</strong><span>{game.chapters.at(-1)}</span></div>
        <button className="vitals" onClick={() => { setTab(innerWidth < 1000 ? 'hero' : 'story'); setSide('hero'); }} aria-label="Hero">
          <span>{h.hp}<small>/{maxHp(h)}</small></span><Bar value={h.hp} max={maxHp(h)} temp={h.temp} />
          <span className="vital">AC {armorClass(h)}</span>{slotsMax(h)[0] > 0 && <span className="vital">{slotsLeft(h).reduce((a, b) => a + b, 0)} slots</span>}<span className="vital">{h.gold} gp</span>
        </button>
        <button className="plain" onClick={onSettings}>Settings</button>
      </header>
      {unsaved && <p className="warn strip" role="alert">This browser couldn’t save your last step. Free some space, or save the story to a file from your shelf.</p>}
      <div className="panes">
        <main className="story-pane">
          {game.combat ? <Fight combat={game.combat} onChange={(c: Combat) => update((g) => { g.combat = c; })} onEnd={settle} /> : <StoryView game={game} writing={writing} error={error} marks={marks} update={update} onTurn={turn} onFight={fight} onWrite={write} onSettings={onSettings} onBack={goBack} onLeave={onLeave} canLevelUp={canLevel(game.hero)} onLevel={() => setLevelling(true)} />}
        </main>
        <aside className="side-pane" aria-label={shown}>{pane(shown)}</aside>
      </div>
      <nav className="tabs" aria-label="Views">
        {TABS.map(([id, name]) => <button key={id} className={`${tab === id ? 'here' : ''}${side === id ? ' beside' : ''} tab-${id}`} aria-current={tab === id ? 'page' : undefined} onClick={() => { if (id !== 'story') setSide(id); setTab(id !== 'story' && innerWidth >= 1000 ? 'story' : id); if (innerWidth < 1000) scrollTo(0, 0); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[id]} /></svg>{name}{id === 'hero' && canLevel(game.hero) && <i aria-label="New level" />}
        </button>)}
      </nav>
      {levelling && <LevelUp hero={game.hero} onClose={() => setLevelling(false)} onDone={(change) => { update((g) => { change(g.hero); g.since.push(`${g.hero.name} reached level ${g.hero.level}.`); }); setLevelling(false); }} />}
    </div>
  );
}
