'use client';
import { useEffect, useState } from 'react';
import { addWordAction } from '@/app/actions';
import { selectedSentence } from './parts/passage';

/** Select a word or a phrase in any text to keep it in the vocabulary notebook. */
export function SaveWord({ source }: { source: string }) {
  const [word, setWord] = useState<{ word: string; sentence: string } | null>(null);
  const [saved, setSaved] = useState('');
  useEffect(() => {
    const onSelect = () => {
      const text = window.getSelection()?.toString().replace(/\s+/g, ' ').trim() ?? '';
      if (text.length > 1 && text.length <= 60 && /\p{L}/u.test(text)) { setWord({ word: text, sentence: selectedSentence(text) }); setSaved(''); }
      else if (!text) setTimeout(() => { if (!window.getSelection()?.toString()) setWord(null); }, 250);
    };
    document.addEventListener('selectionchange', onSelect);
    return () => document.removeEventListener('selectionchange', onSelect);
  }, []);
  if (!word && !saved) return null;
  return (
    <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4" role="status">
      {saved ? <p className="rounded-lg bg-ink px-4 py-3 text-bg shadow-lg">Saved: {saved}</p> : (
        <button type="button" className="btn btn-main max-w-full shadow-lg" onPointerDown={(e) => e.preventDefault()} onClick={async () => { const w = word!; setWord(null); setSaved(w.word); await addWordAction({ ...w, source }); setTimeout(() => setSaved(''), 1800); }}>
          <span className="truncate">Save “{word!.word}” to vocabulary</span></button>
      )}
    </div>
  );
}
