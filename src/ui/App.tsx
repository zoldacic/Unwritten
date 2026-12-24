import { useCallback, useEffect, useRef, useState } from 'react';
import { backup, dropGame, getKey, getModel, loadGame, loadGames, restore, saveGame, setKey, setModel } from '../store';
import { describe } from '../rules/hero';
import { LENGTHS, type Game } from '../story/game';
import { MODELS } from '../story/models';
import { Dialog } from './bits';
import { NewGame } from './NewGame';
import { Play } from './Play';

type Screen = { at: 'library' } | { at: 'new' } | { at: 'play'; id: string };
const fromHash = (): Screen => { const h = location.hash.slice(1); return h === 'new' ? { at: 'new' } : h.startsWith('play/') ? { at: 'play', id: h.slice(5) } : { at: 'library' }; };
const go = (hash: string) => { location.hash = hash; };

export function App() {
  const [screen, setScreen] = useState<Screen>(fromHash), [settings, setSettings] = useState(false), [game, setGame] = useState<Game>(), [missing, setMissing] = useState(false);
  useEffect(() => { const f = () => { setScreen(fromHash()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const id = screen.at === 'play' ? screen.id : undefined;
  useEffect(() => { setGame(undefined); setMissing(false); if (id) void loadGame(id).then((g) => (g ? setGame(g) : setMissing(true)), () => setMissing(true)); }, [id]);
  const openSettings = useCallback(() => setSettings(true), []);
  return (
    <>
      {screen.at === 'library' && <Library onSettings={openSettings} />}
      {screen.at === 'new' && <NewGame onCancel={() => go('')} onStart={async (g) => { await saveGame(g); navigator.storage?.persist?.().catch(() => {}); go(`play/${g.id}`); }} />}
      {screen.at === 'play' && (game?.id === id && game ? <Play key={game.id} initial={game} onLeave={() => go('')} onSettings={openSettings} settingsOpen={settings} /> : <p className="empty">{missing ? <>This story isn’t on this device. <button onClick={() => go('')}>Back to the shelf</button></> : 'Opening…'}</p>)}
      {settings && <Settings onClose={() => setSettings(false)} />}
    </>
  );
}

function Library({ onSettings }: { onSettings: () => void }) {
  const [games, setGames] = useState<Game[]>(), [error, setError] = useState(''), [dropping, setDropping] = useState<Game>(), file = useRef<HTMLInputElement>(null);
  const load = () => loadGames().then(setGames, () => { setGames([]); setError('This browser won’t let the game store saves. A private window can cause that.'); });
  useEffect(() => { void load(); }, []);
  return (
    <main className="library">
      <header>
        <h1>Unwritten</h1>
        <p>A gamebook that writes itself as you play. The rules are fixed, the dice are honest, and nobody knows how it ends.</p>
        <div className="row"><button className="primary" onClick={() => go('new')}>Start a new adventure</button><button onClick={onSettings}>Settings</button></div>
      </header>
      {error && <p className="warn" role="alert">{error}</p>}
      {!!games?.length && <h2>Your shelf</h2>}
      <ul className="shelf">
        {games?.map((g) => (
          <li key={g.id}>
            <button className="spine" onClick={() => go(`play/${g.id}`)}>
              <strong>{g.title}</strong>
              <span>{g.hero.name}, level {g.hero.level} {describe(g.hero)}</span>
              <span className="quiet">{g.over ? { dead: 'Ended in death', defeat: 'Ended in defeat', triumph: 'Ended in triumph', bittersweet: 'Finished' }[g.over] : `Section ${g.sections.length || 1} of about ${LENGTHS[g.setup.length].sections}`}. Last played {new Date(g.played).toLocaleDateString()}</span>
            </button>
            <button className="plain" onClick={() => void backup(g)}>Save to file</button>
            <button className="plain" onClick={() => setDropping(g)}>Delete</button>
          </li>
        ))}
      </ul>
      <footer className="quiet">
        <button className="plain" onClick={() => file.current?.click()}>Open a save file</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { await restore(f); setError(''); await load(); } catch (x) { setError(x instanceof SyntaxError ? 'That file couldn’t be read.' : (x as Error).message); } }} />
        <p>Stories are kept in this browser. Rules material from the System Reference Document 5.2.1 by Wizards of the Coast LLC, available at dndbeyond.com/srd and licensed under <a href="https://creativecommons.org/licenses/by/4.0/legalcode">CC-BY-4.0</a>. Unofficial and not endorsed by Wizards.</p>
      </footer>
      {dropping && <Dialog title={`Delete “${dropping.title}”?`} onClose={() => setDropping(undefined)} actions={<button className="danger" onClick={async () => { await dropGame(dropping.id); setDropping(undefined); await load(); }}>Delete the story and its bookmarks</button>}><p>This can’t be undone. Save it to a file first if you might want it back.</p></Dialog>}
    </main>
  );
}

function Settings({ onClose }: { onClose: () => void }) {
  const [key, k] = useState(getKey), [model, m] = useState(getModel);
  return (
    <Dialog title="Settings" onClose={onClose} actions={<button className="primary" onClick={() => { setKey(key); setModel(model); onClose(); }}>Save settings</button>}>
      <label className="field">Anthropic API key
        <input type="password" autoComplete="off" value={key} onChange={(e) => k(e.target.value)} placeholder="sk-ant-…" />
        <small>Create one at <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">platform.claude.com</a>. It’s stored only in this browser, is sent only to Anthropic, and pays for the pages you ask for. A key with a spending limit is a good idea.</small>
      </label>
      <fieldset><legend>Who writes the story</legend>
        {MODELS.map((x) => <label key={x.id} className="pick"><input type="radio" name="model" checked={model === x.id} onChange={() => m(x.id)} /><span><b>{x.name}</b><small>{x.blurb}. ${x.price[0]} in, ${x.price[1]} out per million tokens</small></span></label>)}
      </fieldset>
    </Dialog>
  );
}
