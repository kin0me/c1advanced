'use client';
import { useEffect, useState } from 'react';
import { addWordAction } from '@/app/actions';
import { Icon } from './icons';
import { selectedSentence } from './parts/passage';

/** Select a word or a phrase in any text to keep it in the vocabulary notebook. */
export function SaveWord({ source }: { source: string }) {
  const [word, setWord] = useState<{ word: string; sentence: string } | null>(null);
  const [saved, setSaved] = useState(''), [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const save = async () => {
    const w = word!; setState('saving');
    try { await addWordAction({ ...w, source }); setState('idle'); setWord(null); setSaved(w.word); setTimeout(() => setSaved(''), 1800); } catch { setState('failed'); }
  };
  useEffect(() => {
    const onSelect = () => {
      const text = window.getSelection()?.toString().replace(/\s+/g, ' ').trim() ?? '';
      if (text.length > 1 && text.length <= 60 && /\p{L}/u.test(text)) { setWord({ word: text, sentence: selectedSentence(text) }); setSaved(''); setState('idle'); }
      else if (!text) setTimeout(() => { if (!window.getSelection()?.toString()) setWord(null); }, 250);
    };
    document.addEventListener('selectionchange', onSelect);
    return () => document.removeEventListener('selectionchange', onSelect);
  }, []);
  if (!word && !saved) return null;
  return (
    <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 lg:bottom-4 flex justify-center px-4" role="status">
      {saved ? <p className="flex items-center gap-2 rounded-lg bg-ink px-4 py-3 text-bg shadow-lg"><Icon name="right" />Saved: {saved}</p> : (
        <button type="button" className="btn btn-main max-w-full shadow-lg" onPointerDown={(e) => e.preventDefault()} disabled={state === 'saving'} aria-busy={state === 'saving'} onClick={() => void save()}>
          <span className="truncate">{state === 'failed' ? 'Not saved. Try again: ' : 'Save to vocabulary: '}“{word!.word}”</span></button>
      )}
    </div>
  );
}
