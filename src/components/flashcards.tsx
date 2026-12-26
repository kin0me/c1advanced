'use client';
import { useEffect, useState } from 'react';
import { addWordAction, deleteWordAction, gradeWordAction } from '@/app/actions';
import { ConfirmButton } from './buttons';
import { Icon } from './icons';
import { Meter } from './meter';

export function Flashcards({ words }: { words: { id: string; word: string; sentence: string; note: string }[] }) {
  const [i, setI] = useState(0), [shown, setShown] = useState(false), [error, setError] = useState(false), [saving, setSaving] = useState(false), [known, setKnown] = useState(0);
  const w = words[i];
  const grade = async (ok: boolean) => {
    if (!w || saving) return;
    setSaving(true);
    try { await gradeWordAction(w.id, ok); setError(false); setShown(false); setI(i + 1); if (ok) setKnown(known + 1); } catch { setError(true); } finally { setSaving(false); }
  };
  // Space shows the word, then 1 or 2 marks it.
  useEffect(() => {
    if (!w) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector('dialog[open]') || (e.target as HTMLElement).closest('input, textarea, select, summary, a, button')) return;
      if (e.key === ' ' && !shown) { e.preventDefault(); setShown(true); }
      if (shown && e.key === '1') void grade(false);
      if (shown && e.key === '2') void grade(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!w) return <div className="card flex items-center gap-3"><Icon name="right" className="size-6 text-ok" /><p>{words.length ? <>Done for today. <span className="num muted">You knew {known} of {words.length}.</span></> : 'No words to revise today.'}</p></div>;
  const parts = w.sentence ? w.sentence.split(w.word) : [];
  return (
    <section aria-label="Words to revise" className="card space-y-5 sm:p-6">
      <div className="flex items-center gap-3"><Meter value={i / words.length} className="flex-1" /><p className="muted num text-sm">{i + 1} of {words.length}</p></div>
      <div className="flex min-h-36 flex-col justify-center gap-3 text-center" aria-live="polite">
        {parts.length > 1 ? <p className="text-xl leading-relaxed text-balance">{parts.map((p, k) => <span key={k}>{p}{k < parts.length - 1 && (shown ? <strong className="text-accent">{w.word}</strong> : <span aria-label="missing word" className="mx-1 inline-block w-24 border-b-2 border-muted" />)}</span>)}</p> : <p className="text-2xl font-semibold">{w.word}</p>}
        {shown && w.note && <p className="muted">{w.note}</p>}
      </div>
      {shown ? <div className="grid grid-cols-2 gap-2"><button type="button" className="btn min-h-12" disabled={saving} onClick={() => void grade(false)}>Not yet</button><button type="button" className="btn btn-main min-h-12" disabled={saving} onClick={() => void grade(true)}>I knew it</button></div>
        : <button type="button" className="btn btn-main min-h-12 w-full" onClick={(e) => { e.currentTarget.blur(); setShown(true); }}>Show</button>}
      <p className="muted text-center text-sm max-lg:hidden">{shown ? 'Keys: 1 not yet, 2 I knew it' : 'Key: space to show'}</p>
      {error && <p role="alert" className="text-bad">This was not saved. Try again.</p>}
    </section>
  );
}

export function AddWord() {
  const [word, setWord] = useState(''), [note, setNote] = useState(''), [sentence, setSentence] = useState(''), [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const type = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { set(e.target.value); if (state !== 'saving') setState('idle'); };
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault(); setState('saving');
      try { await addWordAction({ word, note, sentence, source: 'Added by hand' }); setWord(''); setNote(''); setSentence(''); setState('saved'); } catch { setState('failed'); }
    }}>
      <label>Word or phrase<input required className="field mt-1 min-h-11 w-full" value={word} maxLength={120} onChange={type(setWord)} /></label>
      <label>Meaning or note<input className="field mt-1 min-h-11 w-full" value={note} maxLength={600} onChange={type(setNote)} /></label>
      <label className="sm:col-span-2">Example sentence with the word in it<input className="field mt-1 min-h-11 w-full" value={sentence} maxLength={600} onChange={type(setSentence)} /></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn btn-main" disabled={state === 'saving'} aria-busy={state === 'saving'}>Add</button>
        <p role="status" className={state === 'failed' ? 'text-bad' : 'text-ok'}>{state === 'saved' ? 'Added to your words.' : state === 'failed' ? 'This was not saved. Try again.' : ''}</p></div>
    </form>
  );
}

export function WordList({ words }: { words: { id: string; word: string; sentence: string; note: string; learnt: boolean }[] }) {
  const [find, setFind] = useState('');
  const text = find.trim().toLowerCase(), list = words.filter((w) => !text || [w.word, w.note, w.sentence].some((x) => x.toLowerCase().includes(text)));
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3"><h2 className="mr-auto">All words <span className="muted num font-normal">{words.length}</span></h2>{words.length > 5 && <input type="search" aria-label="Search your words" placeholder="Search" className="field min-h-10 w-full sm:w-56" value={find} onChange={(e) => setFind(e.target.value)} />}</div>
      {!words.length ? <p className="card muted">No words yet. Select one in any practice text to save it here.</p> : !list.length ? <p className="card muted">No word matches “{find.trim()}”.</p> : (
        <ul className="card divide-y divide-line py-1">{list.map((w) => (
          <li key={w.id} className="flex items-start gap-3 py-3"><div className="min-w-0 flex-1"><p><strong>{w.word}</strong>{w.note && `: ${w.note}`}</p><p className="muted text-sm">{w.sentence}</p></div>{w.learnt && <span className="tag bg-ok-soft"><Icon name="right" className="size-3.5 text-ok" />Learnt</span>}
            <ConfirmButton danger action={deleteWordAction} fields={{ id: w.id }} label={`Delete ${w.word}`} title={`Delete “${w.word}”?`} text="The word, its note and its sentence will be lost." confirm="Delete">Delete</ConfirmButton></li>))}</ul>)}
    </section>
  );
}
