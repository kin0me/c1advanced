'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Checked, Highlight, PublicPart, PublicQuestion } from '@/lib/session';
import { countExamWords } from '@/lib/text';
import { Icon } from '../icons';
import { Passage } from './passage';

export interface PartProps {
  part: PublicPart;
  /** Questions to answer. The others are shown for context only. */
  active: string[];
  values: Record<string, string>;
  /** Right answers of the questions outside this session, to keep the text readable. */
  filled?: Record<string, string>;
  /** Questions outside this session that were answered right the last time: shown with their answer. */
  right?: string[];
  results?: Record<string, Checked>;
  current?: string;
  disabled?: boolean;
  onChange: (id: string, value: string) => void;
  onFocus?: (id: string) => void;
  /** Practice only: check a typed answer. */
  onCheck?: (id: string) => void;
  /** Practice only: the explanation shown under a question. */
  feedback?: (q: PublicQuestion) => ReactNode;
  /** Practice only: shown after the last question of an exercise that is checked as a whole. */
  footer?: ReactNode;
  highlights?: Highlight[];
  onHighlight?: (id: string) => void;
  /** Brings a question into view. A new object repeats the jump. */
  jump?: { id: string };
}
type Pane = 'text' | 'questions';

const INTRO: Record<PublicPart['type'], string> = {
  'mc-cloze': 'Read the text and decide which answer (A, B, C or D) best fits each gap.',
  'open-cloze': 'Read the text and think of the word which best fits each gap. Use only one word in each gap.',
  'word-formation': 'Use the word given in capitals to form a word that fits in the gap.',
  transformation: 'Complete the second sentence so that it has a similar meaning to the first sentence, using the word given. Do not change the word given. You must use between three and six words, including the word given.',
  'reading-mc': 'Read the text and choose the answer (A, B, C or D) which you think fits best according to the text.',
  'cross-text': 'Read the four texts and choose from A to D. The texts may be chosen more than once.',
  'gapped-text': 'Paragraphs have been removed from the text. Choose from A to G the one which fits each gap. There is one extra paragraph.',
  'multiple-matching': 'Choose from the sections. They may be chosen more than once.',
  'listening-mc': 'Choose the answer which fits best according to what you hear.',
  'sentence-completion': 'Complete the sentences with a word or short phrase.',
  'listening-matching': 'While you listen, complete both tasks.',
  grammar: 'Complete each sentence.',
};

export function PartView(props: PartProps) {
  const { part, active, values, filled = {}, right = [], results = {}, current, disabled, onChange, onFocus, onCheck, feedback, footer, highlights, onHighlight, jump } = props;
  const root = useRef<HTMLDivElement>(null), [pane, setPane] = useState<Pane>('text');
  /** On a phone only one pane is visible: the right one is opened first. */
  const reveal = useCallback((id: string, focus = false) => {
    const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector);
    const el = find(`[id="q-${id}"]`) ?? find(`[data-q="${id}"]`);
    if (!el) return;
    const within = el.closest<HTMLElement>('[data-pane]')?.dataset.pane;
    if (within) setPane(within as Pane);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.scrollIntoView({ block: el.offsetHeight > window.innerHeight * 0.6 ? 'start' : 'center' });
      if (focus) find(`input[data-q="${id}"]:not([readonly]), select[data-q="${id}"]`)?.focus({ preventScroll: true });
    }));
  }, []);
  useEffect(() => { if (jump) reveal(jump.id, true); }, [jump, reveal]);
  const openGap = (id: string) => { onFocus?.(id); reveal(id); };
  const byN = new Map(part.questions.map((q) => [q.n, q]));
  const isActive = (q: PublicQuestion) => active.includes(q.id);
  const isRight = (q: PublicQuestion) => !isActive(q) && right.includes(q.id);
  const shown = part.questions.filter(isActive), listed = part.questions.filter((q) => isActive(q) || isRight(q));
  const context = (q: PublicQuestion, value = filled[q.id]) => <Context n={q.n} value={value} right={isRight(q)} />;
  const evidence = Object.values(results).filter((r) => r.evidence && part.questions.some((q) => q.id === r.id)).map((r) => ({ n: r.id, quote: r.evidence! }));
  const passage = { highlights, onHighlight, evidence };
  const tone = (q: PublicQuestion) => { const r = results[q.id]; return r ? (r.correct ? 'border-ok bg-ok-soft text-ok' : 'border-bad bg-bad-soft text-bad') : current === q.id ? 'border-accent ring-2 ring-accent' : 'border-muted'; };

  const typed = (q: PublicQuestion, width: string, max = 60) => {
    if (!isActive(q)) return context(q);
    return (
      <span className="inline-flex max-w-full items-baseline gap-1 align-baseline whitespace-nowrap">
        <label htmlFor={`in-${q.id}`} className="num text-sm font-semibold">{q.n}</label>
        <input id={`in-${q.id}`} data-q={q.id} className={`field max-w-full py-0.5 ${width} ${tone(q)}`} value={values[q.id] ?? ''} maxLength={max} readOnly={disabled || !!results[q.id]}
          autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} aria-label={`Question ${q.n}`} enterKeyHint={onCheck ? 'done' : 'next'}
          onFocus={() => onFocus?.(q.id)} onChange={(e) => onChange(q.id, e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && onCheck && !results[q.id] && values[q.id]?.trim()) { e.preventDefault(); onCheck(q.id); } }} />
        {onCheck && !results[q.id] && !!values[q.id]?.trim() && <button type="button" className="btn btn-main min-h-8 px-2 py-0 text-sm" onClick={() => onCheck(q.id)}>Check</button>}
      </span>
    );
  };
  const radio = (q: PublicQuestion, options: { letter: string; text: string }[], inline = false) => (
    <div role="radiogroup" aria-label={`Question ${q.n}`} className={inline ? 'flex flex-wrap gap-2' : 'space-y-1'}>
      {options.map((o) => {
        const on = values[q.id] === o.letter, r = results[q.id];
        const colour = r ? (r.answer === o.letter ? 'border-ok bg-ok-soft' : on ? 'border-bad bg-bad-soft' : 'border-line opacity-70') : on ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:bg-sunken';
        return (
          <button key={o.letter} type="button" role="radio" aria-checked={on} data-q={q.id} disabled={disabled || !!r} onFocus={() => onFocus?.(q.id)} onClick={() => onChange(q.id, o.letter)}
            className={`flex min-h-11 gap-3 rounded-lg border px-3 py-2 text-left disabled:cursor-default disabled:opacity-100 ${inline ? 'min-w-11 justify-center' : 'w-full'} ${colour}`}>
            <span className="font-semibold">{o.letter}</span>{o.text && <span className="flex-1">{o.text}</span>}{r && (r.answer === o.letter ? <Icon name="right" className="size-5 self-center text-ok" /> : on && <Icon name="wrong" className="size-5 self-center text-bad" />)}
          </button>
        );
      })}
    </div>
  );
  const lettered = (options: string[]) => options.map((text, i) => ({ letter: 'ABCDEFGH'[i]!, text }));
  const card = (q: PublicQuestion, body: ReactNode) => (
    <li key={q.id} id={`q-${q.id}`} className={`scroll-mt-16 scroll-mb-20 rounded-lg p-3 md:scroll-mb-2 ${current === q.id ? 'bg-accent-soft/40 ring-1 ring-accent' : ''}`}>{body}{feedback?.(q)}</li>
  );
  const stem = (q: PublicQuestion, text?: string) => <p className="mb-2"><span className="num mr-2 font-semibold">{q.n}</span>{text}</p>;

  /** A question answered right before: its text and its answer, nothing to do. */
  const known = (q: PublicQuestion, text?: ReactNode, answer: ReactNode = filled[q.id]) => (
    <li key={q.id} className="flex gap-2 rounded-lg p-3"><span className="num font-semibold">{q.n}</span>
      <div className="min-w-0 space-y-1">{text && <div className="muted">{text}</div>}<p className="flex items-start gap-1.5 text-ok"><Icon name="right" className="mt-0.5 size-5 shrink-0" /><span><span className="sr-only">Already answered right: </span>{answer}</span></p></div></li>
  );

  const head = (
    <header className="mb-4 space-y-1">
      <p className="muted text-sm">{part.intro ? `${part.intro} ` : ''}{INTRO[part.type]}</p>
      {part.title && part.type !== 'listening-mc' && <h2 className="text-xl">{part.title}</h2>}
    </header>
  );
  const two = (left: ReactNode, right: ReactNode) => <Split pane={pane} onPane={setPane} left={left} right={right} />;
  /** Without `past`, only the questions to answer are listed: the text already shows the other answers. */
  const cards = (body: (q: PublicQuestion) => ReactNode, past?: (q: PublicQuestion) => ReactNode) => <ol className="space-y-3">{(past ? listed : shown).map((q) => (isActive(q) ? card(q, body(q)) : past!(q)))}</ol>;
  /** Inline gaps: explanations are listed under the text. */
  const notes = feedback && shown.some((q) => results[q.id]) ? <ol className="mt-6 space-y-3 border-t border-line pt-4">{shown.filter((q) => results[q.id]).map((q) => <li key={q.id} id={`q-${q.id}`}><span className="num font-semibold">{q.n}</span>{feedback(q)}</li>)}</ol> : null;

  return <div ref={root} className="md:h-full">{body()}</div>;

  function body(): ReactNode { switch (part.type) {
    case 'mc-cloze':
      return two(<>{head}<Passage id={part.id} text={part.text!} {...passage} renderGap={(n) => {
        const q = byN.get(n)!;
        if (!isActive(q)) return context(q, filled[q.id]?.replace(/^[A-H]\s+/, ''));
        const v = values[q.id];
        return <button type="button" onClick={() => openGap(q.id)} className={`mx-0.5 inline-flex min-h-7 min-w-24 items-baseline gap-1.5 rounded border px-2 ${tone(q)}`}><span className="num text-sm font-semibold">{n}</span><span>{v ? q.options!['ABCD'.indexOf(v)] : ''}</span></button>;
      }} /></>, cards((q) => <>{stem(q)}{radio(q, lettered(q.options!))}</>));
    case 'open-cloze':
      return <div className="mx-auto max-w-3xl">{head}<Passage id={part.id} text={part.text!} {...passage} className="leading-loose" renderGap={(n) => typed(byN.get(n)!, 'w-28', 30)} />{notes}</div>;
    case 'word-formation':
      return <div className="mx-auto max-w-3xl">{head}<Passage id={part.id} text={part.text!} {...passage} renderGap={(n) => {
        const q = byN.get(n)!;
        return <>{typed(q, 'w-36', 40)}{isActive(q) && <strong className="ml-1 text-sm tracking-wide">{q.word}</strong>}</>;
      }} />{notes}</div>;
    case 'sentence-completion':
      return <div className="mx-auto max-w-3xl">{head}<Passage id={part.id} text={part.text!} {...passage} renderGap={(n) => typed(byN.get(n)!, 'w-44', 60)} />{notes}</div>;
    case 'transformation':
      return <div className="mx-auto max-w-3xl">{head}{cards((q) => <>
        {stem(q, q.lead)}
        <p className="mb-2 font-bold tracking-wide">{q.keyword}</p>
        <p className="leading-loose">{q.before} <input data-q={q.id} aria-label={`Question ${q.n}`} className={`field w-full sm:w-80 ${tone(q)}`} value={values[q.id] ?? ''} maxLength={90} readOnly={disabled || !!results[q.id]} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
          onFocus={() => onFocus?.(q.id)} onChange={(e) => onChange(q.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && onCheck && !results[q.id] && values[q.id]?.trim()) onCheck(q.id); }} /> {q.after}</p>
        {!results[q.id] && <div className="mt-2 flex items-center gap-3"><span className={`num text-sm ${countExamWords(values[q.id] ?? '') > 6 ? 'text-bad' : 'muted'}`}>{countExamWords(values[q.id] ?? '')} {countExamWords(values[q.id] ?? '') === 1 ? 'word' : 'words'} (3 to 6 allowed)</span>
          {onCheck && !!values[q.id]?.trim() && <button type="button" className="btn btn-main btn-small" onClick={() => onCheck(q.id)}>Check</button>}</div>}
      </>, (q) => known(q, <><p>{q.lead}</p><p className="font-bold tracking-wide">{q.keyword}</p></>, <>{q.before} <strong>{filled[q.id]}</strong> {q.after}</>))}</div>;
    case 'reading-mc':
      return two(<>{head}<Passage id={part.id} text={part.text!} {...passage} /></>, cards((q) => <>{stem(q, q.stem)}{radio(q, lettered(q.options!))}</>, (q) => known(q, q.stem)));
    case 'cross-text':
    case 'multiple-matching':
      return two(<>{head}{part.sections!.map((s) => <section key={s.letter} className="mb-5"><h3 className="mb-1 font-semibold">{s.letter}{s.heading ? `  ${s.heading}` : ''}</h3><Passage id={`${part.id}/${s.letter}`} text={s.text} {...passage} /></section>)}</>,
        <>{part.prompt && <p className="mb-2 px-3 font-semibold">{part.prompt}</p>}{cards((q) => <>{stem(q, q.stem)}{radio(q, part.sections!.map((s) => ({ letter: s.letter, text: '' })), true)}</>, (q) => known(q, q.stem))}{footer}</>);
    case 'gapped-text':
      return two(<>{head}<Passage id={part.id} text={part.text!} {...passage} renderGap={(n) => {
        const q = byN.get(n)!, v = isActive(q) ? values[q.id] : filled[q.id]?.slice(0, 1), opt = part.options!.find((o) => o.letter === v);
        return (
          <span className={`block rounded-lg border-2 border-dashed p-3 ${isActive(q) ? tone(q) : isRight(q) ? 'border-ok' : 'border-line'}`}>
            <span className="num mr-2 font-semibold">{n}</span>{isRight(q) && <span className="text-ok"><Icon name="right" className="mr-1 inline size-4" /><span className="sr-only">Already answered right: </span>{v}</span>}
            {isActive(q) && <select data-q={q.id} aria-label={`Paragraph for gap ${n}`} className="field py-1" value={v ?? ''} disabled={disabled || !!results[q.id]} onFocus={() => onFocus?.(q.id)} onChange={(e) => onChange(q.id, e.target.value)}>
              <option value="">Choose</option>{part.options!.map((o) => <option key={o.letter} value={o.letter}>{o.letter}</option>)}
            </select>}
            {opt && <span className="mt-2 block text-ink">{opt.text}</span>}
          </span>
        );
      }} /></>, <>
        <ol className="space-y-3">{part.options!.map((o) => {
          const used = part.questions.filter((q) => (isActive(q) ? values[q.id] : isRight(q) ? filled[q.id] : undefined) === o.letter);
          const target = part.questions.find((q) => q.id === current && isActive(q) && !results[q.id]);
          return (
            <li key={o.letter} className={`rounded-lg border border-line p-3 ${used.length ? 'bg-sunken' : ''}`}>
              <div className="mb-1 flex items-center justify-between gap-2"><span className="font-semibold">{o.letter}{used.length > 0 && <span className="muted num ml-2 text-sm font-normal">in gap {used.map((q) => q.n).join(', ')}</span>}</span>
                {target && !disabled && <button type="button" className="btn btn-small" onClick={() => onChange(target.id, o.letter)}>Put in gap {target.n}</button>}</div>
              <Passage id={`${part.id}/${o.letter}`} text={o.text} {...passage} evidence={[]} />
            </li>
          );
        })}</ol>{notes}</>);
    case 'listening-mc':
      return <div className="mx-auto max-w-3xl">{head}<ol className="space-y-3">{listed.map((q) => {
        const i = part.questions.indexOf(q), extract = part.contexts?.[Math.floor(i / 2)];
        const first = listed.find((x) => Math.floor(part.questions.indexOf(x) / 2) === Math.floor(i / 2)) === q;
        return <FragmentCard key={q.id} title={extract && first ? { extract: Math.floor(i / 2) + 1, text: extract } : undefined}>{isActive(q) ? card(q, <>{stem(q, q.stem)}{radio(q, lettered(q.options!))}</>) : known(q, q.stem)}</FragmentCard>;
      })}</ol></div>;
    case 'listening-matching':
      return <div className="mx-auto grid max-w-6xl gap-6 md:grid-cols-2"><div className="md:col-span-2">{head}</div>{part.tasks!.map((task, i) => (
        <section key={i}><h3 className="mb-2 font-semibold">Task {i ? 'two' : 'one'}: {task.prompt}</h3>
          <ul className="mb-3 rounded-lg bg-sunken p-3">{lettered(task.options).map((o) => <li key={o.letter}><span className="mr-2 font-semibold">{o.letter}</span>{o.text}</li>)}</ul>
          <ol className="space-y-2">{task.questions.map((n) => byN.get(n)!).filter((q) => listed.includes(q)).map((q) => !isActive(q) ? known(q, `Speaker ${task.questions.indexOf(q.n) + 1}`, `${filled[q.id]}  ${task.options['ABCDEFGH'.indexOf(filled[q.id]!)] ?? ''}`) : card(q, (
            <label className="flex items-center gap-3"><span className="num font-semibold">{q.n}</span><span>Speaker {task.questions.indexOf(q.n) + 1}</span>
              <select data-q={q.id} className={`field ml-auto min-h-11 min-w-20 ${tone(q)}`} value={values[q.id] ?? ''} disabled={disabled || !!results[q.id]} onFocus={() => onFocus?.(q.id)} onChange={(e) => onChange(q.id, e.target.value)}>
                <option value="">Choose</option>{lettered(task.options).map((o) => <option key={o.letter} value={o.letter}>{o.letter}</option>)}
              </select></label>
          )))}</ol></section>
      ))}</div>;
    case 'grammar': {
      const bank = part.bank && <p className="mb-4 rounded-lg bg-sunken p-3">{part.bank.join('  ·  ')}</p>;
      if (part.text && part.questions.some((q) => q.options)) return two(<>{head}<Passage id={part.id} text={part.text} {...passage} renderGap={(n) => {
        const q = byN.get(n)!;
        return isActive(q) ? <button type="button" onClick={() => openGap(q.id)} className={`mx-0.5 inline-flex min-h-7 min-w-24 gap-1.5 rounded border px-2 ${tone(q)}`}><span className="num text-sm font-semibold">{n}</span>{values[q.id]}</button> : context(q);
      }} /></>, cards((q) => <>{stem(q)}{pills(q)}</>));
      return <div className="mx-auto max-w-3xl">{head}{bank}{part.text && <div className="mb-4 rounded-lg bg-sunken p-4"><Passage id={part.id} text={part.text} {...passage} renderGap={(n) => typed(byN.get(n)!, 'w-44', 120)} /></div>}
        {cards((q) => <>
          <div className="mb-2 flex gap-2"><span className="num font-semibold">{q.n}</span><div className="space-y-1">{q.prompt!.split('\n').map((l, i) => <p key={i}><Rich text={l} /></p>)}{q.hint && <p className="muted text-sm">{q.hint}</p>}</div></div>
          {q.options ? pills(q) : !part.text?.includes(`{${q.n}}`) && (
            <div className="flex flex-wrap items-center gap-2"><input data-q={q.id} aria-label={`Question ${q.n}`} className={`field min-h-11 w-full flex-1 ${tone(q)}`} value={values[q.id] ?? ''} maxLength={300} readOnly={disabled || !!results[q.id]} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
              onFocus={() => onFocus?.(q.id)} onChange={(e) => onChange(q.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && onCheck && !results[q.id] && values[q.id]?.trim()) onCheck(q.id); }} />
              {onCheck && !results[q.id] && <button type="button" className="btn btn-main" disabled={!values[q.id]?.trim()} onClick={() => onCheck(q.id)}>Check</button>}</div>
          )}
        </>, (q) => known(q, q.prompt?.split('\n').map((l, i) => <p key={i}><Rich text={l} /></p>)))}</div>;
    }
  } }

  function pills(q: PublicQuestion) {
    return <div role="radiogroup" aria-label={`Question ${q.n}`} className="flex flex-wrap gap-2">{q.options!.map((o) => {
      const on = values[q.id] === o, r = results[q.id];
      return <button key={o} type="button" role="radio" aria-checked={on} data-q={q.id} disabled={disabled || !!r} onFocus={() => onFocus?.(q.id)} onClick={() => onChange(q.id, o)}
        className={`min-h-11 rounded-lg border px-3 disabled:cursor-default disabled:opacity-100 ${r ? (r.answer === o ? 'border-ok bg-ok-soft' : on ? 'border-bad bg-bad-soft' : 'border-line') : on ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:bg-sunken'}`}>{r?.answer === o && <Icon name="right" className="mr-1 inline size-4 text-ok" />}{r && on && r.answer !== o && <Icon name="wrong" className="mr-1 inline size-4 text-bad" />}{o}</button>;
    })}</div>;
  }
}

/** A gap that is not part of the session. */
const Context = ({ n, value, right }: { n: string; value?: string; right?: boolean }) => right && value
  ? <span className="mx-0.5 rounded bg-ok-soft px-1.5 text-ok"><span className="num mr-1 text-sm font-semibold">{n}</span><span className="sr-only">Already answered right: </span>{value}<Icon name="right" className="ml-1 inline size-3.5" /></span>
  : <span className="muted mx-0.5 border-b border-line px-1">{value || `(${n})`}</span>;
const FragmentCard = ({ title, children }: { title?: { extract: number; text: string }; children: ReactNode }) => <>{title && <li className="pt-3"><p className="text-sm font-semibold uppercase tracking-wide">Extract {title.extract}</p><p>{title.text}</p></li>}{children}</>;
export function Rich({ text }: { text: string }) {
  return <>{text.split(/(\*\*.+?\*\*|_{3,})/).map((t, i) => (t.startsWith('**') ? <strong key={i}>{t.slice(2, -2)}</strong> : /^_{3,}$/.test(t) ? <span key={i} aria-label="gap" className="mx-0.5 inline-block w-16 border-b-2 border-muted align-baseline" /> : t))}</>;
}

/** Text and questions side by side with a movable divider; tabs on a phone. */
function Split({ left, right, pane, onPane }: { left: ReactNode; right: ReactNode; pane: Pane; onPane: (pane: Pane) => void }) {
  const [width, setWidth] = useState(52);
  const box = useRef<HTMLDivElement>(null);
  const move = (x: number) => { const r = box.current!.getBoundingClientRect(); setWidth(Math.min(75, Math.max(25, ((x - r.left) / r.width) * 100))); };
  return (
    <>
      <div className="sticky top-[var(--stick,0px)] z-10 mb-3 grid grid-cols-2 gap-1 rounded-lg bg-sunken p-1 md:hidden" role="tablist">
        {(['text', 'questions'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={pane === t} onClick={() => onPane(t)} className={`min-h-10 rounded-md font-semibold ${pane === t ? 'bg-surface shadow-sm' : 'muted'}`}>{t === 'text' ? 'Text' : 'Questions'}</button>)}
      </div>
      <div ref={box} className="split md:flex md:h-full md:min-h-0" style={{ ['--left' as string]: `${width}%` }}>
        <div data-pane="text" className={`md:block md:w-[var(--left)] md:shrink-0 md:overflow-y-auto md:pr-4 ${pane === 'text' ? '' : 'hidden'}`}>{left}</div>
        <div role="separator" aria-orientation="vertical" aria-label="Resize the text" aria-valuenow={Math.round(width)} tabIndex={0} className="hidden w-1.5 shrink-0 cursor-col-resize touch-none rounded-full bg-line hover:bg-accent md:block"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e.clientX)}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft') setWidth((w) => Math.max(25, w - 3)); if (e.key === 'ArrowRight') setWidth((w) => Math.min(75, w + 3)); }} />
        <div data-pane="questions" className={`md:block md:min-w-0 md:flex-1 md:overflow-y-auto md:p-0.5 md:pl-4 ${pane === 'questions' ? '' : 'hidden'}`}>{right}</div>
      </div>
    </>
  );
}
