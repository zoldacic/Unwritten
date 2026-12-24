import { useState } from 'react';
import { current, type Game, type Section } from '../story/game';
import { dropMark, type Mark } from '../store';
import { Dialog } from './bits';

export function Journal({ game: g, marks, busy, onMark, onBack, onChange }: { game: Game; marks: Mark[]; busy: boolean; onMark: (label: string) => Promise<void>; onBack: (m: Mark) => void; onChange: () => void }) {
  const [reading, setReading] = useState<Section>(), [back, setBack] = useState<Mark>(), [said, setSaid] = useState('');
  const s = current(g), quests = [...g.quests].sort((a, b) => Number(a.status !== 'active') - Number(b.status !== 'active'));
  return (
    <div className="sheet journal">
      <header><h1>Journal</h1></header>
      <h2>Quests</h2>
      {quests.length ? <ul className="entries">{quests.map((q) => <li key={q.id} className={q.status}><strong>{q.title}</strong>{q.status !== 'active' && <small> {q.status === 'done' ? 'Done' : 'Failed'}</small>}<p>{q.note}</p></li>)}</ul> : <p className="quiet">Nothing asked of you yet.</p>}
      <h2>People</h2>
      {g.people.length ? <ul className="entries">{g.people.map((p) => <li key={p.name} className={p.attitude}><strong>{p.name}</strong>{p.attitude !== 'unknown' && <small> {p.attitude}</small>}<p>{p.note}</p></li>)}</ul> : <p className="quiet">You’ve met no one worth noting.</p>}
      <h2>The story so far</h2>
      {g.chapters.map((c, i) => <section key={i}><h3>{i + 1}. {c}</h3><ol className="chronicle">{g.sections.filter((x) => x.chapter === i + 1).map((x) => <li key={x.n}><button onClick={() => setReading(x)}><b>{x.n}</b><span><strong>{x.title}</strong> {x.summary}{x.did && <em> {x.did}</em>}</span></button></li>)}</ol></section>)}
      <h2>Bookmarks</h2>
      <p className="quiet">You can return to a bookmark at any time. One is made at every chapter and before every fight.</p>
      <button disabled={!s || busy} onClick={() => void onMark(`${s!.n}. ${s!.title}`).then(() => setSaid('Bookmarked.'), () => setSaid('That couldn’t be saved.'))}>Bookmark this page</button> <span role="status">{said}</span>
      <ul className="marks">{marks.map((m) => <li key={m.id}><button onClick={() => setBack(m)}>{m.label}<small>Section {m.snapshot.sections.length}, {new Date(m.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</small></button>{!m.auto && <button className="plain" aria-label={`Delete ${m.label}`} onClick={() => void dropMark(m.id).then(onChange)}>✕</button>}</li>)}</ul>
      <p className="quiet">This story has cost about ${g.usage.cost.toFixed(2)} in Claude usage ({Math.round((g.usage.output + g.usage.input + g.usage.cacheRead + g.usage.cacheWrite) / 1000)}k tokens).</p>
      {reading && <Dialog title={`${reading.n}. ${reading.title}`} onClose={() => setReading(undefined)}><div className="prose">{reading.prose.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>{reading.did && <p className="quiet">{reading.did}</p>}</Dialog>}
      {back && <Dialog title="Go back?" onClose={() => setBack(undefined)} actions={<button className="primary" onClick={() => { onBack(back); setBack(undefined); }}>Go back to it</button>}><p>The story returns to “{back.label}”, and what has happened since is unwritten. Bookmark this page first if you want to keep it.</p></Dialog>}
    </div>
  );
}
