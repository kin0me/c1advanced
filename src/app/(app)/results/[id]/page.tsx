import type { Metadata } from 'next';
import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';
import { startExamAction } from '../../../actions';
import { ConfirmButton } from '@/components/buttons';
import { ScaleBar } from '@/components/meter';
import { ResultParts } from '@/components/result-parts';
import { answers, getDb, sessions, writings } from '@/db';
import { grade, PAPER_LABEL, type ScalePaper } from '@/lib/scale';
import { PAPER_MINUTES, PAPER_NAME } from '@/lib/session';
import { requireUser } from '@/server/auth';
import { check, loadParts, toPublic } from '@/server/content';
import { papersOf, submitExam } from '@/server/exam';

export const metadata: Metadata = { title: 'Result' };
export default async function Results({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await getDb();
  const [s] = await db.select().from(sessions).where(eq(sessions.id, id));
  if (!s || s.mode !== 'exam') notFound();
  if (!s.submittedAt) redirect(`/exam/${id}`);
  if (!s.result && s.paper !== 'writing') { await submitExam(id); redirect(`/results/${id}`); }
  const [loaded, mine, texts, papers, group] = await Promise.all([
    loadParts(s.questionIds), db.select().from(answers).where(eq(answers.sessionId, id)), db.select({ id: writings.id, taskN: writings.taskN, feedback: writings.feedback }).from(writings).where(eq(writings.sessionId, id)),
    papersOf(s.testId!), db.select({ paper: sessions.paper, submittedAt: sessions.submittedAt }).from(sessions).where(and(eq(sessions.testId, s.testId!), eq(sessions.mode, 'exam'))),
  ]);
  const next = papers.find((p) => !group.some((g) => g.paper === p && g.submittedAt));
  const minutes = Math.round((s.submittedAt.getTime() - s.startedAt.getTime()) / 60_000);
  const changed = mine.filter((a) => a.changedFromRight).length, blank = mine.filter((a) => !a.value).length;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3"><h1 className="mr-auto">{s.title}</h1>
        {next && <ConfirmButton action={startExamAction} fields={{ test: s.testId!, paper: next }} button="btn btn-main" title={`${PAPER_NAME[next]}, ${PAPER_MINUTES[next]} minutes`} text="The clock starts now and keeps running if you close the page." confirm="Start the test">Next paper: {PAPER_NAME[next]}</ConfirmButton>}
        <Link href="/exam" className="btn">All mock exams</Link></div>
      {s.paper === 'writing' ? (
        <section className="card space-y-3"><p>Handed in after {minutes} minutes. The AI marker works on your texts and the feedback appears on their pages.</p>
          {texts.length ? <ul className="flex flex-wrap gap-2">{texts.map((w) => <li key={w.id}><Link className="btn" href={`/writing/${w.id}`}>Question {w.taskN}{w.feedback ? '' : ' (being marked)'}</Link></li>)}</ul> : <p>You handed in no text.</p>}</section>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2">
            {(Object.entries(s.result?.papers ?? {}) as [ScalePaper, { score: number; max: number; scale: number }][]).map(([k, r]) => { const g = grade(r.scale); return (
              <div key={k} className="card"><p className="muted">{PAPER_LABEL[k]}</p><p className="flex flex-wrap items-baseline gap-x-3"><span className="num text-4xl font-semibold">{r.scale === 142 ? '≤142' : r.scale}</span><span className={`font-semibold ${g.pass ? 'text-ok' : 'text-bad'}`}>{g.pass ? `Grade ${g.grade} range, ${g.level}` : 'Below the pass mark of 180'}</span><span className="num muted ml-auto">{r.score} of {r.max} marks</span></p><ScaleBar value={r.scale} /></div>); })}
            <div className="card"><p className="muted">Exam technique</p><dl className="num mt-1 divide-y divide-line">{([['Time used', `${minutes} min`], ['Left blank', blank], ['Right answers changed to wrong', changed]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-1.5"><dt>{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl></div>
          </section>
          <p className="muted text-sm">Estimate on the Cambridge English Scale, from the official practice test tables. Cambridge states that it does not predict the result of a live exam.</p>
          <ResultParts session={id} parts={loaded.map((p) => ({ part: toPublic(p), transcript: typeof p.row.body.transcript === 'string' ? p.row.body.transcript : undefined, results: Object.fromEntries(mine.filter((a) => p.questions.some((q) => q.id === a.questionId)).map((a) => [a.questionId, check(p, a.questionId, a.value, a)])), times: Object.fromEntries(mine.map((a) => [a.questionId, a.timeMs])) }))} />
        </>
      )}
    </div>
  );
}
