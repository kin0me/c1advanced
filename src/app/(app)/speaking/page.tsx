import type { Metadata } from 'next';
import { and, asc, eq, isNotNull, or } from 'drizzle-orm';
import { deleteRecordingAction } from '../../actions';
import { ConfirmButton } from '@/components/buttons';
import { Refresh } from '@/components/refresh';
import { SelfMarks } from '@/components/self-marks';
import { SpeakingTasks, type SpeakingTask } from '@/components/speaking-runner';
import { getDb, tests } from '@/db';
import type { SpeakingSet } from '@/lib/content-schema';
import { localDay, showDay } from '@/lib/plan';
import { topicLabel } from '@/lib/topics';
import { requireUser } from '@/server/auth';
import { listRecordings } from '@/server/speaking';

export const metadata: Metadata = { title: 'Speaking' };
function tasksOf(testId: string, s: SpeakingSet): SpeakingTask[] {
  return [
    { id: `${testId}-1`, testId, title: 'Part 1: Interview', about: 'Answer each question in two or three sentences, with a reason or an example.', prep: 0, steps: s.part1.slice(-6).map((text) => ({ text, seconds: 25 })) },
    ...s.part2.map((p, i) => ({ id: `${testId}-2-${i}`, testId, title: `Part 2: ${p.title}`, about: 'Compare two of the three pictures for about a minute. Speculate: do not only describe.', prep: 10, steps: [{ text: p.instruction, seconds: 60 }], images: p.images, questions: p.prompts })),
    ...s.part2.map((p, i) => ({ id: `${testId}-2b-${i}`, testId, title: `Part 2, short answer: ${p.title}`, about: 'After the other candidate has spoken, you answer one question in about 30 seconds.', prep: 5, steps: [{ text: p.followUp, seconds: 30 }], images: p.images })),
    { id: `${testId}-3`, testId, title: 'Part 3: Discussion', about: 'In the exam you talk with a partner. Alone, give reasons for and against each idea, as if you were answering somebody.', prep: 15, steps: [{ text: s.part3.instruction, seconds: 120 }, { text: s.part3.decision, seconds: 60 }], prompts: { centre: s.part3.question, around: s.part3.prompts } },
    { id: `${testId}-4`, testId, title: 'Part 4: Questions on the topic', about: 'Give your opinion, develop it, and consider another point of view.', prep: 0, steps: s.part4.slice(0, 5).map((text) => ({ text, seconds: 50 })) },
  ];
}
export default async function Speaking({ searchParams }: { searchParams: Promise<{ set?: string }> }) {
  await requireUser();
  const [{ set }, db] = await Promise.all([searchParams, getDb()]);
  const [rows, mine] = await Promise.all([
    // A reserved set is shown only when it is opened from the mock exams page.
    db.select({ id: tests.id, title: tests.title, kind: tests.kind, speaking: tests.speaking }).from(tests).where(and(isNotNull(tests.speaking), set ? eq(tests.id, set) : or(eq(tests.reserved, false), eq(tests.kind, 'extra')))).orderBy(asc(tests.position)),
    listRecordings(),
  ]);
  const waiting = mine.some((r) => !r.feedback && Date.now() - r.createdAt.getTime() < 3_600_000);
  return (
    <SpeakingTasks sets={rows.map((r) => ({ id: r.id, title: r.title, note: r.kind === 'extra' ? 'Written for this app, not official. Part 2 needs photos, so it is only in the official sets.' : undefined, tasks: tasksOf(r.id, r.speaking!) }))}>
      {waiting && <Refresh />}
      {mine.length > 0 && <section className="space-y-3"><h2>Your recordings</h2>{mine.map((r) => { const f = r.feedback; return (
        <details key={r.id} className="card p-0"><summary className="min-h-14 px-4 py-2 hover:bg-sunken"><span className="flex flex-1 flex-wrap items-center gap-x-4"><span className="mr-auto"><span className="font-semibold">{r.task}</span> <span className="muted text-sm">{showDay(localDay(r.createdAt))}</span></span>{f ? <span className="muted num text-sm">Grammar {f.grammar}, vocabulary {f.vocabulary}, discourse {f.discourse}</span> : <span className="tag">{r.transcript ? 'Being marked' : 'Being transcribed'}</span>}</span></summary>
          <div className="space-y-4 border-t border-line p-4">
            {r.blobKey ? <audio controls preload="none" src={`/api/media/${r.blobKey}`} className="w-full" /> : <p className="muted text-sm">The audio has been deleted after 30 days.</p>}
            {r.transcript && <div><h3 className="font-semibold">Transcript</h3><p className="whitespace-pre-wrap leading-relaxed">{r.transcript}</p></div>}
            {f && <><div className="grid gap-3 md:grid-cols-3">{([['grammar', 'Grammatical resource'], ['vocabulary', 'Lexical resource'], ['discourse', 'Discourse management']] as const).map(([k, l]) => <div key={k} className="rounded-lg bg-sunken p-3"><p className="flex justify-between font-semibold"><span>{l}</span><span className="num">{f[k]} of 5</span></p><p>{f.comments[k]}</p></div>)}</div>
              {f.errors.length > 0 && <div><h3 className="font-semibold">Corrections</h3><ul className="mt-1 space-y-2">{f.errors.map((e, i) => <li key={i}><s className="text-bad">{e.quote}</s> <span aria-hidden>→</span> <strong className="text-ok">{e.correction}</strong>. {e.explanation} <span className="muted text-sm">{topicLabel(e.topic)}</span></li>)}</ul></div>}
              {f.betterPhrases.length > 0 && <div><h3 className="font-semibold">Stronger ways to say it</h3><ul className="mt-1 space-y-1">{f.betterPhrases.map((b, i) => <li key={i}>{b.said} <span aria-hidden>→</span> <strong>{b.better}</strong></li>)}</ul></div>}</>}
            <SelfMarks id={r.id} initial={r.selfMarks ?? {}} />
            <ConfirmButton danger action={deleteRecordingAction} fields={{ id: r.id }} title="Delete this recording?" text="The audio, the transcript and the feedback will be lost." confirm="Delete">Delete recording</ConfirmButton>
          </div></details>); })}</section>}
    </SpeakingTasks>
  );
}
