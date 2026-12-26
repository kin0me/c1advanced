import type { Metadata } from 'next';
import { deleteWordAction } from '../../actions';
import { AddWord, Flashcards } from '@/components/flashcards';
import { requireUser } from '@/server/auth';
import { dueWords, listWords } from '@/server/vocab';

export const metadata: Metadata = { title: 'Vocabulary' };
export default async function Vocabulary() {
  await requireUser();
  const [due, all] = await Promise.all([dueWords(), listWords()]);
  return (
    <div className="mx-auto max-w-3xl space-y-6"><h1>Vocabulary</h1>
      <p className="muted">Select a word or a phrase in any practice text to save it here with its sentence.</p>
      <Flashcards key={due.map((w) => w.id).join()} words={due.map(({ id, word, sentence, note }) => ({ id, word, sentence, note }))} />
      <details><summary className="mb-3 font-semibold">Add a word by hand</summary><AddWord /></details>
      <section><h2 className="mb-2">All words ({all.length})</h2><ul className="divide-y divide-line">{all.map((w) => <li key={w.id} className="flex items-start gap-3 py-2"><div className="mr-auto min-w-0"><p><strong>{w.word}</strong>{w.note && `: ${w.note}`}</p><p className="muted text-sm">{w.sentence}</p></div><span className="muted shrink-0 text-sm">{w.dueAt ? '' : 'learnt'}</span><form action={deleteWordAction}><input type="hidden" name="id" value={w.id} /><button className="btn btn-small" aria-label={`Delete ${w.word}`}>Delete</button></form></li>)}</ul></section></div>
  );
}
