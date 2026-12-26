'use client';
import { Fragment, type ReactNode } from 'react';
import type { Highlight } from '@/lib/session';

type Segment = { kind: 'gap'; n: string } | { kind: 'text'; text: string; start: number; bold?: boolean; underline?: boolean };

/** Splits a paragraph on {12}, [[word]] and **bold**. Offsets count the visible characters only. */
export function segment(block: string): { segments: Segment[]; plain: string } {
  const segments: Segment[] = [];
  let plain = '';
  for (const token of block.split(/(\{\w+\}|\[\[.+?\]\]|\*\*.+?\*\*)/)) {
    if (!token) continue;
    const gap = token.match(/^\{(\w+)\}$/);
    if (gap) { segments.push({ kind: 'gap', n: gap[1]! }); continue; }
    const underline = token.startsWith('[['), bold = token.startsWith('**') && token.length > 4;
    const text = underline || bold ? token.slice(2, -2) : token;
    segments.push({ kind: 'text', text, start: plain.length, bold, underline });
    plain += text;
  }
  return { segments, plain };
}

/** Where a quote stands in a paragraph: gaps leave double spaces, so spaces are flexible. */
function locate(plain: string, quote: string): [number, number] | null {
  const pattern = quote.replace(/\[\[|\]\]|\*\*/g, '').trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const m = plain.match(new RegExp(pattern, 'i'));
  return m ? [m.index!, m.index! + m[0].length] : null;
}

interface Props {
  /** Prefix of the paragraph ids, which highlights refer to. */
  id: string; text: string; renderGap?: (n: string) => ReactNode; highlights?: Highlight[]; evidence?: { n: string; quote: string }[]; onHighlight?: (id: string) => void; className?: string;
}
export function Passage({ id, text, renderGap, highlights = [], evidence = [], onHighlight, className = '' }: Props) {
  return (
    <div className={`prose-text ${className}`}>
      {text.split('\n\n').map((block, i) => {
        const blockId = `${id}:${i}`;
        const { segments, plain } = segment(block);
        const marks = highlights.filter((h) => h.block === blockId);
        const proofs = evidence.flatMap((e) => { const at = locate(plain, e.quote); return at ? [{ n: e.n, start: at[0], end: at[1] }] : []; });
        return (
          <p key={blockId} data-block={blockId}>
            {segments.map((s, k) => {
              if (s.kind === 'gap') return <Fragment key={k}>{renderGap?.(s.n)}</Fragment>;
              const end = s.start + s.text.length;
              const cuts = [...new Set([s.start, end, ...[...marks, ...proofs].flatMap((r) => [r.start, r.end])])].filter((x) => x >= s.start && x <= end).sort((a, b) => a - b);
              return cuts.slice(0, -1).map((from, j) => {
                const to = cuts[j + 1]!;
                const piece = plain.slice(from, to);
                const mark = marks.find((m) => m.start <= from && m.end >= to), proof = proofs.find((p) => p.start <= from && p.end >= to);
                const props = { 'data-o': from, className: `${s.bold ? 'font-semibold ' : ''}${s.underline ? 'underline decoration-2 underline-offset-4 ' : ''}${proof ? 'rounded-sm bg-[var(--evidence)] ' : ''}` };
                if (mark) return <mark key={`${k}-${j}`} {...props} role="button" tabIndex={0} title={mark.note || 'Highlight: select to edit'} className={`${props.className} cursor-pointer ${mark.note ? 'border-b-2 border-current' : ''}`} onClick={() => onHighlight?.(mark.id)} onKeyDown={(e) => e.key === 'Enter' && onHighlight?.(mark.id)}>{piece}</mark>;
                return <span key={`${k}-${j}`} {...props} id={proof && proof.start === from ? `evidence-${proof.n}` : undefined}>{piece}</span>;
              });
            })}
          </p>
        );
      })}
    </div>
  );
}

/** Turns the current selection into highlights, one per paragraph. */
export function selectionRanges(): { block: string; start: number; end: number; text: string }[] {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return [];
  const range = selection.getRangeAt(0);
  const out: { block: string; start: number; end: number; text: string }[] = [];
  for (const block of document.querySelectorAll<HTMLElement>('[data-block]')) {
    if (!range.intersectsNode(block)) continue;
    let start = Infinity, end = -1, text = '';
    for (const span of block.querySelectorAll<HTMLElement>('[data-o]')) {
      const node = span.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE || !range.intersectsNode(node)) continue;
      const base = Number(span.dataset.o), length = node.textContent!.length;
      const a = range.startContainer === node ? range.startOffset : 0, b = range.endContainer === node ? range.endOffset : length;
      if (b <= a) continue;
      start = Math.min(start, base + a); end = Math.max(end, base + b); text += node.textContent!.slice(a, b);
    }
    if (end > start) out.push({ block: block.dataset.block!, start, end, text });
  }
  return out;
}
/** The whole sentence around the selection, kept with a new vocabulary word. */
export function selectedSentence(word: string): string {
  const node = window.getSelection()?.anchorNode;
  const block = (node instanceof Element ? node : node?.parentElement)?.closest('p, li, [data-sentence]');
  const text = (block?.textContent ?? '').replace(/\s+/g, ' ').trim();
  return (text.match(/[^.!?]+[.!?]*/g)?.find((s) => s.includes(word)) ?? text).trim().slice(0, 500);
}
