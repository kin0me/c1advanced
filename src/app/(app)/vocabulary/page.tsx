import type { Metadata } from 'next';
import { AddWord, Flashcards, WordList } from '@/components/flashcards';
import { requireUser } from '@/server/auth';
import { dueWords, listWords } from '@/server/vocab';

export const metadata: Metadata = { title: 'Vocabulary' };
export default async function Vocabulary() {
  await requireUser();
  const [due, all] = await Promise.all([dueWords(), listWords()]);
  return (
    <div className="mx-auto max-w-3xl space-y-6"><div><h1>Vocabulary</h1>
      <p className="muted mt-1">Select a word or a phrase in any practice text to save it here with its sentence.</p></div>
      <Flashcards key={due.map((w) => w.id).join()} words={due.map(({ id, word, sentence, note }) => ({ id, word, sentence, note }))} />
      <details className="card p-0"><summary className="min-h-12 px-4 py-3 font-semibold">Add a word by hand</summary><div className="border-t border-line p-4"><AddWord /></div></details>
      <WordList words={all.map(({ id, word, sentence, note, dueAt }) => ({ id, word, sentence, note, learnt: !dueAt }))} /></div>
  );
}
