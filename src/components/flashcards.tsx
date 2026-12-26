'use client';
import { useState } from 'react';
import { gradeWordAction } from '@/app/actions';

export function Flashcards({ words }: { words: { id: string; word: string; sentence: string; note: string }[] }) {
  const [i, setI] = useState(0), [shown, setShown] = useState(false), [error, setError] = useState(false);
  const w = words[i];
  if (!w) return <p className="card">{words.length ? 'Done for today.' : 'No words to revise today.'}</p>;
  const parts = w.sentence ? w.sentence.split(w.word) : [];
  const grade = async (known: boolean) => { try { await gradeWordAction(w.id, known); setError(false); setShown(false); setI(i + 1); } catch { setError(true); } };
  return (
    <div className="card space-y-4"><p className="muted num text-sm">{i + 1} of {words.length}</p>
      {parts.length > 1 ? <p className="text-lg">{parts.map((p, k) => <span key={k}>{p}{k < parts.length - 1 && (shown ? <strong className="text-accent">{w.word}</strong> : <span aria-label="missing word" className="mx-1 inline-block w-24 border-b-2 border-muted" />)}</span>)}</p> : <p className="text-xl font-semibold">{w.word}</p>}
      {shown ? <><p className="text-xl font-semibold">{w.word}</p>{w.note && <p>{w.note}</p>}<div className="flex gap-2"><button type="button" className="btn flex-1" onClick={() => void grade(false)}>Not yet</button><button type="button" className="btn btn-main flex-1" onClick={() => void grade(true)}>I knew it</button></div></>
        : <button type="button" className="btn btn-main w-full" onClick={() => setShown(true)}>Show</button>}
      {error && <p role="alert" className="text-bad">This was not saved. Try again.</p>}</div>
  );
}
export function AddWord() {
  const [word, setWord] = useState(''), [note, setNote] = useState(''), [sentence, setSentence] = useState('');
  return (
    <form className="card grid gap-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const { addWordAction } = await import('@/app/actions'); await addWordAction({ word, note, sentence, source: 'Added by hand' }); setWord(''); setNote(''); setSentence(''); }}>
      <label>Word or phrase<input required className="field mt-1 min-h-11 w-full" value={word} maxLength={120} onChange={(e) => setWord(e.target.value)} /></label>
      <label>Meaning or note<input className="field mt-1 min-h-11 w-full" value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} /></label>
      <label className="sm:col-span-2">Example sentence with the word in it<input className="field mt-1 min-h-11 w-full" value={sentence} maxLength={600} onChange={(e) => setSentence(e.target.value)} /></label>
      <button className="btn sm:col-span-2">Add</button>
    </form>
  );
}
